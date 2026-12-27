// What hook.mjs and tasks.mjs both read from a plan's pages: the design pages, the lists with each box's
// definition, a definition's Design: lines, and the texts given at a start, in full, so that `report` measures just
// what the hook sends. And what hook.mjs and said.mjs both know of the comparison after a compaction.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// A link's address, which may be in angle brackets, as one with a space or a bracket in it is.
const ADDRESS = String.raw`(<[^<>]*>|[^()\s]*)`;
export const address = (to) => to.replace(/^<(.*)>$/, '$1');
export const LINK = new RegExp(String.raw`\[((?:[^[\]]|\[[^\]]*\])+)\]\(${ADDRESS}\)`, 'g');
export const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
// Only a missing file reads as null; one that can't be read is an error.
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null; throw e; } };

// ---- design pages

// A page's title is its first "# " heading; what it covers is the first line of text under that, unless a heading is.
function page(root, file, depth) {
  const lines = (read(path.join(root, file)) ?? '').replace(/^\uFEFF/, '').replace(/^---\r?\n[\s\S]*?\n---[ \t]*(?=\r?\n|$)/, '')
    .replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/);
  let fence = false;
  const at = lines.findIndex((l) => {
    if (/^\s*(```|~~~)/.test(l)) fence = !fence;
    return !fence && /^#[ \t]+\S/.test(l);
  });
  if (at < 0) return { path: file, depth, title: '', covers: '' };
  const title = lines[at].replace(/^#[ \t]+/, '').replace(/[ \t]+#*[ \t]*$/, '');
  const next = lines.slice(at + 1).find((l) => l.trim())?.trim() ?? '';
  return { path: file, depth, title, covers: /^(#{1,6}(\s|$)|```|~~~)/.test(next) ? '' : next };
}

// The pages of plan/design/, each followed by those in the folder that has its name, and `bare`, the folders
// with no page of their name beside them. Paths are from the project's folder; depth goes by the folders.
export function design(root) {
  const pages = [], bare = [];
  const stat = (f) => fs.statSync(path.join(root, f), { throwIfNoEntry: false });
  // `inside` holds the real folders walked into, so that a link back to one of them ends there.
  const walk = (folder, depth, inside) => {
    const real = fs.realpathSync(path.join(root, folder));
    if (inside.includes(real)) return;
    const files = new Set(), folders = new Set();
    for (const name of fs.readdirSync(path.join(root, folder))) {
      if (name.startsWith('.')) continue;
      const s = stat(`${folder}/${name}`);
      if (s?.isDirectory()) folders.add(name);
      else if (s && name.endsWith('.md')) files.add(name.slice(0, -3));
    }
    for (const name of [...new Set([...files, ...folders])].sort()) {
      if (files.has(name)) pages.push(page(root, `${folder}/${name}.md`, depth));
      if (!folders.has(name)) continue;
      if (!files.has(name)) bare.push(`${folder}/${name}`);
      walk(`${folder}/${name}`, depth + 1, [...inside, real]);
    }
  };
  if (stat('plan/design')?.isDirectory()) walk('plan/design', 0, []);
  // A folder with no design page in it, at any depth, has nothing to file under one.
  return { pages, bare: bare.filter((folder) => pages.some((p) => p.path.startsWith(`${folder}/`))) };
}

// The pages above one, top first: those whose folder of the same name holds it. The page itself need not exist.
export const pagesAbove = (pages, file) => pages.filter((p) => file.startsWith(`${p.path.slice(0, -3)}/`));

// What a definition's Design: lines say, `values` being their text and `from` the page they are on: the design
// pages they link, the links that land on none, and whether one reads "none, {why}". Lines that give none of
// the three are nearly in the form, and count as no Design: line.
export function designLine(root, pages, from, values) {
  const linked = [], missing = [];
  let none = false;
  for (const value of values) {
    if (/^none,\s*\S/.test(value)) { none = true; continue; } // a link in the why is not a design page
    for (const [, , to] of value.matchAll(LINK)) {
      const file = decode(address(to).split('#')[0]);
      const at = path.relative(root, file ? path.resolve(path.dirname(from), file) : from).split(path.sep).join('/');
      if (pages.some((p) => p.path === at)) linked.push(at); else missing.push(address(to));
    }
  }
  return { linked, missing, none };
}

// ---- the lists and each box's definition

// Read as `read` reads, but a folder is no page either: a list's link may name one.
export const readFile = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(e.code)) return null; throw e; } };
export const relative = (root, f) => path.relative(root, f).split(path.sep).join('/');
const slug = (s) => s.replace(LINK, '$1').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').trim().replace(/ /g, '-');

