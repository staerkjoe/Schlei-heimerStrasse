import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function loadSplit() {
  const sandbox = {
    console,
    localStorage: { getItem: () => null, setItem() {} },
    document: { getElementById: () => null, querySelectorAll: () => [] },
    window: {}
  };
  vm.createContext(sandbox);
  for (const f of ['core/util', 'core/state', 'split', 'saldo']) {
    vm.runInContext(fs.readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8'), sandbox, { filename: `${f}.js` });
  }
  sandbox.appState = vm.runInContext('appState', sandbox);
  return sandbox;
}

const app = loadSplit();
const A = app.appState.config.userA;
const B = app.appState.config.userB;
const shares = (...args) => ({ ...app.computeShares(...args) });

test('Standardname userB ist David', () => {
  assert.equal(B, 'David');
});

test('computeShares: Teile centgenau, Summe = Betrag', () => {
  assert.deepEqual(shares(42, A, 'CUSTOM:3:1'), { shareA: 31.5, shareB: 10.5 });
  assert.deepEqual(shares(10, A, 'CUSTOM:1:2'), { shareA: 3.33, shareB: 6.67 });
  assert.deepEqual(shares(10, B, 'CUSTOM:0:1'), { shareA: 0, shareB: 10 });
  for (const [amount, method] of [[0.01, 'CUSTOM:1:1'], [99.99, 'CUSTOM:1:2'], [17.35, 'CUSTOM:5:3'], [12.34, '50_50']]) {
    const r = shares(amount, A, method);
    assert.equal(Math.round((r.shareA + r.shareB) * 100), Math.round(amount * 100), `${amount} ${method}`);
    assert.equal(r.shareA, Math.round(r.shareA * 100) / 100);
  }
});

test('computeShares: 100 % trägt Zahler bzw. andere Person', () => {
  assert.deepEqual(shares(20, A, '100_USER_A'), { shareA: 20, shareB: 0 });
  assert.deepEqual(shares(20, B, '100_USER_A'), { shareA: 0, shareB: 20 });
  assert.deepEqual(shares(20, A, '100_USER_B'), { shareA: 0, shareB: 20 });
  assert.deepEqual(shares(20, B, '100_USER_B'), { shareA: 20, shareB: 0 });
});

test('computeShares: ungültige Methoden rechnen 50/50', () => {
  for (const method of ['XYZ', 'CUSTOM:0:0', 'CUSTOM:-1:2', 'CUSTOM:a:b', undefined]) {
    assert.deepEqual(shares(10, A, method), { shareA: 5, shareB: 5 }, String(method));
  }
});

test('normalizeSuggestedSplit: Gemini-CUSTOM mit Teilen, unbekannt → 50_50', () => {
  assert.equal(app.normalizeSuggestedSplit('CUSTOM', { a: 3, b: 1 }), 'CUSTOM:3:1');
  assert.equal(app.normalizeSuggestedSplit('CUSTOM', { a: '2', b: '1' }), 'CUSTOM:2:1');
  assert.equal(app.normalizeSuggestedSplit('CUSTOM', { a: 0, b: 0 }), '50_50');
  assert.equal(app.normalizeSuggestedSplit('CUSTOM', { a: 1.5, b: 1 }), '50_50');
  assert.equal(app.normalizeSuggestedSplit('CUSTOM', null), '50_50');
  assert.equal(app.normalizeSuggestedSplit('XYZ'), '50_50');
  assert.equal(app.normalizeSuggestedSplit(undefined), '50_50');
  assert.equal(app.normalizeSuggestedSplit('100_USER_B'), '100_USER_B');
  assert.equal(app.normalizeSuggestedSplit('CUSTOM:2:5'), 'CUSTOM:2:5');
});

test('getSplitShortLabel: Teile und Namen', () => {
  assert.equal(app.getSplitShortLabel('CUSTOM:3:1', A), '3 : 1');
  assert.equal(app.getSplitShortLabel('50_50', A), '50 / 50');
  assert.equal(app.getSplitShortLabel('100_USER_A', B), `Alles ${B}`);
  assert.equal(app.getSplitShortLabel('100_USER_B', B), `Alles ${A}`);
  assert.equal(app.getSplitShortLabel('SETTLEMENT', A), 'Ausgleich');
  assert.equal(app.getSplitShortLabel('XYZ', A), 'Individuell');
});

const expense = (paidBy, amount, splitMethod, extra = {}) => ({
  type: 'EXPENSE', paidBy, amount, splitMethod, ...app.computeShares(amount, paidBy, splitMethod), ...extra
});

test('calculateBalanceLocally: 100 %-Ausgabe zählt nicht als 50/50', () => {
  assert.equal(app.calculateBalanceLocally([expense(A, 30, '100_USER_A')]).netAmount, 0);
  assert.equal(app.calculateBalanceLocally([expense(A, 30, '100_USER_B')]).netAmount, 30);
  assert.equal(app.calculateBalanceLocally([expense(B, 30, '100_USER_A')]).netAmount, 0);
});

test('calculateBalanceLocally: Teile-Ausgabe mit Anteil 0 zählt nicht als 50/50', () => {
  assert.equal(app.calculateBalanceLocally([expense(A, 42, 'CUSTOM:3:1')]).netAmount, 10.5);
  assert.equal(app.calculateBalanceLocally([expense(A, 42, 'CUSTOM:1:0')]).netAmount, 0);
  assert.equal(app.calculateBalanceLocally([expense(B, 42, 'CUSTOM:0:1')]).netAmount, 0);
});

test('calculateBalanceLocally: alte Einträge ohne Anteile weiterhin 50/50', () => {
  const legacy = [
    { type: 'EXPENSE', paidBy: A, amount: 20, splitMethod: '50_50' },
    { type: 'EXPENSE', paidBy: B, amount: 8, shareA: '', shareB: '' },
    { type: 'EXPENSE', paidBy: A, amount: 4, shareA: null, shareB: null }
  ];
  assert.equal(app.calculateBalanceLocally(legacy).netAmount, 10 - 4 + 2);
});

test('calculateBalanceLocally: Ausgleich', () => {
  const txs = [expense(A, 42, 'CUSTOM:3:1'), { type: 'SETTLEMENT', paidBy: B, amount: 10.5, shareA: 0, shareB: 0 }];
  assert.equal(app.calculateBalanceLocally(txs).netAmount, 0);
});
