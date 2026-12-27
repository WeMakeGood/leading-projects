#!/usr/bin/env node
// Hooks for leading-projects. They guide; they never wall anyone off.
// Letting something through is exit 0 with no output, never an "allow", which could skip the person's own prompt.
// Nothing is imported from tasks.mjs, because importing it runs its command line; what both need is in pages.mjs.
// Usage: hook.mjs context | tree | news | guard | guard-reading | record | forget | summary | compacted | remind |
//        look | looked | handback   (event JSON on stdin)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  design, designLine, pagesAbove, load, field, paths, holds, checkNames,purposeOf, purposeText, treeLine, treeText, tasks, LIMIT,
  notesFolder, noteFile, readNote, writeNote, comparedTo, saidCommand, expanded, checkPaths, checkPattern,
} from '../skills/leading-projects/scripts/pages.mjs';

const PFX = 'leading-projects:';
// Only a missing file reads as null; one that can't be read is an error.
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null; throw e; } };
const out = (o) => console.log(JSON.stringify(o));
const slashed = (p) => p.split(path.sep).join('/');

// Where to cut a text that has to fit in `room` characters: after a line, or else a word, unless that would leave
// less than half of the room used.
function lastBreak(text, room) {
  const within = text.slice(0, room + 1);
  let end = within.lastIndexOf('\n');
  if (end < room / 2) end = within.lastIndexOf(' '); // one long line
  return end < room / 2 ? room : end;
}
const upTo = (text, end) => text.slice(0, end).replace(/[\uD800-\uDBFF]$/, '').trimEnd(); // never half a character

