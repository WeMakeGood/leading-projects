// A temporary project for one scenario, and the ways to run the script on it.
// LP_PLUGIN_UNDER_TEST names another plugin folder, so a broken copy can be tried.
import { Before, After, setDefaultTimeout } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// This repository, from plan/components/plugin/checks/steps/.
export const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..');
export const plugin = path.resolve(process.env.LP_PLUGIN_UNDER_TEST || path.join(repo, 'plugin'));
export const script = path.join(plugin, 'skills', 'leading-projects', 'scripts', 'tasks.mjs');

// For every step and hook of these checks that names no limit of its own. Cucumber's 5 s is too short for one
// that waits on several processes on a busy machine.
setDefaultTimeout(60000);

// What is removed afterwards is the folder made here, never what the world says by then: a step file that gave
// a world property of the same name another value would have it removed, whatever it pointed at.
const made = new WeakMap();
Before(function () {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-check-')));
  made.set(this, base);
  this.base = base;
  this.root = path.join(base, 'project');
  this.state = path.join(base, 'state'); // outside the project, so it never counts as a change in it
  this.log = path.join(this.state, 'ran.log');
  fs.mkdirSync(this.root);
  fs.mkdirSync(this.state);
  this.env = {};
  this.boxes = new Map();
});
After(function () { if (made.has(this)) fs.rmSync(made.get(this), { recursive: true, force: true }); });

export function environment(world, extra = {}) {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('LP_') || k.startsWith('GIT_') || k === 'CLAUDE_PROJECT_DIR' || k === 'CLAUDE_CODE_GIT_BASH_PATH') delete env[k];
  return { ...env, LP_STATE: world.state, LP_LOG: world.log, ...world.env, ...extra };
}

export function write(world, rel, text) {
  const f = path.join(world.root, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
}
export const readFile = (world, rel) => fs.readFileSync(path.join(world.root, rel), 'utf8');

export function files(dir, at = dir, acc = new Map()) {
  for (const e of fs.readdirSync(at, { withFileTypes: true })) {
    const f = path.join(at, e.name);
    if (e.name === '.git') continue;
    if (e.isDirectory()) files(dir, f, acc); else acc.set(path.relative(dir, f), fs.readFileSync(f, 'utf8'));
  }
  return acc;
}

export function git(world, ...args) {
  const r = spawnSync('git', ['-c', 'user.name=check', '-c', 'user.email=check@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: world.root, encoding: 'utf8', env: environment(world) });
  assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`);
}
export function commit(world) {
  if (!fs.existsSync(path.join(world.root, '.git'))) git(world, 'init', '-q', '-b', 'main');
  git(world, 'add', '-A');
  git(world, 'commit', '-q', '--allow-empty', '-m', 'work');
}

// The plugin a scenario runs: the one under test, or the copy of it on its own that the scenario made.
export const shipped = (world) => world.shipped ?? plugin;
export function runScript(world, args, { cwd = world.root, env = {} } = {}) {
  const started = Date.now();
  const theirs = path.join(shipped(world), path.relative(plugin, script));
  // world.preload is loaded ahead of the script, to change the machine it sees from outside it: see windows.mjs.
  const ahead = world.preload ? ['--import', pathToFileURL(world.preload).href] : [];
  // SIGKILL, because a script stuck in a blocking wait never handles a gentler signal, and the run would hang.
  const r = spawnSync('node', [...ahead, theirs, ...args], { cwd, encoding: 'utf8', env: environment(world, env), timeout: 25000, killSignal: 'SIGKILL' });
  world.run = { status: r.status, out: `${r.stdout || ''}${r.stderr || ''}`, started, ms: Date.now() - started };
  return world.run;
}

const BOX = /^\s*- \[( |x)\] \[(.+)\]\([^()]*\)\s*$/;
// Every box in every list of the project: statement -> ticked.
export function ticks(world) {
  const out = new Map();
  for (const [f, text] of files(world.root)) {
    if (path.basename(f) !== 'TASKS.md') continue;
    for (const l of text.split('\n')) { const m = BOX.exec(l); if (m) out.set(m[2], m[1] === 'x'); }
  }
  return out;
}
export const ran = (world) => (fs.existsSync(world.log) ? fs.readFileSync(world.log, 'utf8').split('\n').filter(Boolean) : []);
export const list = (text) => text.split(';').map((s) => s.trim()).filter(Boolean);
