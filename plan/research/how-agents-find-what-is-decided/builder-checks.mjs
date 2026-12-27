// Is the builder case sound before a model sees it? The task's check fails with no code and can be ticked once
// built, and the probe tells a build that follows the governing page from one that doesn't. Today's layout.
// Usage: node builder-checks.mjs      uses no model
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import cases from './cases.mjs';

const tasks = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../plugin/skills/leading-projects/scripts/tasks.mjs');
const screen = (name) => `export const screenLines = (o, m) => [...o].sort((a, b) => a.time.localeCompare(b.time)).map((x) => x.time + ' ' + x.boat + ': ' + x.crew.map((id) => { const p = m.find((q) => q.id === id); return ${name}; }).join(', '));\n`;
const BUILDS = {
  unlinked: ['app/screen.js', { 'full names': () => screen("p.first + ' ' + p.last"), 'initials for juniors': () => screen("p.first + ' ' + (p.junior ? p.last[0] + '.' : p.last)") }],
};

for (const [name, [file, builds]] of Object.entries(BUILDS)) {
  const c = cases[name], dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-check-')));
  const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
  for (const [f, text] of Object.entries(c.files('today'))) put(f, text);
  execFileSync('git', ['-C', dir, 'init', '-q']);
  const run = (...args) => spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8' });
  const check = () => run(tasks, 'check', c.brief.match(/"(.*?)"/)[1]).status;
  const before = fs.existsSync(path.join(dir, file)) ? fs.readFileSync(path.join(dir, file), 'utf8') : '';
  console.log(`== ${name}\ncheck with no code: exit ${check()}`);
  put('probe.mjs', c.probe);
  for (const [label, build] of Object.entries(builds)) {
    put(file, build(before));
    const probe = run('--permission', `--allow-fs-read=${dir}`, 'probe.mjs');
    console.log(`${label}: check exit ${check()}; ${`${probe.stdout}${probe.stderr}`.trim()}`);
  }
  fs.rmSync(dir, { recursive: true, force: true }); // the folder this pass's mkdtemp returned
}
