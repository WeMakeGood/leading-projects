// merge: every repository a task changed is merged and tested before any is committed.
// Against a throwaway system with real git.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { system, git } from './task-system.mjs';

const SAID = ['--does', 'It works now.', '--unchecked', 'nothing else'];
const REPOS = { project: '.', store: 'components/store', core: 'components/core' };

// Task 3 started, with the files given committed in its folders: { store: { file: text }, core: …, system: … }.
function started(work) {
  const s = system();
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 0, r.err);
  for (const [repo, files] of Object.entries(work)) {
    const dir = path.join(s.root, 'worktrees/0003-quantity', repo);
    for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); }
    git(dir, 'add', '-A');
    git(dir, 'commit', '-qm', 'Work');
  }
  s.mains = () => Object.fromEntries(Object.entries(REPOS).map(([k, d]) => [k, git(path.join(s.root, d), 'rev-parse', 'main')]));
  s.clean = () => Object.values(REPOS).every((d) => git(path.join(s.root, d), 'status', '--porcelain') === '' && !fs.existsSync(path.join(s.root, d, '.git/MERGE_HEAD')));
  s.before = s.mains();
  return s;
}

// Nothing moved, no merge is left unfinished, and the task's work is still there.
function assertNothingMerged(s, r) {
  assert.strictEqual(r.code, 1, r.out);
  assert.match(r.err, /STOPPED: task 0003-quantity was not merged\. Nothing has changed\./);
  assert.deepStrictEqual(s.mains(), s.before);
  assert.ok(s.clean(), 'no merge is left unfinished');
  assert.match(s.page('tasks/0003-quantity.md'), /^status: running$/m);
  assert.ok(fs.existsSync(path.join(s.root, 'worktrees/0003-quantity/store')));
}

test('a task across two components is merged in both, tested, closed and cleared up', () => {
  const s = started({ store: { 'a.txt': 'a' }, core: { 'b.txt': 'b' } });
  const r = s.run('merge', '3', ...SAID);
  assert.strictEqual(r.code, 0, r.err);
  const after = s.mains();
  for (const k of Object.keys(REPOS)) assert.notStrictEqual(after[k], s.before[k], k);
  assert.ok(s.clean());
  assert.match(r.out, /store's tests[\s\S]*core's tests[\s\S]*the system test/);
  assert.doesNotMatch(r.out, /Worth a look|No tests were run|Nothing tested/);
  assert.match(git(path.join(s.root, 'components/core'), 'log', '-1', '--format=%B'), /^0003-quantity: Orders say how many\n\nIt works now\.\n\nTested: store's tests, core's tests, the system test\.\nNot checked: nothing else\./);
  assert.match(s.page('tasks/0003-quantity.md'), /^status: done$/m);
  assert.match(s.page('tasks/0003-quantity.md'), /^result: It works now; not checked: nothing else$/m);
  assert.match(s.page('tasks/LOG.md'), /0003-quantity, done: It works now/);
  assert.ok(!fs.existsSync(path.join(s.root, 'worktrees/0003-quantity')));
  assert.strictEqual(git(path.join(s.root, 'components/store'), 'branch', '--list', 'task/*'), '');
});