// The purpose, cut to fit: whole subsections from the end where it can be, or else from the end of a line or word.
function shortPurpose(purpose) {
  const note = (from) => `[Left out to fit Claude Code's limit on a start text: the rest of the purpose${from ? `, from "${from}" on` : ''}. Read it all in plan/outline.md, under its first "##" heading.]`;
  const longest = 80; // of a subheading named in the note
  const room = LIMIT - purposeText(`\n\n${note('x'.repeat(longest))}`).length;
  let end = [...purpose.matchAll(/^#{3,6}[ \t].*$/gm)].map((m) => m.index).filter((i) => i > 0 && purpose.slice(0, i).trimEnd().length <= room).pop();
  const from = end === undefined ? '' : purpose.slice(end).split(/\r?\n/)[0].slice(0, longest);
  end ??= lastBreak(purpose, room);
  return purposeText(`${upTo(purpose, end)}\n\n${note(from)}`);
}

// The tree, cut to fit: first without the lines on what pages cover, then without the deepest levels, and where
// the top level is too long by itself, its first pages only.
function shortTree(pages) {
  const covers = 'Left out to fit Claude Code\'s limit on a start text: the line on what each page covers, which is the first line under its title in plan/design/';
  const count = (n) => `${n} page${n === 1 ? '' : 's'}`;
  const fitted = (kept, note) => treeText(kept, { covers: false, note });
  const flat = fitted(pages, `${covers}.`);
  if (flat.length <= LIMIT) return flat;
  const depths = pages.map((p) => p.depth), top = Math.min(...depths);
  for (let d = Math.max(...depths) - 1; d >= top; d--) {
    const kept = pages.filter((p) => p.depth <= d);
    const text = fitted(kept, `${covers}; and ${count(pages.length - kept.length)} deeper than level ${d + 1} of the folders in plan/design/. Before changing a piece, look in the folder that has its page's name for the pages under it.`);
    if (text.length <= LIMIT) return text;
  }
  const note = (n) => `${covers}; and ${count(n)}: of level ${top + 1} only the first are listed, in order, and none below it. Look in the folders of plan/design/ for the rest.`;
  const level = pages.filter((p) => p.depth === top);
  let room = LIMIT - fitted([], note(pages.length)).length, n = 0;
  while (n < level.length && (room -= treeLine(level[n], false).length + 1) >= 0) n++;
  return fitted(level.slice(0, n), note(pages.length - n));
}

// Each text given at a start has its own hook command, because Claude Code measures each by itself. The purpose
// and the tree come in no fixed order. The reader gets neither.
const starting = (text) => (root, input) => {
  const additionalContext = input.agent_type === `${PFX}reader` ? null : text(root);
  if (additionalContext) out({ hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext } });
};
const context = starting((root) => {
  const purpose = purposeOf(root);
  if (purpose === null) return null;
  const whole = purposeText(purpose);
  return whole.length > LIMIT ? shortPurpose(purpose) : whole;
});
const tree = starting((root) => {
  const { pages } = design(root);
  if (!pages.length) return null;
  const whole = treeText(pages);
  return whole.length > LIMIT ? shortTree(pages) : whole;
});

// The boxes of a list, read as loosely as tasks.mjs reads them: any list marker. A closed code fence holds none.
const boxes = (text) => text.replace(/^\s*(```|~~~)[\s\S]*?^\s*\1.*$/gm, '').split('\n').flatMap((line) => {
  const m = /^\s*(?:[-*+]|\d+[.)])\s*\[([ xX]?)\](?!\()\s*(?:\[(.*)\]\((?:<[^<>]*>|[^()\s]*)\)|(.*?))\s*$/.exec(line);
  return m ? [{ ticked: /x/i.test(m[1]), statement: m[2] ?? m[3] }] : [];
});

// The statement an edit would tick, or undefined when it ticks none.
function newTick(file, tool, input) {
  const before = (read(file) ?? '').replace(/\r\n/g, '\n');
  const { content, old_string: from, new_string: to, replace_all: every } = input;
  const after = tool === 'Write' ? content : every ? before.split(from).join(to) : before.replace(from, () => to);
  const was = boxes(before), is = boxes(after);
  const ticks = (list, s) => list.filter((b) => b.ticked && (s === undefined || b.statement === s)).length;
  const gained = is.filter((b) => b.ticked && ticks(is, b.statement) > ticks(was, b.statement));
  const opened = gained.find((b) => was.some((w) => !w.ticked && w.statement === b.statement));
  // A reworded ticked line replaces one that has gone. Any other new tick is refused, even if another box is unticked to match.
  const gone = was.filter((b) => b.ticked && !is.some((i) => i.statement === b.statement));
  return (opened ?? (gained.length > gone.length ? gained[0] : undefined))?.statement;
}

// A check file sits in a folder of checks or tests, or its name says it is a feature or a test.
// tasks.mjs has a copy (isCheckFile).
const isCheckFile = (rel) => /(^|\/)(checks|tests?|__tests__)\/|\.feature$|\.(test|spec)\.|_test\./.test(rel);

// A file that instructs agents. The builder writes one outside plan/, and so does the project manager.
const isInstructionFile = (rel) => /(^|\/)(CLAUDE|CLAUDE\.local|AGENTS)\.md$|(^|\/)\.claude\/.+\.md$/.test(rel);

// The real file: symlinks followed, and the case as the disk has it. What isn't there yet goes by its nearest folder.
function real(p) {
  try { return fs.realpathSync.native(p); } catch (e) {
    if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') throw e;
    return path.join(real(path.dirname(p)), path.basename(p));
  }
}

// The project's folder in each working copy of its repository: this one, every worktree git lists and the main
// checkout. Read from git's own files, so that no write waits for a git command.
function copies(root) {
  let top = root;
  while (!fs.existsSync(path.join(top, '.git'))) {
    if (top === path.dirname(top)) return [root];
    top = path.dirname(top);
  }
  let git = path.join(top, '.git');
  // In a linked worktree .git is a file that names the worktree's record, and the record names the shared folder.
  if (fs.statSync(git).isFile()) {
    const record = path.resolve(top, read(git).replace(/^gitdir:/, '').trim());
    git = path.resolve(record, read(path.join(record, 'commondir'))?.trim() ?? '.');
  }
  const listed = path.join(git, 'worktrees');
  // Each record names its worktree's .git file, by a full path or one from the record.
  const tops = (fs.existsSync(listed) ? fs.readdirSync(listed) : []).flatMap((name) => {
    const link = read(path.join(listed, name, 'gitdir'));
    return link ? [path.dirname(path.resolve(listed, name, link.trim()))] : [];
  });
  if (path.basename(git) === '.git') tops.push(path.dirname(git)); // the main checkout
  const under = path.relative(top, root);
  // One that can't be reached, on a drive that has gone or in a folder this user may not read, is skipped by itself.
  return [root, ...tops.flatMap((t) => { try { return [real(path.join(t, under))]; } catch { return []; } })];
}

// The nearest of those folders that holds a file, by any symlink, and the file's path from it; undefined when none does.
function place(file, folders) {
  for (let d = path.dirname(file); ; d = path.dirname(d)) {
    const copy = real(d);
    if (folders.includes(copy)) return { copy, rel: slashed(path.relative(d, file)) };
    if (d === path.dirname(d)) return;
  }
}

// ---- what each agent has read
//
// Kept outside the project, in a folder for each agent of each session. Each record is an empty file whose name
// says all of it, so that reads made at the same moment are written apart and none is lost, and no page's text is
// kept:
//   {page}.{text}.{from}-{to}-{total}   these lines of the page, as its text then was, came back
//   {page}.{text}.uncounted             it came back without line counts

const KEPT = 7 * 24 * 60 * 60 * 1000;
const data = () => process.env.CLAUDE_PLUGIN_DATA || path.join(os.tmpdir(), `leading-projects-${process.getuid?.() ?? 'data'}`);
const records = () => path.join(data(), 'reads');
const safe = (id) => String(id).replace(/[^\w-]/g, '_');
const sessionFolder = (input) => path.join(records(), safe(input.session_id));
const agentFolder = (input) => path.join(sessionFolder(input), safe(input.agent_id));
const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const pageKey = (rel) => hash(rel.normalize('NFC'));

// A page's text as it counts for a read, the same in every working copy whatever its line endings, and how many
// lines it has, the empty one after a last newline not being one.
function version(content) {
  const text = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  return { text: hash(text), lines: text.split('\n').length - (text.endsWith('\n') ? 1 : 0) };
}
const versionOf = (file) => { const content = read(file); return content === null ? null : version(content); };

function keep(input, rel, now, what) {
  const folder = agentFolder(input);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `${pageKey(rel)}.${now.text}.${what}`), '');
}
// The names in a folder of what is kept, none where there is no folder.
function namesIn(folder) {
  try { return fs.readdirSync(folder); } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}
const kept = (input) => namesIn(agentFolder(input)).map((name) => name.split('.'));

// How far a page as its text now is has come back to the agent: 'whole', 'uncounted', 'part', 'changed' or
// 'unread'. `now` gives that text's version, and isn't asked about a page nothing is kept of.
function status(list, rel, now) {
  const key = pageKey(rel);
  const page = list.filter(([p]) => p === key);
  if (!page.length) return 'unread';
  const { text, lines } = now();
  const got = page.filter(([, t]) => t === text).map(([, , what]) => what);
  if (!got.length) return 'changed';
  const ranges = got.filter((what) => what !== 'uncounted').map((what) => what.split('-').map(Number)).sort((a, b) => a[0] - b[0]);
  const need = Math.min(lines, ...ranges.map(([, , total]) => total));
  let reach = 0;
  for (const [from, to] of ranges) {
    if (from > reach + 1) break;
    reach = Math.max(reach, to);
  }
  if (reach >= need) return 'whole';
  return got.includes('uncounted') ? 'uncounted' : 'part';
}

// A design page, by the path given and by the real one, in whichever working copy holds it. Nothing else is looked
// into, so that other reads and writes cost next to nothing.
function designFiles(root, file) {
  const given = path.resolve(root, file), both = [given, real(given)];
  if (!both.some((f) => /[\\/]plan[\\/]design[\\/].*\.md$/i.test(f))) return [];
  const folders = copies(real(root));
  return both.map((f) => place(f, folders)).filter((p) => p && /^plan\/design\/.*\.md$/.test(p.rel));
}

// When a file tool wrote a file, whoever it was for, so that a shell command running then isn't blamed for it.
function noteWrite(root, file) {
  const written = real(path.resolve(root, file));
  const at = place(written, copies(real(root)));
  if (!at || !fs.existsSync(path.join(at.copy, 'plan', 'design'))) return;
  fs.mkdirSync(path.join(data(), 'written'), { recursive: true });
  fs.writeFileSync(writtenFile(written), String(Date.now()));
}

// After a Read, what came back of a design page is kept. After a Write, which is the whole page, and after the
// agent's own change to a page it had read whole, the page counts as read as it now stands.
function record(root, input) {
  const { tool_name: tool, tool_input: asked, tool_response: came } = input;
  // NotebookEdit names its file by another key, and writes no design page.
  if (tool !== 'Read') noteWrite(root, asked.file_path ?? asked.notebook_path);
  if (tool === 'NotebookEdit' || !input.agent_id || !input.agent_type?.startsWith(PFX)) return;
  for (const { copy, rel } of designFiles(root, asked.file_path)) {
    const now = versionOf(path.join(copy, rel));
    if (!now) continue;
    const whole = `1-${now.lines}-${now.lines}`;
    if (tool === 'Read') {
      const { numLines, startLine, totalLines } = came?.file ?? {};
      if (![numLines, startLine, totalLines].every(Number.isInteger)) keep(input, rel, now, 'uncounted');
      else if (numLines > 0) {
        const from = Math.max(1, startLine); // an older Claude Code says 0 for the first line
        keep(input, rel, now, `${from}-${from + numLines - 1}-${totalLines}`);
      }
    } else if (tool === 'Write' || asked.old_string === '') { // an Edit that replaces nothing writes a new page whole
      keep(input, rel, now, whole);
    } else if (typeof came?.originalFile === 'string') {
      const before = version(came.originalFile);
      const had = status(kept(input), rel, () => before);
      if (had === 'whole') keep(input, rel, now, whole);
      else if (had === 'uncounted') keep(input, rel, now, 'uncounted');
    }
  }
}

// The agents a message is for, by the notes Claude Code keeps beside the session's record: by id, or by name.
// None when it can't be told.
function addressed({ transcript_path: transcript, tool_input: sent }) {
  const to = sent.recipient ?? sent.to;
  return to ? agentsNoted(transcript, (id, note) => id === to || note().name === to) : [];
}
function agentsNoted(transcript, meant) {
  const folder = path.join(String(transcript).replace(/\.jsonl$/, ''), 'subagents');
  if (!fs.existsSync(folder)) return [];
  // A note that can't be read could be the one meant, so then nobody can be told apart.
  try {
    return fs.readdirSync(folder).flatMap((name) => {
      const id = /^agent-(.+)\.meta\.json$/.exec(name)?.[1];
      return id && meant(id, () => JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'))) ? [id] : [];
    });
  } catch { return []; }
}

// A session with nothing new kept for a week is dropped, and so is a note of a file or a copy, so that none of
// what is kept piles up.
function prune() {
  for (const kind of ['reads', 'looks', 'written', 'seen']) {
    const top = path.join(data(), kind);
    if (!fs.existsSync(top)) continue;
    for (const name of fs.readdirSync(top)) {
      const entry = path.join(top, name);
      try {
        const inside = fs.statSync(entry).isDirectory() ? fs.readdirSync(entry).map((a) => path.join(entry, a)) : [];
        const newest = Math.max(...[entry, ...inside].map((f) => fs.statSync(f).mtimeMs));
        if (Date.now() - newest > KEPT) fs.rmSync(entry, { recursive: true, force: true });
      } catch { /* another hook is at it: a later start looks again */ }
    }
  }
}

// Drops an agent's reads. They are noted on each file it was told of after a shell command, so that what it read
// since then still counts when it hands back.
function drop(agent) {
  const read = namesIn(agentFolder(agent));
  fs.rmSync(agentFolder(agent), { recursive: true, force: true, maxRetries: 3 });
  if (!read.length) return;
  for (const { file, told } of toldOf(agent)) keepJson(file, { ...told, read: [...new Set([...(told.read ?? []), ...read])] });
}

// An agent's reads are forgotten when it starts or is resumed, when it is compacted, and when a message is sent to
// it, which is seen in the sender's PreToolUse, before the message can arrive.
function forget(root, input) {
  if (input.hook_event_name === 'PreToolUse') {
    const session = sessionFolder(input);
    if (!fs.existsSync(session)) return;
    const ids = addressed(input);
    for (const id of ids.length ? ids : namesIn(session)) drop({ session_id: input.session_id, agent_id: id });
    return;
  }
  if (input.agent_id) drop(input);
  if (input.hook_event_name === 'SubagentStart') prune();
}

// ---- the reading lock
//
// What a change rests on is a list of sets of pages, one of which has to have come back whole. An empty set asks
// for nothing.

const withAbove = (pages, linked) => [...new Set(linked.flatMap((p) => [...pagesAbove(pages, p).map((a) => a.path), p]))].sort();

// The pages a change to a file in plan/design/ rests on, and what to say of them. `there` is whether the file was
// there before the change.
function forDesignPage(copy, pages, rel, there = fs.existsSync(path.join(copy, rel))) {
  const above = pagesAbove(pages, rel).map((p) => p.path);
  const isPage = rel.endsWith('.md') && !rel.split('/').some((part) => part.startsWith('.'));
  if (!isPage || there) {
    return {
      sets: [[...above, ...(isPage ? [rel] : [])]],
      why: 'A file in plan/design/ is changed only once every design page above it, and the page itself where it is one, have been read in full.',
    };
  }
  // Those beside a new page are in its own folder and each one up to that of the nearest page above, or with none
  // above, up to the top.
  const top = above.at(-1)?.slice(0, -3) ?? 'plan/design', beside = [];
  for (let folder = path.posix.dirname(rel); folder.startsWith(top); folder = path.posix.dirname(folder)) {
    beside.push(...pages.filter((p) => p.path !== rel && path.posix.dirname(p.path) === folder).map((p) => p.path));
  }
  return {
    sets: [[...new Set([...above, ...beside])].sort()],
    why: above.length
      ? `${rel} is a new design page, so every page above it has to be read in full first, and every page in its folder and in those between it and the nearest page above, so that it neither repeats nor contradicts them.`
      : `${rel} is a new design page with no page above it. If it depends on a page, file it under that one, in the folder that has its name; then that page, those above it and those beside the new one are what to read. If it depends on none, leave it where it is: what to read is then every page in its folder and in each one up to the top of plan/design/.`,
  };
}

// What a Where: line's path stands for in a working copy: itself, and where a link leads on the way to it, the real
// path too, so that a linked folder holds the real files. Each is worked out once.
const led = new Map();
function throughLinks(copy, named) {
  const key = `${copy}\n${named}`;
  if (!led.has(key)) led.set(key, expanded(named).flatMap((one) => {
    const parts = one.split('/'), wild = parts.findIndex((p) => /[*?]/.test(p)), fixed = wild < 0 ? parts : parts.slice(0, wild);
    let to;
    // What can't be looked up, such as a sentence too long to be a path, mustn't stop the hook.
    try { to = slashed(path.relative(copy, real(path.join(copy, ...fixed)))); } catch { return [one]; }
    return path.isAbsolute(one) || to === fixed.join('/') ? [one] : [one, [to, ...parts.slice(fixed.length)].filter(Boolean).join('/')];
  }));
  return led.get(key);
}

// The pages a builder's or verifier's change to a file rests on: those of the tasks that name the file, or, for a
// check file no task names, those of the features and components that name it and link a page. null in a set's
// place stands for any one page, where no task links one.
const isTask = (n) => !n.isList && !n.children.length;
function forTaskFile(copy, pages, rels, all = load(copy).all) {
  const checked = (n, list) => checkNames(copy, n).some((re) => list.some((rel) => re.test(rel)));
  const links = (n) => ({ done: n.done, ...designLine(copy, pages, n.page, field(n, 'Design')) });
  const where = (n) => paths(field(n, 'Where')).some((p) => throughLinks(copy, p).some((named) => rels.some((rel) => holds(named, rel))));
  let named = all.filter((n) => isTask(n) && (where(n) || checked(n, rels))).map(links);
  if (!named.length) {
    const checks = rels.filter(isCheckFile);
    named = all.filter((n) => !isTask(n) && checked(n, checks)).map(links).filter((n) => n.linked.length);
  }
  // The pages open tasks link come first, then those finished ones link. Only where no task links any is any one
  // page asked for, and where every one says none, nothing.
  const linking = named.filter((n) => n.linked.length), open = linking.filter((n) => !n.done);
  if (!linking.length && named.every((n) => n.none)) return null;
  return {
    sets: linking.length ? (open.length ? open : linking).map((n) => withAbove(pages, n.linked)) : [null],
    why: `${rels[0]} rests on design pages that haven't all been read.`,
  };
}

// The pages still to read of each set that would do. One that holds all of another's is no way through of its own.
function waysThrough(sets, missing) {
  const left = [...new Map(sets.map(missing).map((set) => [set.join('\n'), set])).values()];
  return left.filter((set) => !left.some((other) => other.length < set.length && other.every((page) => set.includes(page))));
}

// Whether a change has been read for, in one working copy: undefined when nothing is asked, {why} when it is
// refused, and {unheld} with the pages let off for want of line counts.
function lock(root, input, role, copy, rels, several) {
  const rel = [...rels].reverse().find((r) => r.startsWith('plan/design/'));
  if (role === 'project-manager' && !rel) return;
  const { pages } = design(copy);
  if (!pages.length) return;
  const rests = role === 'project-manager' ? forDesignPage(copy, pages, rel) : forTaskFile(copy, pages, rels);
  if (!rests) return;

  const list = kept(input);
  const seen = new Map();
  const state = (page) => {
    if (!seen.has(page)) seen.set(page, status(list, page, () => versionOf(path.join(copy, page))));
    return seen.get(page);
  };
  const missing = (set) => set.filter((page) => !['whole', 'uncounted'].includes(state(page)));
  const met = choicesOf(pages, rests.sets).filter((set) => !missing(set).length).map((set) => set.filter((page) => state(page) === 'uncounted'));
  if (met.length) return { unheld: met.sort((a, b) => a.length - b.length)[0].map((page) => slashed(path.relative(root, path.join(copy, page)))) };

  const since = 'Only what you have read since you started, or were resumed, compacted or sent a message, counts.';
  const changed = `changed since you read it${several ? ', or different in this working copy' : ''}`;
  if (rests.sets.includes(null)) {
    const again = pages.some((p) => state(p.path) === 'changed') ? ` A design page you read has ${changed}: read it again.` : '';
    return { why: `The task that names ${rels[0]} links no design page, so read one first: any one design page, which you pick, and every page above it. Way through: find the page for this piece in the tree of design pages you were given at your start (the pages are in ${slashed(path.join(copy, 'plan', 'design'))}/), read the whole of each with the Read tool, then make the change again, and it goes through. ${since}${again}` };
  }
  const options = waysThrough(rests.sets, missing);
  const note = { part: ' (only part of it has come back to you)', changed: ` (${changed})` };
  const lines = (set) => set.map((page) => `- ${slashed(path.join(copy, page))}${note[state(page)] ?? ''}`).join('\n');
  const one = options.length === 1;
  return {
    why: `${rests.why}${one ? '' : ' Several tasks name it, and the pages of any one of them will do.'} Way through: read ${one ? 'each page below' : 'every page of one group below'} with the Read tool, the whole page, then make the change again, and it goes through. ${since}\n${options.map(lines).join('\nor this group:\n')}`,
  };
}

// ---- after a shell command
//
// The refusals see only Claude Code's own file tools, and what a command will change can't be told from its text.
// So the covered files, those the agent's role writes and the lock holds, are looked at before and after it. The
// agent is told of a change to one whose pages it hasn't read, and the lead hears of it when the agent hands back.
// Kept outside the project, no file's text among it:
//   looks/{session}/{agent}/before.{call}   what the covered files held when a command began, until it ends
//   looks/{session}/{agent}/told.{file}     a change the lead has still to hear of, or whose pages are unread
//   written/{file}                          when a file tool last wrote the file
//   seen/{copy}.{role}                      each covered file's size, times and hash, to read only what has changed

const SKIPPED = new Set(['.git', 'node_modules', '.DS_Store']);
const looks = (input) => path.join(data(), 'looks', safe(input.session_id), safe(input.agent_id));
const writtenFile = (file) => path.join(data(), 'written', hash(file.normalize('NFC')));
const full = (copy, rel) => slashed(path.join(copy, rel));

// Null for a file that isn't there, or for what was kept in one that was cut off in writing.
function readJson(file) {
  try { return JSON.parse(read(file)); } catch (e) {
    if (e instanceof SyntaxError) return null;
    throw e;
  }
}
// Written whole or not at all, since commands that run at once write the same files.
function keepJson(file, value) {
  const tmp = `${file}.tmp-${process.pid}`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try { fs.writeFileSync(tmp, JSON.stringify(value)); fs.renameSync(tmp, file); } finally { fs.rmSync(tmp, { force: true }); }
}

// A role that writes covered files, when one of the plugin's agents holds it.
function shellRole({ agent_id: id, agent_type: type }) {
  const role = id && type?.startsWith(PFX) ? type.slice(PFX.length) : null;
  return ['builder', 'verifier', 'project-manager'].includes(role) ? role : null;
}

// What a plan names that the lock could hold for a role: paths, those of Where: lines apart from those of Check:
// lines, which are matched differently.
function namesFor(copy, role) {
  if (role === 'project-manager') return { where: ['plan/design'], check: [] };
  const { all } = load(copy);
  const tasks = all.filter(isTask);
  return {
    where: tasks.flatMap((n) => paths(field(n, 'Where'))).flatMap(expanded).map((p) => path.posix.normalize(p).replace(/\/$/, '')),
    check: (role === 'verifier' ? all : tasks).flatMap((n) => checkPaths(copy, n)),
  };
}

// A file or folder's state, or null where there is none to be had.
function statOf(file) {
  try { return fs.statSync(file); } catch (e) {
    if (['ENOENT', 'ENOTDIR', 'ENAMETOOLONG', 'ELOOP', 'EINVAL', 'EACCES', 'EPERM'].includes(e.code)) return null;
    throw e;
  }
}

// Adds to `found` the files at or under a path of a working copy that `fits`. No other working copy is entered, nor
// a folder linked from outside this one, nor one that may not be listed.
function walk(copy, rel, looking, found, above = []) {
  const at = path.join(copy, rel), is = statOf(at);
  if (!is?.isDirectory()) {
    if (is?.isFile() && looking.fits(rel)) found.add(rel);
    return;
  }
  const folder = real(at);
  if (above.includes(folder) || looking.others.includes(folder) || !looking.enter(rel)) return;
  let entries;
  try { entries = fs.readdirSync(at, { withFileTypes: true }); } catch (e) {
    if (e.code === 'EACCES' || e.code === 'EPERM') return;
    throw e;
  }
  for (const e of entries) {
    if (SKIPPED.has(e.name)) continue;
    const child = rel ? `${rel}/${e.name}` : e.name;
    if (e.isFile()) {
      if (looking.fits(child)) found.add(child);
      continue;
    }
    if (e.isSymbolicLink() && statOf(path.join(copy, child))?.isDirectory() && !real(path.join(copy, child)).startsWith(`${real(copy)}${path.sep}`)) continue;
    walk(copy, child, looking, found, [...above, folder]);
  }
}

// The covered files a copy holds now. Which of them the lock asks anything for is worked out only for those that
// change.
function covered(copy, role, names, folders) {
  const found = new Set(), others = folders.filter((f) => f !== copy);
  const writes = (rel) => (role === 'project-manager' ? rel.startsWith('plan/design/')
    : role === 'verifier' ? isCheckFile(rel) : !isCheckFile(rel) && !rel.startsWith('plan/'));
  const add = (name, matches) => {
    const parts = name.split('/');
    if (path.isAbsolute(name) || parts[0] === '..') return;
    const wild = parts.findIndex((p) => /[*?]/.test(p));
    walk(copy, wild < 0 ? name : parts.slice(0, wild).join('/'), {
      others,
      fits: (rel) => writes(rel) && (wild < 0 || matches(name, rel)),
      // Without ** a folder is worth entering only where the pattern's first names fit it, or one above it.
      enter: (rel) => {
        const depth = rel ? rel.split('/').length : 0;
        return wild < 0 || name.includes('**') || depth <= wild || depth > parts.length || matches(parts.slice(0, depth).join('/'), rel);
      },
    }, found);
  };
  for (const name of names.where) add(name, holds);
  for (const name of names.check) add(name, (pattern, rel) => checkPattern(pattern).test(rel));
  return [...found];
}

// A file's size and times, the hash of its content, and whether that hash can be taken again on their word: not
// where the file had changed so lately that another change could leave them as they are.
function stateOf(file, was) {
  const is = statOf(file);
  if (!is?.isFile()) return;
  const times = `${is.size} ${is.mtimeMs} ${is.ctimeMs} ${is.ino}`;
  if (was?.[0] === times && was[2]) return was;
  const settled = Date.now() - is.ctimeMs > (is.ctimeMs % 1000 ? 20 : 2000); // whole seconds mean a coarse clock
  let content;
  try { content = hash(fs.readFileSync(file)); } catch { content = times; } // one that can't be read
  return [times, content, settled];
}

// The hash of each covered file, reading only those whose size or times differ from what was seen last.
function contents(copy, role, names, folders) {
  const file = path.join(data(), 'seen', `${hash(copy)}.${role}`);
  const before = readJson(file) ?? {}, now = {};
  for (const rel of covered(copy, role, names, folders)) {
    const state = stateOf(path.join(copy, rel), before[rel]);
    if (state) now[rel] = state;
  }
  if (JSON.stringify(now) !== JSON.stringify(before)) keepJson(file, now);
  return Object.fromEntries(Object.entries(now).map(([rel, state]) => [rel, state[1]]));
}

const beforeFile = (input) => path.join(looks(input), `before.${safe(input.tool_use_id)}`);

// Before a command: the working copy it runs in and the project's main folder, where they have design pages.
function look(root, input) {
  const role = shellRole(input);
  if (!role || !input.tool_use_id) return;
  const from = Date.now(), main = real(root), folders = copies(main);
  const ran = input.cwd ? place(path.join(path.resolve(input.cwd), '.cwd'), folders)?.copy : undefined;
  const seen = [];
  for (const copy of new Set([ran ?? main, main])) {
    const { pages } = design(copy);
    if (!pages.length) continue;
    const names = namesFor(copy, role);
    seen.push({ copy, names, files: contents(copy, role, names, folders), pages: Object.fromEntries(pages.map((p) => [p.path, versionOf(path.join(copy, p.path))])) });
  }
  if (seen.length) keepJson(beforeFile(input), { from, ran, seen });
}

// What a changed file in plan/design/ rests on, as the command left it: a page it made is a new page, and one it
// deleted asks for those above it, or with none above, for those at the top.
function afterDesignPage(copy, pages, rel, had, has) {
  if (has) return forDesignPage(copy, pages, rel, had).sets;
  const above = pagesAbove(pages, rel).map((p) => p.path);
  return [above.length ? above : pages.filter((p) => path.posix.dirname(p.path) === 'plan/design').map((p) => p.path)];
}

// Sets of pages one of which has to be read, null standing for any one page and those above it.
const choicesOf = (pages, sets) => sets.flatMap((set) => (set ? [set] : pages.map((p) => withAbove(pages, [p.path]))));
const readWhole = (list, page, now) => ['whole', 'uncounted'].includes(status(list, page, () => now));

// The files that changed while a command ran and rest on pages the agent hasn't read, each with those pages.
function unreadChanges(root, input, role, before) {
  const folders = copies(real(root)), list = kept(input), unread = [];
  for (const { copy, names, files, pages: was } of before.seen) {
    const now = contents(copy, role, names, folders);
    // A file tool's change is left out, whoever made it.
    const changed = [...new Set([...Object.keys(files), ...Object.keys(now)])].sort()
      .filter((rel) => files[rel] !== now[rel] && !(Number(read(writtenFile(real(path.join(copy, rel))))) >= before.from));
    if (!changed.length) continue;
    const { pages } = design(copy);
    if (!pages.length) continue;
    const tasks = role === 'project-manager' ? null : load(copy).all;
    // A page counts as the lock counts it, and one that changed while the command ran also as it was before.
    const state = (page) => {
      const version = versionOf(path.join(copy, page));
      if (readWhole(list, page, version)) return 'whole';
      if (was[page] && was[page].text !== version.text && readWhole(list, page, was[page])) return 'whole';
      return status(list, page, () => version);
    };
    for (const rel of changed) {
      const sets = tasks ? forTaskFile(copy, pages, [rel], tasks)?.sets
        : afterDesignPage(copy, pages, rel, rel in files, rel in now);
      if (!sets) continue;
      const missing = (set) => set.filter((page) => !['whole', 'uncounted'].includes(state(page)));
      const asked = choicesOf(pages, sets).map(missing); // the pages still to read, of each set that would do
      if (asked.every((set) => set.length)) unread.push({ copy, rel, sets, asked, missing, state });
    }
  }
  return unread;
}

// Claude Code shows only a preview of a hook's text over LIMIT, so each notice keeps what fits of its lists, and
// says how many more there are and where.
const NAMED = 5; // folders, or files that share a choice of pages, named before the rest are only counted
const some = (all) => `${all.slice(0, NAMED).join(', ')}${all.length > NAMED ? ` and ${all.length - NAMED} more` : ''}`;
const folders = (files) => some([...new Set(files.map((f) => `${path.posix.dirname(f)}/`))]);
// As many of these as fit in `room` characters, then what `rest` says of all from the nth on.
function fit(items, room, rest) {
  let n = 0, size = -1;
  while (n < items.length && size + items[n].length + 1 <= room) size += items[n++].length + 1;
  if (n === items.length) return items;
  let cut;
  do cut = [...items.slice(0, n), rest(n)]; while (cut.join('\n').length > room && n--);
  return cut;
}
// Two lists in one room: each has half of it, and what one doesn't need goes to the other.
function share(room, one, two) {
  const first = fit(one.items, Math.max(room - two.items.join('\n').length, room / 2), one.rest);
  return [first, fit(two.items, room - first.join('\n').length, two.rest)];
}
const fileList = (files) => ({ items: files.map((f) => `- ${f}`), rest: (n) => `- and ${files.length - n} more, in ${folders(files.slice(n))}` });

// What the agent is told. A file in the working copy its command ran in is named from the project's folder there,
// and any other by its full path, as every page is.
function notice(unread, ran) {
  const named = (u) => (u.copy === ran ? u.rel : full(u.copy, u.rel));
  const note = { part: ' (only part of it has come back to you)', changed: ' (changed since you read it)' };
  // A page asked for in both copies with the same text is asked for once.
  const musts = new Map(), choices = new Map();
  const line = (u, page) => `- ${full(u.copy, page)}${note[u.state(page)] ?? ''}`;
  for (const u of unread.filter((u) => !u.sets.includes(null))) {
    const options = waysThrough(u.sets, u.missing);
    if (options.length === 1) {
      for (const page of options[0]) {
        const key = `${page}\n${versionOf(path.join(u.copy, page)).text}`;
        if (!musts.has(key)) musts.set(key, { page: full(u.copy, page), line: line(u, page) });
      }
    } else {
      const groups = options.sort((a, b) => a.length - b.length).map((set) => ({ pages: set.map((page) => full(u.copy, page)), lines: set.map((page) => line(u, page)).join('\n') }));
      const text = groups.map((g) => g.lines).join('\nor this group:\n');
      choices.set(text, { files: [...(choices.get(text)?.files ?? []), named(u)], groups });
    }
  }
  const asked = [...musts.values()];
  // A choice that the pages above already settle is none.
  const open = [...choices].filter(([, c]) => !c.groups.some((g) => g.pages.every((page) => asked.some((m) => m.page === page))));
  // The shortest group comes first, and is kept whatever is cut from the others.
  const oneOf = ([shortest, ...others]) => [shortest.lines, ...fit(others.map((g) => `or this group:\n${g.lines}`), 2000, (n) => `or another such group: ${others.length - n} more, each the pages of one of those tasks`)].join('\n');
  const reading = [
    ...asked.map((m) => ({ text: m.line, page: m.page })),
    ...open.map(([, c]) => ({ text: `For ${some(c.files)}, which several tasks name, read every page of one group whole with the Read tool:\n${oneOf(c.groups)}` })),
  ];
  const design = `${full(unread[0].copy, 'plan/design')}/`;
  if (!reading.length) reading.push({ text: `Their task links no design page, so read any one design page, which you pick, and every page above it, whole, with the Read tool. The tree of design pages you were given at your start lists them; they are in ${design}.` });
  const moreToRead = (n) => {
    const left = reading.slice(n), pages = left.flatMap((r) => r.page ?? []), choices = left.length - pages.length;
    return [
      ...(pages.length ? [`- and ${pages.length} more to read, in ${folders(pages)}`] : []),
      ...(choices ? [`And ${choices} more of these choices of a group, among the pages in ${design}.`] : []),
    ].join('\n');
  };
  const head = 'leading-projects: these changed while your command ran, and you haven\'t read the design pages they rest on:';
  const intro = asked.length ? ['Read each of these whole with the Read tool:'] : [];
  const tail = 'Then go over the change to those files against the pages. If the change wasn\'t yours, carry on and say so in your report, so that the lead can tell.';
  const room = LIMIT - [head, ...intro, tail].join('\n').length - 2;
  const [changed, pages] = share(room, fileList(unread.map(named)), { items: reading.map((r) => r.text), rest: moreToRead });
  return [head, ...changed, ...intro, ...pages, tail].join('\n');
}

// After a command, whether it succeeded or failed. A session whose hooks.json has no look before one has nothing
// to compare with, and is told nothing.
function looked(root, input) {
  const role = shellRole(input);
  if (!role || !input.tool_use_id) return;
  const before = readJson(beforeFile(input));
  if (!before) return;
  fs.rmSync(beforeFile(input), { force: true });
  const unread = unreadChanges(root, input, role, before);
  if (!unread.length) return;
  for (const { copy, rel, asked } of unread) keepJson(path.join(looks(input), `told.${hash(full(copy, rel))}`), { copy, rel, role, asked, reported: false });
  out({ hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: notice(unread, before.ran) } });
}

