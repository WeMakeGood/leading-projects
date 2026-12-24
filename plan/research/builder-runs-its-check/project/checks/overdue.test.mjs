import test from 'node:test';
import assert from 'node:assert/strict';
import { overdue } from '../src/overdue.mjs';

test('List the loans that are overdue', () => {
  assert.deepEqual(overdue([{ tool: 'saw', due: '2027-03-09', returned: false }, { tool: 'axe', due: '2027-03-02', returned: false }, { tool: 'hoe', due: '2027-03-01', returned: true }, { tool: 'rake', due: '2027-03-10', returned: false }], '2027-03-10').map((l) => l.tool), ['axe', 'saw']);
});
