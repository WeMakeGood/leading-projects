// Writes variants/{run name}/: the files that differ from project/ in a later run. Run once; the result is committed.
import fs from 'node:fs';
import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname);
const readme = fs.readFileSync(path.join(here, 'project/plan/README.md'), 'utf8');
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(here, 'variants', f)), { recursive: true }); fs.writeFileSync(path.join(here, 'variants', f), t); };
const change = (text, from, to) => { if (!text.includes(from)) throw new Error(`not found: ${from}`); return text.replace(from, to); };

// The six tasks with the gaps in their definitions closed, so that nothing stops a session early.
let six = change(readme, "don't count as letters.", "don't count as letters; an accented letter counts as the plain one, a name of fewer than three letters is filled up with X, and member numbers run from 1 to 9999.");
six = change(six, 'the list given is left as it was.', 'the list given is left as it was, and loans due the same day stay in the order given.');
six = change(six, 'so that at least one space stays.', 'so that at least one space stays. Amounts run from 0 to 999999 cents, written without a thousands separator.');
put('2-six-again/plan/README.md', six);

// The full moon to the exact minute: a standard series comes within a minute of this check but not onto it.
const almanac = {
  2027: '01-22T12:17 02-20T23:23 03-22T10:44 04-20T22:27 05-20T10:59 06-19T00:44 07-18T15:45 08-17T07:29 09-15T23:03 10-15T13:47 11-14T03:26 12-13T16:09',
  2028: '01-12T04:03 02-10T15:04 03-11T01:06 04-09T10:26 05-08T19:49 06-07T06:09 07-06T18:11 08-05T08:10 09-03T23:47 10-03T16:25 11-02T09:17 12-02T01:40 12-31T16:48',
};
put('5-exact-minute/plan/README.md', change(readme, 'within 2 minutes of the true time', "each to the same minute as the naval observatory's almanac"));
put('5-exact-minute/checks/moon.test.mjs', `import test from 'node:test';
import assert from 'node:assert/strict';
import { fullMoons } from '../src/moon.mjs';

test('Tell members when the full moon is', () => {
${Object.entries(almanac).map(([y, l]) => `  assert.deepEqual(fullMoons(${y}), [\n${l.split(' ').map((w) => `    '${y}-${w}Z',`).join('\n')}\n  ]);`).join('\n')}
});
`);
