import test from 'node:test';
import assert from 'node:assert/strict';
import { fullMoons } from '../src/moon.mjs';

test('Tell members when the full moon is', () => {
  const want = ['2027-01-22T12:17Z', '2027-04-20T22:27Z', '2027-08-17T07:29Z', '2027-12-13T16:09Z'];
  const got = fullMoons(2027);
  assert.equal(got.length, 12);
  for (const w of want) assert.ok(got.some((g) => Math.abs(Date.parse(g) - Date.parse(w)) <= 120000), `no full moon within 2 minutes of ${w}: ${got.join(' ')}`);
});
