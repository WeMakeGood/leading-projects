// What the trials share: a copy of the plugin's scripts and small projects, all inside one folder that
// mkdtemp returned. Nothing outside that folder is written, and nothing but that folder is deleted.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const plugin = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'plugin');

export const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-windows-'));
process.on('exit', () => fs.rmSync(temp, { recursive: true, force: true }));

// The plugin's scripts and hooks, copied so that a trial can change them.
export const copy = path.join(temp, 'plugin');
fs.cpSync(plugin, copy, { recursive: true });
export const tasks = path.join(copy, 'skills', 'leading-projects', 'scripts', 'tasks.mjs');
export const hook = path.join(copy, 'hooks', 'hook.mjs');

export const write = (root, file, text) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};

export const anchor = (s) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').trim().replace(/ /g, '-');

// A project with one list. `boxes` are { say, check, ticked, try }.
export function project(name, boxes, code) {
  const root = path.join(temp, name);
  write(root, 'plan/TASKS.md', `# Tasks\n\n${boxes.map((b) => `- [${b.ticked ? 'x' : ' '}] [${b.say}](README.md#${anchor(b.say)})`).join('\n')}\n`);
  write(root, 'plan/README.md', `# Meanings\n${code ? `\n- Code: \`${code}\`\n` : ''}${boxes.map((b) => `\n## ${b.say}\n- Check: \`${b.check}\`\n${b.try ? `- Try: ${b.try}\n` : ''}`).join('')}`);
  return root;
}

export const git = (root, ...args) => {
  const r = spawnSync('git', ['-c', 'user.name=trial', '-c', 'user.email=trial@example.invalid', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
};

// Runs a script of the copy in a project; gives its exit code, what it printed and how long it took.
export function run(root, script, args, { env = {}, node = [], input } = {}) {
  const start = Date.now();
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('LP_') && !k.startsWith('CLAUDE')));
  const r = spawnSync(process.execPath, [...node, script, ...args], { cwd: root, encoding: 'utf8', env: { ...clean, ...env }, input });
  return { status: r.status, out: (r.stdout + r.stderr).trimEnd(), secs: (Date.now() - start) / 1000 };
}

export const show = (title, ...lines) => console.log(`\n=== ${title}\n${lines.join('\n')}`);
export const list = (root) => fs.readFileSync(path.join(root, 'plan', 'TASKS.md'), 'utf8').trimEnd();
export const printed = (r) => `${r.out}\n(exit ${r.status}, ${r.secs.toFixed(1)} s)`;
