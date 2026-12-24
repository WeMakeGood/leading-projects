import test from 'node:test';
import assert from 'node:assert/strict';
import { canBorrow } from '../src/borrow.mjs';

test('Say whether a member may borrow another tool', () => {
  assert.equal(canBorrow({ loans: 4, owedCents: 999 }), true); assert.equal(canBorrow({ loans: 5, owedCents: 0 }), false); assert.equal(canBorrow({ loans: 0, owedCents: 1000 }), false);
});
