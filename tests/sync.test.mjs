import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ORDER = ['core/util', 'core/state', 'core/backend', 'split', 'saldo', 'capture', 'review', 'analyse', 'pantry', 'settings', 'app'];

function load({ fetchImpl, config } = {}) {
  const store = new Map();
  if (config) store.set('wg_kasse_config_v1', JSON.stringify(config));
  const els = {};
  const el = id => (els[id] ??= { id, className: '', textContent: '', value: '', checked: false, style: {}, classList: { add() {}, remove() {} } });
  const toasts = [];
  const sandbox = {
    console: { ...console, error() {}, warn() {} },
    setTimeout,
    fetch: fetchImpl,
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v))
    },
    document: { addEventListener() {}, getElementById: el, querySelectorAll: () => [] },
    window: {}
  };
  vm.createContext(sandbox);
  for (const f of ORDER) {
    vm.runInContext(fs.readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8'), sandbox, { filename: `${f}.js` });
  }
  vm.runInContext('renderApp = () => {}; showToast = m => __toasts.push(m); updateUserSelectors = () => {}; initUI = () => {};', Object.assign(sandbox, { __toasts: toasts }));
  return { app: sandbox, els, toasts, store, state: () => vm.runInContext('appState', sandbox) };
}

const txn = { id: 't1', amount: 5 };
const realConfig = { isDemo: false, scriptUrl: 'https://example.test/exec' };
const jsonResponse = body => async () => ({ text: async () => JSON.stringify(body) });

test('persistTransaction: Erfolg liefert {success:true} und Status Online', async () => {
  const { app, els, state } = load({ config: realConfig, fetchImpl: jsonResponse({ success: true }) });
  const res = await app.persistTransaction(txn, []);
  assert.deepEqual({ ...res }, { success: true });
  assert.equal(state().transactions[0].id, 't1');
  assert.equal(els.statusText.textContent, 'Online');
});

test('persistTransaction: Serverfehler liefert {success:false,error} und Status Offline/Fehler', async () => {
  const { app, els, toasts } = load({ config: realConfig, fetchImpl: jsonResponse({ success: false, error: 'Token falsch' }) });
  const res = await app.persistTransaction(txn, []);
  assert.equal(res.success, false);
  assert.equal(res.error, 'Token falsch');
  assert.equal(els.statusText.textContent, 'Offline/Fehler');
  assert.match(els.statusDot.className, /offline/);
  assert.equal(toasts.length, 1);
});

test('persistTransaction: Netzfehler wirft nicht', async () => {
  const { app } = load({ config: realConfig, fetchImpl: async () => { throw new Error('Failed to fetch'); } });
  const res = await app.persistTransaction(txn, []);
  assert.equal(res.success, false);
  assert.equal(res.error, 'Failed to fetch');
});

test('persistTransaction: Demo speichert lokal, nicht im Cache, success:true', async () => {
  const { app, store, state } = load({ config: { isDemo: true } });
  const res = await app.persistTransaction(txn, []);
  assert.deepEqual({ ...res }, { success: true });
  assert.equal(state().transactions[0].id, 't1');
  assert.equal(store.has('wg_kasse_cached_data_v1'), false);
});

test('syncWithBackend: success:false setzt Offline/Fehler statt Synchronisiere', async () => {
  const { app, els } = load({ config: realConfig, fetchImpl: jsonResponse({ success: false, error: 'x' }) });
  await app.syncWithBackend();
  assert.equal(els.statusText.textContent, 'Offline/Fehler');
});

test('syncWithBackend: Demo zeigt Demo-Status ohne Netzaufruf', async () => {
  const { app, els } = load({ config: { isDemo: true }, fetchImpl: () => { throw new Error('kein Netz erwartet'); } });
  await app.syncWithBackend();
  assert.equal(els.statusText.textContent, 'Demo-Modus');
});

test('Demo aus ohne URL wird abgelehnt', () => {
  const { app, els, toasts, state } = load({ config: { isDemo: true } });
  els.settingAppUrl = { value: '' };
  els.settingSecret = { value: '' };
  els.settingUserA = { value: '' };
  els.settingUserB = { value: '' };
  els.settingActiveUser = { value: 'Johannes' };
  els.settingDemoToggle = { checked: false };
  app.handleSaveSettings();
  assert.equal(state().config.isDemo, true);
  assert.match(toasts[0], /URL/);
});

test('Demo-Wechsel tauscht Datensatz, echte Daten kommen aus dem Cache zurück', () => {
  const { app, els, store, state } = load({ config: realConfig });
  const real = { transactions: [{ id: 'real1', amount: 1 }], items: [], balance: {} };
  store.set('wg_kasse_cached_data_v1', JSON.stringify(real));
  els.settingAppUrl = { value: realConfig.scriptUrl };
  els.settingSecret = { value: '' };
  els.settingUserA = { value: '' };
  els.settingUserB = { value: '' };
  els.settingActiveUser = { value: 'Johannes' };
  els.settingDemoToggle = { checked: true };
  app.handleSaveSettings();
  assert.ok(state().transactions.every(t => t.id.startsWith('txn_mock_')));
  assert.equal(els.statusText.textContent, 'Demo-Modus');

  els.settingDemoToggle = { checked: false };
  app.syncWithBackend = async () => {};
  app.handleSaveSettings();
  assert.deepEqual([...state().transactions.map(t => t.id)], ['real1']);
});
