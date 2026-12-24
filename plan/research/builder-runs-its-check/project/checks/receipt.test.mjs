import test from 'node:test';
import assert from 'node:assert/strict';
import { receiptLine } from '../src/receipt.mjs';

test('Print a line of a receipt', () => {
  assert.equal(receiptLine('Late fee', 60), 'Late fee                   $0.60'); assert.equal(receiptLine('Deposit for the long ladder and hook', 1200).length, 32);
});
