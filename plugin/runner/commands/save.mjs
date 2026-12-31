// save {message}: commits the system's docs/, contracts/, tasks/ and tools/, with the message it
// is given, and nothing else. Before it commits, it says which pages moved, were split or went
// away, with each one's path before and after; the links the change broke; and any file in those
// folders that git ignores. tasks/OVERVIEW.md, which status writes, it leaves out. It mentions changes elsewhere in the top folder, and leaves them as
// they are, staged or not. The commit is printed last, so that if it is interrupted before the
// commit, running it again finds the same change and says the same.
//
// What counts as a move is found from the pages' contents, front matter left out: a new page
// came from an old one when at least half of the new page is lines the old one lost, or when at
// least half of a page that went is in the new one. An old page that went to two or more new
// ones, or kept part of itself and lost the rest to a new one, was split.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { refusalText } from '../task-work.mjs';

const FOLDERS = ['docs', 'contracts', 'tasks', 'tools'];
const named = 'docs/, contracts/, tasks/ and tools/';
const inFolders = (p) => FOLDERS.includes(p.split('/')[0]);
// The overview is written again by status each time, and holds one computer's sessions, so it is
// never saved, and isn't named among what git ignores, whether the project ignores it or not.
const OVERVIEW = 'tasks/OVERVIEW.md';
const notOverview = `:(exclude)${OVERVIEW}`;

// Git in the system's own repository: variables that would point it at another one, as a git hook
// sets them, are left out.
const located = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_COMMON_DIR', 'GIT_PREFIX', 'GIT_NAMESPACE'];
const baseEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !located.includes(k)));

function git(root, args, { env = {}, input, buffer = false } = {}) {
  const r = spawnSync('git', args, { cwd: root, env: { ...baseEnv, ...env }, input,
    encoding: buffer ? null : 'utf8', maxBuffer: 1 << 30 });
  if (r.error) throw r.error;
  return r;
}
function must(root, args, opts) {
  const r = git(root, args, opts);
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout;
}
const split0 = (s) => s.split('\0').filter((x) => x !== '');

// Every refusal of save comes before its commit, so nothing has changed.
function refuse(why, ...ways) {
  console.error(`\n${refusalText({ stopped: 'nothing was saved', changed: 'Nothing has changed.', why, ways })}`);
  return 1;
}

