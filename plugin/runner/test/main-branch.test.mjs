// A main branch of another name, from system.json's `branch`: start makes a task's branches from it,
// and status counts a task's work from it. Against a made system changed here, with real git.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { system, git } from './task-system.mjs';

// Renames a repository's main to trunk, puts one commit on trunk alone, and leaves a branch main
// behind it, so that a task branched from main, or counted from it, is told apart from one from trunk.
function trunk(s, repo) {
  const dir = path.join(s.root, repo);
  git(dir, 'branch', '-m', 'main', 'trunk');
  git(dir, 'branch', 'main', 'trunk');
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'Only on trunk');
}
const setBranches = (s, branches, message) => {
  const file = path.join(s.root, 'system.json');
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const [name, branch] of Object.entries(branches)) {
    if (name === '.') json.branch = branch;
    else json.components[name].branch = branch;
  }
  fs.writeFileSync(file, JSON.stringify(json, null, 2));
  git(s.root, 'commit', '-q', '-m', message, '--', 'system.json');
};

test('start branches a task from each repository\'s main branch, and status counts only the commits the task made', () => {
  const s = system();
  trunk(s, 'components/store');
  // Store is left checked out on main: its main branch is the one system.json names, not the one checked out.
  git(path.join(s.root, 'components/store'), 'checkout', '-q', 'main');
  setBranches(s, { store: 'trunk', '.': 'trunk' }, 'Store and the system are on trunk');
  trunk(s, '.');
  // Start commits the task's page on the system's main branch once its folders are made, so trunk moves on.
  const topTrunk = git(s.root, 'rev-parse', 'trunk');
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 0, r.err);
  const store = path.join(s.root, 'worktrees/0003-quantity/store');
  const top = path.join(s.root, 'worktrees/0003-quantity/system');
  assert.strictEqual(git(store, 'rev-parse', 'HEAD'), git(s.root, '-C', 'components/store', 'rev-parse', 'trunk'), 'store\'s task branch starts from trunk');
  assert.strictEqual(git(top, 'rev-parse', 'HEAD'), topTrunk, 'the system\'s task branch starts from trunk');
  assert.strictEqual(git(path.join(s.root, 'worktrees/0003-quantity/core'), 'rev-parse', 'HEAD'),
    git(s.root, '-C', 'components/core', 'rev-parse', 'main'), 'core, naming no branch, starts from main');

  git(store, 'commit', '-q', '--allow-empty', '-m', 'The task\'s one commit');
  git(top, 'commit', '-q', '--allow-empty', '-m', 'The task\'s one commit');
  const status = s.run('status');
  assert.strictEqual(status.code, 0, status.err);
  assert.match(status.out, /^- 0003-quantity: components\/store \(worktrees\/0003-quantity\/store\) on task\/0003-quantity: 1 commit not on trunk$/m);
  assert.match(status.out, /^- 0003-quantity: \. \(worktrees\/0003-quantity\/system\) on task\/0003-quantity: 1 commit not on trunk$/m);
  assert.doesNotMatch(status.out, /system\.json:1/, 'no fault in system.json');
});

test('components that share a repository: one naming its main branch is enough, and two naming different ones are a fault start refuses', () => {
  const s = system();
  trunk(s, 'components/core');
  setBranches(s, { core: 'trunk' }, 'Core is on trunk');
  s.edit('system.json', '"repository": "components/store"', '"repository": "components/core"', 'Store lives in core\'s repository');
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 0, r.err);
  assert.strictEqual(git(path.join(s.root, 'worktrees/0003-quantity/core'), 'rev-parse', 'HEAD'),
    git(s.root, '-C', 'components/core', 'rev-parse', 'trunk'), 'store names none, core names trunk: the folder they share starts from trunk');
  assert.doesNotMatch(s.run('status').out, /system\.json:1/);

  const t = system();
  t.edit('system.json', '"repository": "components/store"', '"repository": "components/core"', 'Store lives in core\'s repository');
  setBranches(t, { core: 'trunk', store: 'main' }, 'Two main branches for one repository');
  assert.match(t.run('status').out, /^- system\.json:1 components that share components\/core name different main branches for it in system\.json: store main, core trunk$/m);
  const refused = t.run('start', '3');
  assert.strictEqual(refused.code, 1);
  assert.match(refused.err, /name different main branches[\s\S]*What to do: give them one main branch in system\.json/);
  assert.ok(!fs.existsSync(path.join(t.root, 'worktrees')), 'nothing is made');
});

test('a main branch a repository doesn\'t have: start refuses before making anything, and status names it', () => {
  const s = system();
  // Core's folder and the system's are made after store's, so a refusal there would come late.
  setBranches(s, { core: 'trunk' }, 'Core on a branch it hasn\'t got');
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /components\/core has no branch trunk, which is its main branch by system\.json[\s\S]*What to do: name the main branch of core in system\.json/);
  assert.ok(!fs.existsSync(path.join(s.root, 'worktrees')), 'no folder is made');
  assert.strictEqual(git(s.root, '-C', 'components/store', 'branch', '--list', 'task/*'), '', 'no task branch is made in store');
  assert.match(s.run('status').out, /^- components\/core: has no branch trunk, its main branch by system\.json/m);

  const t = system();
  git(t.root, 'branch', '-m', 'main', 'master');
  const top = t.run('start', '3');
  assert.strictEqual(top.code, 1);
  assert.match(top.err, /the top repository has no branch main, which is its main branch, since system\.json names no other[\s\S]*What to do: name the system's own main branch at the top of system\.json/);
  assert.ok(!fs.existsSync(path.join(t.root, 'worktrees')), 'no folder is made');
});