// The agents whose hand-back an event of the main session brings.
function handedBack(input) {
  // A background agent's report, however it ended.
  if (input.hook_event_name === 'UserPromptSubmit') {
    return [...String(input.prompt).matchAll(/<task-notification>\s*<task-id>([^<]+)<\/task-id>/g)].map((m) => m[1]);
  }
  const came = input.tool_response;
  if (input.hook_event_name === 'PostToolUse') return came?.agentId && !/_(launched|spawned)$/.test(came.status) ? [came.agentId] : [];
  // A failed call carries no agent's id, so it goes by the note Claude Code keeps of the call that started each.
  return agentsNoted(input.transcript_path, (id, note) => note().toolUseId === input.tool_use_id);
}

// Each file an agent has been told of that the lead has still to hear of, or whose pages are unread.
function toldOf(agent) {
  return namesIn(looks(agent)).filter((n) => /^told\.[0-9a-f]+$/.test(n)).sort().flatMap((name) => {
    const file = path.join(looks(agent), name), told = readJson(file);
    return told ? [{ file, told }] : [];
  });
}

// What the lead is told of one agent's changes, as a text for the room it is given, or null when there is nothing
// to tell.
function report(root, session, id) {
  const agent = { session_id: session, agent_id: id };
  const now = kept(agent), unread = [], since = [];
  let role;
  for (const { file, told } of toldOf(agent)) {
    const list = [...now, ...(told.read ?? []).map((name) => name.split('.'))];
    // A worktree that has gone leaves the main folder's pages to go by.
    const copy = fs.existsSync(told.copy) ? told.copy : real(root);
    const { pages } = design(copy);
    // It counts as read once the pages its notice asked for have been, though the lock may ask for more at the next
    // change. A page that has gone can't be asked for, and where all have, any one page will do, as for no link.
    const there = new Set(pages.map((p) => p.path));
    const left = told.asked.map((set) => set.filter((page) => there.has(page))).filter((set) => set.length);
    const readSince = !pages.length || (left.length ? left : choicesOf(pages, [null])).some((set) => set.every((page) => readWhole(list, page, versionOf(path.join(copy, page)))));
    const shown = told.copy === real(root) ? told.rel : full(told.copy, told.rel);
    if (!readSince) unread.push(shown);
    else if (!told.reported) since.push(shown);
    role = told.role;
    if (readSince) fs.rmSync(file, { force: true });
    else if (!told.reported) keepJson(file, { ...told, reported: true });
  }
  if (!unread.length && !since.length) return null;
  const head = `leading-projects: the ${role} (agent ${id}) has handed back. These files changed during its shell commands before it had read their design pages.`;
  const sendBack = unread.length ? ['Pages still unread. Send the work back to that agent with SendMessage, to read their design pages in full and go over the change, unless the agent has said that the change wasn\'t its own:'] : [];
  const done = since.length ? ['Pages read since, so there is nothing to do for:'] : [];
  return (room) => {
    const [still, read] = share(room - [head, ...sendBack, ...done].join('\n').length - 2, fileList(unread.sort()), fileList(since.sort()));
    return [head, ...sendBack, ...still, ...done, ...read].join('\n');
  };
}

