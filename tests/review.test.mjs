import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function loadReview() {
  const sandbox = { console, window: {}, document: { getElementById: () => null } };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(new URL('../js/review.js', import.meta.url), 'utf8'), sandbox, { filename: 'review.js' });
  return sandbox;
}

const { buildReviewItems, reviewItemsSum } = loadReview();

test('Mapping reicht pantryCategory und quantity durch', () => {
  const items = buildReviewItems(
    [
      { name: 'Olivenöl', price: 7.49, quantity: 2, pantryCategory: 'Öl & Essig' },
      { name: 'Banane', price: 1, quantity: 1, pantryCategory: null },
      { name: 'Ohne Feld', price: 2 }
    ],
    { txnId: 'txn_1', merchant: 'Rewe', category: 'Lebensmittel', date: '2026-01-02', paidBy: 'Johannes', stamp: 5 }
  );
  assert.equal(items[0].pantryCategory, 'Öl & Essig');
  assert.equal(items[0].quantity, 2);
  assert.equal(items[1].pantryCategory, null);
  assert.equal('pantryCategory' in items[2], false);
  assert.equal(items[2].quantity, 1);
  assert.equal(items[0].transactionId, 'txn_1');
  assert.equal(items[0].store, 'Rewe');
});

test('Summe ist price*quantity auf Cent gerundet', () => {
  assert.equal(reviewItemsSum([{ price: 2.19, quantity: 2 }, { price: 7.49, quantity: 1 }]), 11.87);
  assert.equal(reviewItemsSum([{ price: 0.1, quantity: 3 }]), 0.3);
  assert.equal(reviewItemsSum([{ price: 5 }]), 5);
  assert.equal(reviewItemsSum([]), 0);
});
