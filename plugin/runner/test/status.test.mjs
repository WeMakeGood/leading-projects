// status, on a throwaway system changed into each state it has to show, with real git
// and a stand-in for Claude Code's list of sessions.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { makeSystem, standIn, git, run, setField } from './helpers.mjs';

const write = (root, file, text) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};
const task = (id, name, status, { components = ['core'], delivers = [], result } = {}) => `---
id: ${id}
type: task
status: ${status}
components: [${components.join(', ')}]
delivers: [${delivers.join(', ')}]
contracts: []
rests-on: []
${result ? `result: ${result}\n` : ''}---
# ${name}
`;
const component = (name, capabilities) => `---
status: approved
capabilities: [${capabilities.join(', ')}]
not-built: []
unanswered: []
takes: []
sends: []
existing-code: none
---
# ${name}
`;
// Adds a component with a page, an entry in system.json and a repository of its own.
function addComponent(root, name, capabilities) {
  write(root, `docs/components/${name}.md`, component(name, capabilities));
  const system = JSON.parse(fs.readFileSync(path.join(root, 'system.json'), 'utf8'));
  system.components[name] = { repository: `components/${name}`, folder: null, test: 'node --test' };
  fs.writeFileSync(path.join(root, 'system.json'), JSON.stringify(system, null, 2));
  const repo = path.join(root, 'components', name);
  write(root, `components/${name}/index.js`, '');
  git(repo, 'init', '-q', '-b', 'main');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'Begin');
}
// A task's branch folder in one repository, as start makes it.
function branchFolder(root, taskName, repo) {
  const folder = path.join(root, 'worktrees', taskName, repo);
  git(path.join(root, 'components', repo), 'worktree', 'add', '-q', '-b', `task/${taskName}`, folder);
  return folder;
}

// The throwaway system, with a task in each state, a session running and one stopped,
// uncommitted and unmerged work, an open decision (the research question it already has),
// a component with no tasks, and a page with a fault.
function everyState() {
  const root = makeSystem();
  setField(path.join(root, 'tasks/0002-greeting.md'), 'status', 'running');
  setField(path.join(root, 'tasks/0003-quantity.md'), 'status', 'running');
  write(root, 'tasks/0006-farewell.md', task(6, 'Core says goodbye', 'merged', { result: 'Core says goodbye; other languages aren\'t covered.' }));
  write(root, 'tasks/0007-colors.md', task(7, 'Plans have colors', 'dropped'));
  addComponent(root, 'billing', ['invoice']);
  setField(path.join(root, 'docs/components/store.md'), 'existing-code', 'maybe');

  // Task 3: a commit not on store's main, and a file not committed in core.
  const store = branchFolder(root, '0003-quantity', 'store');
  fs.writeFileSync(path.join(store, 'index.js'), '// quantity\n');
  git(store, 'commit', '-q', '-am', 'Count');
  const core = branchFolder(root, '0003-quantity', 'core');
  fs.writeFileSync(path.join(core, 'quantity.js'), '// not yet\n');

  const claude = standIn([
    { pid: 11, id: 'aaa', name: '0003-quantity', kind: 'background', startedAt: 3, state: 'working', status: 'busy' },
    { id: 'bbb', name: '0002-greeting', kind: 'background', startedAt: 2, state: 'done' },
    // Approved, not running, whatever a session says: a task's state is on its own page.
    { pid: 12, id: 'ccc', name: '0004-price-research', kind: 'background', startedAt: 4, state: 'working' },
    // The number alone is no task's name.
    { pid: 13, id: 'ddd', name: '0005 Price', kind: 'background', startedAt: 5, state: 'working' },
  ]);
  return { root, claude };
}

const section = (text, heading) => {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => l.startsWith(heading));
  assert.ok(at >= 0, `no "${heading}" in:\n${text}`);
  const end = lines.findIndex((l, i) => i > at && (l === '' || l.startsWith('#')));
  return lines.slice(at + 1, end < 0 ? undefined : end).join('\n');
};

