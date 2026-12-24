import test from 'node:test';
import assert from 'node:assert/strict';
import { dueDate } from '../src/due.mjs';

test('Say when a lent tool is due', () => {
  assert.equal(dueDate('2027-03-01'), '2027-03-15'); assert.equal(dueDate('2027-03-07'), '2027-03-22');
});