export default async function save(args, { root }) {
  const message = args.join(' ').trim();
  if (!message) {
    refuse('no message was given to commit with.', 'run save "{message}", saying what changed and why.');
    return 2;
  }
  const top = git(root, ['rev-parse', '--show-toplevel']);
  if (top.status !== 0 || fs.realpathSync(top.stdout.trim()) !== fs.realpathSync(root)) {
    return refuse(`${root} isn't the top folder of a git repository, so there is nothing to commit the pages in. ` +
      'The system\'s top folder should be a repository of its own: run git init there. Nothing was saved.');
  }

  // A merge, cherry-pick or revert under way, or files still in conflict: adding them would mark
  // their conflict as resolved, markers and all, so nothing is touched.
  const underWay = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply']
    .filter((f) => fs.existsSync(path.resolve(root, git(root, ['rev-parse', '--git-path', f]).stdout.trim())));
  const conflicted = [...new Set(split0(must(root, ['ls-files', '-z', '-u'])).map((e) => e.slice(e.indexOf('\t') + 1)))];
  if (underWay.length || conflicted.length) {
    const what = { MERGE_HEAD: 'a merge', CHERRY_PICK_HEAD: 'a cherry-pick', REVERT_HEAD: 'a revert', 'rebase-merge': 'a rebase', 'rebase-apply': 'a rebase' }[underWay[0]] || 'a merge';
    return refuse(`git is in the middle of ${what}${conflicted.length ? `, with ${conflicted.join(', ')} still in conflict` : ''}, ` +
      'and saving now would mark what is in conflict as resolved, markers and all. Finish it, by resolving each conflict and committing, ' +
      'or abort it (git merge --abort, git rebase --abort, git cherry-pick --abort or git revert --abort), then save. Nothing was saved.');
  }

  const head = git(root, ['rev-parse', '--verify', '-q', 'HEAD^{commit}']).stdout.trim() || null;
  const emptyTree = must(root, ['hash-object', '-t', 'tree', '--stdin'], { input: '' }).trim();
  const before = head ? must(root, ['rev-parse', `${head}^{tree}`]).trim() : emptyTree;
  const beforeFiles = files(root, before);
  // git refuses an exclusion of a path it already ignores, as if it were asked to add it.
  const leaveOut = git(root, ['check-ignore', '-q', OVERVIEW]).status === 0 ? [] : [notOverview];
  const onDisk = FOLDERS.filter((f) => fs.existsSync(path.join(root, f)) || [...beforeFiles.keys()].some((p) => p.startsWith(`${f}/`)));

  // What the commit will hold: the last commit, with the four folders as they are on disk,
  // worked out in an index of its own so that the repository's is left alone until the commit.
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'save-'));
  let after;
  try {
    const env = { GIT_INDEX_FILE: path.join(scratch, 'index') };
    must(root, head ? ['read-tree', head] : ['read-tree', '--empty'], { env });
    if (onDisk.length) must(root, ['add', '-A', '--', ...onDisk, ...leaveOut], { env });
    after = must(root, ['write-tree'], { env }).trim();
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
  const afterFiles = files(root, after);
  // A repository of its own inside the four folders would be committed as a pointer, without its files.
  const nested = [...afterFiles.gitlinks].filter(([p, sha]) => beforeFiles.gitlinks.get(p) !== sha).map(([p]) => p);
  if (nested.length) {
    return refuse(`${nested.join(', ')} ${nested.length === 1 ? 'is a git repository' : 'are git repositories'} of its own, ` +
      'and git would commit only a pointer to it, not its files. Move it out of the folder, or remove its .git folder if its files belong here, then save. Nothing was saved.');
  }

  // The change, file by file.
  const raw = split0(must(root, ['diff-tree', '-r', '-z', '--no-renames', '--raw', before, after]));
  const changes = [];
  for (let i = 0; i < raw.length; i += 2) {
    const [, , oldSha, newSha, status] = raw[i].split(' ');
    changes.push({ status: status[0], path: raw[i + 1], oldSha, newSha });
  }

  // Elsewhere in the top folder, and what git ignores in the four folders.
  const elsewhere = otherChanges(root);
  const ignored = ignoredIn(root, onDisk);

  const out = [];
  if (changes.length === 0) {
    out.push(`Nothing to save: ${named} are as they were last committed.`);
    report(out, { elsewhere, ignored });
    console.log(out.join('\n'));
    return 0;
  }

  // Contents, read once each.
  const shas = new Set();
  for (const c of changes) { if (c.status !== 'A') shas.add(c.oldSha); if (c.status !== 'D') shas.add(c.newSha); }
  for (const [p, sha] of [...beforeFiles, ...afterFiles]) if (p.endsWith('.md')) shas.add(sha);
  const blobs = readBlobs(root, [...shas]);

  const moves = findMoves(root, changes, blobs, elsewhere);
  const broken = brokenLinks(root, { beforeFiles, afterFiles, blobs, moves });

  const changed = changes.length;
  out.push(`Saving ${changed} file${changed === 1 ? '' : 's'} in ${named}.`);
  report(out, { moves, broken, elsewhere, ignored });
  console.log(out.join('\n'));

  // The commit: only the four folders, whatever else is staged.
  const known = FOLDERS.filter((f) => [...beforeFiles.keys(), ...afterFiles.keys()].some((p) => p.startsWith(`${f}/`)));
  const add = git(root, ['add', '-A', '--', ...onDisk, ...leaveOut]);
  const commit = add.status === 0 ? git(root, ['commit', '-q', '-m', message, '--', ...known, ...leaveOut]) : add;
  if (commit.status !== 0) {
    return refuse(`git didn't commit, so nothing was saved. What it said:\n${(commit.stderr + commit.stdout).trim()}\n` +
      'Put right what it names, and save again.');
  }
  const sha = must(root, ['rev-parse', '--short', 'HEAD']).trim();
  const tree = must(root, ['rev-parse', 'HEAD^{tree}']).trim();
  console.log(`\nSaved as ${sha}: ${message.split('\n')[0]}`);
  if (tree !== after) {
    console.log('What was committed differs from what is listed above: a file changed while it saved, or a hook of the repository changed it. ' +
      'git show HEAD gives what was committed.');
  }
  return 0;
}