// A box line is read loosely, so that one nearly in the form (STRICT) is named rather than skipped.
const MARK = '(?:[-*+]|\\d+[.)])';
export const BOX = new RegExp(`^(\\s*)${MARK}\\s*\\[([ xX]?)\\](?!\\()\\s*(?:\\[(.*)\\]\\(${ADDRESS}\\)|(.*?))\\s*$`);
const STRICT = /^\s*- \[[ xX]\] /;
// A line that reads as a Check: or a Try:, the two labels that can decide a tick, however it is written.
const NEARLY = new RegExp(`^\\s*(?:${MARK}\\s*)?[*_]*(?:check|try)[*_]*\\s*(?:\\([^)]*\\)\\s*)?[*_]*:`, 'i');

// A page's lines, each with its number and whether it is part of a fenced code block.
export function linesOf(text) {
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
export function sections(text) {
  const out = new Map(), seen = new Map();
  let cur = null, open = null; // the Where: or Design: line that an indented line under it goes on from
  for (const { l, i, fenced, unclosed } of linesOf(text)) {
    const h = !fenced && /^(#{1,6})\s+(.*?)\s*#*$/.exec(l);
    if (h) {
      open = null;
      const s = slug(h[2]), n = seen.get(s) ?? 0;
      seen.set(s, n + 1);
      cur = { anchor: n ? `${s}-${n}` : s, line: i, level: h[1].length, body: l, fields: {}, faults: [] };
      out.set(cur.anchor, cur);
    } else if (cur) {
      cur.body += `\n${l}`;
      if (fenced) { open = null; continue; }
      const f = /^\s*[-*] ([A-Z][\w ]*?):\s*(.*?)\s*$/.exec(l);
      const indent = l.search(/\S/);
      // It goes on until a blank line, a line indented no further, or one that starts a list item of its own.
      if (open && indent > open.indent && !new RegExp(`^\\s*${MARK}\\s`).test(l)) open.values.push(`${open.values.pop()} ${l.trim()}`);
      else open = null;
      if (f && f[2]) {
        (cur.fields[f[1]] ??= []).push(f[2]);
        if (f[1] === 'Where' || f[1] === 'Design') open = { values: cur.fields[f[1]], indent };
      }
      if (NEARLY.test(l)) cur.label ??= i;
      const how = misformed(l, f, unclosed);
      if (how) cur.faults.push({ line: i, how });
    }
  }
  return out;
}
export const first = (s) => s.values().next().value;
export const field = (n, name) => n.def?.fields[name] ?? [];
export const checksOf = (n) => field(n, 'Check').map((c) => c.replace(/^`(.*)`$/, '$1'));
// The paths a Where: or Code: line names: what is in backticks, or else the words between commas, but for the commas
// inside braces.
const betweenCommas = (v) => v.match(/(?:\{(?:[^{}]|\{[^{}]*\})*\}|[^,])+/g) ?? [];
export const paths = (values) => values.flatMap((v) => (v.includes('`') ? [...v.matchAll(/`([^`]+)`/g)].map((m) => m[1]) : betweenCommas(v)))
  .map((p) => path.posix.normalize(p.trim()).replace(/\/$/, '')).filter((p) => p !== '.');
// Those of them that can't be told from text after them, for want of backticks.
export const unmarked = (values) => values.filter((v) => !v.includes('`')).flatMap(betweenCommas)
  .map((p) => p.trim()).filter((p) => /\s/.test(p.replace(/\{[^{}]*\}/g, '')));
export const inside = (p, folders) => folders.some((f) => p === f || p.startsWith(`${f}/`));

const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The names one with {a,b} in it stands for. Braces with no comma between them are part of a name.
export function expanded(named) {
  const m = /\{([^{}]*,[^{}]*)\}/.exec(named);
  if (!m) return [named];
  return m[1].split(',').flatMap((one) => expanded(named.slice(0, m.index) + one.trim() + named.slice(m.index + m[0].length)));
}

// Whether a path a Where: line names holds a file, by being it or a folder over it. In the path * stays within one
// name, ** goes across folders, or through none, ? is one character and {a,b} is either. Square brackets are part
// of a name. path.matchesGlob isn't in every Node the plugin runs on.
const WILD = { '**/': '(?:[^/]*/)*', '**': '.*', '*': '[^/]*', '?': '[^/]' };
export function holds(named, file) {
  return expanded(named).some((one) => {
    const pattern = path.posix.normalize(one).replace(/\/$/, '')
      .split(/((?<![^/])\*\*\/|\*\*|\*|\?)/).map((s, i) => (i % 2 ? WILD[s] : literal(s))).join('');
    return new RegExp(`^${pattern}(/|$)`, 'u').test(file);
  });
}

// What a box's Check: lines name, each as a path from the project's folder: a file, a folder, a pattern with *, or
// a file with :line after it, which is left off.
export function checkPaths(root, n) {
  const names = [];
  let base = root, last = '';
  for (const word of checksOf(n).join(' ').split(/[\s'"();&|<>=$`]+/).filter(Boolean)) {
    const file = path.resolve(base, word.replace(/(:\d+)+$/, ''));
    if (last === 'cd') base = file;
    else if (!word.startsWith('-') && file !== root) names.push(relative(root, file));
    last = word;
  }
  return names;
}
// One of those as a pattern over such paths.
export const checkPattern = (named) => new RegExp(`^${named.split('**').map((s) => s.split('*').map(literal).join('[^/]*')).join('.*')}(/|$)`);
export const checkNames = (root, n) => checkPaths(root, n).map(checkPattern);

// plan/TASKS.md and every list it links, as a tree. `all` holds every box, children before parents.
export function load(root) {
  const rel = (f) => relative(root, f);
  const parsed = new Map(); // each page's sections, read once however many boxes link it
  const pageSections = (f) => {
    if (!parsed.has(f)) parsed.set(f, sections(readFile(f)));
    return parsed.get(f);
  };
  const top = { children: [] }, all = [], seen = new Set();
  const walk = (file, parent) => {
    seen.add(file);
    const stack = [{ indent: -1, node: parent }];
    for (const { l, i, fenced, unclosed } of linesOf(readFile(file))) {
      const m = !fenced && BOX.exec(l);
      if (!m) continue;
      const indent = m[1].length;
      while (stack.at(-1).indent >= indent) stack.pop();
      const above = stack.at(-1).node;
      const [to, anchor] = address(m[4] ?? '').split('#');
      const target = to ? path.resolve(path.dirname(file), to) : file;
      const isList = target !== file && path.basename(target) === 'TASKS.md';
      // `done` is the box as it was when the list was read.
      const n = { text: m[3] ?? m[5], link: m[4], done: /x/i.test(m[2]), list: file, line: i, children: [], parent: above === top ? null : above, dir: path.dirname(target), isList };
      n.page = isList ? path.join(n.dir, 'README.md') : target;
      if (m[4] !== undefined) n.def = isList ? first(pageSections(n.page)) : pageSections(n.page).get(decode(anchor ?? ''));
      n.noList = isList && readFile(target) === null;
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
    const page = [...pageSections(n.page).values()];
    const own = page.findIndex((s) => s.anchor === n.def.anchor);
    let i = own;
    do {
      const bad = page[i].faults[0] ?? (i > own && page[i].label !== undefined ? { line: page[i].label, how: 'move it up, above the smaller heading' } : null);
      if (bad) { n.fault = { at: `${rel(n.page)}:${bad.line + 1}`, how: bad.how }; break; }
    } while (page[++i] && page[i].level > Math.max(n.def.level, 2) && !linked.has(`${n.page}#${page[i].anchor}`));
  }
  return { top, all };
}

// ---- the texts given at a start

// Claude Code replaces a longer hook text with a short preview and tells nobody.
export const LIMIT = 10000;
// Printed with forward slashes, on Windows too, as tasks.mjs prints it.
export const tasks = fileURLToPath(new URL('tasks.mjs', import.meta.url)).split(path.sep).join('/');

// The outline's first section, '' when it has none, or null in a project with no plan/TASKS.md, which gets no text.
export function purposeOf(root) {
  if (read(path.join(root, 'plan', 'TASKS.md')) === null) return null;
  return read(path.join(root, 'plan', 'outline.md'))?.split(/^##[ \t].*$/m)[1]?.trim() ?? '';
}
export const purposeText = (purpose) => [...(purpose ? ['leading-projects: this project is for:', purpose, ''] : []), `To see what is done and what is open: node "${tasks}" report`].join('\n');

const OPENING = [
  "leading-projects: this project's design pages, listed below, say how each part works as decided, whether or not it is built yet; the task lists say what is built. Before you design or change anything, read in full, with the Read tool, the design page for that piece and every page above it. A page is above each page in the folder that has its name. Paths are from the project's folder.",
  'On a page, what is unmarked is decided. A "Working choice" goes ahead and can be overturned. "Not decided" means stop and ask.',
  'No page overrules one above it: where two disagree, stop and ask. Where a document outside the repository disagrees, the design page holds.',
  "What no design page, story or definition settles isn't decided either: stop and ask.",
  'To ask, an agent reports the question to the lead, and the lead asks whoever owns it, the architect or the product owner.',
];
export const treeLine = (p, covers) => `${'  '.repeat(p.depth)}- ${p.path}${p.title ? `: ${p.title}` : ''}${covers && p.covers ? ` — ${p.covers}` : ''}`;
// `note` says what a shortened tree has left out.
export const treeText = (pages, { covers = true, note } = {}) => [...OPENING, ...(note ? [note] : []), '', ...pages.map((p) => treeLine(p, covers))].join('\n');

// ---- the comparison after a compaction
//
// What hook.mjs and said.mjs both know of it. A session's notes are kept outside the project, under Claude Code's
// config folder, which a command run with Bash finds as a hook does; the plugin's data folder only a hook is told.
// They go by the name of the session's record, and hold numbers, agents' file names and a failure's reason, never
// anyone's words:
//   {session}.compacted   the mark of the lead's last compaction, written by the hook
//   {session}.reading     what said.mjs last read: where it started, and how far into each agent's record it got
//   {session}.compared    how far said.mjs was told the comparison got: {lines, time, mark, agents}
//   {session}.failed      why the instructions for a summary failed, until the person has been told

export const notesFolder = () => path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'leading-projects', 'compared');
export const noteFile = (record, kind) => path.join(notesFolder(), `${path.basename(record, '.jsonl').replace(/[^\w-]/g, '_')}.${kind}`);
export const readNote = (record, kind) => read(noteFile(record, kind));
export function writeNote(record, kind, text) {
  const file = noteFile(record, kind), tmp = `${file}.tmp-${process.pid}`;
  fs.mkdirSync(notesFolder(), { recursive: true });
  try { fs.writeFileSync(tmp, text); fs.renameSync(tmp, file); } finally { fs.rmSync(tmp, { force: true }); }
}
// {lines, time, mark}; a note that is lost or garbled reads as none, and the comparison starts again.
export function comparedTo(record) {
  const text = readNote(record, 'compared');
  try {
    const n = JSON.parse(text);
    if (Number.isInteger(n?.lines) && Number.isInteger(n.time) && Number.isInteger(n.mark)) return n;
  } catch { /* garbled */ }
  return null;
}

// A command for said.mjs, to paste as it stands into sh, and into PowerShell for any path that needs no escaping.
const quoted = (p) => (/["$`\\]/.test(p) ? `'${p.replaceAll("'", "'\\''")}'` : `"${p}"`);
const said = fileURLToPath(new URL('said.mjs', import.meta.url)).split(path.sep).join('/');
export const saidCommand = (record, { compared, rest = [] } = {}) =>
  ['node', quoted(said), ...(compared ? ['compared'] : []), quoted(record.split(path.sep).join('/')), ...rest].join(' ');
