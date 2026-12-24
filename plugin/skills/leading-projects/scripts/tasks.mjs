#!/usr/bin/env node
// Each line of a TASKS.md list is a box and a statement linked to the section that defines it.
// The box is the only record of done: this script ticks it when its check passes.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const WINDOWS = process.platform === 'win32';
const USAGE = 'usage: tasks.mjs report [component] | check | check "{statement}" | tried "{statement}"\nA statement is one argument, in quotes, without its backticks.';
// A box line is read loosely, so that one nearly in the form (STRICT) is named rather than skipped.
const MARK = '(?:[-*+]|\\d+[.)])';
const BOX = new RegExp(`^(\\s*)${MARK}\\s*\\[([ xX]?)\\](?!\\()\\s*(?:\\[(.*)\\]\\(([^()\\s]*)\\)|(.*?))\\s*$`);
const STRICT = /^\s*- \[[ xX]\] /;
const LINK = /\[((?:[^[\]]|\[[^\]]*\])+)\]\(([^()\s]*)\)/g;
// A line that reads as a Check: or a Try:, the two labels that can decide a tick, however it is written.
const NEARLY = new RegExp(`^\\s*(?:${MARK}\\s*)?[*_]*(?:check|try)[*_]*\\s*(?:\\([^)]*\\)\\s*)?[*_]*:`, 'i');
let root, shell; // the project's folder, and what runs its checks (null: nothing can)

// ---- reading the plan

const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(e.code)) return null; throw e; } };
const rel = (f) => path.relative(root, f).split(path.sep).join('/');
const slug = (s) => s.replace(LINK, '$1').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').trim().replace(/ /g, '-');
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