// Every file in a tree, as path → blob, and in `gitlinks`, each repository it points to.
function files(root, tree) {
  const map = new Map();
  map.gitlinks = new Map();
  for (const entry of split0(must(root, ['ls-tree', '-r', '-z', tree]))) {
    const tab = entry.indexOf('\t');
    const [, type, sha] = entry.slice(0, tab).split(' ');
    if (type === 'blob') map.set(entry.slice(tab + 1), sha);
    if (type === 'commit') map.gitlinks.set(entry.slice(tab + 1), sha);
  }
  return map;
}

function readBlobs(root, shas) {
  const map = new Map();
  if (!shas.length) return map;
  const buf = must(root, ['cat-file', '--batch'], { input: shas.join('\n') + '\n', buffer: true });
  let at = 0;
  for (const sha of shas) {
    const nl = buf.indexOf(10, at);
    const header = buf.subarray(at, nl).toString();
    at = nl + 1;
    if (header.endsWith(' missing')) continue;
    const size = Number(header.split(' ')[2]);
    map.set(sha, buf.subarray(at, at + size).toString('utf8'));
    at += size + 1;
  }
  return map;
}

// Changes outside the four folders, from git status: each { path, what, isNew }. A rename that
// git has staged is taken as its two halves, since save may commit one and not the other.
function otherChanges(root) {
  const list = split0(must(root, ['status', '--porcelain=v1', '-z']));
  const result = [];
  const add = (p, what, staged, isNew) => { if (!inFolders(p)) result.push({ path: p, what: staged ? `${what}, staged` : what, isNew }); };
  for (let i = 0; i < list.length; i++) {
    const xy = list[i].slice(0, 2);
    const p = list[i].slice(3);
    if (xy[0] === 'R' || xy[0] === 'C') {
      const from = list[++i];
      add(p, inFolders(from) ? `new, staged as moved from ${from}` : 'new', !inFolders(from), true);
      if (xy[0] === 'R') add(from, inFolders(p) ? `removed, staged as moved to ${p}` : 'removed', !inFolders(p), false);
      continue;
    }
    const staged = xy[0] !== ' ' && xy[0] !== '?';
    const what = xy === '??' ? 'new' : xy.includes('D') ? 'removed' : xy[0] === 'A' ? 'new' : 'changed';
    add(p, what, staged, xy === '??' || xy[0] === 'A');
  }
  return result;
}

// What git ignores in the four folders, with the rule that ignores it: each { path, rule }.
function ignoredIn(root, folders) {
  if (!folders.length) return [];
  const paths = split0(must(root, ['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory', '--', ...folders]));
  if (!paths.length) return [];
  const r = split0(git(root, ['check-ignore', '-z', '-v', '--stdin'], { input: paths.join('\0') + '\0' }).stdout);
  const found = [];
  for (let i = 0; i + 3 < r.length; i += 4) found.push({ rule: `${r[i]} line ${r[i + 1]}, ${r[i + 2]}`, path: r[i + 3] });
  // A folder that is listed holds what is under it. A hidden file that isn't a page, such as one a file browser leaves, isn't named;
  // a hidden page or folder is.
  return found.filter((f) => !found.some((g) => g !== f && g.path.endsWith('/') && f.path.startsWith(g.path)))
    .filter((f) => f.path !== OVERVIEW && !(/^\./.test(path.posix.basename(f.path)) && !f.path.endsWith('.md')));
}

