// The trial's lock, copied into its copy of the plugin. In a project with no plan/design/ it does nothing.
// Usage: lock.mjs tree | opened | guard     (event JSON on stdin)
//   tree    at each start: every design page's path and title, to every agent but the reader
//   opened  after a Read: records the file for that agent, outside the project
//   guard   before a builder's or verifier's edit: refused until it has opened the pages its task links
// A hook that fails lets the action through and says so. The lead and the person are never refused.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { belongsTo, chain, depth, hasTree, pages, tasks, title } from '../skills/leading-projects/scripts/design.mjs';

const PFX = 'leading-projects:';
const CAP = 10000;
const out = (o) => console.log(JSON.stringify(o));
const state = () => process.env.LP_READS || path.join(os.tmpdir(), 'leading-projects-opened');
const record = (input) => path.join(state(), String(input.session_id).replace(/\W/g, '_'), String(input.agent_id).replace(/\W/g, '_'));

// The real file: symlinks followed. What isn't there yet goes by its nearest folder.
function real(p) {
  try { return fs.realpathSync.native(p); } catch (e) {
    if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') throw e;
    return path.join(real(path.dirname(p)), path.basename(p));
  }
}

function tree(root, input) {
  if (input.agent_type === `${PFX}reader` || !hasTree(root) || !fs.existsSync(path.join(root, 'plan', 'TASKS.md'))) return;
  const all = pages(root);
  const head = [`${PFX} the design pages of this project, in plan/design/.`,
    'Before you design or build, read the page for your piece and those above it. What no design page, story or definition settles isn\'t decided, so stop and ask.', ''];
  const line = (p) => `${'  '.repeat(depth(p) - 1)}${p} - ${title(root, p)}`;
  const text = (shown, note) => [...head, ...shown.map(line), ...(note ? ['', note] : [])].join('\n');
  const deepest = Math.max(1, ...all.map(depth));
  let levels = deepest, shown = all;
  while (levels > 1 && text(shown, levels < deepest ? note(levels) : '').length > CAP) {
    levels -= 1;
    shown = all.filter((p) => depth(p) <= levels);
  }
  function note(n, count = all.filter((p) => depth(p) <= n).length) {
    return `Only the top ${n === 1 ? 'level is' : `${n} levels are`} shown, ${count} of ${all.length} pages: the whole list is too long to send. A page's parts are in the folder of its name.`;
  }
  let result = text(shown, levels < deepest ? note(levels) : '');
  // Even the top level alone may not fit.
  while (result.length > CAP && shown.length) { shown = shown.slice(0, -1); result = text(shown, note(1, shown.length)); }
  out({ hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: result } });
}

function opened(root, input) {
  if (!input.agent_id || !input.tool_input?.file_path || !hasTree(root)) return;
  const file = record(input);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${real(path.resolve(input.cwd || root, input.tool_input.file_path))}\n`);
}

// The project, or the worktree of it, that holds a file.
function copyOf(file, root) {
  for (let d = path.dirname(file); d !== path.dirname(d); d = path.dirname(d)) {
    if (d === root) return d;
    const git = path.join(d, '.git');
    if (fs.statSync(git, { throwIfNoEntry: false })?.isFile()) {
      const to = path.resolve(d, fs.readFileSync(git, 'utf8').replace(/^gitdir:/, '').trim());
      if (real(path.dirname(path.dirname(to))) === path.join(root, '.git')) return d;
    }
  }
}

function guard(root, input) {
  if (!input.agent_id || ![`${PFX}builder`, `${PFX}verifier`].includes(input.agent_type)) return;
  const file = real(path.resolve(input.cwd || root, input.tool_input.file_path ?? input.tool_input.notebook_path));
  const top = copyOf(file, real(root));
  if (!top || !hasTree(top)) return;
  const rel = path.relative(top, file).split(path.sep).join('/');
  const owners = tasks(top).filter((t) => belongsTo(rel, t));
  if (!owners.length) return;
  // A record that can't be written would refuse for ever, so it lets through instead.
  fs.mkdirSync(state(), { recursive: true });
  fs.accessSync(state(), fs.constants.W_OK);
  if (fs.existsSync(path.join(state(), 'failed'))) throw new Error('what was opened could not be recorded');
  const read = new Set((fs.existsSync(record(input)) ? fs.readFileSync(record(input), 'utf8') : '').split('\n'));
  const unread = (t) => [...new Set(t.design.pages.flatMap((p) => chain(top, p)))].filter((p) => !read.has(path.join(top, p)));
  // Meeting any one of the tasks the file belongs to is enough.
  if (owners.some((t) => !t.design.missing && !unread(t).length)) return;
  const linked = owners.filter((t) => !t.design.missing);
  const why = linked.length
    ? `${PFX} ${rel} is part of the task "${linked[0].statement}". Before editing it, open with the Read tool: ${unread(linked[0]).join(', ')}. Then make the edit again.${linked.length > 1 ? ` (It is also part of ${linked.length - 1} other task(s); the pages of any one of them will do.)` : ''}`
    : `${PFX} ${rel} is part of the task "${owners[0].statement}", whose section in ${owners[0].page} has no Design: line, so the file can't be edited yet. Way through: report that the task needs one, a link to its page in plan/design/ or "Design: none, {why}".`;
  out({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } });
}

const command = process.argv[2];
try {
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const run = { tree, opened, guard }[command];
  if (!run) throw new Error(`unknown hook "${command}"`);
  run(root, input);
} catch (e) {
  // A failure to record is remembered, so that the guard lets edits through instead of refusing them.
  if (command === 'opened') try { fs.mkdirSync(state(), { recursive: true }); fs.writeFileSync(path.join(state(), 'failed'), e.message); } catch { /* the guard finds the same fault */ }
  out({ systemMessage: `${PFX} the lock's hook "${command}" failed (${e.message}) and let the action through.` });
}
