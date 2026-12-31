// merge: every repository a task changed is merged and tested before any is committed.
// Against a throwaway system with real git.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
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

// What git ignores is in no branch, so merge never deletes it: it keeps the folder that holds it, and refuses a merge that would write over it.
const write = (dir, files) => { for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); } };
const kept = (out) => out.match(/- Kept (\S+), with its branch[^\n]*/g) || [];
// The commands merge gives to remove a kept folder, run as the lead would, in the top folder.
const removeAsTold = (s, line) => {
  const command = line.match(/remove it with `([^`]+)`/)?.[1];
  assert.ok(command, `no command in: ${line}`);
  const r = spawnSync('sh', ['-c', command], { cwd: s.root, env: s.env, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, `${command}\n${r.stderr}`);
};

test('a task\'s folder holding an ignored file and an ignored folder is kept and named, and the task\'s other folders are removed', () => {
  const s = started({ store: { 'a.txt': 'a', '.gitignore': '.env\ndata/\n' }, core: { 'b.txt': 'b' } });
  const store = path.join(s.root, 'worktrees/0003-quantity/store');
  write(store, { '.env': 'KEY=1\n', 'data/app.db': 'rows\n' });
  const r = s.run('merge', '3', ...SAID);
  assert.strictEqual(r.code, 0, r.err);
  assert.strictEqual(fs.readFileSync(path.join(store, '.env'), 'utf8'), 'KEY=1\n');
  assert.strictEqual(fs.readFileSync(path.join(store, 'data/app.db'), 'utf8'), 'rows\n');
  const lines = kept(worthALook(r.out));
  assert.strictEqual(lines.length, 1, `merge said:\n${r.out}`);
  assert.match(lines[0], /^- Kept worktrees\/0003-quantity\/store, with its branch: git ignores \.env, data\/ in it, which are in no branch\. Once what is needed is moved out, remove it with `git -C components\/store worktree remove \.\.\/\.\.\/worktrees\/0003-quantity\/store && git -C components\/store branch -d task\/0003-quantity`\.$/);
  assert.ok(!fs.existsSync(path.join(s.root, 'worktrees/0003-quantity/core')), 'core\'s folder is removed');
  assert.ok(!fs.existsSync(path.join(s.root, 'worktrees/0003-quantity/system')), 'the system\'s folder is removed');
  assert.strictEqual(git(path.join(s.root, 'components/core'), 'branch', '--list', 'task/*'), '');
  assert.match(s.page('tasks/0003-quantity.md'), /^status: done$/m, 'the merge went through');
});

test('a folder holding only what is plainly rebuilt, nested too, is removed; beside anything else, it isn\'t named', () => {
  const ignore = '.env\nnode_modules/\n__pycache__/\n.venv/\n.DS_Store\n';
  const rebuilt = { 'node_modules/x/i.js': '', 'packages/p/node_modules/y.js': '', 'src/__pycache__/m.pyc': '', '.venv/bin/python': '', 'docs/.DS_Store': '' };
  const s = started({ store: { 'a.txt': 'a', '.gitignore': ignore }, core: { 'b.txt': 'b', '.gitignore': ignore } });
  write(path.join(s.root, 'worktrees/0003-quantity/store'), rebuilt);
  write(path.join(s.root, 'worktrees/0003-quantity/core'), { ...rebuilt, '.env': 'KEY=1\n' });
  const r = s.run('merge', '3', ...SAID);
  assert.strictEqual(r.code, 0, r.err);
  assert.ok(!fs.existsSync(path.join(s.root, 'worktrees/0003-quantity/store')), `merge said:\n${r.out}`);
  const lines = kept(r.out);
  assert.strictEqual(lines.length, 1, `merge said:\n${r.out}`);
  assert.match(lines[0], /^- Kept worktrees\/0003-quantity\/core, with its branch: git ignores \.env in it, which is in no branch\./);
  assert.strictEqual(fs.readFileSync(path.join(s.root, 'worktrees/0003-quantity/core/node_modules/x/i.js'), 'utf8'), '', 'a kept folder is kept whole');
});

test('where what git ignores can\'t be read, the folder is kept', () => {
  const s = started({ store: { 'a.txt': 'a' } });
  // A folder git can't open, which may hold what it ignores: git warns, and lists the rest.
  const shut = path.join(s.root, 'worktrees/0003-quantity/store/shut');
  fs.mkdirSync(shut);
  fs.chmodSync(shut, 0o000);
  const r = s.run('merge', '3', ...SAID);
  fs.chmodSync(shut, 0o755);
  assert.strictEqual(r.code, 0, r.err);
  assert.match(worthALook(r.out), /^- Kept worktrees\/0003-quantity\/store, with its branch: git couldn't say what it ignores in it \([^\n]*\), so it may hold what is in no branch\. Once what is needed is moved out, remove it with `/m, `merge said:\n${r.out}`);
  assert.ok(fs.existsSync(path.join(s.root, 'worktrees/0003-quantity/store')));
});