test('it shows a task in each state, sessions running and stopped, work not merged, an open decision, a component with no tasks and a fault', () => {
  const { root, claude } = everyState();
  const result = run(root, ['status'], { RUNNER_CLAUDE: claude.file });
  assert.strictEqual(result.status, 0, result.stderr);
  const out = result.stdout;
  assert.ok(out.trimEnd().split('\n').length <= 60, out);
  assert.match(out, /stand-in for Claude Code/);

  // Each state from its task's own page.
  assert.strictEqual(section(out, 'Tasks by state'), [
    '- proposed: 5', '- approved: 4', '- running: 2, 3', '- merged: 6', '- done: 1', '- dropped: 7'].join('\n'));

  const needs = section(out, 'Needs you');
  assert.match(needs, /Decide question 1-how-a-price-is-found/);
  assert.match(needs, /Approve or drop task 5\./);
  assert.match(needs, /Task 2\. "Core greets the customer": its session 0002-greeting \(bbb\) has stopped working, and there is nothing to merge, so read what it said/);
  assert.doesNotMatch(needs, /Task 3\./);

  assert.match(section(out, 'Can\'t be read'), /^- docs\/components\/store\.md:8 existing-code is "maybe"/m);

  const sessions = section(out, 'Sessions');
  assert.match(sessions, /^- 0003-quantity: running, working, busy$/m);
  assert.match(sessions, /^- 0002-greeting: stopped, done$/m);
  assert.match(sessions, /^- 0005 Price \(no task has this name\): running, working$/m);

  const work = section(out, 'Work not merged');
  assert.match(work, /^- 0003-quantity: components\/store \(worktrees\/0003-quantity\/store\) on task\/0003-quantity: 1 commit not on main$/m);
  assert.match(work, /^- 0003-quantity: components\/core \(worktrees\/0003-quantity\/core\) on task\/0003-quantity: 1 file uncommitted$/m);

  assert.match(section(out, 'Gaps'), /^- billing has no tasks$/m);
  assert.doesNotMatch(section(out, 'Gaps'), /has no test in system\.json/, 'each component here has a test');

  // The overview holds the same, with no path that is only true on this computer.
  const overview = fs.readFileSync(path.join(root, 'tasks/OVERVIEW.md'), 'utf8');
  assert.ok(!overview.includes(root), 'the overview holds a path only true on this computer');
  assert.ok(!overview.includes(path.dirname(claude.file)), 'the overview holds the stand-in\'s path');
  assert.match(overview, /stand-in for Claude Code/);
  for (const [n, state] of [[1, 'done'], [2, 'running'], [3, 'running'], [4, 'approved'], [5, 'proposed'], [6, 'merged'], [7, 'dropped']]) {
    assert.match(overview, new RegExp(`^\\| \\[${n}\\. [^\\n]*\\]\\([^)]*\\) \\| ${state}`, 'm'), `task ${n} isn't shown ${state}`);
  }
  assert.match(overview, /\| price \(not built yet\) \| 5 proposed \| question 1-how-a-price-is-found \|/);
  assert.match(overview, /docs\/components\/store\.md:8/);
  assert.match(overview, /^- billing has no tasks$/m);

  // Run again, it reads none of what it wrote.
  const again = run(root, ['status'], { RUNNER_CLAUDE: claude.file });
  assert.strictEqual(again.stdout.replace(/^Status at .*$/m, ''), out.replace(/^Status at .*$/m, ''));
});

test('a component with no test in system.json, null, empty or not given, is a gap in the answer and the overview', () => {
  const root = makeSystem();
  const system = JSON.parse(fs.readFileSync(path.join(root, 'system.json'), 'utf8'));
  system.components.store.test = null;
  system.components.core.test = '';
  fs.writeFileSync(path.join(root, 'system.json'), JSON.stringify(system, null, 2));
  addComponent(root, 'billing', ['invoice']);
  const withBilling = JSON.parse(fs.readFileSync(path.join(root, 'system.json'), 'utf8'));
  delete withBilling.components.billing.test;
  fs.writeFileSync(path.join(root, 'system.json'), JSON.stringify(withBilling, null, 2));
  const result = run(root, ['status'], { RUNNER_CLAUDE: standIn([]).file });
  assert.strictEqual(result.status, 0, result.stderr);
  const overview = fs.readFileSync(path.join(root, 'tasks/OVERVIEW.md'), 'utf8');
  for (const [where, text] of [['the answer', section(result.stdout, 'Gaps')], ['the overview', overview.slice(overview.indexOf('\n## Gaps\n'))]]) {
    for (const name of ['store', 'core', 'billing']) assert.match(text, new RegExp(`^- ${name} has no test in system\\.json$`, 'm'), `${where} says:\n${text}`);
  }
});

