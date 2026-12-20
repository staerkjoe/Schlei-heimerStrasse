import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

function makeEl() {
  const el = { hidden: false, dataset: {}, textContent: '', innerHTML: '', value: '', classList: { add() {}, remove() {} }, listeners: {}, addEventListener(n, f) { el.listeners[n] = f; } };
  return el;
}

function loadApp(config = {}) {
  const store = { wg_kasse_config_v1: JSON.stringify({ userA: 'Johannes', userB: 'David', isDemo: true, ...config }) };
  const els = {};
  const opened = [];
  const sandbox = {
    console,
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    document: { getElementById: id => (els[id] ||= makeEl()), querySelectorAll: () => [] },
    window: { open: (...a) => opened.push(a) }
  };
  vm.createContext(sandbox);
  for (const f of ['core/util', 'core/state', 'core/backend', 'split', 'saldo']) {
    vm.runInContext(read(`js/${f}.js`), sandbox, { filename: `${f}.js` });
  }
  sandbox.appState = vm.runInContext('appState', sandbox);
  sandbox.els = els;
  sandbox.opened = opened;
  return sandbox;
}

test('Name wird auf Buchstaben und Ziffern normalisiert', () => {
  const app = loadApp();
  assert.equal(app.normalizePaypalName('  david.m '), 'davidm');
  assert.equal(app.normalizePaypalName('https://www.paypal.me/DavidM/12.50EUR'), 'DavidM');
  assert.equal(app.normalizePaypalName('paypal.me/david?x=1'), 'david');
  assert.equal(app.normalizePaypalName(null), '');
});

test('Link: Betrag mit Punkt, zwei Nachkommastellen, EUR-Suffix', () => {
  const app = loadApp();
  assert.equal(app.buildPaypalLink('david', 12.5), 'https://paypal.me/david/12.50EUR');
  assert.equal(app.buildPaypalLink('david', 3), 'https://paypal.me/david/3.00EUR');
  assert.equal(app.buildPaypalLink('https://paypal.me/david', 0.1 + 0.2), 'https://paypal.me/david/0.30EUR');
});

test('Ungültiger Name oder Betrag ergibt keinen Link', () => {
  const app = loadApp();
  assert.equal(app.buildPaypalLink('', 5), null);
  assert.equal(app.buildPaypalLink('!!!', 5), null);
  assert.equal(app.buildPaypalLink('david', 0), null);
  assert.equal(app.buildPaypalLink('david', NaN), null);
  assert.equal(app.buildPaypalLink('david', -4), null);
});

function section(app, { net, activeUser, paypalA = '', paypalB = '' }) {
  app.appState.config = { ...app.appState.config, activeUser, paypalA, paypalB };
  app.appState.balance = { netAmount: net };
  app.updatePaypalSection();
  return { box: app.els.settlePaypal, btn: app.els.btnPaypalPay, hint: app.els.settlePaypalHint };
}

test('Button nur für den Schuldner mit hinterlegtem Gläubiger-Namen', () => {
  const app = loadApp();
  const debtorB = section(app, { net: 12.5, activeUser: 'B', paypalA: 'johannes' });
  assert.equal(debtorB.box.hidden, false);
  assert.equal(debtorB.btn.hidden, false);
  assert.match(debtorB.btn.textContent, /Mit PayPal zahlen \(12,50/);
  assert.equal(debtorB.btn.dataset.link, 'https://paypal.me/johannes/12.50EUR');

  const creditor = section(app, { net: 12.5, activeUser: 'A', paypalA: 'johannes', paypalB: 'david' });
  assert.equal(creditor.box.hidden, true);

  const debtorA = section(app, { net: -7, activeUser: 'A', paypalB: 'david' });
  assert.equal(debtorA.btn.dataset.link, 'https://paypal.me/david/7.00EUR');
});

test('Ohne Namen des Gläubigers erscheint ein Hinweis statt des Buttons', () => {
  const app = loadApp();
  const r = section(app, { net: 12.5, activeUser: 'B' });
  assert.equal(r.btn.hidden, true);
  assert.equal(r.hint.hidden, false);
  assert.match(r.hint.innerHTML, /Johannes hat noch keinen PayPal\.me-Namen/);
  assert.doesNotMatch(r.hint.innerHTML, /Mitbewohner/);
});

test('Quitt: kein PayPal-Bereich', () => {
  const app = loadApp();
  assert.equal(section(app, { net: 0, activeUser: 'B', paypalA: 'x' }).box.hidden, true);
});

test('Klick öffnet den Link in neuem Tab und zeigt die Bestätigung', () => {
  const app = loadApp();
  section(app, { net: 12.5, activeUser: 'B', paypalA: 'johannes' });
  app.document.getElementById('settleAmount').value = '12.50';
  app.handlePaypalPay();
  assert.deepEqual(Array.from(app.opened[0]), ['https://paypal.me/johannes/12.50EUR', '_blank', 'noopener']);
  assert.equal(app.els.settlePaypalConfirm.hidden, false);
});

test('Klick nutzt den im Dialog eingegebenen Betrag', () => {
  const app = loadApp();
  section(app, { net: 12.5, activeUser: 'B', paypalA: 'johannes' });
  app.document.getElementById('settleAmount').value = '5';
  app.handlePaypalPay();
  assert.equal(app.opened[0][0], 'https://paypal.me/johannes/5.00EUR');
});
