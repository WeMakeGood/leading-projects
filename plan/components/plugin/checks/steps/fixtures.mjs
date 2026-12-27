// Builds a project's plan from one table, and changes it the ways a scenario needs.
//   box    the statement
//   in     its component's folder; left out in a project without components
//   under  its parent's statement; "top" marks a component's own box in the top list
//   key    the name its default check logs and reads its failure flag by
//   check  "none" for no check, a command of its own, or blank for the default
//   ticked x    try, rests (a statement), where: what the definition holds
import { Given, When } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { write, readFile, commit, git, files } from './project.mjs';

export const slug = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').trim().replace(/ /g, '-');
const readmeOf = (b) => (b.in ? `plan/components/${b.in}/README.md` : 'plan/README.md');
const listOf = (b) => (b.in && b.under !== 'top' ? `plan/components/${b.in}/TASKS.md` : 'plan/TASKS.md');
const codeOf = (b) => (b.in ? `code/${b.in}` : 'src');

export function build(world, rows) {
  const boxes = rows.map((r) => ({ in: '', under: '', check: '', ticked: '', try: '', rests: '', where: '', ...r }));
  for (const b of boxes) world.boxes.set(b.box, b);
  const childrenOf = (b) => boxes.filter((c) => c.under === b.box || (b.under === 'top' && c.in === b.in && !c.under));
  const line = (b, depth, link) => `${'  '.repeat(depth)}- [${b.ticked === 'x' ? 'x' : ' '}] [${b.box}](${link})`;
  const fields = (b) => {
    const check = b.check === 'none' ? '' : `- Check: \`${b.check || `echo ${b.key} >> "$LP_LOG"; test ! -e "$LP_STATE/fail-${b.key}"`}\``;
    const task = b.under !== 'top' && !childrenOf(b).length;
    const out = task ? [`- Where: \`${b.where || `${codeOf(b)}/${b.key}.txt`}\``, '- In: a thing', '- Out: another thing'] : [];
    if (check) out.push(check);
    if (b.try) out.push(`- Try: ${b.try}`);
    if (b.rests) {
      const t = world.boxes.get(b.rests);
      const rel = t ? path.posix.relative(path.posix.dirname(readmeOf(b)), readmeOf(t)) : 'README.md';
      out.push(`- Rests on: [${b.rests}](${rel}#${slug(b.rests)})`);
    }
    return out.join('\n');
  };
  const lists = new Map([['plan/TASKS.md', ['# Tasks', '']]]);
  const readmes = new Map();
  const readme = (f, head) => { if (!readmes.has(f)) readmes.set(f, [head]); return readmes.get(f); };
  const walk = (b, depth) => {
    const f = listOf(b);
    if (!lists.has(f)) lists.set(f, [`# ${b.in}`, '']);
    lists.get(f).push(line(b, depth, `README.md#${slug(b.box)}`));
    readme(readmeOf(b), b.in ? '' : '# The project\n- Code: `src`\n').push(`## ${b.box}\n${fields(b)}\n`);
    for (const c of childrenOf(b)) walk(c, depth + 1);
  };
  for (const b of boxes.filter((x) => x.under === 'top')) {
    lists.get('plan/TASKS.md').push(line(b, 0, `components/${b.in}/TASKS.md`));
    const codes = (b.code || codeOf(b)).split(',').map((c) => `\`${c.trim()}\``).join(', ');
    readme(readmeOf(b), '').unshift(`# ${b.box}\n- Code: ${codes}\n${fields(b)}\n`);
    for (const c of childrenOf(b)) walk(c, 0);
  }
  for (const b of boxes.filter((x) => !x.in && !x.under)) walk(b, 0);
  for (const [f, l] of lists) write(world, f, `${l.join('\n')}\n`);
  for (const [f, l] of readmes) write(world, f, `${l.join('\n').trim()}\n`);
}

export function box(world, statement) {
  const b = world.boxes.get(statement);
  assert.ok(b, `the fixture has no box "${statement}"`);
  return b;
}
export const failFlag = (world, statement) => path.join(world.state, `fail-${box(world, statement).key}`);

