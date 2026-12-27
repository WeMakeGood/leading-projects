// What each way costs a command: the look before, plus the look after with its comparison, warm, median of 7.
// Beside it, what starting a hook costs already, and working out which files the lock covers.
// Makes throwaway projects and removes them. Usage: node timing.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ways, walk } from './ways.mjs';
import { load, design, field, paths, checkNames } from '../../../plugin/skills/leading-projects/scripts/pages.mjs';

const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' };
const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const median = (run, n = 7) => Math.round(Array.from({ length: n }, () => { const t = performance.now(); run(); return performance.now() - t; }).sort((a, b) => a - b)[n >> 1]);
const write = (f, text) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
const temp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-time-')));

// `tracked` files in folders of 100 under src/, `ignored` under node_modules/, and a plan of 100 tasks and 40 design
// pages whose Where: lines name one folder each.
function project(tracked, ignored) {
  const top = temp();
  const body = 'a line of source\n'.repeat(200); // about 3 KB
  for (let i = 0; i < tracked; i++) write(path.join(top, `src/m${Math.floor(i / 100)}/f${i}.js`), `// ${i}\n${body}`);
  for (let i = 0; i < ignored; i++) write(path.join(top, `node_modules/p${Math.floor(i / 100)}/f${i}.js`), body);
  write(path.join(top, '.gitignore'), 'node_modules/\n');
  for (let i = 0; i < 40; i++) write(path.join(top, `plan/design/page${i}.md`), `# Page ${i}\nWhat it covers.\n`);
  const tasks = Array.from({ length: 100 }, (_, i) => `- [ ] [Task ${i}](components/one/README.md#task-${i})`);
  write(path.join(top, 'plan/TASKS.md'), `${tasks.join('\n')}\n`);
  write(path.join(top, 'plan/components/one/README.md'), Array.from({ length: 100 }, (_, i) => `## Task ${i}\n\n- Where: \`src/m${i % 3}\`\n- Design: [p](../../design/page${i % 40}.md)\n- Check: \`node --test src/m${i % 3}/f1.js\`\n`).join('\n'));
  execSync('git init -q && git add -A && git commit -qm start', { cwd: top, env, maxBuffer: 1e9 });
  return top;
}

// The files and folders the lock covers: plan/design/, every task's Where:, and what Check: lines name, there or
// not yet (a pattern with * is left out here).
function covered(root) {
  design(root);
  const out = new Set(['plan/design']);
  for (const n of load(root).all) {
    if (!n.isList && !n.children.length) for (const p of paths(field(n, 'Where'))) out.add(p);
    for (const re of checkNames(root, n)) {
      const literal = re.source.replace(/^\^/, '').replace(/\(\/\|\$\)$/, '').replace(/\\(.)/g, '$1');
      if (!literal.includes('[^/]*') && !literal.includes('.*')) out.add(literal);
    }
  }
  // A folder that holds another of them stands for both.
  return [...out].filter((p) => ![...out].some((o) => p !== o && p.startsWith(`${o}/`)));
}
const count = (top, list) => list.reduce((into, rel) => walk(top, rel, into), new Map()).size;

const hook = path.join(repoRoot, 'plugin/hooks/hook.mjs');
const start = median(() => spawnSync(process.execPath, [hook, 'record'], { input: '{}' }), 25);
console.log(`Starting a hook that does nothing (node hook.mjs record): ${start} ms`);
console.log(`This repository: the lock covers ${count(repoRoot, covered(repoRoot))} files; working out which takes ${median(() => covered(repoRoot))} ms\n`);

for (const [label, tracked, ignored] of [['small: 300 files', 300, 0], ['large: 50,000 files and 30,000 ignored', 50000, 30000]]) {
  const top = project(tracked, ignored);
  const list = covered(top);
  console.log(`== ${label}; the lock covers ${count(top, list)} files; working out which takes ${median(() => covered(top))} ms`);
  const all = [...Object.entries(ways).map(([n, w]) => [n, w, list]), ['stat covered, a Where: naming all of src/', ways['stat covered'], ['src', 'plan/design']], ['covered+hash, all of src/', ways['covered+hash'], ['src', 'plan/design']]];
  for (const [name, way, what] of all) {
    const before = way.look(top, what);
    const look = median(() => way.look(top, what));
    fs.appendFileSync(path.join(top, 'src/m0/f1.js'), 'changed\n');
    const after = median(() => way.changed(before, way.look(top, what), top));
    execSync('git checkout -q -- .', { cwd: top });
    const stored = before instanceof Map ? `, ${Math.round(JSON.stringify([...before]).length / 1024)} KB to keep between them` : '';
    console.log(`  ${name}: before ${look} ms, after ${after} ms${stored}`);
  }
  fs.rmSync(top, { recursive: true, force: true });
}