// A page's lines, front matter left out, as a bag of line → count.
function bag(text) {
  let body = text.replace(/\r\n/g, '\n');
  if (body.startsWith('---\n')) {
    const end = body.indexOf('\n---\n', 3);
    if (end >= 0) body = body.slice(end + 5);
  }
  // Headings, a table's head and rule, and lines with no words are the shape pages of a kind share,
  // not what one says, so a page written from the same form isn't taken for a move.
  const b = new Map();
  const lines = body.split('\n').map((l) => l.trim());
  const rule = (l) => /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/.test(l);
  lines.forEach((t, i) => {
    if (!t || /^#{1,6}\s/.test(t) || rule(t) || rule(lines[i + 1] || '') || !/[\p{L}\p{N}]/u.test(t)) return;
    b.set(t, (b.get(t) || 0) + 1);
  });
  return b;
}
const weight = (b) => { let w = 0; for (const [l, n] of b) w += l.length * n; return w; };
const shared = (a, b) => { let w = 0; for (const [l, n] of a) if (b.has(l)) w += l.length * Math.min(n, b.get(l)); return w; };
function minus(a, b) {
  const r = new Map();
  for (const [l, n] of a) { const k = n - (b.get(l) || 0); if (k > 0) r.set(l, k); }
  return r;
}

// Which pages of the four folders moved, were split or went away, and where to: a page that is
// new, one that was there already and gained what another lost, or a new file outside the four folders.
// Gives { sources: [{ path, kind: 'moved'|'split'|'gone', kept, to: [{ path, same, outside, existing }] }],
//         from: Map(new path → old path it mostly came from) }.
function findMoves(root, changes, blobs, elsewhere) {
  const sources = [];
  const targets = [];
  for (const c of changes) {
    if (!inFolders(c.path)) continue;
    const old = blobs.get(c.oldSha) ?? '';
    const now = blobs.get(c.newSha) ?? '';
    if (c.status === 'D') sources.push({ path: c.path, text: old, kept: false, left: bag(old) });
    if (c.status === 'M') {
      sources.push({ path: c.path, kept: true, left: minus(bag(old), bag(now)) });
      targets.push({ path: c.path, existing: true, lines: minus(bag(now), bag(old)) });
    }
    if (c.status === 'A') targets.push({ path: c.path, text: now, lines: bag(now) });
  }
  // Outside the four folders: new files, staged or not, those in new folders included, of a kind that went.
  const gone = new Set(sources.filter((s) => !s.kept).map((s) => path.posix.extname(s.path)));
  if (gone.size) {
    const outside = new Set([...elsewhere.filter((e) => e.isNew).map((e) => e.path),
      ...split0(must(root, ['ls-files', '-z', '--others', '--exclude-standard'])).filter((p) => !inFolders(p))]);
    for (const p of outside) {
      const full = path.join(root, p);
      if (!gone.has(path.posix.extname(p)) || !fs.statSync(full, { throwIfNoEntry: false })?.isFile()) continue;
      const text = fs.readFileSync(full, 'utf8');
      targets.push({ path: p, outside: true, text, lines: bag(text) });
    }
  }
  const to = new Map(sources.map((s) => [s, []]));
  const from = new Map();
  const taken = new Set();
  const dest = (t, same) => ({ path: t.path, same, outside: !!t.outside, existing: !!t.existing });
  // First, a page that is the same as one that went, one to one, as git pairs renames. Empty ones say nothing of where they went.
  for (const s of sources) {
    if (s.kept || !s.text) continue;
    const t = targets.find((t) => !taken.has(t) && !t.existing && t.text === s.text);
    if (t) { taken.add(t); to.get(s).push(dest(t, true)); from.set(t.path, s.path); }
  }
  // Then by what they share: most of what the new page holds came from the old one, or most of the old one is in the new.
  for (const t of targets) {
    if (taken.has(t)) continue;
    const wt = weight(t.lines);
    let best = null;
    for (const s of sources) {
      if (s.path === t.path || (!s.kept && to.get(s).some((d) => d.same))) continue;
      const w = shared(s.left, t.lines);
      if (w === 0) continue;
      // A page that was there already is where a page went only when that page went away, and most of it is here:
      // a line or two moved between pages that both stay is an edit, not a split.
      const most = !s.kept && w >= 0.5 * weight(s.left);
      if (t.existing ? most : w >= 0.5 * wt || most) {
        to.get(s).push(dest(t, false));
        if (!best || w > best.w) best = { s, w };
      }
    }
    if (best && !t.existing) from.set(t.path, best.s.path);
  }
  const result = [];
  for (const s of sources) {
    const dests = to.get(s);
    if (s.kept && !dests.length) continue;
    const kind = s.kept || dests.length > 1 ? 'split' : dests.length ? 'moved' : 'gone';
    result.push({ path: s.path, kind, kept: s.kept, to: dests });
  }
  return { sources: result, from };
}

// Markdown links, outside code: each { line, target }.
function links(text) {
  const found = [];
  let fence = null;
  text.replace(/\r\n/g, '\n').split('\n').forEach((line, i) => {
    const f = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fence) { if (f && f[1][0] === fence[0] && f[1].length >= fence.length) fence = null; return; }
    if (f) { fence = f[1]; return; }
    const plain = line.replace(/(`+)[^`]*?\1/g, (m) => ' '.repeat(m.length));
    for (const m of plain.matchAll(/!?\[[^\]]*\]\(\s*(<[^>]*>|[^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g)) {
      found.push({ line: i + 1, target: m[1].replace(/^<|>$/g, '') });
    }
    const def = plain.match(/^ {0,3}\[(?!\^)[^\]]+\]:\s*(<[^>]*>|\S+)/);
    if (def) found.push({ line: i + 1, target: def[1].replace(/^<|>$/g, '') });
  });
  return found;
}

// The anchors a page's headings make, as GitHub makes them, and those of its HTML ids and names.
function anchors(text) {
  const set = new Set();
  const count = new Map();
  let fence = null;
  let previous = '';
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const f = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fence) { if (f && f[1][0] === fence[0]) fence = null; continue; }
    if (f) { fence = f[1]; continue; }
    // A heading is a line of #, or a line underlined with = or -.
    const h = line.match(/^ {0,3}#{1,6}\s+(.*?)\s*#*\s*$/) ||
      (/^ {0,3}(=+|-+)\s*$/.test(line) && previous.trim() && !/^\s*([-*+]|\d+[.)])\s/.test(previous) ? [null, previous.trim()] : null);
    previous = line;
    if (h) {
      const words = h[1].replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
      const slug = words.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');
      const n = count.get(slug) || 0;
      count.set(slug, n + 1);
      set.add(n ? `${slug}-${n}` : slug);
    }
    for (const m of line.matchAll(/\b(?:id|name)\s*=\s*["']([^"']+)["']/g)) set.add(m[1]);
  }
  return set;
}