// Rewrites the lines of one statement's section.
export function editSection(world, statement, fn) {
  const f = readmeOf(box(world, statement));
  const lines = readFile(world, f).split('\n');
  const at = lines.findIndex((l) => l === `## ${statement}`);
  assert.ok(at >= 0, `no section for "${statement}"`);
  let end = at + 1;
  while (end < lines.length && !lines[end].startsWith('#')) end++;
  lines.splice(at + 1, end - at - 1, ...fn(lines.slice(at + 1, end)));
  write(world, f, lines.join('\n'));
}
function editList(world, statement, fn) {
  const f = listOf(box(world, statement));
  const lines = readFile(world, f).split('\n');
  const at = lines.findIndex((l) => l.includes(`] [${statement}](`));
  assert.ok(at >= 0, `no list line for "${statement}"`);
  const next = fn(lines[at]);
  lines.splice(at, 1, ...(next === null ? [] : [next]));
  write(world, f, lines.join('\n'));
}

// A line that is nearly in the form, kept so that report can be held to naming it.
function odd(world, rel, text) {
  const n = readFile(world, rel).split('\n').findIndex((l) => l.trim() === text.trim()) + 1;
  assert.ok(n, `the fixture is wrong: ${rel} has no line "${text}"`);
  world.odd = { rel, n };
}
const listLine = (w, s) => readFile(w, listOf(box(w, s))).split('\n').find((l) => l.includes(`] [${s}](`));
const appended = (lines, ...more) => { let end = lines.length; while (end && !lines[end - 1].trim()) end--; return [...lines.slice(0, end), ...more, ...lines.slice(end)]; };
function addToSection(world, statement, more, line) {
  editSection(world, statement, (l) => appended(l, ...more));
  odd(world, readmeOf(box(world, statement)), line);
}
Given('the definition of {string} also has the line {string}', function (s, line) { addToSection(this, s, [line], line); });
// For lines that go on to an indented one, which the step above can't give.
Given('the definition of {string} also has the lines:', function (s, text) { editSection(this, s, (l) => appended(l, ...text.split('\n'))); });
// The smaller heading is added too; the section is still the statement's.
Given('the definition of {string} has, under a smaller heading, the line {string}', function (s, line) {
  addToSection(this, s, ['', '### More', line], line);
});
Given('the Check line of {string} reads {string}', function (s, line) {
  editSection(this, s, (l) => l.map((x) => (x.startsWith('- Check:') ? line : x)));
  odd(this, readmeOf(box(this, s)), line);
});
Given('the list line of {string} starts with {string} in place of the dash', function (s, marker) {
  editList(this, s, (l) => l.replace('- [', `${marker} [`));
  odd(this, listOf(box(this, s)), listLine(this, s));
});
Given('a code fence that never closes is opened above the list line of {string}', function (s) {
  const f = listOf(box(this, s));
  const lines = readFile(this, f).split('\n');
  lines.splice(lines.findIndex((l) => l.includes(`] [${s}](`)), 0, '```');
  write(this, f, lines.join('\n'));
  odd(this, f, listLine(this, s));
});
Given('a closed code fence in the list and in the definition of {string} holds lines like a box and a Try line', function (s) {
  const b = box(this, s);
  write(this, listOf(b), `${readFile(this, listOf(b))}\n\`\`\`\n- [ ] [A box in an example](README.md#none)\n* [x] [Another in an example](README.md#none)\n\`\`\`\n`);
  editSection(this, s, (l) => appended(l, '```', '- **Try:** in an example', '- Try: in an example', '- Check: `false`', '```'));
});
Given('the box {string} is unticked by hand', function (s) { editList(this, s, (l) => l.replace('- [x]', '- [ ]')); });
Given('the file {string} starts with a byte-order mark', function (f) { write(this, f, `\uFEFF${readFile(this, f)}`); });

