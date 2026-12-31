// Add and stop, and start again after them.
// Against a throwaway system with real git, and a stand-in that records what Claude Code was asked.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { system, assertStarted, git, runner } from './task-system.mjs';

test('a branch folder taken away after start comes back on its branch, with its work', () => {
  const s = system();
  assert.strictEqual(s.run('start', '3').code, 0);
  const core = path.join(s.root, 'worktrees/0003-quantity/core');
  fs.writeFileSync(path.join(core, 'note.txt'), 'kept\n');
  git(core, 'add', '-A');
  git(core, 'commit', '-qm', 'Work in progress');
  git(path.join(s.root, 'components/core'), 'worktree', 'remove', core);
  s.run('stop', '3');
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 0, r.err);
  assert.strictEqual(fs.readFileSync(path.join(core, 'note.txt'), 'utf8'), 'kept\n');
});

test('stop stops the session and keeps its work, and start resumes the same session in the same folders', () => {
  const s = system();
  assert.strictEqual(s.run('start', '3').code, 0);
  const [session] = s.sessions();
  const stopped = s.run('stop', '3');
  assert.strictEqual(stopped.code, 0, stopped.err);
  assert.deepStrictEqual(s.calls().at(-1).args, ['stop', session.id]);
  assert.ok(fs.existsSync(path.join(s.root, 'worktrees/0003-quantity/store')));
  assert.match(s.run('stop', '3').out, /no session running/);
  const resumed = s.run('start', '3');
  assert.strictEqual(resumed.code, 0, resumed.err);
  const last = s.opened().at(-1).args;
  assert.strictEqual(last[last.indexOf('--resume') + 1], session.sessionId);
  assert.match(last.at(-1), /Carry on with the task in tasks\/0003-quantity\.md/, 'a resumed session waits for a prompt');
  assert.deepStrictEqual(s.sessions().map((x) => [x.name, x.state]), [['0003-quantity', 'stopped'], ['0003-quantity', 'working']],
    'the resumed copy, with its name, and nothing else');
  assert.match(resumed.out, /^Resumed task 0003-quantity's session, 00000002, and saw it take up its task/m);
  assert.strictEqual(s.branchOf('worktrees/0003-quantity/core'), 'task/0003-quantity');
});

test('add gives a running task one more component, names it on the page, and does it once', () => {
  const s = system();
  assert.match(s.run('add', '2', 'store').err, /not running[\s\S]*start it first/);
  assert.strictEqual(s.run('start', '2').code, 0);
  const before = s.commits();
  const r = s.run('add', '2', 'store');
  assert.strictEqual(r.code, 0, r.err);
  assert.strictEqual(s.branchOf('worktrees/0002-greeting/store'), 'task/0002-greeting');
  assert.match(s.page('tasks/0002-greeting.md'), /^components: \[core, store\]$/m);
  assert.strictEqual(s.commits(), before + 1);
  assert.match(s.run('add', '2', 'store').out, /had store already/);
  assert.strictEqual(s.commits(), before + 1);
  assert.strictEqual(s.run('add', '2', 'system').code, 0);
  assert.strictEqual(s.branchOf('worktrees/0002-greeting/system'), 'task/0002-greeting');
  assert.match(s.run('add', '2', 'billing').err, /no component billing[\s\S]*What to do:/);
  // What add wrote doesn't count as a change since approval: the task still resumes.
  s.run('stop', '2');
  const resumed = s.run('start', '2');
  assert.strictEqual(resumed.code, 0, resumed.err);
});

test('two components in one repository get one folder and one branch', () => {
  const s = system();
  s.edit('system.json', '"repository": "components/store"', '"repository": "components/core"', 'Store lives in core\'s repository');
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 0, r.err);
  assert.deepStrictEqual(fs.readdirSync(path.join(s.root, 'worktrees/0003-quantity')).sort(), ['core', 'system']);
  assert.strictEqual(git(path.join(s.root, 'components/core'), 'branch', '--list', '--format=%(refname:short)', 'task/*'), 'task/0003-quantity');
});

test('add commits only what it writes, and refuses while the page has the lead\'s unsaved changes', () => {
  const s = system();
  assert.strictEqual(s.run('start', '2').code, 0);
  s.edit('tasks/0002-greeting.md', '**Out of scope:**', 'A note not saved.\n\n**Out of scope:**');
  const r = s.run('add', '2', 'store');
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /changes that aren't saved/);
  assert.match(git(s.root, 'status', '--porcelain'), /tasks\/0002-greeting\.md/);
});

test('an empty folder left where a branch folder goes is taken, and start finishes', () => {
  const s = system();
  fs.mkdirSync(path.join(s.root, 'worktrees/0003-quantity/core'), { recursive: true });
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 0, r.err);
  assert.strictEqual(s.branchOf('worktrees/0003-quantity/core'), 'task/0003-quantity');
});

test('start and stop take several tasks, each on its own: one refused doesn\'t stop the others, and the exit says so', () => {
  const s = system();
  const r = s.run('start', '2', '5', '3');
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /STOPPED: task 0005-price was not started[^\n]*\n\ntask 0005-price is proposed/);
  assert.match(r.out, /Opened task 0002-greeting's session[\s\S]*Opened task 0003-quantity's session/);
  assert.strictEqual(s.opened().length, 2);
  const stopped = s.run('stop', '2', '3');
  assert.strictEqual(stopped.code, 0, stopped.err);
  assert.match(stopped.out, /Stopped task 0002-greeting's[\s\S]*Stopped task 0003-quantity's/);
  assert.strictEqual(s.run('start', '2', '3').code, 0);
  assert.match(s.run('add', '2', 'store', 'core').err, /one task and one component[\s\S]*What to do:/);
});

test('stop keeps what git ignores in a task\'s folder, which is in no branch', () => {
  const s = system();
  assert.strictEqual(s.run('start', '3').code, 0);
  const core = path.join(s.root, 'worktrees/0003-quantity/core');
  fs.writeFileSync(path.join(core, '.gitignore'), '.env\ndata/\n');
  git(core, 'add', '-A');
  git(core, 'commit', '-qm', 'Ignore keys and data');
  fs.writeFileSync(path.join(core, '.env'), 'KEY=1\n');
  fs.mkdirSync(path.join(core, 'data'));
  fs.writeFileSync(path.join(core, 'data/app.db'), 'rows\n');
  const r = s.run('stop', '3');
  assert.strictEqual(r.code, 0, r.err);
  assert.strictEqual(fs.readFileSync(path.join(core, '.env'), 'utf8'), 'KEY=1\n');
  assert.strictEqual(fs.readFileSync(path.join(core, 'data/app.db'), 'utf8'), 'rows\n');
});
