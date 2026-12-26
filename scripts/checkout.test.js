import test from 'node:test';
import assert from 'node:assert/strict';
import { getCheckoutSuggestions } from '../src/checkout.js';

test('returns optimal classic checkouts accurately', () => {
  assert.deepEqual(getCheckoutSuggestions(170, 3)[0], ['T20', 'T20', 'BULL']);
  assert.deepEqual(getCheckoutSuggestions(40, 3)[0], ['D20']);
  assert.deepEqual(getCheckoutSuggestions(50, 3)[0], ['BULL']);
  assert.deepEqual(getCheckoutSuggestions(2, 1)[0], ['D1']);
});

test('returns empty array for bogey numbers and out-of-range scores', () => {
  for (const bogey of [169, 168, 166, 165, 163, 162, 159]) {
    assert.deepEqual(getCheckoutSuggestions(bogey, 3), []);
  }
  assert.deepEqual(getCheckoutSuggestions(171, 3), []);
  assert.deepEqual(getCheckoutSuggestions(1, 3), []);
  assert.deepEqual(getCheckoutSuggestions(40, 0), []);
});

test('completes full 2..170 sweep quickly with caching', () => {
  const start = performance.now();
  for (let score = 2; score <= 170; score++) {
    getCheckoutSuggestions(score, 3);
  }
  const elapsed = performance.now() - start;
  assert.ok(elapsed < 500, `Checkout sweep took too long: ${elapsed.toFixed(1)}ms`);
});
