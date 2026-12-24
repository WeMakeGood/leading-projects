import test from 'node:test';
import assert from 'node:assert/strict';
import { lateFee } from '../src/fee.mjs';

test('Charge a late fee for a tool brought back late', () => {
  assert.equal(lateFee(0), 0); assert.equal(lateFee(3), 60); assert.equal(lateFee(40), 500);
});
