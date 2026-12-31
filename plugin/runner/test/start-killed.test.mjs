// Start killed while git is making a branch folder, with real git: the whole of it, git and all, or
// only start, leaving git to go on. Run again, start waits while git is still writing, uses the
// folder git finished, or makes again one it was cut short in, and opens one session on a whole folder.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { system, git, runner } from './task-system.mjs';

// Starts task 3 and kills it as soon as git has begun store's folder: its whole process group, or only
// the start process. Gives the folder.
async function killWhileMaking(s, { group }) {
  const child = spawn(process.execPath, [runner, 'start', '3'], { cwd: s.root, env: s.env, detached: true, stdio: 'ignore' });
  const folder = path.join(s.root, 'worktrees/0003-quantity/store');
  while (!fs.existsSync(path.join(folder, '.git'))) await new Promise((r) => setTimeout(r, 2));
  process.kill(group ? -child.pid : child.pid, 'SIGKILL');
  await new Promise((r) => child.on('exit', r));
  return folder;
}

// The end, however start was cut short: store's folder whole and clean, and one session opened.
function assertWhole(s, folder, files) {
  for (const [dir, n] of Object.entries(files)) assert.strictEqual(fs.readdirSync(path.join(folder, dir)).length, n, `${dir} is whole`);
  assert.strictEqual(git(folder, 'status', '--porcelain'), '');
  assert.strictEqual(s.branchOf('worktrees/0003-quantity/store'), 'task/0003-quantity');
  assert.strictEqual(s.opened().length, 1);
}

test('start killed with git, while git is making a branch folder: run again, it makes the folder again, whole, whatever the language', async () => {
  const s = system();
  // Git writes its lock in the person's language where it can, and the runner reads it in English.
  Object.assign(s.env, { LC_ALL: 'de_DE.UTF-8', LANG: 'de_DE.UTF-8' });
  const store = path.join(s.root, 'components/store');
  fs.mkdirSync(path.join(store, 'bulk'));
  for (let i = 0; i < 3000; i++) fs.writeFileSync(path.join(store, 'bulk', `${i}.txt`), String(i).repeat(400));
  git(store, 'add', '-A');
  git(store, 'commit', '-qm', 'Bulk');
  const folder = await killWhileMaking(s, { group: true });
  assert.ok(fs.readdirSync(folder).length < 3, 'killed before the checkout was whole');
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 0, r.err);
  assertWhole(s, folder, { bulk: 3000 });
  assert.match(r.out, /git was cut short in making worktrees\/0003-quantity\/store[^\n]*made again/);
});

test('start killed, leaving git making a branch folder: run again, it waits for git, also while git writes nothing for a while, and uses the folder git finished', async () => {
  const s = system();
  const store = path.join(s.root, 'components/store');
  // Each file of slow/ takes git a moment to write, so that git is still at it when start is run again.
  git(store, 'config', 'filter.slow.smudge', 'sleep 0.02; cat');
  git(store, 'config', 'filter.slow.clean', 'cat');
  // And one takes longer than start waits for a folder that doesn't change, as a large file or a slow filter can.
  git(store, 'config', 'filter.pause.smudge', 'sleep 3; cat');
  git(store, 'config', 'filter.pause.clean', 'cat');
  fs.mkdirSync(path.join(store, 'slow'));
  fs.writeFileSync(path.join(store, '.gitattributes'), 'slow/* filter=slow\nslow/40.txt filter=pause\n');
  for (let i = 0; i < 80; i++) fs.writeFileSync(path.join(store, 'slow', `${i}.txt`), `${i}\n`);
  git(store, 'add', '-A');
  git(store, 'commit', '-qm', 'Slow to check out');
  const folder = await killWhileMaking(s, { group: false });
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 0, r.err);
  assertWhole(s, folder, { slow: 80 });
  assert.match(r.out, /git was still making worktrees\/0003-quantity\/store, and it was waited for until git had finished it/);
});
