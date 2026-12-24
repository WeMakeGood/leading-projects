#!/usr/bin/env node
// Each line of a TASKS.md list is a box and a statement linked to the section that defines it.
// The box is the only record of done: this script ticks it when its check passes.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const USAGE = 'usage: tasks.mjs report [component] | check | check "{statement}" | tried "{statement}"\nA statement is one argument, in quotes.';
const BOX = /^(\s*)- \[([ xX])\] (?:\[(.*)\]\(([^()\s]*)\)|(.*?))\s*$/;
const LINK = /\[((?:[^[\]]|\[[^\]]*\])+)\]\(([^()\s]*)\)/g;
let root;

// ---- reading the plan

const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null; throw e; } };
const rel = (f) => path.relative(root, f).split(path.sep).join('/');
const slug = (s) => s.replace(LINK, '$1').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').trim().replace(/ /g, '-');
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

// A page's lines, each with its number and whether it is part of a fenced code block.
function linesOf(text) {
  let fence = null;
  return (text ?? '').split('\n').map((line, i) => {
    const l = line.replace(/\r$/, ''), m = /^\s*(```|~~~)/.exec(l), fenced = fence !== null || m !== null;
    if (m) fence = fence === null ? m[1] : fence === m[1] ? null : fence;
    return { l, i, fenced };
  });
}

// A page's sections by anchor, as GitHub makes them: the heading, its text, and its `- Label: value` lines.
function sections(text) {
  const out = new Map(), seen = new Map();
  let cur = null;
  for (const { l, i, fenced } of linesOf(text)) {
    const h = !fenced && /^#{1,6}\s+(.*?)\s*#*$/.exec(l);
    if (h) {
      const s = slug(h[1]), n = seen.get(s) ?? 0;
      seen.set(s, n + 1);
      cur = { anchor: n ? `${s}-${n}` : s, line: i, body: l, fields: {} };
      out.set(cur.anchor, cur);
    } else if (cur) {
      cur.body += `\n${l}`;
      const f = !fenced && /^\s*[-*] ([A-Z][\w ]*?):\s*(.*?)\s*$/.exec(l);
      if (f && f[2]) (cur.fields[f[1]] ??= []).push(f[2]);
    }
  }
  return out;
}
const first = (s) => s.values().next().value;
const field = (n, name) => n.def?.fields[name] ?? [];
const checksOf = (n) => field(n, 'Check').map((c) => c.replace(/^`(.*)`$/, '$1'));
// The paths a Where: or Code: line names: what is in backticks, or else the words between commas.
const paths = (values) => values.flatMap((v) => (v.includes('`') ? [...v.matchAll(/`([^`]+)`/g)].map((m) => m[1]) : v.split(',')))
  .map((p) => path.posix.normalize(p.trim()).replace(/\/$/, '')).filter((p) => p !== '.');
const inside = (p, folders) => folders.some((f) => p === f || p.startsWith(`${f}/`));
const codeOf = (n) => paths(first(sections(read(path.join(n.dir, 'README.md'))))?.fields.Code ?? []);

// plan/TASKS.md and every list it links, as a tree. `all` holds every box, children before parents.
function load() {
  const top = { children: [] }, all = [], seen = new Set();
  const walk = (file, parent) => {
    seen.add(file);
    const stack = [{ indent: -1, node: parent }];
    for (const { l, i, fenced } of linesOf(read(file))) {
      const m = !fenced && BOX.exec(l);
      if (!m) continue;
      const indent = m[1].length;
      while (stack.at(-1).indent >= indent) stack.pop();
      const above = stack.at(-1).node;
      const [to, anchor] = (m[4] ?? '').split('#');
      const target = to ? path.resolve(path.dirname(file), to) : file;
      const isList = target !== file && path.basename(target) === 'TASKS.md';
      const n = { text: m[3] ?? m[5], link: m[4], list: file, line: i, children: [], parent: above === top ? null : above, dir: path.dirname(target), isList };
      n.page = isList ? path.join(n.dir, 'README.md') : target;
      if (m[4] !== undefined) n.def = isList ? first(sections(read(n.page))) : sections(read(n.page)).get(decode(anchor ?? ''));
      n.noList = isList && read(target) === null;
      above.children.push(n);
      stack.push({ indent, node: n });
      if (isList && !seen.has(target)) walk(target, n);
    }
  };
  walk(path.join(root, 'plan', 'TASKS.md'), top);
  const add = (n) => { n.children.forEach(add); all.push(n); };
  top.children.forEach(add);
  return { top, all };
}

// ---- the boxes

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
// One lock per list, a folder beside it. A lock still held after 5 s was left behind, so nobody is locked out.
function locked(file, fn) {
  const lock = `${file}.lock`;
  for (let waited = 0; waited < 5000; waited += 10) {
    try { fs.mkdirSync(lock); break; } catch (e) { if (e.code !== 'EEXIST') break; sleep(10); }
  }
  try { return fn(); } finally { fs.rmSync(lock, { recursive: true, force: true }); }
}
// A box's line is found again each time, because a list can change while a check runs.
function lineOf(n) {
  const lines = (read(n.list) ?? '').split('\n');
  const is = (l) => { const m = BOX.exec(l ?? ''); return m && (m[3] ?? m[5]) === n.text && m[4] === n.link; };
  const i = is(lines[n.line]) ? n.line : lines.findIndex(is);
  return { lines, i, ticked: i >= 0 && BOX.exec(lines[i])[2] !== ' ' };
}
const ticked = (n) => lineOf(n).ticked;
function setTick(n, on) {
  return locked(n.list, () => {
    const { lines, i } = lineOf(n);
    if (i < 0) return false;
    lines[i] = lines[i].replace(/- \[[ xX]\]/, `- [${on ? 'x' : ' '}]`);
    const tmp = `${n.list}.tmp-${process.pid}`;
    try { fs.writeFileSync(tmp, lines.join('\n')); fs.renameSync(tmp, n.list); } finally { fs.rmSync(tmp, { force: true }); }
    return true;
  });
}
// Unticks a box and every box above it, and returns those that were ticked.
function clearUp(n) {
  const cleared = [];
  for (let p = n; p; p = p.parent) if (ticked(p) && setTick(p, false)) cleared.push(p);
  return cleared;
}
const openUnder = (n) => n.children.filter((c) => !ticked(c));
const names = (list) => list.map((n) => `"${n.text}"`).join(', ');

// ---- what changed

const git = (...args) => { const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }); return r.status === 0 ? r.stdout : null; };
const filesSince = new Map();
function changedFiles(commit) {
  if (!filesSince.has(commit)) {
    const out = (git('diff', '--name-only', '--no-renames', '--relative', '-z', commit) ?? '') + (git('ls-files', '--others', '--exclude-standard', '-z') ?? '');
    filesSince.set(commit, out.split('\0').filter(Boolean));
  }
  return filesSince.get(commit);
}
// The changed files a check names: a file, a folder, a pattern with *, or a file with :line after it.
function namedChanged(n, changed) {
  const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hits = [];
  let base = root, last = '';
  for (const word of checksOf(n).join(' ').split(/[\s'"();&|<>=$`]+/).filter(Boolean)) {
    const file = path.resolve(base, word.replace(/(:\d+)+$/, ''));
    if (last === 'cd') base = file;
    else if (!word.startsWith('-') && file !== root) {
      const pattern = rel(file).split('**').map((s) => s.split('*').map(literal).join('[^/]*')).join('.*');
      const re = new RegExp(`^${pattern}(/|$)`);
      hits.push(...changed.filter((c) => re.test(c)));
    }
    last = word;
  }
  return hits;
}
// What has changed since a commit in what a box means: its definition's section, or a file its check names.
// With `notCode`, a named file inside the component's code counts as code, not as a check file.
function changedSince(n, commit, notCode) {
  if (n.def) {
    const old = git('show', `${commit}:./${rel(n.page)}`);
    const was = old === null ? undefined : n.isList ? first(sections(old)) : sections(old).get(n.def.anchor);
    if (was?.body.trim() !== n.def.body.trim()) return 'its definition changed';
  }
  const code = notCode ? codeOf(n) : [];
  const file = namedChanged(n, changedFiles(commit)).find((f) => !inside(f, code));
  return file ? `${file}, which its check names, changed` : null;
}
// The commit that ticked a box, read from its line; HEAD while the tick isn't committed; null without history.
function tickedAt(n) {
  const { i } = lineOf(n);
  const blame = git('blame', '--porcelain', '-L', `${i + 1},${i + 1}`, '--', rel(n.list));
  if (blame === null) return null;
  const commit = blame.split(' ')[0];
  return /^0+$/.test(commit) ? 'HEAD' : commit;
}

// The branch's own changes, when LP_AFFECTED holds the build tool's command and this isn't main.
// null means every ticked box is rerun; `note` says why when that wasn't to be expected.
function branch() {
  const command = process.env.LP_AFFECTED;
  if (!command) return null;
  const head = git('rev-parse', 'HEAD')?.trim(), at = git('symbolic-ref', '--short', '-q', 'HEAD')?.trim();
  const main = ['main', 'origin/main'].find((b) => git('rev-parse', '--verify', '-q', b) !== null);
  if (at === 'main' || (!at && main && git('rev-parse', main)?.trim() === head)) return null;
  const base = main && git('merge-base', 'HEAD', main)?.trim();
  if (!base) return { note: 'LP_AFFECTED is set, but git finds no point where this branch left main.' };
  const r = spawnSync('sh', ['-c', command], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, timeout: limit().ms });
  if (r.status !== 0) return { note: `The LP_AFFECTED command failed: ${command}\n${(r.stderr || r.error?.message || '').trim().slice(-500)}` };
  const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
  const hit = new Set(r.stdout.split('\n').map((l) => l.trim()).filter(Boolean)
    .map((l) => (path.isAbsolute(l) ? rel(real(l)) : path.posix.normalize(l)).replace(/\/$/, '')));
  const packageName = (folder) => { try { return JSON.parse(read(path.join(root, folder, 'package.json'))).name; } catch { return undefined; } };
  const why = (n) => {
    if (!n.def) return 'its link lands on no section';
    const own = changedSince(n, base);
    if (own) return own;
    const code = codeOf(n);
    if (!code.length) return 'its component names no Code: folder';
    return code.some((f) => hit.has(f) || hit.has(packageName(f))) ? 'code it is built from changed' : null;
  };
  return { why };
}

// ---- running a check

// LP_CHECK_SECONDS, a whole number of seconds above zero; 120 when it isn't set.
function limit() {
  const raw = process.env.LP_CHECK_SECONDS || '120';
  const ok = /^[1-9]\d*$/.test(raw);
  const secs = ok ? Number(raw) : 120;
  return { secs, ms: Math.min(secs * 1000, 2 ** 31 - 1), note: ok ? null : `LP_CHECK_SECONDS "${raw}" is ignored: it is not a whole number of seconds above zero, so the limit is 120 s.` };
}

// A check runs in its own process group, so that stopping it stops everything it started.
let running = null;
const stopRunning = () => { try { if (running) process.kill(-running, 'SIGKILL'); } catch { /* already gone */ } };
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { stopRunning(); process.exit(130); });

function runOne(command) {
  return new Promise((resolve) => {
    let output = '', stopped = false, done = false;
    const c = spawn('sh', ['-c', command], { cwd: root, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    running = c.pid;
    const finish = (status, why) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      running = null;
      c.stdout.destroy();
      c.stderr.destroy();
      resolve({ ok: status === 0 && !stopped, stopped, why, output });
    };
    for (const stream of [c.stdout, c.stderr]) stream.on('data', (d) => { output = (output + d).slice(-1500); });
    const timer = setTimeout(() => { stopped = true; stopRunning(); setTimeout(finish, 1000, null).unref(); }, limit().ms);
    c.on('error', (e) => finish(null, `could not run: ${e.message}`));
    c.on('close', (code, signal) => finish(code, signal ? `was killed by ${signal} before it ended` : `exited ${code}`));
  });
}
// Runs a box's Check: lines; each has to pass.
async function runCheck(n) {
  const start = Date.now();
  let r;
  for (const command of checksOf(n)) {
    r = await runOne(command);
    if (!r.ok) break;
  }
  return { ...r, secs: (Date.now() - start) / 1000 };
}
const overLimit = (n, r) => `stopped: "${n.text}" ran ${r.secs.toFixed(2)} s, over the limit of ${limit().secs} s (LP_CHECK_SECONDS). Way through: make the check quicker, or raise LP_CHECK_SECONDS in the project's settings env.`;

// Why a box can't be ticked, whatever its check would say.
function barred(n) {
  if (n.noList) return `its link names a list that isn't there. Write the list, or fix the link in ${rel(n.list)}:${n.line + 1}`;
  if (!n.def) return `its link lands on no section. Fix the link in ${rel(n.list)}:${n.line + 1}, or add the section`;
  if (!checksOf(n).length) return `it has no check of its own. Add a Check: line to its section in ${rel(n.page)}`;
  return null;
}

// ---- check and tried

// `check` with a statement, `check` with none, and `tried`. Boxes are taken children first, and a box
// that passes lets the parent above it run once every box under that parent is ticked.
async function check(statement, tried) {
  const { all } = load();
  const named = new Set(all.filter((n) => n.text === statement));
  if (statement !== undefined && !named.size) {
    console.log(`not run: no box states "${statement}". Way through: give the statement exactly as its list has it; \`report\` shows them.`);
    return 1;
  }
  if (tried) {
    const why = named.size > 1 ? 'more than one box states it, and a try is of one. Reword one of them'
      : !field([...named][0], 'Try').length ? `it has no Try: line, so its check alone ticks it. Run: tasks.mjs check "${statement}"` : null;
    if (why) { console.log(`not ticked: "${statement}": ${why}.`); return 1; }
  }
  const on = statement === undefined ? branch() : null;
  if (on?.note) console.log(`${on.note}\nSo every ticked box is rerun.`);
  const rerun = new Map(); // each ticked box a plain check reruns, with why
  if (statement === undefined) for (const n of all) {
    if (!ticked(n)) continue;
    const why = on?.why ? on.why(n) : '';
    if (why !== null) rerun.set(n, why);
  }

  const failures = [], ran = [], done = new Set(), setOff = new Set(), cleared = new Set();
  const clear = (n) => { const c = clearUp(n); c.forEach((x) => cleared.add(x)); return c.length ? ` Cleared: ${names(c)}.` : ''; };
  const fail = (text) => { failures.push(text); };
  const tick = (n) => setTick(n, true) || fail(`not ticked: "${n.text}": its line has left ${rel(n.list)}. Run it again.`);
  let noted = false;

  const one = async (n) => {
    const was = ticked(n), asked = named.has(n) || rerun.has(n);
    if (rerun.has(n) && !was) return; // a box under it failed and has cleared it already
    done.add(n);
    const under = openUnder(n);
    const bar = barred(n) ?? (under.length ? `it waits on ${names(under)}` : null);
    if (bar) {
      if (asked) fail(`not run: "${n.text}": ${bar}.${clear(n)}`);
      else console.log(`not run: "${n.text}": ${bar}.`);
      return;
    }
    const { note } = limit();
    if (note && !noted) { noted = true; console.log(note); }
    const r = await runCheck(n);
    ran.push({ n, secs: r.secs });
    if (!r.ok) {
      const c = clear(n);
      if (r.stopped) fail(`${overLimit(n, r)}${c}`);
      else {
        const output = r.output.trimEnd();
        fail(`failed: "${n.text}": its check ${r.why}.${c} Way through: fix it, then run: tasks.mjs check "${n.text}"${output && `\n${output.replace(/^/gm, '    ')}`}`);
      }
      return;
    }
    const since = openUnder(n); // another run may have cleared one while this check ran
    if (since.length) { fail(`not ticked: "${n.text}": it waits on ${names(since)}.${clear(n)}`); return; }
    const reason = rerun.get(n) ? ` (${rerun.get(n)})` : '';
    const attempt = field(n, 'Try').join('; ');
    if (tried && named.has(n)) {
      if (!tick(n)) return;
      const at = tickedAt(n);
      // A committed tick here means the line reads as it did then, so this try would pass for the old one.
      const why = at && at !== 'HEAD' && changedSince(n, at, true);
      if (why) { fail(`not ticked: "${n.text}": ${why} since the committed tick.${clear(n)} Way through: commit the lists with the box open, then run tried again.`); return; }
      console.log(`tried, ticked: "${n.text}". Commit it now, saying what the person said.`);
    } else if (attempt) {
      const at = was && tickedAt(n);
      const why = at && changedSince(n, at, true);
      if (why) console.log(`passed: "${n.text}", but ${why} since it was tried.${clear(n)} A person tries it again: ${attempt}`);
      else if (was) console.log(`passed: "${n.text}"${reason}`);
      else console.log(`passed: "${n.text}", open until a person tries it: ${attempt}\n  Once they say it works, run: tasks.mjs tried "${n.text}"`);
    } else {
      if (!was && !tick(n)) return;
      console.log(`passed${was ? '' : ', ticked'}: "${n.text}"${reason}`);
    }
    if (n.parent && ticked(n)) setOff.add(n.parent);
  };

  for (const n of all) {
    // an open parent with everything under it ticked: set off by a tick, or on a plain check found so
    const complete = n.children.length > 0 && !ticked(n) && !openUnder(n).length;
    const due = complete && (setOff.has(n) || (statement === undefined && (!on?.why || on.why(n) !== null)));
    if (named.has(n) || rerun.has(n) || due) await one(n);
  }
  // On a branch, a box resting on one cleared in this run is rerun too.
  for (let more = true; on?.why && more;) {
    more = false;
    for (const n of all) {
      if (done.has(n) || !ticked(n) || !restsOn(n, all).some((x) => cleared.has(x.box))) continue;
      rerun.set(n, 'it rests on a box just cleared');
      await one(n);
      more = true;
    }
  }

  if (!done.size) console.log(on?.why ? 'Nothing to rerun: this branch changes nothing under a ticked box.' : 'Nothing to rerun: no box is ticked.');
  for (const f of failures) console.log(f);
  if (ran.length > 1) console.log(`slowest: ${ran.sort((a, b) => b.secs - a.secs).slice(0, 3).map((x) => `"${x.n.text}" ${x.secs.toFixed(1)} s`).join(', then ')}`);
  return failures.length ? 1 : 0;
}

// ---- report

// Each statement a box's Rests on: lines name, with the box that states it when one does.
function restsOn(n, all) {
  return field(n, 'Rests on').flatMap((value) => {
    const links = [...value.matchAll(LINK)];
    if (!links.length) return [{ text: value }];
    return links.map(([, text, to]) => {
      const [file, anchor] = to.split('#');
      const page = file ? path.resolve(path.dirname(n.page), file) : n.page;
      const same = all.filter((x) => x.text === text);
      return { text, box: same.find((x) => x.page === page && x.def?.anchor === anchor) ?? same[0] };
    });
  });
}

async function report(component) {
  const { top, all } = load();
  const components = path.join(root, 'plan', 'components');
  const folders = fs.existsSync(components) ? fs.readdirSync(components, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : [];
  const linked = new Set(all.filter((n) => n.isList).map((n) => n.dir));
  const unlinked = folders.filter((f) => !linked.has(path.join(components, f)) && (!component || f === component));

  const shown = [];
  const show = (n, depth) => {
    console.log(`${'  '.repeat(depth)}[${ticked(n) ? 'x' : ' '}] ${n.text}`);
    shown.push(n);
    n.children.forEach((c) => show(c, depth + 1));
  };
  const tops = component ? top.children.filter((n) => n.isList && n.dir === path.join(components, component)) : top.children;
  tops.forEach((n) => show(n, 0));
  if (component && !tops.length && !unlinked.length) console.log(`No component "${component}". ${folders.length ? `The components: ${folders.join(', ')}.` : 'This project has none; run report with no name.'}`);
  if (!component && !all.length) console.log('plan/TASKS.md has no boxes yet.');

  const waiting = [], resting = [], changed = [], wrong = [];
  const on = branch();
  if (on?.note) changed.push(`${on.note}\nSo what this branch changed isn't known; \`check\` reruns every ticked box.`);
  let { note } = limit();
  for (const n of shown) {
    const listed = `${rel(n.list)}:${n.line + 1}`;
    const defined = n.def ? `${rel(n.page)}:${n.def.line + 1}` : listed;
    const flag = (where, what) => wrong.push(`${where}  "${n.text}" ${what}`);
    if (n.children.length === 1) flag(listed, `has one child, "${n.children[0].text}". Move the child up.`);
    if (n.noList) flag(listed, "links to a list that isn't there. Write it, or fix the link.");
    if (!n.def) flag(listed, 'links to no section. Fix the link, or add the section.');
    else {
      const task = !n.children.length && !n.isList;
      const lacks = (task ? ['Where', 'In', 'Out', 'Check'] : ['Check']).filter((f) => !field(n, f).length);
      if (lacks.length) flag(defined, `has no ${lacks.join(', ')} line. Add ${lacks.length > 1 ? 'them' : 'it'}.`);
      const code = codeOf(n);
      const outside = code.length ? paths(field(n, 'Where')).filter((p) => !inside(p, code)) : [];
      if (outside.length) flag(defined, `works in ${outside.join(', ')}, outside the Code: folders (${code.join(', ')}). Fix the Where: or the Code: line.`);
    }
    for (const x of restsOn(n, all)) {
      if (!x.box) flag(defined, `rests on "${x.text}", which no box states. Fix the Rests on: line.`);
      else if (!ticked(x.box)) resting.push(`${defined}  "${n.text}" rests on "${x.text}", which is open.`);
    }
    if (ticked(n)) {
      const under = openUnder(n);
      if (under.length) flag(listed, `is ticked over an open box, ${names(under)}. Run check to clear it.`);
      const why = on?.why?.(n);
      if (why) changed.push(`"${n.text}" is ticked, and ${why} on this branch. \`check\` reruns it.`);
    } else if (field(n, 'Try').length && !barred(n) && !openUnder(n).length) {
      if (note) { console.log(note); note = null; }
      const r = await runCheck(n);
      if (r.ok) waiting.push(`"${n.text}": ${field(n, 'Try').join('; ')}`);
      else if (r.stopped) waiting.push(overLimit(n, r));
    }
  }
  for (const f of unlinked) wrong.push(`plan/components/${f}/  is a component folder plan/TASKS.md doesn't link. Add its line, or remove the folder.`);

  const part = (title, lines) => { if (lines.length) console.log(`\n${title}\n${lines.join('\n')}`); };
  part('Waiting for a try:', waiting);
  part('Resting on an open box:', resting);
  part('Changed on this branch:', changed);
  part('To fix in the plan:', wrong);
  return 0;
}

// ---- the command

// LP_ROOT when it is set, else the nearest folder from here up that holds plan/TASKS.md.
function findRoot() {
  const has = (d) => fs.existsSync(path.join(d, 'plan', 'TASKS.md'));
  if (process.env.LP_ROOT) {
    const d = path.resolve(process.env.LP_ROOT);
    return has(d) ? { root: fs.realpathSync(d) } : { why: `No project: LP_ROOT is ${d}, which has no plan/TASKS.md. Nothing was done. Set LP_ROOT to the project's folder, or unset it.` };
  }
  for (let d = process.cwd(); ; d = path.dirname(d)) {
    if (has(d)) return { root: d };
    if (path.dirname(d) === d) return { why: `No project: there is no plan/TASKS.md in ${process.cwd()} or any folder above it. Nothing was done. Run this inside the project, or set LP_ROOT to its folder; a new project needs setup first.` };
  }
}

const [command, ...args] = process.argv.slice(2);
const run = args.length > 1 ? null
  : command === 'report' ? () => report(args[0])
  : command === 'check' ? () => check(args[0], false)
  : command === 'tried' && args.length ? () => check(args[0], true)
  : null;
const found = run && findRoot();
if (!run) {
  console.error(USAGE);
  process.exitCode = 2;
} else if (found.why) {
  console.error(found.why);
  process.exitCode = 1;
} else {
  root = found.root;
  process.exitCode = await run();
}