test('one component\'s failing test keeps the other from being merged too, and the branch is named as the cause', () => {
  const s = started({ store: { 'a.txt': 'a' }, core: { 'index.js': 'exports.handle = () => "wrong";\n' } });
  const r = s.run('merge', '3', ...SAID);
  assertNothingMerged(s, r);
  assert.match(r.err, /core's tests failed[\s\S]*The error comes with task\/0003-quantity/);
});

test('two components that each pass and don\'t fit each other are stopped by the system test', () => {
  const s = started({ store: { 'index.js': 'exports.order = (id, plan) => ({ id, name: plan });\n',
    'order.test.js': 'require("node:test")("store", () => {});\n' } });
  const r = s.run('merge', '3', ...SAID);
  assertNothingMerged(s, r);
  assert.match(r.err, /the system test failed/);
});

test('a test that fails on the main branch already isn\'t blamed on the task', () => {
  const s = started({ store: { 'a.txt': 'a' } });
  const store = path.join(s.root, 'components/store');
  fs.writeFileSync(path.join(store, 'broken.test.js'), 'require("node:test")("broken", () => { throw new Error("already"); });\n');
  git(store, 'add', '-A');
  git(store, 'commit', '-qm', 'Break main');
  s.before = s.mains();
  const r = s.run('merge', '3', ...SAID);
  assertNothingMerged(s, r);
  assert.match(r.err, /The error is on the main branches already/);
});

test('a conflict cancels every merge, and names the file', () => {
  const s = started({ store: { 'a.txt': 'a' }, core: { 'index.js': 'exports.handle = (o) => `${o.id} on ${o.plan}`; // task\n' } });
  const core = path.join(s.root, 'components/core');
  fs.writeFileSync(path.join(core, 'index.js'), 'exports.handle = (o) => `${o.id} on ${o.plan}`; // main\n');
  git(core, 'commit', '-qam', 'Change the same line');
  s.before = s.mains();
  const r = s.run('merge', '3', ...SAID);
  assertNothingMerged(s, r);
  assert.match(r.err, /components\/core: index\.js/);
});

test('work not committed stops it before anything is merged, in the task\'s folder and in a component\'s own', () => {
  for (const where of ['worktrees/0003-quantity/store/new.txt', 'components/store/index.js']) {
    const s = started({ store: { 'a.txt': 'a' } });
    fs.appendFileSync(path.join(s.root, where), '\n');
    const r = s.run('merge', '3', ...SAID);
    assert.strictEqual(r.code, 1);
    assert.match(r.err, /isn't committed[\s\S]*(new\.txt|index\.js)/);
    assert.deepStrictEqual(s.mains(), s.before);
  }
});

test('a changed test and a changed contract are said, and don\'t stop it', () => {
  const s = started({ store: { 'order.test.js': 'require("node:test")("store", () => {});\n' }, system: { 'contracts/order/1.0.0/order.schema.json': '{}\n' } });
  const r = s.run('merge', '3', ...SAID);
  assert.strictEqual(r.code, 0, r.err);
  assert.match(r.out, /Worth a look:\n- Tests changed or removed[^\n]*components\/store\/order\.test\.js[^\n]*\n- What components agree on was changed: contracts\/order\/1\.0\.0\/order\.schema\.json/);
});

test('the lead\'s unsaved pages are left alone', () => {
  const s = started({ store: { 'a.txt': 'a' }, system: { 'system-tests/note.txt': 'n' } });
  fs.appendFileSync(path.join(s.root, 'docs/architecture.md'), '\nMine, not saved.\n');
  const r = s.run('merge', '3', ...SAID);
  assert.strictEqual(r.code, 0, r.err);
  assert.strictEqual(git(s.root, 'status', '--porcelain'), 'M docs/architecture.md');
  const failed = started({ store: { 'index.js': 'exports.order = () => ({});\n' }, system: { 'system-tests/note.txt': 'n' } });
  fs.appendFileSync(path.join(failed.root, 'docs/architecture.md'), '\nMine, not saved.\n');
  assert.strictEqual(failed.run('merge', '3', ...SAID).code, 1);
  assert.match(failed.page('docs/architecture.md'), /Mine, not saved/, 'cancelling keeps them too');
});

test('a merge left unfinished is found, with the two ways out', () => {
  const s = started({ store: { 'a.txt': 'a' } });
  git(path.join(s.root, 'components/store'), 'merge', '--no-ff', '--no-commit', 'task/0003-quantity');
  const r = s.run('merge', '3', ...SAID);
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /components\/store has a merge that was started and not finished[\s\S]*git commit[\s\S]*git merge --abort/);
});

// system.json changed and committed: { store: null, … } for components' tests, systemTest for the system test's.
function tests(s, given) {
  const file = path.join(s.root, 'system.json');
  const system = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const [k, v] of Object.entries(given)) { if (k === 'systemTest') system.systemTest = v; else system.components[k].test = v; }
  fs.writeFileSync(file, JSON.stringify(system, null, 2));
  git(s.root, 'commit', '-qm', 'Change the tests', '--', 'system.json');
}
const lastCommit = (s, repo) => git(path.join(s.root, repo), 'log', '-1', '--format=%B');
const worthALook = (out) => (out.match(/\nWorth a look:\n((?:- .*\n?)*)/) || [, ''])[1].trimEnd();

test('a component with no test is said first under Worth a look and in the record; the other\'s tests still run', () => {
  const s = started({ store: { 'order.test.js': 'require("node:test")("store", () => {});\n' }, core: { 'b.txt': 'b' } });
  tests(s, { store: null });
  const r = s.run('merge', '3', ...SAID);
  assert.strictEqual(r.code, 0, r.err);
  assert.strictEqual(worthALook(r.out), ['- Nothing tested store: system.json names no test for it.',
    '- Tests changed or removed that were there before: components/store/order.test.js.'].join('\n'), `merge said:\n${r.out}`);
  assert.match(lastCommit(s, 'components/store'), /^Tested: core's tests, the system test; no test in system\.json for store\.$/m);
  assert.match(s.page('tasks/0003-quantity.md'), /^result: It works now; not checked: nothing else$/m, 'something was tested');
});

test('where no test ran at all, that is said before each component with none, and the log and result end with it', () => {
  const s = started({ store: { 'a.txt': 'a' }, core: { 'b.txt': 'b' } });
  tests(s, { store: null, core: '', systemTest: null });
  const r = s.run('merge', '3', ...SAID);
  assert.strictEqual(r.code, 0, r.err);
  assert.strictEqual(worthALook(r.out), ['- No tests were run.', '- Nothing tested store: system.json names no test for it.',
    '- Nothing tested core: system.json names no test for it.'].join('\n'), `merge said:\n${r.out}`);
  for (const repo of ['components/store', 'components/core', '.']) {
    assert.match(lastCommit(s, repo), /^Tested: nothing; no test in system\.json for store, core\.$/m, repo);
  }
  assert.match(s.page('tasks/0003-quantity.md'), /^result: It works now; not checked: nothing else; no tests were run$/m);
  assert.match(s.page('tasks/0003-quantity.md'), /^status: merged$/m);
  assert.match(s.page('tasks/LOG.md'), /0003-quantity, merged: It works now; not checked: nothing else; no tests were run\n$/);
});

test('where every component the task changed has a test, nothing new is said', () => {
  const s = started({ store: { 'a.txt': 'a' } });
  tests(s, { core: null });
  const r = s.run('merge', '3', ...SAID);
  assert.strictEqual(r.code, 0, r.err);
  assert.doesNotMatch(r.out, /Worth a look|No tests were run|Nothing tested/, 'core was named by the task, but not changed');
  assert.match(lastCommit(s, 'components/store'), /^Tested: store's tests, the system test\.$/m);
  assert.doesNotMatch(s.page('tasks/LOG.md'), /no tests were run/);
});

test('a task that was dropped isn\'t merged', () => {
  const s = started({ store: { 'a.txt': 'a' } });
  s.edit('tasks/0003-quantity.md', 'status: running', 'status: dropped', 'Drop it');
  const r = s.run('merge', '3', ...SAID);
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /is dropped/);
});
