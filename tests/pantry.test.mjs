import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function loadPantry() {
  const sandbox = { console, window: {}, document: { getElementById: () => null, querySelectorAll: () => [] } };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(new URL('../js/pantry.js', import.meta.url), 'utf8'), sandbox, { filename: 'pantry.js' });
  return sandbox;
}

const { classifyPantryItem } = loadPantry();
const idOf = item => classifyPantryItem(item)?.id ?? null;

test('pantryCategory hat Vorrang vor dem Namen', () => {
  assert.equal(idOf({ name: 'Olivenöl', pantryCategory: 'Gewürze' }), 'spices');
  assert.equal(idOf({ name: 'Irgendwas', pantryCategory: 'Putzmittel' }), 'cleaning');
});

test('explizites null heißt kein Vorrat, auch bei passendem Namen', () => {
  assert.equal(idOf({ name: 'Olivenöl', pantryCategory: null }), null);
  assert.equal(idOf({ name: 'Salz', pantryCategory: null }), null);
});

test('ohne pantryCategory entscheidet der Name', () => {
  assert.equal(idOf({ name: 'Olivenöl' }), 'oil_vinegar');
  assert.equal(idOf({ name: 'Bio Sonnenblumenöl 1l' }), 'oil_vinegar');
  assert.equal(idOf({ name: 'Balsamico Essig' }), 'oil_vinegar');
  assert.equal(idOf({ name: 'Salz' }), 'spices');
  assert.equal(idOf({ name: 'Spültabs' }), 'cleaning');
  assert.equal(idOf({ name: 'Spülmittel' }), 'cleaning');
  assert.equal(idOf({ name: 'Kochtopf' }), 'utensils');
  assert.equal(idOf({ name: 'Messer' }), 'utensils');
  assert.equal(idOf({ name: 'Müllbeutel' }), 'household');
  assert.equal(idOf({ name: 'Geschirrspülmittel' }), 'cleaning');
  assert.equal(idOf({ name: 'Handspülmittel' }), 'cleaning');
  assert.equal(idOf({ name: 'Gewürze' }), 'spices');
  assert.equal(idOf({ name: 'Chilipulver' }), 'spices');
  assert.equal(idOf({ name: 'Lorbeerblätter' }), 'spices');
  assert.equal(idOf({ name: 'Küchenrollen' }), 'household');
});

test('keine Fehltreffer durch Teilwörter', () => {
  assert.equal(idOf({ name: 'Kölln Haferflocken' }), null);
  assert.equal(idOf({ name: 'Topfen' }), null);
  assert.equal(idOf({ name: 'Salzstangen' }), null);
  assert.equal(idOf({ name: 'Currywurst' }), null);
  assert.equal(idOf({ name: 'Reibekäse' }), null);
  assert.equal(idOf({ name: 'Kürbis' }), null);
});

test('Artikel ohne Name sind kein Vorrat', () => {
  assert.equal(idOf({ pantryCategory: 'Gewürze' }), null);
  assert.equal(idOf(null), null);
});