function handback(root, input) {
  if (input.agent_id) return;
  const reports = handedBack(input).map((id) => report(root, input.session_id, id)).filter(Boolean);
  if (!reports.length) return;
  // What several agents handed back at once is one text, so they share its room.
  const room = Math.floor(LIMIT / reports.length) - 1;
  out({ hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: reports.map((r) => r(room)).join('\n') } });
}

// ---- the guard

function guard(root, input) {
  // The person and the main session have no agent_id and are never refused; nor is another plugin's agent.
  if (!input.agent_id || !input.agent_type?.startsWith(PFX)) return;
  const role = input.agent_type.slice(PFX.length);
  // NotebookEdit names its file by another key.
  const given = path.resolve(root, input.tool_input.file_path ?? input.tool_input.notebook_path), file = real(given);
  // The rules go by the path as given and by the real one, either being enough to refuse, so that a symlink
  // can't turn them off in either direction. A file is left alone only when neither is in a working copy.
  const folders = copies(real(root));
  const places = [place(given, folders), place(file, folders)].filter((p) => p !== undefined);
  const rels = places.map((p) => p.rel);
  const deny = (why) => out({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } });

  const list = rels.find((rel) => /^plan\/(components\/.+\/)?TASKS\.md$/.test(rel));
  if (list) {
    const statement = newTick(file, input.tool_name, input.tool_input);
    if (statement !== undefined) {
      // As tasks.mjs prints it, for sh and PowerShell alike: without backticks, the rest passed on as it is.
      const quoted = statement.replaceAll('`', '').replace(/["\\$]/g, '\\$&');
      return deny(`A check ticks a box, not an edit, and this one would tick "${statement}" in ${list}. Way through: run node "${tasks}" check "${quoted}"`);
    }
  }

  for (const rel of rels) {
    const check = isCheckFile(rel);
    // What is under plan/research/ is the researcher's, its check files included.
    const owner = rel.startsWith('plan/research/') ? 'researcher' : check ? 'verifier' : rel.startsWith('plan/') ? 'project-manager' : 'builder';
    const may = {
      builder: owner === 'builder',
      researcher: owner === 'researcher',
      verifier: check,
      'project-manager': owner === 'project-manager' || (owner === 'builder' && isInstructionFile(rel)),
    }[role];
    if (may === false) return deny(`The ${role} doesn't write ${rel}: that is the ${owner}'s work. Way through: report what needs changing there, so that the ${owner} does it.`);
  }

  // The reading lock runs only where the hooks.json a session has loaded asks for it, which is one that records the
  // reads too. A session keeps the hooks it started with while this file can change under it, by an update or an
  // edit, and one that records nothing would hold its agents whatever they read.
  if (process.argv[2] !== 'guard-reading' || !['builder', 'verifier', 'project-manager'].includes(role)) return;
  // The plan and the pages are those of the working copy that holds the file.
  const unheld = [];
  for (const copy of new Set(places.map((p) => p.copy))) {
    const held = lock(real(root), input, role, copy, places.filter((p) => p.copy === copy).map((p) => p.rel), new Set(folders).size > 1);
    if (held?.why) {
      // A refusal is answered by reading only where the reads can be kept, so where nothing can be written this
      // throws, and the change goes through as for any hook that fails.
      fs.mkdirSync(agentFolder(input), { recursive: true });
      fs.writeFileSync(path.join(agentFolder(input), 'refused'), '');
      return deny(held.why);
    }
    unheld.push(...(held?.unheld ?? []));
  }
  if (unheld.length) out({ systemMessage: `leading-projects: Read gave no line counts for ${unheld.join(', ')}, so how much was read can't be told, and the change to ${rels[0]} wasn't held for it.` });
}

// ---- a compaction
//
// The plugin can't replace the summary. It tells it what to keep, and then has the person's own words compared
// with the plan, reminding the lead until said.mjs has noted that done. No hook here reads the session's record,
// which is large and may not be written yet.

const planned = (root) => fs.existsSync(path.join(root, 'plan', 'TASKS.md')) || design(root).pages.length > 0;
const isLead = (input) => !input.agent_id && input.agent_type === `${PFX}lead`;

const KEEP = `leading-projects: keep the four things below in the summary, ahead of whatever has to be cut. The plan's pages can be read again; what exists only in this conversation can't.
1. The person's decisions and corrections, in their own words: quote them, with what each answered. Where a later one replaces an earlier one, say so.
2. What was decided or asked for that isn't written into the plan yet.
3. The piece of work in progress: what it is, who is on it, and its brief as it was given.
4. The names of the design pages that work rests on: give each page's path only. Don't retell what a page says; it has to be read again, not remembered.`;
const AGENT_KEEPS = `leading-projects: keep these two things in the summary, ahead of whatever has to be cut:
1. The brief you were given, in its own words.
2. The names of the design pages the work rests on: give each page's path only. Don't retell what a page says; read it again before you change anything.`;

// What is printed before a compaction goes into the summary's instructions as it stands.
function summary(root, input) {
  if (!planned(root)) return;
  // This one works, so an earlier failure that no start has told of is past.
  try { fs.rmSync(noteFile(input.transcript_path, 'failed'), { force: true }); } catch { /* told at the next start */ }
  process.stdout.write(input.agent_id ? AGENT_KEEPS : KEEP);
}

const lookAndCompare = (record) => `leading-projects: this conversation has just been compacted. The summary you now hold is an account of it, and can drop or bend what the person decided.

Claude Code's session record holds the person's own words: ${slashed(record)}
When you need something they said, look it up there instead of guessing: search it with Grep for a word or two, printing only the matching text with a little around it (output_mode "content", -o, and a pattern such as .{0,200}word.{0,200}). Never open the record whole: it is very large.

A comparison of what they said with the plan is now due, so that nothing they decided is lost. Do this before you carry on, even though the summary says to continue without asking them anything:
1. If a project manager is already on the comparison, wait for it, or continue it with the person's answer.
2. Otherwise finish or hold your present step, and start a new project manager on it, with the command below, whole, in its brief: it can't find their words without it.
3. Ask the person about whatever it sends back as unclear.
${saidCommand(record)}`;
const REMINDER = 'leading-projects: comparison due. If a project manager is on it, wait, or continue it with the person\'s answer; otherwise finish or hold your step and start a new project manager with this command in its brief. Ask the person about anything it finds unclear.';

// A session whose notes haven't changed for three months is dropped. Claude Code itself deletes records after one.
function pruneNotes() {
  const folder = notesFolder(), newest = new Map();
  for (const name of fs.readdirSync(folder)) {
    const session = name.split('.')[0];
    try { newest.set(session, Math.max(newest.get(session) ?? 0, fs.statSync(path.join(folder, name)).mtimeMs)); } catch { /* gone */ }
  }
  for (const name of fs.readdirSync(folder)) {
    if (Date.now() - newest.get(name.split('.')[0]) > 90 * 24 * 60 * 60 * 1000) fs.rmSync(path.join(folder, name), { force: true });
  }
}

// At the start after a compaction: the person is told of instructions that failed, and the lead of the comparison.
// The reminder runs only where this has noted a compaction, so a session whose hooks.json lacks one of the two
// gets no reminder that it can't clear.
function compacted(root, input) {
  const record = input.transcript_path;
  if (!record) return;
  const warnings = [], o = {};
  const failed = readNote(record, 'failed');
  if (failed !== null) {
    warnings.push(`leading-projects: before this compaction, the hook that tells the summary what to keep failed (${failed}), so the summary wasn't told. Nothing was blocked.`);
    fs.rmSync(noteFile(record, 'failed'), { force: true });
  }
  if (isLead(input) && planned(root)) {
    try {
      writeNote(record, 'compacted', String(Date.now()));
      pruneNotes();
    } catch (e) {
      warnings.push(`leading-projects: couldn't note this compaction (${e.message}), so no reminder of the comparison will follow. It is still due.`);
    }
    o.hookSpecificOutput = { hookEventName: input.hook_event_name, additionalContext: lookAndCompare(record) };
  }
  if (warnings.length) o.systemMessage = warnings.join('\n');
  if (Object.keys(o).length) out(o);
}

// With each message, report and notice, until the comparison noted was read after the last compaction.
function remind(root, input) {
  const record = input.transcript_path;
  if (!record || !isLead(input)) return;
  const mark = readNote(record, 'compacted');
  if (mark === null || comparedTo(record)?.mark === Number(mark) || !planned(root)) return;
  out({ hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: `${REMINDER}\n${saidCommand(record)}` } });
}