test('the detail of a task or a component, and a refusal that names what there is', () => {
  const { root, claude } = everyState();
  const env = { RUNNER_CLAUDE: claude.file };
  const t = run(root, ['status', 'quantity'], env);
  assert.strictEqual(t.status, 0, t.stderr);
  assert.match(t.stdout, /^State: running, task$/m);
  assert.match(t.stdout, /^- 0003-quantity \[aaa\]: running, working, busy$/m);
  assert.match(t.stdout, /^ {4}uncommitted: quantity\.js$/m);
  assert.strictEqual(run(root, ['status', '3'], env).stdout, t.stdout);

  const c = run(root, ['status', 'store'], env);
  assert.match(c.stdout, /^- quantity: 3\. "Orders say how many" \(running\)$/m);
  assert.match(c.stdout, /^- docs\/components\/store\.md:8 existing-code is "maybe"/m);
  assert.match(run(root, ['status', 'billing'], env).stdout, /Tasks:\n- none/);

  const none = run(root, ['status', 'nothing'], env);
  assert.strictEqual(none.status, 1);
  assert.match(none.stderr, /no component or task "nothing".*Components: billing, core, store.*Tasks: 1, 2, 3, 4, 5, 6, 7/s);
  assert.ok(!fs.existsSync(path.join(root, 'tasks/OVERVIEW.md')), 'the detail wrote the overview');
});