// A page's lines, each with its number and whether it is part of a fenced code block.
function linesOf(text) {
  let fence = null, opened = 0;
  const lines = (text ?? '').replace(/^\uFEFF/, '').split('\n').map((line, i) => {
    const l = line.replace(/\r$/, ''), m = /^\s*(```|~~~)/.exec(l), fenced = fence !== null || m !== null;
    if (m && fence === null) [fence, opened] = [m[1], i];
    else if (m && fence === m[1]) fence = null;
    return { l, i, fenced };
  });
  // A fence that never closes hides nothing: what follows is read, and marked.
  if (fence !== null) for (const x of lines.slice(opened + 1)) Object.assign(x, { fenced: false, unclosed: true });
  return lines;
}

// How to put right a line that reads as a Check: or a Try:, or null when it is in the form.
function misformed(l, f, unclosed) {
  if (!NEARLY.test(l)) return null;
  const [, label, value] = f || [];
  if (unclosed) return 'close the code fence above it';
  if (label !== 'Check' && label !== 'Try') return 'write it as "- Check: ..." or "- Try: ...", under the statement\'s own heading';
  if (label === 'Try' && !value) return 'write what a person is to try after the colon';
  if (label === 'Try') return null;
  if (/^`*\s*(#|`*$)/.test(value)) return 'write the command that proves it, or take the line out';
  return value.startsWith('`') && !/^`[^`]*`$/.test(value) ? 'write one command to a Check: line, alone in its backticks' : null;
}

// A page's sections by anchor, as GitHub makes them: the heading, its text, its `- Label: value` lines, and those nearly so.
function sections(text) {
  const out = new Map(), seen = new Map();
  let cur = null;
  for (const { l, i, fenced, unclosed } of linesOf(text)) {
    const h = !fenced && /^(#{1,6})\s+(.*?)\s*#*$/.exec(l);
    if (h) {
      const s = slug(h[2]), n = seen.get(s) ?? 0;
      seen.set(s, n + 1);
      cur = { anchor: n ? `${s}-${n}` : s, line: i, level: h[1].length, body: l, fields: {}, faults: [] };
      out.set(cur.anchor, cur);
    } else if (cur) {
      cur.body += `\n${l}`;
      if (fenced) continue;
      const f = /^\s*[-*] ([A-Z][\w ]*?):\s*(.*?)\s*$/.exec(l);
      if (f && f[2]) (cur.fields[f[1]] ??= []).push(f[2]);
      if (NEARLY.test(l)) cur.label ??= i;
      const how = misformed(l, f, unclosed);
      if (how) cur.faults.push({ line: i, how });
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
    for (const { l, i, fenced, unclosed } of linesOf(read(file))) {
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
      const how = unclosed ? 'close the code fence above it' : !STRICT.test(l) ? 'start it with "- " and its box, as the other lines do'
        : to && fs.statSync(target, { throwIfNoEntry: false })?.isDirectory() ? 'change its link, which names a folder, to a TASKS.md or a section' : null;
      if (how) n.fault = { at: `${rel(file)}:${i + 1}`, how };
      above.children.push(n);
      stack.push({ indent, node: n });
      if (isList && !seen.has(target)) walk(target, n);
    }
  };
  walk(path.join(root, 'plan', 'TASKS.md'), top);
  const add = (n) => { n.children.forEach(add); all.push(n); };
  top.children.forEach(add);
  // A definition's faults include those under its smaller headings, where no box's own definition begins.
  const linked = new Set(all.filter((n) => n.def).map((n) => `${n.page}#${n.def.anchor}`));
  for (const n of all) {
    if (n.fault || !n.def) continue;
    const page = [...sections(read(n.page)).values()];
    const own = page.findIndex((s) => s.anchor === n.def.anchor);
    let i = own;
    do {
      const bad = page[i].faults[0] ?? (i > own && page[i].label !== undefined ? { line: page[i].label, how: 'move it up, above the smaller heading' } : null);
      if (bad) { n.fault = { at: `${rel(n.page)}:${bad.line + 1}`, how: bad.how }; break; }
    } while (page[++i] && page[i].level > Math.max(n.def.level, 2) && !linked.has(`${n.page}#${page[i].anchor}`));
  }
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
  const is = (l) => states(n, BOX.exec(l ?? ''));
  const i = is(lines[n.line]) ? n.line : lines.findIndex(is);
  return { lines, i, ticked: i >= 0 && isTick(BOX.exec(lines[i])) };
}
const states = (n, m) => Boolean(m) && (m[3] ?? m[5]) === n.text && m[4] === n.link;
const isTick = (m) => /x/i.test(m[2]);
const ticked = (n) => lineOf(n).ticked;
function setTick(n, on) {
  return locked(n.list, () => {
    const { lines, i } = lineOf(n);
    if (i < 0) return false;
    lines[i] = lines[i].replace(/\[[ xX]?\]/, `[${on ? 'x' : ' '}]`);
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

// git is run as the shell is, so that the Git beside a shell serves where git isn't on PATH.
const git = (...args) => { const r = spawnSync('git', args, { cwd: root, env: shell?.env, encoding: 'utf8', maxBuffer: 1 << 26 }); return r.status === 0 ? r.stdout : null; };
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
// The hook's meaning of a check file; plugin/hooks/hook.mjs has a copy.
const isCheckFile = (f) => /(^|\/)(checks|tests?|__tests__)\/|\.feature$|\.(test|spec)\.|_test\./.test(f);
// What has changed since a commit in what a box means: its definition's section, or a file its check names.
// With `notCode`, a named file inside the component's code counts as code, unless it is a check file.
function changedSince(n, commit, notCode) {
  if (n.def) {
    const old = git('show', `${commit}:./${rel(n.page)}`);
    const was = old === null ? undefined : n.isList ? first(sections(old)) : sections(old).get(n.def.anchor);
    if (was?.body.trim() !== n.def.body.trim()) return 'its definition changed';
  }
  const code = notCode ? codeOf(n) : [];
  const file = namedChanged(n, changedFiles(commit)).find((f) => isCheckFile(f) || !inside(f, code));
  return file ? `${file}, which its check names, changed` : null;
}
const inGit = () => git('rev-parse', '--git-dir') !== null;
const openIn = (n, commit) => linesOf(git('show', `${commit}:./${rel(n.list)}`)).some(({ l, fenced }) => {
  const m = !fenced && BOX.exec(l);
  return states(n, m) && !isTick(m);
});
// Why the tick on a box that needs a try doesn't stand, or null. A try counts from the commit where this statement,
// with its link, went from open to ticked, wherever its line has moved since; while that isn't committed, from HEAD.
function stale(n) {
  if (!inGit()) return null;
  let at = 'HEAD';
  if (!openIn(n, at)) {
    const line = n.link === undefined ? n.text : `[${n.text}](${n.link})`;
    at = git('log', '-1', '--format=%H', `-S[x] ${line}`, '--', rel(n.list))?.trim();
    if (!at || !openIn(n, `${at}^`)) return 'git shows no commit where it went from open to ticked';
  }
  const why = changedSince(n, at, true);
  return why && `${why} since it was tried`;
}

// The branch's own changes, when LP_AFFECTED holds the build tool's command and this isn't main.
// null means every ticked box is rerun; `note` says why when that wasn't to be expected.
function branch() {
  const command = process.env.LP_AFFECTED;
  if (!command) return null;
  const head = git('rev-parse', 'HEAD')?.trim(), at = git('symbolic-ref', '--short', '-q', 'HEAD')?.trim();
  const main = ['main', 'origin/main'].find((b) => git('rev-parse', '--verify', '-q', b) !== null);
  if (at === 'main' || (!at && main && git('rev-parse', main)?.trim() === head)) return null;
  if (!shell) return { note: `Couldn't tell what this branch changed: ${NO_SHELL}` }; // only report gets here
  const base = main && git('merge-base', 'HEAD', main)?.trim();
  if (!base) return { note: 'LP_AFFECTED is set, but git finds no point where this branch left main.' };
  const r = spawnSync(shell.file, ['-c', command], { cwd: root, env: shell.env, encoding: 'utf8', maxBuffer: 1 << 26, timeout: limit().ms });
  if (r.status !== 0) return { note: `The LP_AFFECTED command failed: ${command}\n${(r.stderr || r.error?.message || '').trim().slice(-500)}` };
  const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
  const slashed = (p) => (WINDOWS ? p.replaceAll('\\', '/') : p); // a build tool there may print either
  const hit = new Set(r.stdout.split('\n').map((l) => slashed(l.trim())).filter(Boolean)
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

const NO_SHELL = `the shell "sh" could not be started. Way through: ${WINDOWS ? 'install Git for Windows (https://git-scm.com/downloads/win), or where it is installed, set CLAUDE_CODE_GIT_BASH_PATH to its bin\\bash.exe; then start a new session' : 'put "sh" on PATH, then run this again'}.`;

// The first shell that starts, with the environment to start it in; null when none does. On Windows it is Git
// for Windows' own sh, found through git, because a default install puts git on PATH and leaves sh off it.
// bash is never looked up on PATH: there it can start WSL. setup.mjs has a shorter copy.
function lookForShell() {
  const files = [];
  if (WINDOWS) {
    if (process.env.CLAUDE_CODE_GIT_BASH_PATH) files.push(process.env.CLAUDE_CODE_GIT_BASH_PATH);
    const r = spawnSync('git', ['--exec-path'], { encoding: 'utf8' });
    if (r.status === 0) {
      // git prints {Git}/mingw64/libexec/git-core, with clangarm64 or mingw32 in place of mingw64 on some.
      const top = path.join(r.stdout.trim(), '..', '..', '..');
      // bin\sh.exe puts Git's tools, such as grep, on PATH itself. The cut-down Git has only usr\bin\sh.exe.
      files.push(path.join(top, 'bin', 'sh.exe'), path.join(top, 'usr', 'bin', 'sh.exe'));
    }
  }
  // A shell counts only if it runs what it is given: a program that just exits 0 would tick every box.
  const file = files.concat('sh').find((f) => spawnSync(f, ['-c', 'exit 7']).status === 7);
  if (!file) return null;
  // A shell found by its path brings its folder, so that the tools beside it are found.
  const env = file === 'sh' ? process.env : { ...process.env, PATH: `${path.dirname(file)}${path.delimiter}${process.env.PATH}` };
  return { file, env };
}

// LP_CHECK_SECONDS, a whole number of seconds above zero; 120 when it isn't set.
function limit() {
  const raw = process.env.LP_CHECK_SECONDS || '120';
  const ok = /^[1-9]\d*$/.test(raw);
  const secs = ok ? Number(raw) : 120;
  return { secs, ms: Math.min(secs * 1000, 2 ** 31 - 1), note: ok ? null : `LP_CHECK_SECONDS "${raw}" is ignored: it is not a whole number of seconds above zero, so the limit is 120 s.` };
}

// Stopping a check stops everything it started. It runs in its own process group, which is signalled; Windows
// has no such group, and there taskkill follows what the shell started.
let running = null;
const stopRunning = () => {
  if (!running) return;
  if (WINDOWS) spawnSync('taskkill', ['/pid', String(running), '/t', '/f']);
  else try { process.kill(-running, 'SIGKILL'); } catch { /* already gone */ }
};
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { stopRunning(); process.exit(130); });

function runOne(command) {
  return new Promise((resolve) => {
    let output = '', stopped = false, done = false;
    // On Windows, detached would give the check a console window of its own.
    const c = spawn(shell.file, ['-c', command], { cwd: root, env: shell.env, detached: !WINDOWS, stdio: ['ignore', 'pipe', 'pipe'] });
    running = c.pid;
    const finish = (status, why, unstarted) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      running = null;
      c.stdout.destroy();
      c.stderr.destroy();
      resolve({ ok: status === 0 && !stopped, stopped, why, output, unstarted });
    };
    for (const stream of [c.stdout, c.stderr]) stream.on('data', (d) => { output = (output + d).slice(-1500); });
    const timer = setTimeout(() => { stopped = true; stopRunning(); setTimeout(finish, 1000, null).unref(); }, limit().ms);
    c.on('error', (e) => finish(null, null, `the shell "${shell.file}" could not be started (${e.message})`));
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

// A command as a person can paste it into sh or PowerShell. A statement goes without its backticks, which
// PowerShell reads as its own escape, so `check` and `tried` take one with them or without.
const bare = (s) => s.replaceAll('`', '');
const quoted = (s) => `"${s.replace(/["\\$`]/g, '\\$&')}"`;
const pasted = (verb, statement) => `node ${quoted(fileURLToPath(import.meta.url).split(path.sep).join('/'))} ${verb} ${quoted(bare(statement))}`;

// Why a box can't be ticked, whatever its check would say.
function barred(n) {
  if (n.fault) return `${n.fault.at} is nearly in the form. Fix it: ${n.fault.how}`;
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
  const named = new Set(statement === undefined ? [] : all.filter((n) => bare(n.text) === bare(statement)));
  if (statement !== undefined && !named.size) {
    console.log(`not run: no box states "${statement}". Way through: give the statement as its list has it, without its backticks; \`report\` shows them.`);
    return 1;
  }
  if (tried) {
    const why = named.size > 1 ? 'more than one box states it, and a try is of one. Reword one of them.'
      : !field([...named][0], 'Try').length && ![...named][0].fault ? `it has no Try: line, so its check alone ticks it. To tick it, run: ${pasted('check', statement)}` : null;
    if (why) { console.log(`not ticked: "${statement}": ${why}`); return 1; }
  }
  // Settled before anything is run, because with no shell no box may be ticked or cleared, for any reason.
  shell = lookForShell();
  if (!shell) { console.log(`not run, so no box was ticked or cleared: ${NO_SHELL}`); return 1; }
  const on = statement === undefined ? branch() : null;
  if (on?.note) console.log(`${on.note}\nSo every ticked box is rerun.`);
  const rerun = new Map(); // each ticked box a plain check reruns, with why
  if (statement === undefined) for (const n of all) {
    if (!ticked(n)) continue;
    // What can't stand is looked at even on a branch that changes nothing under it.
    const why = !on?.why ? '' : openUnder(n).length ? 'a box under it is open' : n.fault ? 'a line of it is nearly in the form' : on.why(n);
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
    // No check ran, so nothing is known about the box.
    if (r.unstarted) { fail(`not run: "${n.text}": ${r.unstarted}, so its tick is left as it was. Way through: run this again.`); return; }
    ran.push({ n, secs: r.secs });
    if (!r.ok) {
      const c = clear(n);
      if (r.stopped) fail(`${overLimit(n, r)}${c}`);
      else {
        const output = r.output.trimEnd();
        fail(`failed: "${n.text}": its check ${r.why}.${c} Way through: fix it, then run: ${pasted('check', n.text)}${output && `\n${output.replace(/^/gm, '    ')}`}`);
      }
      return;
    }
    const since = openUnder(n); // another run may have cleared one while this check ran
    if (since.length) { fail(`not ticked: "${n.text}": it waits on ${names(since)}.${clear(n)}`); return; }
    const reason = rerun.get(n) ? ` (${rerun.get(n)})` : '';
    const attempt = field(n, 'Try').join('; ');
    if (tried && named.has(n)) {
      if (!tick(n)) return;
      // Unless git holds the box open, this tick reads as an old one, or none, and the try would pass for that.
      const why = !openIn(n, 'HEAD') && stale(n);
      if (why) { fail(`not ticked: "${n.text}": ${why}.${clear(n)} Way through: commit the lists with the box open, then run tried again.`); return; }
      console.log(`tried, ticked: "${n.text}". Commit it now, saying what the person said.`);
    } else if (attempt) {
      const why = was && stale(n);
      if (why) console.log(`passed: "${n.text}", but ${why}.${clear(n)} A person tries it again: ${attempt}`);
      else if (was) console.log(`passed: "${n.text}"${reason}`);
      else console.log(`passed: "${n.text}", open until a person tries it: ${attempt}\n  Once they say it works, run: ${pasted('tried', n.text)}`);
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
  let untold = false; // a try's check couldn't run
  shell = lookForShell();
  const on = branch();
  // With no shell, check reruns nothing, so the note stands alone.
  if (on?.note) changed.push(shell ? `${on.note}\nSo what this branch changed isn't known; \`check\` reruns every ticked box.` : on.note);
  let { note } = limit();
  for (const n of shown) {
    const listed = `${rel(n.list)}:${n.line + 1}`;
    const defined = n.def ? `${rel(n.page)}:${n.def.line + 1}` : listed;
    const flag = (where, what) => wrong.push(`${where}  "${n.text}" ${what}`);
    if (n.children.length === 1) {
      // A component may hold a single task. A single feature there goes, and its tasks stay.
      const [only] = n.children, task = !only.children.length && !only.isList;
      if (!n.isList) flag(listed, `has one child, "${only.text}". Move the child up.`);
      else if (!task) flag(listed, `has one child, the feature "${only.text}". Take the feature out and put its tasks directly in the component.`);
    }
    if (n.noList) flag(listed, "links to a list that isn't there. Write it, or fix the link.");
    if (n.fault) flag(n.fault.at, `is nearly in the form there. Fix it: ${n.fault.how}.`);
    if (!n.def) { if (!n.fault) flag(listed, 'links to no section. Fix the link, or add the section.'); }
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
      if (!shell) { untold = true; continue; }
      if (note) { console.log(note); note = null; }
      const r = await runCheck(n);
      if (r.ok) waiting.push(`"${n.text}": ${field(n, 'Try').join('; ')}`);
      else if (r.stopped) waiting.push(overLimit(n, r));
    }
  }
  // Every project has components, so the top list holds nothing else. This is only said: check and tried work
  // on any list. A line whose link lands on nothing is reported for that above.
  if (!component && all.some((n) => rel(n.list) === 'plan/TASKS.md' && !n.isList && n.def)) {
    wrong.push("plan/TASKS.md  holds lines that aren't components. Move them to plan/components/{component}/.");
  }
  for (const f of unlinked) wrong.push(`plan/components/${f}/  is a component folder plan/TASKS.md doesn't link. Add its line, or remove the folder.`);

  const part = (title, lines) => { if (lines.length) console.log(`\n${title}\n${lines.join('\n')}`); };
  part('Waiting for a try:', waiting);
  if (untold) console.log(`\nCouldn't tell which boxes wait for a try: ${NO_SHELL}`);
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
    // A linked worktree holds its own branch's files, so a plan above it goes with other code.
    if (/^gitdir:.*[\\/]worktrees[\\/][^\\/]+$/.test(read(path.join(d, '.git'))?.trim() ?? '')) return { why: `No project: there is no plan/TASKS.md in ${process.cwd()} or any folder above it, up to the top of its git worktree. Nothing was done. A worktree holds its own branch's files: bring the plan onto this branch, or run this in a checkout that has it.` };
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
