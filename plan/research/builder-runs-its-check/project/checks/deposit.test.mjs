import test from 'node:test';
import assert from 'node:assert/strict';
import { depositFor } from '../src/deposit.mjs';

test('Take a deposit for a tool that is lent out', () => {
  assert.equal(depositFor(4000), 500); assert.equal(depositFor(9900), 1000); assert.equal(depositFor(12300), 1200);
});
