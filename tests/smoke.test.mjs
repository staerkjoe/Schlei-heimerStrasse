import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ORDER = ['core/util', 'core/state', 'core/backend', 'split', 'saldo', 'capture', 'review', 'analyse', 'pantry', 'settings', 'app'];

function loadApp(now) {
  const RealDate = Date;
  const FakeDate = class extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : [now ?? RealDate.now()]));
    }
    static now() {
      return now ?? RealDate.now();
    }
  };
  const store = new Map();
  const sandbox = {
    Date: FakeDate,
    console,
    setTimeout,
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v))
    },
    document: { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [] },
    window: {}
  };
  vm.createContext(sandbox);
  for (const f of ORDER) {
    vm.runInContext(fs.readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8'), sandbox, { filename: `${f}.js` });
  }
  sandbox.appState = vm.runInContext('appState', sandbox);
  sandbox.MOCK_DATA = vm.runInContext('MOCK_DATA', sandbox);
  return sandbox;
}

test('alle Module laden in Ladereihenfolge', () => {
  const app = loadApp();
  for (const fn of ['localDateStr', 'computeShares', 'renderSaldo', 'renderAnalytics', 'renderPantry', 'initUI', 'initSettingsListeners']) {
    assert.equal(typeof app[fn], 'function', fn);
  }
});

test('localDateStr liefert lokales Datum, nicht UTC', () => {
  const app = loadApp();
  assert.equal(app.localDateStr(new Date(2026, 0, 5, 0, 30)), '2026-01-05');
  assert.equal(app.localDateStr(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});

test('getTimeAgo: Einzahl und Jahre', () => {
  const now = new Date(2026, 5, 15, 12).getTime();
  const app = loadApp(now);
  const ago = days => app.getTimeAgo(app.localDateStr(new Date(now - days * 86400000)));
  assert.equal(ago(0), 'Heute');
  assert.equal(ago(1), 'Gestern');
  assert.equal(ago(7), 'vor 1 Woche');
  assert.equal(ago(35), 'vor 1 Monat');
  assert.equal(ago(90), 'vor 3 Monaten');
  assert.equal(ago(400), 'vor 1 Jahr');
  assert.equal(ago(800), 'vor 2 Jahren');
});

test('computeShares: Methoden, Cent-Rundung, Summe bleibt erhalten', () => {
  const app = loadApp();
  const a = app.appState.config.userA;
  const b = app.appState.config.userB;
  assert.deepEqual({ ...app.computeShares(10, a, '50_50') }, { shareA: 5, shareB: 5 });
  assert.deepEqual({ ...app.computeShares(10, a, '100_USER_A') }, { shareA: 10, shareB: 0 });
  assert.deepEqual({ ...app.computeShares(10, b, '100_USER_A') }, { shareA: 0, shareB: 10 });
  assert.deepEqual({ ...app.computeShares(10, a, '100_USER_B') }, { shareA: 0, shareB: 10 });
  assert.deepEqual({ ...app.computeShares(10, b, '100_USER_B') }, { shareA: 10, shareB: 0 });
  assert.deepEqual({ ...app.computeShares(10, a, 'CUSTOM:3:1') }, { shareA: 7.5, shareB: 2.5 });
  const r = app.computeShares(10, a, 'CUSTOM:1:2');
  assert.equal(r.shareA, 3.33);
  assert.equal(r.shareB, 6.67);
});

test('Saldo aus Demo-Daten', () => {
  const app = loadApp();
  assert.equal(app.calculateBalanceLocally([]).netAmount, 0);
  const net = app.calculateBalanceLocally(app.MOCK_DATA.transactions).netAmount;
  assert.equal(typeof net, 'number');
});
