// What each way in ways.mjs lists after each kind of command, set beside what really changed.
// Makes a throwaway repository for each case and removes it. Usage: node compare.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync } from 'node:child_process';
import { ways } from './ways.mjs';

const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' };
const sh = (cwd, command) => execSync(command, { cwd, env, stdio: 'pipe', shell: '/bin/sh' });
const setup = `git init -q && mkdir src out && for f in clean dirty gone moved back commit keep; do echo one > src/$f.txt; done &&
  echo one > out/ignored.txt && echo out/ > .gitignore && git add -A && git commit -qm start &&
  git checkout -qb other && echo theirs > src/theirs.txt && git add -A && git commit -qm theirs && git checkout -q - &&
  echo two >> src/dirty.txt && echo mine > src/untracked.txt`;
const COVERED = ['src', 'out'];

// [label, command, what a perfect check would list]
const cases = [
  ['clean file changed', 'echo two >> src/clean.txt', ['src/clean.txt']],
  ['file with uncommitted changes, changed again', 'echo three >> src/dirty.txt', ['src/dirty.txt']],
  ['untracked file changed again', 'echo more >> src/untracked.txt', ['src/untracked.txt']],
  ['new file', 'echo new > src/new.txt', ['src/new.txt']],
  ['file deleted', 'rm src/gone.txt', ['src/gone.txt']],
  ['file moved', 'mv src/moved.txt src/moved-to.txt', ['src/moved.txt', 'src/moved-to.txt']],
  ['changed, then put back', 'cp src/back.txt ../k && echo x >> src/back.txt && cp ../k src/back.txt', []],
  ['rewritten with the same text', 'printf "one\\n" > src/back.txt', []],
  ['formatter rewrites every file unchanged', 'for f in src/*.txt; do cp $f ../k && cp ../k $f; done', []],
  ['same length, old time put back', 'touch -r src/keep.txt ../stamp && printf "two\\n" > src/keep.txt && touch -r ../stamp src/keep.txt', ['src/keep.txt']],
  ['changed and committed', 'echo two >> src/commit.txt && git commit -qm c src/commit.txt', ['src/commit.txt']],
  ['git ignores the file', 'echo two >> out/ignored.txt', ['out/ignored.txt']],
  ['git merge of another branch', 'git merge -q --no-edit other', ['src/theirs.txt']],
  ['git checkout of another branch', 'git checkout -q other', ['src/theirs.txt']],
  ['command fails after changing', 'echo two >> src/clean.txt; false', ['src/clean.txt']],
  ['goes on in the background', '(sleep 1; echo late >> src/clean.txt) >/dev/null 2>&1 &', ['src/clean.txt']],
];

const results = {};
for (const [label, command, want] of cases) {
  const top = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-ways-')));
  const repo = path.join(top, 'repo');
  fs.mkdirSync(repo);
  sh(repo, setup);
  const before = Object.fromEntries(Object.entries(ways).map(([n, w]) => [n, w.look(repo, COVERED)]));
  try { sh(repo, command); } catch { /* a failing command is one of the cases */ }
  for (const [n, w] of Object.entries(ways)) {
    const got = w.changed(before[n], w.look(repo, COVERED), repo);
    const missed = want.filter((f) => !got.includes(f)), extra = got.filter((f) => !want.includes(f));
    (results[label] ??= {})[n] = !missed.length && !extra.length ? 'ok' : [missed.length && `miss ${missed.length}`, extra.length && `extra ${extra.length}`].filter(Boolean).join(' ');
  }
  if (command.includes('sleep 1')) await new Promise((r) => setTimeout(r, 1500)); // let it end before the folder goes
  fs.rmSync(top, { recursive: true, force: true });
}

const names = Object.keys(ways);
console.log(`| Command | ${names.join(' | ')} |\n| :- |${' :- |'.repeat(names.length)}`);
for (const [label, row] of Object.entries(results)) console.log(`| ${label} | ${names.map((n) => row[n]).join(' | ')} |`);