// Links that worked before the change and don't after it, and links written new that don't work.
function brokenLinks(root, { beforeFiles, afterFiles, blobs, moves }) {
  const state = (filesMap) => {
    const dirs = new Set(['']);
    for (const p of filesMap.keys()) for (let d = path.posix.dirname(p); d !== '.'; d = path.posix.dirname(d)) dirs.add(d);
    const anchorCache = new Map();
    return {
      text: (p) => blobs.get(filesMap.get(p)) ?? '',
      // Where a link goes, and whether it works: { path, anchor, works }, or null for a web address.
      follow(from, target) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//')) return null;
        let [p, anchor = null] = target.split('#');
        p = p.split('?')[0];
        try { p = decodeURI(p); } catch { /* left as written */ }
        if (anchor !== null) { try { anchor = decodeURIComponent(anchor); } catch { /* left as written */ } }
        const resolved = p === '' ? from : path.posix.normalize(p.startsWith('/') ? p.slice(1) : path.posix.join(path.posix.dirname(from), p)).replace(/\/$/, '');
        const at = resolved === '.' ? '' : resolved;
        let works;
        if (at === '..' || at.startsWith('../')) works = fs.existsSync(path.resolve(root, at));
        else if (filesMap.has(at) || dirs.has(at)) works = true;
        // Outside the four folders, save holds nothing, so what is on disk counts, such as a component's repository.
        else works = !inFolders(at) && fs.existsSync(path.join(root, at));
        if (works && anchor && filesMap.has(at) && at.endsWith('.md')) {
          if (!anchorCache.has(at)) anchorCache.set(at, anchors(this.text(at)));
          if (!anchorCache.get(at).has(anchor.toLowerCase()) && !anchorCache.get(at).has(anchor)) return { path: at, anchor, works: false, noAnchor: true };
        }
        return { path: at, anchor, works };
      },
      has: (p) => filesMap.has(p),
    };
  };
  const was = state(beforeFiles);
  const now = state(afterFiles);
  const movedTo = new Map(moves.sources.map((s) => [s.path, s]));
  const result = [];
  for (const p of [...afterFiles.keys()].filter((f) => f.endsWith('.md')).sort()) {
    const earlier = was.has(p) ? p : moves.from.get(p) || null;
    const earlierLinks = earlier ? links(was.text(earlier)) : [];
    for (const link of links(now.text(p))) {
      const there = now.follow(p, link.target);
      if (!there || there.works) continue;
      const before = earlierLinks.filter((l) => l.target === link.target).map((l) => was.follow(earlier, l.target));
      if (before.some((b) => b && !b.works)) continue; // broken before this change too
      // Where it pointed before, followed through the moves, to say how to write it now.
      const meant = before.find((b) => b && b.works);
      let hint = '';
      if (meant) {
        const m = movedTo.get(meant.path);
        const goal = m && m.kind === 'moved' ? m.to[0].path : meant.path;
        if (m && m.kind === 'gone') hint = `${meant.path} went away`;
        else if (m && m.kind === 'split' && !m.kept) hint = `${meant.path} was split into ${m.to.map((d) => d.path).join(', ')}`;
        else if (afterFiles.has(goal) || !inFolders(goal)) {
          const rel = path.posix.relative(path.posix.dirname(p), goal) || path.posix.basename(goal);
          const written = `${rel}${meant.anchor ? `#${meant.anchor}` : ''}`;
          const works = now.follow(p, written);
          const movedNote = m && m.kind === 'moved' ? `${meant.path} moved to ${goal}; ` : '';
          if (works && works.works) hint = `${movedNote}from here it is ${/[\s()<>]/.test(written) ? `<${written}>` : written}`;
          else if (works && works.noAnchor) hint = `${movedNote}${goal} has no heading that makes #${meant.anchor} now`;
        }
      } else if (there.noAnchor) {
        hint = `${there.path} has no heading that makes #${there.anchor}`;
      } else {
        const m = movedTo.get(there.path);
        if (m) hint = m.kind === 'gone' ? `${there.path} went away` : `${there.path} ${m.kind === 'moved' ? 'moved to' : 'was split into'} ${m.to.map((d) => d.path).join(', ')}`;
      }
      result.push({ page: p, line: link.line, target: link.target, hint });
    }
  }
  return result;
}