test('what it can\'t read is named, and the rest still shown', () => {
  const { root } = everyState();
  fs.rmSync(path.join(root, 'components/billing'), { recursive: true });
  const out = run(root, ['status'], { RUNNER_CLAUDE: standIn([], { fail: true }).file }).stdout;
  const cant = section(out, 'Can\'t be read');
  assert.match(cant, /Claude Code's list of sessions couldn't be read .*not logged in/);
  assert.match(cant, /^- components\/billing: isn't there/m);
  assert.match(section(out, 'Tasks by state'), /- running: 2, 3/);
  assert.match(section(out, 'Work not merged'), /1 commit not on main/);
});

test('with 10 components and 50 tasks it answers within 2 seconds and 60 lines', () => {
  const root = makeSystem();
  const names = Array.from({ length: 8 }, (_, i) => `part${i + 1}`);
  for (const n of names) addComponent(root, n, ['one', 'two', 'three']);
  const all = ['store', 'core', ...names];
  const sessions = [];
  for (let id = 6; id <= 50; id++) {
    const status = ['proposed', 'approved', 'running', 'merged', 'done'][id % 5];
    const a = all[id % 10];
    const b = all[(id + 3) % 10];
    const name = `${String(id).padStart(4, '0')}-work-${id}`;
    write(root, `tasks/${name}.md`, task(id, `Work ${id}`, status, { components: [a, b], result: ['merged', 'done'].includes(status) ? 'Done.' : undefined }));
    if (status === 'running') {
      // Each running task has a folder in two repositories, one with uncommitted work, and a session.
      branchFolder(root, name, a);
      fs.writeFileSync(path.join(branchFolder(root, name, b), 'new.js'), '');
      sessions.push({ pid: id, id: `s${id}`, name, kind: 'background', startedAt: id, state: id % 2 ? 'working' : 'done' });
    }
  }
  const claude = standIn(sessions);
  run(root, ['status'], { RUNNER_CLAUDE: claude.file }); // Once to warm the disk's cache, as a person's second look would be.
  const began = process.hrtime.bigint();
  const result = run(root, ['status'], { RUNNER_CLAUDE: claude.file });
  const ms = Number(process.hrtime.bigint() - began) / 1e6;
  assert.strictEqual(result.status, 0, result.stderr);
  const lines = result.stdout.trimEnd().split('\n');
  assert.ok(ms < 2000, `took ${ms} ms`);
  assert.ok(lines.length <= 60, `${lines.length} lines`);
  // What needs the person comes first, after the line that says when and from what.
  assert.match(lines.slice(1).find((l) => l && !/stand-in/.test(l)), /^Needs you/);
  console.log(`status took ${Math.round(ms)} ms, ${lines.length} lines`);
  assert.match(lines.at(-1), /tasks\/OVERVIEW\.md/);
  assert.strictEqual(fs.readFileSync(path.join(root, 'tasks/OVERVIEW.md'), 'utf8').match(/^\| \[\d+\./gm).length, 50);
});

test('pages, git and Claude Code it can\'t read are named, without stopping it or saying where this computer keeps them', () => {
  const { root } = everyState();
  // A field every object has by inheritance, and a page that can't be opened.
  fs.writeFileSync(path.join(root, 'tasks/0002-greeting.md'),
    fs.readFileSync(path.join(root, 'tasks/0002-greeting.md'), 'utf8').replace('contracts: []', 'contracts: []\nconstructor: x'));
  fs.mkdirSync(path.join(root, 'tasks/0009-folder.md'));
  // store with no main: its task branch is still work, not merged as far as anyone knows.
  git(path.join(root, 'components/store'), 'branch', '-m', 'main', 'trunk');
  // Claude Code answers late, and with a session that isn't one.
  const dir = path.dirname(standIn([]).file);
  const claude = path.join(dir, 'slow');
  fs.writeFileSync(claude, '#!/bin/sh\nsleep 3\necho "[null]"\n', { mode: 0o755 });

  const began = Date.now();
  const result = run(root, ['status'], { RUNNER_CLAUDE: claude });
  assert.strictEqual(result.status, 0, result.stderr);
  assert.ok(Date.now() - began < 2000, `took ${Date.now() - began} ms waiting for Claude Code`);
  const cant = section(result.stdout, 'Can\'t be read');
  assert.match(cant, /^- tasks\/0002-greeting\.md:\d+ constructor isn't a field/m);
  assert.match(cant, /^- tasks\/0009-folder\.md:1 can't be opened/m);
  assert.match(cant, /^- components\/store: has no branch main/m);
  assert.match(cant, /didn't answer within 1\.5 seconds/);
  assert.match(section(result.stdout, 'Work not merged'), /^- 0003-quantity: components\/store .*how far it is from main isn't known/m);

  // Claude Code failing with nothing on stderr, as git does with a folder it can't follow, names where.
  fs.writeFileSync(claude, '#!/bin/sh\nexit 3\n');
  fs.writeFileSync(path.join(root, 'worktrees/0003-quantity/core/.git'), `gitdir: ${root}/nowhere\n`);
  run(root, ['status'], { RUNNER_CLAUDE: claude });
  const overview = fs.readFileSync(path.join(root, 'tasks/OVERVIEW.md'), 'utf8');
  assert.match(overview, /stopped with code 3/);
  assert.match(overview, /worktrees\/0003-quantity\/core: git can't read it/);
  assert.ok(!overview.includes(root) && !overview.includes(fs.realpathSync(root)), 'the overview holds a path only true on this computer');
});

test('system.json that isn\'t an object, and a session name of many lines, keep to the form and the 60 lines', () => {
  const { root } = everyState();
  fs.writeFileSync(path.join(root, 'system.json'), '"x"');
  const result = run(root, ['status'], { RUNNER_CLAUDE: standIn([{ pid: 1, name: 'a\n'.repeat(80), state: 'working' }]).file });
  assert.strictEqual(result.status, 0, result.stderr);
  assert.match(section(result.stdout, 'Can\'t be read'), /^- system\.json:1 isn't a JSON object/m);
  assert.ok(result.stdout.trimEnd().split('\n').length <= 60);
});

test('the overview it writes is ignored by git in the made system, not a page to commit', () => {
  const root = makeSystem();
  run(root, ['status'], { RUNNER_CLAUDE: standIn([]).file });
  assert.ok(fs.existsSync(path.join(root, 'tasks/OVERVIEW.md')));
  assert.strictEqual(git(root, 'status', '--porcelain'), '');
});

test('a running task whose session stopped working: what it left and what to do, its newest session alone with a count of the rest, and titles in quotation marks', () => {
  const root = makeSystem();
  setField(path.join(root, 'tasks/0002-greeting.md'), 'status', 'running');
  setField(path.join(root, 'tasks/0003-quantity.md'), 'status', 'running');
  write(root, 'tasks/0006-farewell.md', task(6, 'Core says goodbye', 'running'));
  // Task 2: two commits, nothing uncommitted. Task 3: a commit and a file uncommitted. Task 6: nothing.
  const greeting = branchFolder(root, '0002-greeting', 'core');
  git(greeting, 'commit', '-q', '--allow-empty', '-m', 'One');
  git(greeting, 'commit', '-q', '--allow-empty', '-m', 'Two');
  const store = branchFolder(root, '0003-quantity', 'store');
  git(store, 'commit', '-q', '--allow-empty', '-m', 'Count');
  fs.writeFileSync(path.join(store, 'left.js'), '');
  branchFolder(root, '0006-farewell', 'core');
  // A proposed iteration has no time limit yet, and that isn't a fault.
  write(root, 'tasks/iterations/2-later.md', '---\nstatus: proposed\ntasks: [5]\n---\n# Later\n');
  const claude = standIn([
    { id: 'g1', name: '0002-greeting', kind: 'background', startedAt: 1, state: 'stopped' },
    { id: 'g2', name: '0002-greeting', kind: 'background', startedAt: 2, state: 'failed' },
    { pid: 21, id: 'g3', name: '0002-greeting', kind: 'background', startedAt: 3, state: 'done', status: 'idle' },
    { id: 'q1', name: '0003-quantity', kind: 'background', startedAt: 4, state: 'done' },
    { id: 'f1', name: '0006-farewell', kind: 'background', startedAt: 5, state: 'done' },
    { pid: 31, id: 'x1', name: 'a window', kind: 'interactive', startedAt: 6, state: 'working' },
    { pid: 32, id: 'x2', name: 'a window', kind: 'interactive', startedAt: 7, state: 'working' },
  ]);
  const result = run(root, ['status'], { RUNNER_CLAUDE: claude.file });
  assert.strictEqual(result.status, 0, result.stderr);
  const out = result.stdout;

  const needs = section(out, 'Needs you');
  assert.match(needs, /^- Task 2\. "Core greets the customer": its session 0002-greeting \(g3\) has stopped working, and 2 commits wait to be merged$/m);
  assert.match(needs, /^- Task 3\. "Orders say how many": its session 0003-quantity \(q1\) has stopped working, and 1 commit waits to be merged, and it left 1 file uncommitted, which merge would refuse$/m);
  assert.match(needs, /^- Task 6\. "Core says goodbye": its session 0006-farewell \(f1\) has stopped working, and there is nothing to merge, so read what it said$/m);
  assert.match(needs, /^- Approve or drop iteration "Later": proposed$/m);
  assert.match(section(out, 'Tasks by state'), /^- running, with its session stopped working and work waiting to be merged: 2, 3$/m);

  const sessions = section(out, 'Sessions');
  assert.match(sessions, /^- 0002-greeting: running, done, idle, and 2 earlier sessions$/m);
  assert.strictEqual(sessions.split('\n').filter((l) => l.includes('0002-greeting')).length, 1, 'only the newest of a task\'s sessions is shown');
  assert.strictEqual(sessions.split('\n').filter((l) => l.includes('a window')).length, 2, 'sessions of no task are each shown');

  const overview = fs.readFileSync(path.join(root, 'tasks/OVERVIEW.md'), 'utf8');
  assert.match(overview, /^\| \[2\. "Core greets the customer"\]\(0002-greeting\.md\) \| running, its session stopped working, waits to be merged \| core \| 0002-greeting: running, done, idle, and 2 earlier sessions \|/m);
  assert.match(overview, /^\| \[6\. "Core says goodbye"\]\(0006-farewell\.md\) \| running \|/m);
  assert.match(overview, /^- \["Later"\]\(iterations\/2-later\.md\): proposed, ends when it is approved, tasks 5$/m);
  assert.doesNotMatch(overview, /2-later\.md:\d/, 'a proposed iteration without ends is no fault');

  // An open iteration still needs its end.
  setField(path.join(root, 'tasks/iterations/2-later.md'), 'status', 'open');
  assert.match(section(run(root, ['status'], { RUNNER_CLAUDE: claude.file }).stdout, 'Can\'t be read'), /^- tasks\/iterations\/2-later\.md:\d+ has no ends$/m);

  const detail = run(root, ['status', '3'], { RUNNER_CLAUDE: claude.file }).stdout;
  assert.match(detail, /^Task 3\. "Orders say how many" \(tasks\/0003-quantity\.md\)$/m);
  assert.match(detail, /^Its session has stopped working, and 1 commit waits to be merged, and it left 1 file uncommitted, which merge would refuse\.$/m);
});
