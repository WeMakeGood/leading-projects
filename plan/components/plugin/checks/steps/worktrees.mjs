// Git worktrees and a submodule of a scenario's project. Everything is made inside the scenario's own temporary
// folder, git runs only in repositories made here, and nothing is removed here.
// A path in these steps is from the project's folder, as the hooks' steps take it, unless it says otherwise.
import { Given, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { write, commit, git } from './project.mjs';

const at = (world, rel) => path.resolve(world.root, rel);

// The repository that holds the project, made and committed the first time it is asked for. A second commit would
// take in the worktrees made since, so there is none.
function repository(world) {
  if (!world.repository) {
    commit(world);
    world.repository = world.root;
  }
  return world.repository;
}
Given('the project is in git, with a worktree at {string}', function (rel) {
  const repo = repository(this);
  assert.ok(fs.existsSync(path.join(repo, '.git')), `the fixture is wrong: ${repo} is not a repository made here`);
  git(this, '-C', repo, 'worktree', 'add', '-q', '--detach', at(this, rel));
});

// A worktree of a branch made before the plan was, so its own folder holds none.
Given('the project is in git, with a branch that has no plan in a worktree at {string}', function (rel) {
  write(this, 'README.md', '# A project\n');
  git(this, 'init', '-q', '-b', 'main');
  git(this, 'add', '-A', '--', ':(exclude)plan');
  git(this, 'commit', '-q', '-m', 'before the plan');
  git(this, 'branch', 'early');
  git(this, 'add', '-A');
  git(this, 'commit', '-q', '-m', 'the plan');
  git(this, 'worktree', 'add', '-q', at(this, rel), 'early');
  assert.ok(!fs.existsSync(path.join(at(this, rel), 'plan')), 'the fixture is wrong: the worktree has a plan');
});

// Said before anything commits: the project moves into a folder of a new repository.
Given('the project is the folder {string} of its repository', function (name) {
  const repo = path.join(this.base, 'repository');
  fs.mkdirSync(repo);
  fs.renameSync(this.root, path.join(repo, name));
  this.root = path.join(repo, name);
  git(this, '-C', repo, 'init', '-q', '-b', 'main');
  git(this, '-C', repo, 'add', '-A');
  git(this, '-C', repo, 'commit', '-q', '-m', 'work');
  this.repository = repo;
});

// As a drive that has gone, or a folder this user may not open: nothing under it can be looked at. hooks.mjs
// opens it again afterwards, so that the scenario's folder can be removed.
Given('the folder above the worktree at {string} cannot be reached, and git still lists it', function (rel) {
  const above = path.dirname(at(this, rel));
  assert.ok(above.startsWith(`${this.base}${path.sep}`) && above !== this.root, `the fixture is wrong: ${above} is not a folder of its own in the scenario's`);
  fs.chmodSync(above, 0o000);
  (this.shut ??= []).push(above);
  assert.throws(() => fs.realpathSync.native(at(this, rel)), 'the worktree can still be reached, so this run cannot make the error (is it run as root?)');
});

// It holds no plan of its own, so the project's is the only one above a folder inside it.
Given('the project has a submodule at {string}, with no plan in it', function (rel) {
  const library = path.join(this.base, 'library');
  fs.mkdirSync(path.join(library, 'src'), { recursive: true });
  fs.writeFileSync(path.join(library, 'src', 'README.md'), '# A library\n');
  git(this, '-C', library, 'init', '-q', '-b', 'main');
  git(this, '-C', library, 'add', '-A');
  git(this, '-C', library, 'commit', '-q', '-m', 'work');
  git(this, '-C', repository(this), '-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', library, at(this, rel));
  assert.ok(fs.statSync(path.join(at(this, rel), '.git')).isFile(), 'the fixture is wrong: the submodule is not as git makes one');
});

// ---- what the script did. These folders are from the scenario's temporary folder, as "is run from the folder" takes them.

function tickedIn(world, folder, statement) {
  const lines = fs.readFileSync(path.join(world.base, folder, 'plan', 'TASKS.md'), 'utf8').split('\n');
  const line = lines.find((l) => l.includes(`] [${statement}](`));
  assert.ok(line, `the fixture is wrong: ${folder} has no box "${statement}"`);
  return line.includes('[x]');
}
Then('the box {string} is ticked in {string} and open in {string}', function (statement, one, other) {
  assert.deepEqual([tickedIn(this, one, statement), tickedIn(this, other, statement)], [true, false],
    `"${statement}" should be ticked in ${one} and open in ${other}\n--- exit ${this.run.status}, output:\n${this.run.out}`);
});
// Paths are left out of what is read, since a worktree's own path can hold the word.
Then('the output says the search stopped at a git worktree', function () {
  assert.match(this.run.out.replace(/\S*\/\S*/g, ''), /worktree/i, `it does not say that the folder is in a git worktree:\n${this.run.out}`);
});