function report(out, { moves, broken = [], elsewhere, ignored }) {
  const section = (title, lines) => { if (lines.length) out.push('', title, ...lines.map((l) => `  ${l}`)); };
  if (moves) {
    const dest = (d) => `${d.path}${d.existing ? ', which was there already' : d.same ? '' : ', with changes'}${d.outside ? `, which save doesn't keep: it is outside ${named}` : ''}`;
    section('Moved:', moves.sources.filter((s) => s.kind === 'moved').map((s) => `${s.path} → ${dest(s.to[0])}`));
    section('Split:', moves.sources.filter((s) => s.kind === 'split').map((s) =>
      `${s.path} → ${s.kept ? `${s.path} (what stayed), ` : ''}${s.to.map(dest).join(', ')}`));
    section('Went away:', moves.sources.filter((s) => s.kind === 'gone').map((s) => s.path));
  }
  section('Links the change broke:', broken.map((b) => `${b.page}:${b.line} links to ${b.target}, which doesn't work now${b.hint ? `: ${b.hint}` : ''}`));
  const rules = new Map();
  for (const i of ignored) rules.set(i.rule, [...(rules.get(i.rule) || []), i.path]);
  section(`Left out, because git ignores them (each with the rule that does):`, [...rules].map(([rule, ps]) => `${ps.join(', ')}: ${rule}`));
  section(`Not saved, and left as they are, because they are outside ${named}:`, elsewhere.map((e) => `${e.path}, ${e.what}`));
}
