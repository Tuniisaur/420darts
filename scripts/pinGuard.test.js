import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePin, isValidPin, hashPin, verifyPin } from '../src/pinGuard.js';

test('normalizePin strips non-digits and clamps to 6 chars', () => {
  assert.equal(normalizePin(' 12a34-567 '), '123456');
  assert.equal(normalizePin(null), '');
});

test('isValidPin accepts 4 to 6 digits only', () => {
  assert.equal(isValidPin('123'), false);
  assert.equal(isValidPin('1234'), true);
  assert.equal(isValidPin('123456'), true);
  assert.equal(isValidPin('12ab'), false);
});

test('hashPin is salted per room and verifyPin checks correctly', async () => {
  const h1 = await hashPin('room-1', '1234');
  const h2 = await hashPin('room-2', '1234');
  assert.notEqual(h1, h2);
  assert.equal(await verifyPin('room-1', '1234', h1), true);
  assert.equal(await verifyPin('room-1', '9999', h1), false);
  assert.equal(await verifyPin('room-1', '12', h1), false);
  assert.equal(await verifyPin('room-1', '', null), true);
});
