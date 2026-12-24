import test from 'node:test';
import assert from 'node:assert/strict';
import { memberCode } from '../src/code.mjs';

test('Give each member a code for the loan book', () => {
  assert.equal(memberCode('Okafor', 7), 'OKA-0007'); assert.equal(memberCode("O'Neil", 120), 'ONE-0120');
});
