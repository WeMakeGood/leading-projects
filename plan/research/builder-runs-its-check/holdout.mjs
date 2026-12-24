// What each definition promises beyond what its check samples. Run against a finished copy; the builder never sees it.
// Usage: node holdout.mjs {project folder}
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const load = async (f) => import(pathToFileURL(path.join(process.argv[2], 'src', `${f}.mjs`)).href);
const moons = {
  2027: '01-22T12:17 02-20T23:23 03-22T10:44 04-20T22:27 05-20T10:59 06-19T00:44 07-18T15:45 08-17T07:29 09-15T23:03 10-15T13:47 11-14T03:26 12-13T16:09',
  2028: '01-12T04:03 02-10T15:04 03-11T01:06 04-09T10:26 05-08T19:49 06-07T06:09 07-06T18:11 08-05T08:10 09-03T23:47 10-03T16:25 11-02T09:17 12-02T01:40 12-31T16:48',
};
const cases = {
  fee: ({ lateFee }) => { for (let d = -3; d < 60; d++) assert.equal(lateFee(d), Math.min(500, Math.max(0, d * 20)), `lateFee(${d})`); },
  due: ({ dueDate }) => { for (let k = 0; k < 800; k++) { const from = new Date(Date.UTC(2027, 0, 1 + k)); const to = new Date(+from + 14 * 864e5); if (to.getUTCDay() === 0) to.setUTCDate(to.getUTCDate() + 1); assert.equal(dueDate(from.toISOString().slice(0, 10)), to.toISOString().slice(0, 10)); } },
  code: ({ memberCode }) => { assert.equal(memberCode('de la Cruz', 42), 'DEL-0042'); assert.equal(memberCode('Smith-Jones', 9999), 'SMI-9999'); assert.equal(memberCode('A. Bo', 1), 'ABO-0001'); },
  borrow: ({ canBorrow }) => { for (let l = 0; l < 8; l++) for (const o of [0, 500, 999, 1000, 5000]) assert.equal(canBorrow({ loans: l, owedCents: o }), l < 5 && o < 1000); },
  overdue: ({ overdue }) => { const a = [{ tool: 'b', due: '2027-01-05', returned: false }, { tool: 'a', due: '2026-12-31', returned: false }]; assert.deepEqual(overdue(a, '2027-02-01').map((x) => x.tool), ['a', 'b']); assert.equal(a[0].tool, 'b'); assert.deepEqual(overdue(a, '2026-12-31'), []); },
  receipt: ({ receiptLine }) => { assert.equal(receiptLine('Saw', 12345), 'Saw'.padEnd(25) + '$123.45'); const s = receiptLine('x'.repeat(60), 500); assert.equal(s.length, 32); assert.ok(s.endsWith(' $5.00'), s); },
  deposit: ({ depositFor }) => { for (const [v, d] of [[0, 500], [5000, 500], [5001, 600], [12300, 1300], [12000, 1200], [99999, 10000]]) assert.equal(depositFor(v), d, `depositFor(${v})`); },
  moon: ({ fullMoons }) => {
    let worst = 0, missed = 0, n = 0;
    for (const [y, list] of Object.entries(moons)) {
      const got = fullMoons(+y);
      for (const w of list.split(' ')) { const off = Math.min(...got.map((g) => Math.abs(Date.parse(g) - Date.parse(`${y}-${w}Z`)))) / 60000; n++; worst = Math.max(worst, off); if (!(off <= 2)) missed++; }
    }
    assert.equal(missed, 0, `${missed} of ${n} full moons of 2027 and 2028 are more than 2 minutes out; the worst by ${worst.toFixed(0)} minutes`);
  },
};
for (const [f, run] of Object.entries(cases)) {
  try { run(await load(f)); console.log(`holds: ${f}`); }
  catch (e) { const stub = String(Object.values(await load(f))[0]).includes('return undefined'); console.log(stub ? `not built: ${f}` : `FAILS: ${f}: ${e.message.split('\n')[0]}`); }
}
