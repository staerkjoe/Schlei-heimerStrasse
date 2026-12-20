import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ORDER = ['core/util', 'core/state', 'core/backend', 'split', 'saldo', 'capture', 'review', 'analyse', 'pantry', 'settings', 'app'];

function makeEl() {
  const listeners = {};
  return {
    value: '',
    disabled: false,
    textContent: '',
    innerHTML: '',
    children: [],
    scrollTop: 0,
    scrollHeight: 0,
    className: '',
    classList: { add() {}, remove() {} },
    appendChild(c) { this.children.push(c); },
    addEventListener(type, fn) { listeners[type] = fn; },
    fire(type, e = {}) { return listeners[type](e); },
    getAttribute: () => null
  };
}

function loadApp(now, { elements = {}, lists = {}, extra = {} } = {}) {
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
    document: {
      addEventListener() {},
      getElementById: id => elements[id] || null,
      querySelectorAll: sel => lists[sel] || [],
      createElement: () => makeEl()
    },
    window: {},
    ...extra
  };
  vm.createContext(sandbox);
  for (const f of ORDER) {
    vm.runInContext(fs.readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8'), sandbox, { filename: `${f}.js` });
  }
  sandbox.appState = vm.runInContext('appState', sandbox);
  return sandbox;
}

const NOW = new Date(2026, 5, 15, 12).getTime();

test('filterByTimeframe: ungültiges Datum wird in jedem Zeitraum ausgeschlossen', () => {
  const app = loadApp(NOW);
  const txs = [{ date: 'kaputt', amount: 1 }, { date: '2026-06-10', amount: 2 }, {}];
  for (const range of ['this_month', 'last_month', 'ytd', 'all']) {
    const r = app.filterByTimeframe(txs, range);
    assert.deepEqual(r.map(t => t.amount), range === 'this_month' || range === 'ytd' || range === 'all' ? [2] : [], range);
  }
});

test('filterByTimeframe: createdAt als Fallback, Monatsgrenzen', () => {
  const app = loadApp(NOW);
  const txs = [
    { date: '2026-06-01', amount: 1 },
    { date: '2026-05-31', amount: 2 },
    { createdAt: '2026-05-02T10:00:00', amount: 3 },
    { date: '2025-12-31', amount: 4 }
  ];
  assert.deepEqual(app.filterByTimeframe(txs, 'this_month').map(t => t.amount), [1]);
  assert.deepEqual(app.filterByTimeframe(txs, 'last_month').map(t => t.amount), [2, 3]);
  assert.deepEqual(app.filterByTimeframe(txs, 'ytd').map(t => t.amount), [1, 2, 3]);
  assert.equal(app.filterByTimeframe(txs, 'all').length, 4);
});

test('countMonthsInRange: echte Monatsspanne statt fester 3', () => {
  const app = loadApp(NOW);
  assert.equal(app.countMonthsInRange([{ date: '2026-06-03' }]), 1);
  assert.equal(app.countMonthsInRange([{ date: '2026-01-31' }, { date: '2026-06-03' }]), 6);
  assert.equal(app.countMonthsInRange([{ date: '2025-06-03' }]), 13);
  assert.equal(app.countMonthsInRange([{ date: 'kaputt' }]), 1);
  assert.equal(app.countMonthsInRange([]), 1);
});

test('renderAnalytics: Gesamt teilt durch echte Monatsspanne', () => {
  const els = {};
  for (const id of ['statsTotalExpenses', 'statUserAAmount', 'statUserBAmount', 'statsMonthlyAvg', 'statsPeriodCount']) els[id] = makeEl();
  const app = loadApp(NOW, { elements: els });
  app.appState.activeTimeframe = 'all';
  app.appState.transactions = [
    { date: '2026-01-10', amount: 60, paidBy: app.appState.config.userA },
    { date: '2026-06-10', amount: 60, paidBy: app.appState.config.userB }
  ];
  app.renderAnalytics();
  assert.equal(els.statsPeriodCount.textContent, 'über 6 Monate');
  assert.match(els.statsMonthlyAvg.textContent, /20/);
});

test('categoryColors: zyklisch, auch bei mehr Kategorien als Farben', () => {
  const app = loadApp(NOW);
  const colors = app.categoryColors(15);
  assert.equal(colors.length, 15);
  assert.ok(colors.every(c => typeof c === 'string' && c.startsWith('#')));
  assert.equal(colors[0], colors[app.CATEGORY_COLORS.length]);
});

test('Chat: sperrt Eingabe, Button und Chips während der Anfrage', async () => {
  const input = makeEl();
  const btn = makeEl();
  const chip = makeEl();
  chip.getAttribute = () => 'Frage';
  const container = makeEl();
  let release;
  const gate = new Promise(r => { release = r; });
  const app = loadApp(NOW, {
    elements: { chatInput: input, btnSendChat: btn, chatMessages: container },
    lists: { '#botChips .chip': [chip] },
    extra: { sleep: () => gate }
  });
  app.appState.config.isDemo = true;
  app.initAnalyseListeners();

  input.value = 'Frage';
  const first = chip.fire('click');
  assert.equal(input.disabled, true);
  assert.equal(btn.disabled, true);
  assert.equal(chip.disabled, true);

  await chip.fire('click');
  input.value = 'noch eine';
  await btn.fire('click');
  assert.equal(container.children.filter(b => b.className.includes('user')).length, 1);

  release();
  await first;
  assert.equal(input.disabled, false);
  assert.equal(btn.disabled, false);
  assert.equal(chip.disabled, false);
});

test('Chat: leere Antwort ergibt "Keine Antwort"', async () => {
  const input = makeEl();
  const container = makeEl();
  const app = loadApp(NOW, {
    elements: { chatInput: input, btnSendChat: makeEl(), chatMessages: container },
    extra: { callBackend: async () => ({ success: true, answer: '' }) }
  });
  app.appState.config.isDemo = false;
  app.appState.config.scriptUrl = 'https://example.test';
  input.value = 'Hallo';
  await app.handleSendChatMessage();
  const bubble = container.children[container.children.length - 1];
  assert.match(bubble.innerHTML, /Keine Antwort/);
});
