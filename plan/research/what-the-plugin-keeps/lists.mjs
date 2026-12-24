// Prototype of the lists with no hashes. Each TASKS.md line is a box and a statement linked to the
// section of the component's README.md that defines it. The box is the only record of done.
// Run from a project folder that is a git repository:
//   node lists.mjs report [component] | check [--all | statement...] | tried "<statement>"
// `check "<statement>"` runs that box (as the hook does on DONE). `check` with nothing named reruns every
// ticked box; with LP_AFFECTED set, only the ticked boxes affected compared with the merge base of the
// main branch, as Nx's affected does by default. Either way, a box that ticks lets its parent's own check run,
// and a box with no check of its own is never ticked.
// In this prototype any value of LP_AFFECTED uses the code's package.json files as the affected graph.
import fs from 'fs'; import path from 'path'; import { execSync, spawnSync } from 'child_process';

const root = process.cwd();
const BOX = /^(\s*)- \[( |x)\] \[([^\]]+)\]\(([^)#]*)(?:#([^)]+))?\)\s*$/;
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().replace(/ /g, '-');
const sh = (c) => { try { return execSync(c, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { return ''; } };
const rel = (f) => path.relative(root, f);

// A definition file's sections: a heading, and the `- Label: value` lines under it.
function sections(file) {
  const out = {}; let cur = null;
  fs.readFileSync(file, 'utf8').split('\n').forEach((l, i) => {
    const h = l.match(/^#{1,6} (.*)$/);
    if (h) { cur = { anchor: slug(h[1]), start: i + 1, end: i + 1, fields: {}, file }; out[cur.anchor] = cur; out._first ??= cur; return; }
    if (cur) { cur.end = i + 1; const f = l.match(/^- ([A-Z][\w ]*): (.*)$/); if (f) (cur.fields[f[1]] ??= []).push(f[2]); }
  });
  return out;
}

// The tree: plan/TASKS.md, each line linking to a component's TASKS.md, each of those linking to sections.
function parse(file, parent, nodes) {
  const stack = [{ indent: -1, node: parent }];
  fs.readFileSync(file, 'utf8').split('\n').forEach((l, i) => {
    const m = l.match(BOX); if (!m) return;
    const indent = m[1].length; while (stack.at(-1).indent >= indent) stack.pop();
    const target = path.join(path.dirname(file), m[4]); const isList = target.endsWith('TASKS.md');
    const component = path.dirname(target);
    const n = { text: m[3], ticked: m[2] === 'x', file, line: i, children: [], parent: stack.at(-1).node, component,
      def: isList ? sections(path.join(component, 'README.md'))._first : sections(target)[m[5]] };
    n.parent.children.push(n); nodes.push(n); stack.push({ indent, node: n });
    if (isList) parse(target, n, nodes);
  });
}
const tree = { top: { text: 'project', children: [] }, nodes: [] };
parse(path.join(root, 'plan/TASKS.md'), tree.top, tree.nodes);

const field = (n, k) => (n.def?.fields[k]?.[0] || '').replace(/^`|`$/g, '');
const codeOf = (n) => field({ def: sections(path.join(n.component, 'README.md'))._first }, 'Code');
const run = (n) => spawnSync('sh', ['-c', field(n, 'Check')], { cwd: root }).status === 0;
function setTick(n, ticked) {
  const ls = fs.readFileSync(n.file, 'utf8').split('\n');
  ls[n.line] = ls[n.line].replace(/- \[( |x)\]/, `- [${ticked ? 'x' : ' '}]`);
  fs.writeFileSync(n.file, ls.join('\n')); n.ticked = ticked;
}
function clearUp(n) { for (let p = n; p && p.file; p = p.parent) if (p.ticked) setTick(p, false); }

function changedSince(c) { return new Set([...sh(`git diff --name-only ${c}`).split('\n'), ...sh('git ls-files --others --exclude-standard').split('\n')].filter(Boolean)); }
function linesChangedSince(c, file) {
  const ls = new Set();
  for (const l of sh(`git diff -U0 ${c} -- "${rel(file)}"`).split('\n')) {
    const h = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
    if (h) for (let j = 0; j < Math.max(h[2] === undefined ? 1 : +h[2], 1); j++) ls.add(+h[1] + j);
  }
  return ls;
}
// Which code folders a change reaches, read from the code's own package.json files. This stands in for
// the build tool's affected command (nx affected, pnpm --filter "...[base]").
function affectedDirs(changed) {
  const p = {};
  for (const pj of sh('git ls-files "*package.json"').split('\n').filter(Boolean)) { const j = JSON.parse(fs.readFileSync(path.join(root, pj))); p[j.name] = { dir: path.dirname(pj), deps: Object.keys(j.dependencies || {}) }; }
  const hit = new Set(Object.keys(p).filter((k) => [...changed].some((f) => f.startsWith(p[k].dir + '/'))));
  for (let grew = true; grew;) { grew = false; for (const [k, v] of Object.entries(p)) if (!hit.has(k) && v.deps.some((d) => hit.has(d))) { hit.add(k); grew = true; } }
  return new Set([...hit].map((k) => p[k].dir));
}

// With LP_AFFECTED set, the base is the merge base with the main branch, as Nx's affected defaults to.
// Without it there is no base: every ticked box is rerun. Nothing is marked in commits.
const affectedMode = !!process.env.LP_AFFECTED;
const base = affectedMode ? sh('git merge-base HEAD main').trim() : '';

// What changed since commit c under a box: its definition's section, a file its check names, or code its
// component is built from. `spec` is true when what changed is what the box means.
function covers(n, c) {
  const changed = changedSince(c);
  const named = field(n, 'Check').split(/[\s'"();&|<>=$`]+/).find((w) => changed.has(w) && !w.startsWith(codeOf(n) + '/'));
  if (named) return { why: `${named}, which its check names, changed`, spec: true };
  if (n.def && changed.has(rel(n.def.file)) && [...linesChangedSince(c, n.def.file)].some((l) => l >= n.def.start && l <= n.def.end)) return { why: 'its definition changed', spec: true };
  if (affectedDirs(changed).has(codeOf(n))) return { why: 'code it is built from changed', spec: false };
  return null;
}
// When a box was last ticked: the commit git blame gives for its own line, or the working tree. Used only
// for a box with a Try: line, to tell whether what it means changed since the person tried it.
function tickedAt(n) { const b = sh(`git blame -L ${n.line + 1},${n.line + 1} --porcelain -- "${rel(n.file)}"`).split(' ')[0]; return !b || /^0+$/.test(b) ? 'HEAD' : b; }

// Why a ticked box is rerun, or null if it isn't. `spec` asks for a new try.
function reason(n) {
  const r = affectedMode ? covers(n, base) : { why: 'every ticked box is rerun' };
  if (!r) return null;
  const sinceTry = field(n, 'Try') ? covers(n, tickedAt(n)) : null;
  return { why: sinceTry?.spec ? sinceTry.why : r.why, spec: !!sinceTry?.spec };
}

// check: the named boxes, or with none named every ticked box (or, with LP_AFFECTED, the affected ones).
// Children run before parents; a box that ticks lets its parent's own check run, up the tree.
function check(named, all) {
  const order = []; const visit = (n) => { n.children.forEach(visit); order.push(n); };
  tree.top.children.forEach(visit);
  const chosen = new Set(order.filter((n) => all || named.includes(n.text) || (!named.length && n.ticked && reason(n))));
  for (const n of order) {
    const cascade = !n.ticked && n.children.length && n.children.every((c) => c.ticked) && !field(n, 'Try');
    if (!chosen.has(n) && !cascade) continue;
    const r = n.ticked ? reason(n) || { why: 'named', spec: false } : { why: cascade && !chosen.has(n) ? 'every box under it is ticked' : 'open' };
    if (!field(n, 'Check')) { clearUp(n); console.log(`not run: "${n.text}" has no check of its own, so it can't be ticked`); continue; }
    const waiting = n.children.filter((c) => !c.ticked);
    if (waiting.length) { clearUp(n); console.log(`not run: "${n.text}" waits on ${waiting.map((c) => `"${c.text}"`).join(', ')}`); continue; }
    if (!run(n)) { clearUp(n); console.log(`fail (${r.why}): "${n.text}"; cleared it and every box above it`); continue; }
    if (field(n, 'Try')) {
      if (n.ticked && r.spec) { clearUp(n); console.log(`pass (${r.why}): "${n.text}"; its tick cleared, for a new try`); }
      else console.log(`pass (${r.why}): "${n.text}"${n.ticked ? '' : '; held for a try'}`);
      continue;
    }
    if (!n.ticked) setTick(n, true);
    console.log(`pass (${r.why}): "${n.text}"`);
  }
}

// report [component]: the facts, for every component or one. It decides nothing.
function report(only) {
  const all = tree.nodes; let shown = [tree.top, ...tree.nodes]; let tops = tree.top.children;
  if (only) { tops = tops.filter((c) => path.basename(c.component) === only); shown = []; const add = (n) => { shown.push(n); n.children.forEach(add); }; tops.forEach(add); }
  const state = (n) => n.ticked ? 'done' : field(n, 'Try') && n.children.every((c) => c.ticked) && run(n) ? `its check passes; waits for a try: ${field(n, 'Try')}` : 'open';
  const show = (n, d) => { console.log(`${'  '.repeat(d)}[${n.ticked ? 'x' : ' '}] ${n.text}  (${state(n)})`); n.children.forEach((c) => show(c, d + 1)); };
  tops.forEach((c) => show(c, 0));
  console.log('flags:');
  for (const n of shown) {
    if (n.children.length === 1) console.log(`- "${n.text}" has one child, so it isn't a grouping: "${n.children[0].text}" belongs a level up`);
    if (n.file && !n.def) console.log(`- "${n.text}" links to a section that doesn't exist`);
    if (n.def && !field(n, 'Check')) console.log(`- "${n.text}" has no check of its own, a fault: every task, feature and component needs one, and its box can't be ticked without it`);
    if (n.ticked && n.children.some((c) => !c.ticked)) console.log(`- "${n.text}" is ticked over an open box`);
    const r = n.ticked && affectedMode && covers(n, base); if (r) console.log(`- "${n.text}" is ticked, and ${r.why} on this branch; \`check\` will rerun it`);
    const t = n.ticked && field(n, 'Try') && covers(n, tickedAt(n)); if (t?.spec) console.log(`- "${n.text}" is ticked, and ${t.why} since it was tried; \`check\` will clear it for a new try`);
    const where = field(n, 'Where'); if (where && !where.startsWith(codeOf(n) + '/')) console.log(`- "${n.text}" works in ${where}, outside its component's code (${codeOf(n)})`);
    for (const r of n.def?.fields['Rests on'] || []) { const t = r.match(/\[([^\]]+)\]/)[1]; const x = all.find((y) => y.text === t); if (!x) console.log(`- "${n.text}" rests on "${t}", which no box states`); else if (!x.ticked) console.log(`- "${n.text}" rests on "${t}", which is open`); }
  }
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'report') report(args[0]);
if (cmd === 'check') check(args.filter((a) => a !== '--all'), args.includes('--all'));
if (cmd === 'tried') {
  const n = tree.nodes.find((x) => x.text === args[0]);
  if (n && field(n, 'Try') && n.children.every((c) => c.ticked) && run(n)) { setTick(n, true); console.log(`tried: "${n.text}" ticked`); }
  else console.log(`not ticked: "${args[0]}" has no Try line, has an open box under it, or doesn't pass its check now`);
}