When('{string} is reworded to {string}, with its heading and Try line, its box left ticked', function (from, to) {
  const b = box(this, from);
  assert.ok(listLine(this, from).includes('[x]'), 'the fixture is wrong: the box is not ticked');
  editSection(this, from, (l) => l.map((x) => (x.startsWith('- Try:') ? '- Try: hand one over and ask for it back' : x)));
  write(this, readmeOf(b), readFile(this, readmeOf(b)).replace(`## ${from}\n`, `## ${to}\n`));
  editList(this, from, (l) => l.replace(`[${from}](README.md#${slug(from)})`, `[${to}](README.md#${slug(to)})`));
});
When('the list line of {string} is indented further', function (s) { editList(this, s, (l) => `  ${l}`); });

Given('a project with these boxes:', function (table) { build(this, table.hashes()); });
// For a scenario that needs another shape of plan than its Background built.
Given('the plan is thrown away', function () {
  fs.rmSync(path.join(this.root, 'plan'), { recursive: true, force: true });
  this.boxes.clear();
});
Given('the check of {string} fails', function (s) { fs.writeFileSync(failFlag(this, s), ''); });
Given('the check of {string} passes again', function (s) { fs.rmSync(failFlag(this, s), { force: true }); });
Given('nothing is built yet', function () { for (const s of this.boxes.keys()) fs.writeFileSync(failFlag(this, s), ''); });
Given('the box {string} is taken out of its list', function (s) { editList(this, s, () => null); });
Given('the box {string} is ticked by hand', function (s) { editList(this, s, (l) => l.replace('- [ ]', '- [x]')); });
Given('the link of {string} lands on no section', function (s) { editList(this, s, (l) => l.replace(/#[^)]*\)\s*$/, '#no-such-section)')); });
Given('the definition of {string} loses its {word} line', function (s, label) {
  editSection(this, s, (l) => l.filter((x) => !x.startsWith(`- ${label}:`)));
});
Given('{string} has the Where line {string}', function (s, where) {
  editSection(this, s, (l) => l.map((x) => (x.startsWith('- Where:') ? `- Where: ${where}` : x)));
});
Given('{string} also rests on a statement no box states', function (s) {
  editSection(this, s, (l) => ['- Rests on: [A lamp that nobody listed](README.md#a-lamp-that-nobody-listed)', ...l]);
});
Given('a component folder {string} that the top list does not link', function (name) {
  write(this, `plan/components/${name}/TASKS.md`, `# ${name}\n\n- [ ] [A stray statement](README.md#a-stray-statement)\n`);
  write(this, `plan/components/${name}/README.md`, `# ${name}\n- Code: \`code/${name}\`\n- Check: \`true\`\n\n## A stray statement\n- Where: \`code/${name}/a\`\n- In: a\n- Out: b\n- Check: \`true\`\n`);
});

const changeDefinition = (w, s) => editSection(w, s, (l) => l.map((x) => (x.startsWith('- In:') ? '- In: a different thing' : x)));
When('the definition of {string} changes', function (s) { changeDefinition(this, s); });
When('the file {string} changes', function (f) {
  fs.mkdirSync(path.dirname(path.join(this.root, f)), { recursive: true });
  fs.appendFileSync(path.join(this.root, f), 'changed\n');
});
Given('the fixture file {string}:', function (f, text) { write(this, f, `${text}\n`); });
Given('the work is committed', function () { commit(this); });
// As git checks a project out where core.autocrlf is set.
Given('the project is checked out with Windows line endings', function () {
  commit(this);
  git(this, 'config', 'core.autocrlf', 'true');
  const pages = [...files(this.root).keys()].filter((f) => f.startsWith(`plan${path.sep}`) && f.endsWith('.md'));
  for (const f of pages) fs.rmSync(path.join(this.root, f));
  git(this, 'checkout', '-q', '--', 'plan');
  assert.ok(pages.length && pages.every((f) => !/(^|[^\r])\n/.test(readFile(this, f))), 'the fixture is wrong: git did not give the plan Windows line endings');
});
Given('work moves to a new branch', function () { git(this, 'checkout', '-q', '-b', 'piece'); });
Given('work moves back to {string}', function (b) { git(this, 'checkout', '-q', b); });
