import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

function loadApp(storage = {}) {
  const store = { ...storage };
  const sandbox = {
    console,
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    document: { getElementById: () => null, querySelectorAll: () => [] },
    window: {}
  };
  vm.createContext(sandbox);
  for (const f of ['core/util', 'core/state', 'core/backend', 'split', 'saldo']) {
    vm.runInContext(read(`js/${f}.js`), sandbox, { filename: `${f}.js` });
  }
  sandbox.appState = vm.runInContext('appState', sandbox);
  return sandbox;
}

const legacyRows = [
  { id: 't1', type: 'EXPENSE', paidBy: 'Johannes', amount: 40, splitMethod: '50_50', shareA: 20, shareB: 20 },
  { id: 't2', type: 'EXPENSE', paidBy: 'David', amount: 12, splitMethod: 'CUSTOM:1:2', shareA: 4, shareB: 8 },
  { id: 't3', type: 'SETTLEMENT', paidBy: 'David', amount: 5, shareA: 0, shareB: 0 },
  { id: 't4', type: 'EXPENSE', paidBy: 'Johannes', amount: 10, splitMethod: '100_USER_B', shareA: '', shareB: '' }
];
const legacyNet = 20 - 4 - 5 + 5;

const legacyStorage = () => ({
  wg_kasse_config_v1: JSON.stringify({ userA: 'Johannes', userB: 'David', activeUser: 'David', isDemo: false, scriptUrl: 'x' }),
  wg_kasse_cached_data_v1: JSON.stringify({ transactions: legacyRows, items: [{ id: 'i1', transactionId: 't1', paidBy: 'Johannes' }] })
});

const payers = rows => Array.from(rows, t => t.paidBy);

function rename(app, userA, userB) {
  app.saveConfig(app.renamedUsers(userA, userB));
}

test('alte Zeilen mit Namen als Zahler werden als A/B gelesen', () => {
  const app = loadApp(legacyStorage());
  app.loadCachedOrInitialData();
  assert.deepEqual(payers(app.appState.transactions), ['A', 'B', 'B', 'A']);
  assert.equal(app.appState.items[0].paidBy, 'A');
  assert.equal(app.appState.config.activeUser, 'B');
  assert.equal(app.calculateBalanceLocally(app.appState.transactions).netAmount, legacyNet);
});

test('Umbenennen ändert Saldo, Zuordnung und aktiven Nutzer nicht', () => {
  const app = loadApp(legacyStorage());
  app.loadCachedOrInitialData();
  const before = app.calculateBalanceLocally(app.appState.transactions).netAmount;

  rename(app, 'Jo', 'Dave');

  assert.equal(app.calculateBalanceLocally(app.appState.transactions).netAmount, before);
  assert.equal(app.appState.config.activeUser, 'B');
  assert.equal(app.userName(app.appState.transactions[0].paidBy), 'Jo');
  assert.equal(app.userName(app.appState.config.activeUser), 'Dave');
  assert.equal(app.getSplitShortLabel('100_USER_B', app.appState.transactions[3].paidBy), 'Alles Dave');
});

test('nach dem Umbenennen werden Zeilen mit früheren Namen weiter zugeordnet', () => {
  const app = loadApp(legacyStorage());
  rename(app, 'Jo', 'Dave');
  rename(app, 'Joe', 'Dave');

  app.applyServerData({ transactions: legacyRows, items: [] });

  assert.deepEqual(payers(app.appState.transactions), ['A', 'B', 'B', 'A']);
  assert.equal(app.appState.balance.netAmount, legacyNet);
  assert.deepEqual(JSON.parse(JSON.stringify(app.appState.config.formerNames)), { A: ['Johannes', 'Jo'], B: ['David'] });
});

test('Warteschlangen-Einträge alter Versionen werden mit Schlüssel gesendet', async () => {
  const app = loadApp({
    ...legacyStorage(),
    wg_kasse_queue_v1: JSON.stringify([{ type: 'create', seq: 1, txn: { ...legacyRows[1] }, items: [{ id: 'i2', paidBy: 'David' }] }])
  });
  rename(app, 'Jo', 'Dave');
  const sent = [];
  app.callBackend = async (action, payload) => { sent.push(JSON.parse(JSON.stringify(payload))); return { success: true }; };
  await app.sendQueuedOps();
  assert.equal(sent[0].transaction.paidBy, 'B');
  assert.equal(sent[0].items[0].paidBy, 'B');
});

test('Konfiguration mit Namen als aktivem Nutzer wird zu Schlüssel migriert', () => {
  const app = loadApp({ wg_kasse_config_v1: JSON.stringify({ userA: 'Jo', userB: 'Dave', activeUser: 'Dave' }) });
  assert.equal(app.appState.config.activeUser, 'B');
  const unknown = loadApp({ wg_kasse_config_v1: JSON.stringify({ activeUser: 'Niemand' }) });
  assert.equal(unknown.appState.config.activeUser, 'A');
});

test('neue Buchungen rechnen mit Schlüsseln', () => {
  const app = loadApp();
  assert.deepEqual({ ...app.computeShares(30, 'B', '100_USER_A') }, { shareA: 0, shareB: 30 });
  assert.deepEqual({ ...app.computeShares(30, 'A', '100_USER_B') }, { shareA: 0, shareB: 30 });
  assert.equal(app.otherKey('A'), 'B');
  assert.equal(app.otherKey('B'), 'A');
});

test('Demo-Daten nutzen Schlüssel', () => {
  const app = loadApp();
  app.loadCachedOrInitialData();
  assert.ok(app.appState.transactions.every(t => t.paidBy === 'A' || t.paidBy === 'B'));
});

test('Backend: calculateBalance liest Namen und Schlüssel gleich', () => {
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(read('backend/Code.gs'), sandbox, { filename: 'Code.gs' });
  const asKeys = legacyRows.map(t => ({ ...t, paidBy: t.paidBy === 'Johannes' ? 'A' : 'B' }));
  const mixed = legacyRows.map((t, i) => (i % 2 ? asKeys[i] : t));
  for (const rows of [legacyRows, asKeys, mixed]) {
    assert.equal(sandbox.calculateBalance(rows, 'Johannes', 'David').netAmount, legacyNet);
  }
  assert.equal(sandbox.calculateBalance(asKeys, 'Jo', 'Dave').netAmount, legacyNet);
  const props = { getProperty: k => ({ USER_A_FORMER: 'Johannes, Jojo', USER_B_FORMER: 'David' })[k] ?? null };
  const former = sandbox.loadFormerNames(props);
  assert.equal(sandbox.calculateBalance(legacyRows, 'Jo', 'Dave', former).netAmount, legacyNet);
  assert.equal(sandbox.payerKeyOf('Jojo', 'Jo', 'Dave', former), 'A');
  assert.equal(sandbox.payerKeyOf('Fremd', 'Jo', 'Dave'), null);
  assert.equal(sandbox.payerLabel('B', 'Jo', 'Dave'), 'Dave');
});