test('status shows a folder kept after its task was merged, and stops once it is removed as merge said', () => {
  const s = started({ store: { 'a.txt': 'a', '.gitignore': '.env\n' } });
  write(path.join(s.root, 'worktrees/0003-quantity/store'), { '.env': 'KEY=1\n' });
  const r = s.run('merge', '3', ...SAID);
  assert.strictEqual(r.code, 0, r.err);
  const shown = s.run('status');
  assert.strictEqual(shown.code, 0, shown.err);
  const line = /- 0003-quantity: worktrees\/0003-quantity\/store is kept after the task was merged: git ignores \.env in it, which is in no branch\. Once what is needed is moved out, remove it with `[^`]+`\./;
  assert.match(shown.out, /\nKept after a merge:\n/, `status said:\n${shown.out}`);
  assert.match(shown.out, line);
  assert.match(s.page('tasks/OVERVIEW.md'), /\n## Kept after a merge\n\n/);
  assert.match(s.page('tasks/OVERVIEW.md'), line);
  assert.match(s.run('status', '3').out, /worktrees\/0003-quantity\/store[^\n]*kept after the task was merged: git ignores \.env in it/);
  removeAsTold(s, kept(r.out)[0]);
  const after = s.run('status');
  assert.doesNotMatch(after.out, /Kept after a merge|kept after the task/, `status said:\n${after.out}`);
  assert.match(s.page('tasks/OVERVIEW.md'), /\n## Kept after a merge\n\nNothing\.\n/);
  assert.strictEqual(git(path.join(s.root, 'components/store'), 'branch', '--list', 'task/*'), '');
});

// Task 3 started, with work committed in its folders, and then the files given left in the project's own folders, which git ignores by .git/info/exclude.
function inTheWay(work, own) {
  const s = started(work);
  for (const [repo, { exclude, files }] of Object.entries(own)) {
    const dir = path.join(s.root, REPOS[repo]);
    fs.appendFileSync(path.join(dir, '.git/info/exclude'), `${exclude}\n`);
    write(dir, files);
  }
  return s;
}

test('a merge that would write over an ignored file is refused before anything is merged, in a component\'s own folder and in the project\'s', () => {
  for (const [what, work, own, named] of [
    ['the same file', { store: { 'config/.env': 'from the task\n' } }, { store: { exclude: '.env', files: { 'config/.env': 'mine\n' } } }, /components\/store: config\/\.env/],
    ['a file where a folder goes', { store: { 'cache/x': 'from the task\n' } }, { store: { exclude: 'cache', files: { cache: 'mine\n' } } }, /components\/store: cache\n/],
    ['a folder where a file goes', { store: { local: 'from the task\n' } }, { store: { exclude: 'local/', files: { 'local/mine': 'mine\n' } } }, /components\/store: local\//],
    ['a file in the project\'s own repository', { store: { 'a.txt': 'a' }, system: { 'system-tests/keys.txt': 'from the task\n' } },
      { project: { exclude: 'keys.txt', files: { 'system-tests/keys.txt': 'mine\n' } } }, /the project's own repository: system-tests\/keys\.txt/],
  ]) {
    const s = inTheWay(work, own);
    const r = s.run('merge', '3', ...SAID);
    assert.match(r.err, /merging would write over what git ignores, which is in no branch/, `${what}: merge said:\n${r.out}${r.err}`);
    assert.match(r.err, named, what);
    assert.match(r.err, /What to do: move each away, and merge again\./, what);
    assertNothingMerged(s, r);
    for (const [repo, { files }] of Object.entries(own)) {
      for (const [f, t] of Object.entries(files)) assert.strictEqual(fs.readFileSync(path.join(s.root, REPOS[repo], f), 'utf8'), t, `${what}: ${f}`);
    }
  }
});

test('a new file inside an ignored folder writes over nothing, and is merged', () => {
  const s = inTheWay({ store: { 'local/new': 'from the task\n' } }, { store: { exclude: 'local/', files: { 'local/mine': 'mine\n' } } });
  const r = s.run('merge', '3', ...SAID);
  assert.strictEqual(r.code, 0, r.err);
  assert.strictEqual(fs.readFileSync(path.join(s.root, 'components/store/local/mine'), 'utf8'), 'mine\n');
});

test('where a repository\'s files take no account of case, as on macOS, a file that differs only in case is written over too, so it is refused', (t) => {
  const s = inTheWay({ store: { 'Config.env': 'from the task\n' } }, { store: { exclude: '*.env', files: { 'config.env': 'mine\n' } } });
  if (git(path.join(s.root, 'components/store'), 'config', '--bool', 'core.ignorecase').trim() !== 'true') return t.skip('this file system tells case apart');
  const r = s.run('merge', '3', ...SAID);
  assert.match(r.err, /merging would write over what git ignores[\s\S]*components\/store: config\.env\n/, `merge said:\n${r.out}${r.err}`);
  assertNothingMerged(s, r);
  assert.strictEqual(fs.readFileSync(path.join(s.root, 'components/store/config.env'), 'utf8'), 'mine\n');
});

test('a file that git\'s rename of a folder would bring onto an ignored one is refused too', () => {
  // On main, src/ is there before the task renames it to lib/; after, main adds src/new.js, which the merge moves to lib/new.js.
  const s = started({});
  const own = path.join(s.root, 'components/store');
  const task = path.join(s.root, 'worktrees/0003-quantity/store');
  write(own, { 'src/a.js': 'exports.a = 1;\n', 'src/b.js': 'exports.b = 2;\n' });
  git(own, 'add', '-A');
  git(own, 'commit', '-qm', 'Add src');
  git(task, 'merge', '-q', 'main');
  git(task, 'mv', 'src', 'lib');
  git(task, 'commit', '-qm', 'Rename src to lib');
  write(own, { 'src/new.js': 'from main\n' });
  git(own, 'add', '-A');
  git(own, 'commit', '-qm', 'Add src/new.js');
  fs.appendFileSync(path.join(own, '.git/info/exclude'), 'lib/new.js\n');
  write(own, { 'lib/new.js': 'mine\n' });
  s.before = s.mains();
  const r = s.run('merge', '3', ...SAID);
  assert.match(r.err, /merging would write over what git ignores[\s\S]*components\/store: lib\/new\.js\n/, `merge said:\n${r.out}${r.err}`);
  assertNothingMerged(s, r);
  assert.strictEqual(fs.readFileSync(path.join(own, 'lib/new.js'), 'utf8'), 'mine\n');
});

test('a file the task changed that main has since moved, and now ignores, is merged where git puts the change', () => {
  const s = started({});
  const own = path.join(s.root, 'components/store');
  const task = path.join(s.root, 'worktrees/0003-quantity/store');
  write(own, { 'config.json': '{\n  "a": 1,\n  "b": 2,\n  "c": 3\n}\n' });
  git(own, 'add', '-A');
  git(own, 'commit', '-qm', 'Add config');
  git(task, 'merge', '-q', 'main');
  write(task, { 'config.json': '{\n  "a": 1,\n  "b": 2,\n  "c": 4\n}\n' });
  git(task, 'commit', '-qam', 'Change c');
  git(own, 'mv', 'config.json', 'config.example.json');
  write(own, { '.gitignore': 'config.json\n' });
  git(own, 'add', '-A');
  git(own, 'commit', '-qm', 'Keep config local');
  write(own, { 'config.json': 'mine\n' });
  const r = s.run('merge', '3', ...SAID);
  assert.strictEqual(r.code, 0, `merge said:\n${r.out}${r.err}`);
  assert.strictEqual(fs.readFileSync(path.join(own, 'config.json'), 'utf8'), 'mine\n');
  assert.match(fs.readFileSync(path.join(own, 'config.example.json'), 'utf8'), /"c": 4/);
});

test('where git can\'t say what it ignores where the merge writes, the merge is refused', () => {
  const s = started({ store: { local: 'from the task\n' } });
  const shut = path.join(s.root, 'components/store/local');
  fs.mkdirSync(shut);
  fs.chmodSync(shut, 0o000);
  const r = s.run('merge', '3', ...SAID);
  fs.chmodSync(shut, 0o755);
  assert.match(r.err, /git couldn't say whether merging would write over what it ignores in components\/store/, `merge said:\n${r.out}${r.err}`);
  assertNothingMerged(s, r);
});
