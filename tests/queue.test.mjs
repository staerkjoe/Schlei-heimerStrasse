import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ORDER = ['core/util', 'core/state', 'core/backend', 'split', 'saldo', 'capture', 'review', 'analyse', 'pantry', 'settings', 'app'];

function load(server) {
  const store = new Map([['wg_kasse_config_v1', JSON.stringify({ isDemo: false, scriptUrl: 'https://example.test/exec' })]]);
  const els = {};
  const el = id => (els[id] ??= { id, className: '', textContent: '', value: '', checked: false, style: {}, classList: { add() {}, remove() {} } });
  const calls = [];
  const sandbox = {
    console: { ...console, error() {}, warn() {} },
    setTimeout,
    fetch: async (url, opts) => {
      const body = JSON.parse(opts.body);
      if (server.offline) throw new Error('Failed to fetch');
      calls.push(body);
      const text = JSON.stringify(server.handle(body));
      return { text: async () => text };
    },
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
    document: { addEventListener() {}, getElementById: el, querySelectorAll: () => [] },
    window: {}
  };
  vm.createContext(sandbox);
  for (const f of ORDER) vm.runInContext(fs.readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8'), sandbox, { filename: `${f}.js` });
  vm.runInContext('renderApp = () => {}; showToast = () => {}; updateUserSelectors = () => {}; initUI = () => {};', sandbox);
  return { app: sandbox, calls, store, els, ids: () => vm.runInContext('appState.transactions.map(t => t.id)', sandbox) };
}

function makeServer() {
  const server = {
    offline: false,
    txs: [],
    handle(body) {
      if (body.action === 'saveTransaction') { server.txs.push(body.transaction); return { success: true }; }
      if (body.action === 'deleteTransaction') { server.txs = server.txs.filter(t => t.id !== body.id); return { success: true }; }
      if (body.action === 'init') return { success: true, transactions: [...server.txs], items: [] };
      return { success: false, error: 'unbekannt' };
    }
  };
  return server;
}

const tx = (id) => ({ id, amount: 5, paidBy: 'Johannes', date: '2026-01-01' });

test('offline erstellter Eintrag überlebt Sync und wird genau einmal gesendet', async () => {
  const server = makeServer();
  server.offline = true;
  const { app, calls, ids } = load(server);
  const res = await app.persistTransaction(tx('a'), []);
  assert.equal(res.success, false);
  assert.equal(app.isPending('a'), true);

  await app.syncWithBackend();
  assert.deepEqual([...ids()], ['a']);

  server.offline = false;
  await app.syncWithBackend();
  await app.syncWithBackend();
  assert.deepEqual([...ids()], ['a']);
  assert.equal(calls.filter(c => c.action === 'saveTransaction' && c.transaction.id === 'a').length, 1);
  assert.equal(server.txs.length, 1);
  assert.equal(app.isPending('a'), false);
});

test('offline gelöschter Eintrag bleibt nach Sync gelöscht und wird einmal gesendet', async () => {
  const server = makeServer();
  server.txs = [tx('x'), tx('y')];
  const { app, calls, ids } = load(server);
  await app.syncWithBackend();
  assert.deepEqual([...ids()].sort(), ['x', 'y']);

  server.offline = true;
  await app.deleteTransaction('x');
  await app.syncWithBackend();
  assert.deepEqual([...ids()], ['y']);

  server.offline = false;
  await app.syncWithBackend();
  await app.syncWithBackend();
  assert.deepEqual([...ids()], ['y']);
  assert.equal(calls.filter(c => c.action === 'deleteTransaction').length, 1);
  assert.deepEqual(server.txs.map(t => t.id), ['y']);
});

test('Löschen eines nie gesendeten Eintrags sendet nichts', async () => {
  const server = makeServer();
  server.offline = true;
  const { app, calls } = load(server);
  app.enqueueCreate(tx('n'), []);
  app.enqueueDelete('n');
  server.offline = false;
  await app.flushQueue();
  assert.equal(calls.length, 0);
});

test('erneutes Speichern derselben ID erzeugt keinen zweiten Eintrag', async () => {
  const server = makeServer();
  server.offline = true;
  const { app, ids } = load(server);
  await app.persistTransaction(tx('d'), []);
  await app.persistTransaction(tx('d'), []);
  assert.deepEqual([...ids()], ['d']);
  server.offline = false;
  await app.flushQueue();
  assert.equal(server.txs.length, 1);
});

test('parallele Flushes senden jede Aktion nur einmal', async () => {
  const server = makeServer();
  const { app } = load(server);
  app.enqueueCreate(tx('p'), []);
  await Promise.all([app.flushQueue(), app.flushQueue()]);
  assert.equal(server.txs.length, 1);
});

test('doppelte Server-Zeilen mit gleicher ID erscheinen einmal', () => {
  const { app } = load(makeServer());
  const merged = app.mergePending([tx('z'), tx('z')], []);
  assert.equal(merged.transactions.length, 1);
});

test('erneutes Einreihen während des Sendens geht nicht verloren', async () => {
  const server = makeServer();
  const { app } = load(server);
  app.enqueueCreate(tx('r'), []);
  const flushing = app.flushQueue();
  app.enqueueCreate(tx('r'), []);
  await flushing;
  await app.flushQueue();
  assert.equal(app.isPending('r'), false);
});