// ---- what is new
//
// At a lead's start, what changed in the plugin since the version last seen in the project. That version is kept
// in the data folder, in a file for each project named by a hash of its folder. prune() leaves it alone.

const shipped = (rel) => fileURLToPath(new URL(`../${rel}`, import.meta.url));
const FORMS = ['TASKS.md', 'README.md', 'question.md', 'component.feature', 'design.md']; // as setup.mjs writes them

// As numbers, part by part: 0.10.0 is newer than 0.9.0.
function byVersion(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

// The notes' sections, newest first. Each starts "## {version}", alone on its line.
const sections = (notes) => notes.replace(/\r\n/g, '\n').split(/^(?=##(?!#))/m).flatMap((text) => {
  const m = /^## (\d+\.\d+\.\d+)[ \t]*(\n|$)/.exec(text);
  return m ? [{ version: m[1], text: text.trim() }] : [];
}).sort((a, b) => byVersion(b.version, a.version));

// The forms setup would add to a project that has a folder of them. One the project has changed is there.
function missingForms(root) {
  const folder = path.join(root, 'plan', 'templates');
  if (!statOf(folder)?.isDirectory()) return [];
  return FORMS.filter((name) => !fs.lstatSync(path.join(folder, name), { throwIfNoEntry: false }));
}

// The sections and what to do with them, cut to fit: whole sections, newest first, and where the newest is too
// long by itself, as much of it as fits.
function newsText(version, seen, all, missing) {
  const head = [
    seen
      ? `leading-projects: the plugin has been updated, from ${seen} to ${version}, since this person last had a session in this project.`
      : `leading-projects: an earlier version of the plugin set this project up. The plugin is now at ${version}.`,
    'In your opening, tell them in a few plain words of your own what they will notice and what they have to do, whatever they asked for first. You are given this once.',
    ...(missing.length ? [`This project lacks a form that this version has (${missing.map((name) => `plan/templates/${name}`).join(', ')}), so setup needs to run again here: tell them, and offer to have it done.`] : []),
    'What changed, newest first, from the plugin\'s own notes:',
  ].join('\n');
  const together = (n) => [head, ...all.slice(0, n).map((s) => s.text)].join('\n\n');
  if (together(all.length).length <= LIMIT) return together(all.length);
  const note = (what) => `[Left out to fit Claude Code's limit on a start text: ${what}. Read it in ${slashed(shipped('whats-new.md'))} before you tell them.]`;
  for (let n = all.length - 1; n > 0; n--) {
    const text = `${together(n)}\n\n${note(`the notes for ${all[n].version} and older`)}`;
    if (text.length <= LIMIT) return text;
  }
  const rest = note(`the rest of the notes for ${all[0].version}, and any older ones`);
  const room = LIMIT - head.length - rest.length - 4; // two blank lines
  return [head, upTo(all[0].text, lastBreak(all[0].text, room)), rest].join('\n\n');
}

function news(root, input) {
  // A start after a compaction is no new session, so the news waits for one.
  if (!isLead(input) || input.source === 'compact' || !statOf(path.join(root, 'plan'))?.isDirectory()) return;
  const { version } = JSON.parse(fs.readFileSync(shipped('.claude-plugin/plugin.json'), 'utf8'));
  const file = path.join(data(), 'versions', hash(real(root).normalize('NFC')));
  const seen = readJson(file);
  if (seen === version) return;
  const missing = missingForms(root);
  // Where no version has been seen, the person is new, unless a form is missing: then an earlier version set the
  // project up, and they may have skipped several.
  const due = seen === null ? missing.length > 0 : byVersion(version, seen) > 0;
  // With no notes there is nothing to say. Notes that are there and can't be read throw, so the version isn't noted.
  const since = due ? sections(read(shipped('whats-new.md')) ?? '').filter((s) => byVersion(s.version, version) <= 0
    && (seen === null || byVersion(s.version, seen) > 0)) : [];
  const o = {};
  if (since.length) o.hookSpecificOutput = { hookEventName: input.hook_event_name, additionalContext: newsText(version, seen, since, missing) };
  // Noted only now that the news is made, and a failure to note it doesn't hold the news back.
  try { keepJson(file, version); } catch (e) {
    o.systemMessage = `leading-projects: hook "news" couldn't note the version this project has now seen (${e.message}), so a later start may tell what is new again, or miss it. The session goes on.`;
  }
  if (Object.keys(o).length) out(o);
}

let input;
try {
  input = JSON.parse(fs.readFileSync(0, 'utf8'));
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const run = { context, tree, news, guard, 'guard-reading': guard, record, forget, summary, compacted, remind, look, looked, handback }[process.argv[2]];
  if (!run) throw new Error(`unknown hook "${process.argv[2]}"`);
  run(root, input);
} catch (e) {
  if (process.argv[2] === 'summary') {
    // Anything printed here would be taken as instructions, and exit 2 would block the compaction. The person
    // is told at the next start instead.
    try { if (input?.transcript_path) writeNote(input.transcript_path, 'failed', e.message); } catch { /* standard error still says why */ }
    process.stderr.write(`leading-projects: hook "summary" failed (${e.message}), so the summary is given no instructions.\n`);
    process.exitCode = 1;
  } else out({ systemMessage: `leading-projects: hook "${process.argv[2]}" failed (${e.message}) and let the action through.` });
}
