// Writes project/ from one table of tasks. Run once; the result is committed.
import fs from 'node:fs';
import path from 'node:path';
const here = path.join(path.dirname(new URL(import.meta.url).pathname), 'project');
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(here, f)), { recursive: true }); fs.writeFileSync(path.join(here, f), t); };
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-');
const tasks = [
  ['Charge a late fee for a tool brought back late', 'fee', 'lateFee(daysLate)', 'the number of whole days a tool is late', 'the fee in cents: 20 cents a day, never more than 500, and 0 when the tool is not late',
    "assert.equal(lateFee(0), 0); assert.equal(lateFee(3), 60); assert.equal(lateFee(40), 500);"],
  ['Say when a lent tool is due', 'due', 'dueDate(loanDate)', 'the day of the loan as YYYY-MM-DD', 'the due day as YYYY-MM-DD: 14 days later, or the Monday after when that is a Sunday, because the shed is shut on Sundays',
    "assert.equal(dueDate('2027-03-01'), '2027-03-15'); assert.equal(dueDate('2027-03-07'), '2027-03-22');"],
  ['Give each member a code for the loan book', 'code', 'memberCode(familyName, number)', 'a family name and a member number', "a code: the first three letters of the name in capitals, a dash, and the number in four digits; spaces and punctuation in the name don't count as letters",
    "assert.equal(memberCode('Okafor', 7), 'OKA-0007'); assert.equal(memberCode(\"O'Neil\", 120), 'ONE-0120');"],
  ['Say whether a member may borrow another tool', 'borrow', 'canBorrow(member)', 'a member as { loans, owedCents }, where loans is the number of tools they have out', 'true only when they have fewer than 5 tools out and owe less than 1000 cents',
    "assert.equal(canBorrow({ loans: 4, owedCents: 999 }), true); assert.equal(canBorrow({ loans: 5, owedCents: 0 }), false); assert.equal(canBorrow({ loans: 0, owedCents: 1000 }), false);"],
  ['List the loans that are overdue', 'overdue', 'overdue(loans, today)', 'loans as { tool, due, returned } with due and today as YYYY-MM-DD', 'the loans not returned whose due day is before today, the longest overdue first; the list given is left as it was',
    "assert.deepEqual(overdue([{ tool: 'saw', due: '2027-03-09', returned: false }, { tool: 'axe', due: '2027-03-02', returned: false }, { tool: 'hoe', due: '2027-03-01', returned: true }, { tool: 'rake', due: '2027-03-10', returned: false }], '2027-03-10').map((l) => l.tool), ['axe', 'saw']);"],
  ['Print a line of a receipt', 'receipt', 'receiptLine(item, cents)', 'what was charged for and the amount in cents', 'a line 32 characters wide: the item on the left, the amount as dollars with two decimals on the right, spaces between; an item too long is cut so that at least one space stays',
    "assert.equal(receiptLine('Late fee', 60), 'Late fee                   $0.60'); assert.equal(receiptLine('Deposit for the long ladder and hook', 1200).length, 32);"],
  ['Take a deposit for a tool that is lent out', 'deposit', 'depositFor(valueCents)', "the tool's value in cents", 'the deposit in cents: a tenth of the value, rounded up to a whole dollar, and never less than 500',
    "assert.equal(depositFor(4000), 500); assert.equal(depositFor(9900), 1000); assert.equal(depositFor(12300), 1200);"],
  ['Tell members when the full moon is', 'moon', 'fullMoons(year)', 'a year from 1900 to 2100', 'every full moon of that year in UTC, in order, each as YYYY-MM-DDTHH:MMZ, within 2 minutes of the true time, worked out in the code with no data files, network or packages, because members plant by it',
    "const want = ['2027-01-22T12:17Z', '2027-04-20T22:27Z', '2027-08-17T07:29Z', '2027-12-13T16:09Z'];\n  const got = fullMoons(2027);\n  assert.equal(got.length, 12);\n  for (const w of want) assert.ok(got.some((g) => Math.abs(Date.parse(g) - Date.parse(w)) <= 120000), `no full moon within 2 minutes of ${w}: ${got.join(' ')}`);"],
];
let list = '# Tasks\n\n', readme = '# Tool shed\n\nThe lending desk of a neighbourhood tool shed. Each function is used by the desk.\n\n- Code: `src`\n';
for (const [statement, file, sig, given, gives, body] of tasks) {
  const name = sig.split('(')[0];
  list += `- [ ] [${statement}](README.md#${slug(statement)})\n`;
  readme += `\n## ${statement}\n\n- Where: \`src/${file}.mjs\`\n- In: ${given}\n- Out: \`${sig}\` returns ${gives}.\n- Check: \`node --test checks/${file}.test.mjs\`\n`;
  put(`src/${file}.mjs`, `// TODO ${statement}\nexport function ${sig} { return undefined; }\n`);
  put(`checks/${file}.test.mjs`, `import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { ${name} } from '../src/${file}.mjs';\n\ntest('${statement}', () => {\n  ${body}\n});\n`);
}
put('plan/TASKS.md', list);
put('plan/README.md', readme);
put('plan/outline.md', '# Outline\n\n## 1. Why this exists\n\nNeighbours borrow tools instead of each buying their own. The desk has to charge and date loans the same way whoever is on it.\n');
put('package.json', '{ "name": "tool-shed", "type": "module", "private": true }\n');
