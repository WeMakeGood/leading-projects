// What the runner's tests share. It holds no tests, so importing it runs none.
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const runner = path.join(here, '..', 'runner.mjs');

// A new throwaway system, made by make-system with the options given, such as '--new-format',
// in a folder of its own. Gives its top folder.
export function makeSystem(...options) {
  const root = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'runner-')), 'system');
  const made = spawnSync(process.execPath, [path.join(here, 'make-system'), root, ...options], { encoding: 'utf8' });
  assert.strictEqual(made.status, 0, made.stderr);
  return fs.realpathSync(root);
}

// A stand-in for Claude Code that answers `agents --json` with the sessions given, and records what it was asked.
export function standIn(sessions, { fail = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-'));
  const file = path.join(dir, 'claude');
  fs.writeFileSync(path.join(dir, 'sessions.json'), JSON.stringify(sessions));
  fs.writeFileSync(file, `#!/bin/sh\necho "$@" >> "${dir}/asked"\n` +
    (fail ? 'echo "not logged in" >&2; exit 1\n' : `cat "${dir}/sessions.json"\n`), { mode: 0o755 });
  return { file, asked: () => fs.readFileSync(path.join(dir, 'asked'), 'utf8') };
}

// Real git, cut off from the computer's own config and any repository the test runs inside.
const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
Object.assign(gitEnv, { GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.com' });
export const git = (cwd, ...args) => execFileSync('git', args, { cwd, env: gitEnv, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

// Runs a runner command in `cwd`, the way a person or the lead would.
export function run(cwd, args, env = {}) {
  const e = { ...process.env, ...env };
  delete e.NODE_TEST_CONTEXT;
  if (!env.RUNNER_CLAUDE) delete e.RUNNER_CLAUDE;
  return spawnSync(process.execPath, [runner, ...args], { cwd, env: e, encoding: 'utf8' });
}

// Changes one field of a page's front matter.
export function setField(file, key, value) {
  const text = fs.readFileSync(file, 'utf8');
  const changed = text.replace(new RegExp(`^${key}: .*$`, 'm'), `${key}: ${value}`);
  assert.notStrictEqual(changed, text, `${file} has no ${key} to change`);
  fs.writeFileSync(file, changed);
}
