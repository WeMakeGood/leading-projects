// A branch folder git was cut short in making, with git's own folder for it half written, so that
// git's worktree commands fail in the whole repository: start finds it in the repository itself and
// makes it again. Against a throwaway system with real git, and a stand-in for Claude Code.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { system, git } from './task-system.mjs';

test('a branch folder cut short with git\'s own folder for it half written, so that git\'s worktree commands fail: start makes it again', () => {
  const s = system();
  const store = path.join(s.root, 'components/store');
  const folder = path.join(s.root, 'worktrees/0003-quantity/store');
  // What a kill can leave: the lock saying initializing, an empty commondir, and part of the checkout.
  git(store, 'worktree', 'add', '-q', '-b', 'task/0003-quantity', folder, 'main');
  const admin = fs.readFileSync(path.join(folder, '.git'), 'utf8').match(/^gitdir: (.*)$/m)[1].trim();
  fs.writeFileSync(path.join(admin, 'locked'), 'initializing\n');
  fs.writeFileSync(path.join(admin, 'commondir'), '');
  for (const f of fs.readdirSync(folder)) if (f !== '.git') fs.rmSync(path.join(folder, f), { recursive: true });
  assert.throws(() => git(store, 'worktree', 'list'), /commondir/, 'git\'s worktree commands fail in store');
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 0, r.err);
  assert.match(r.out, /git was cut short in making worktrees\/0003-quantity\/store[^\n]*made again/);
  assert.strictEqual(git(folder, 'status', '--porcelain'), '');
  assert.ok(fs.existsSync(path.join(folder, 'index.js')), 'the checkout is whole');
  git(store, 'worktree', 'list');
  assert.strictEqual(s.opened().length, 1);
});

test('a branch folder locked by someone, whatever the reason says, is no folder cut short: start keeps it, and what is in it', () => {
  const s = system();
  assert.strictEqual(s.run('start', '3').code, 0);
  const folder = path.join(s.root, 'worktrees/0003-quantity/store');
  fs.writeFileSync(path.join(folder, 'notes.txt'), 'kept\n');
  git(path.join(s.root, 'components/store'), 'worktree', 'lock', '--reason', 'keep: initializing a database here', folder);
  s.run('stop', '3');
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 0, r.err);
  assert.doesNotMatch(r.out, /cut short/);
  assert.strictEqual(fs.readFileSync(path.join(folder, 'notes.txt'), 'utf8'), 'kept\n');
});
