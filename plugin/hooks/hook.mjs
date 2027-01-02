// The plugin's hooks. Outside a project, one with no system.json, they do nothing.
//   place   gives a session, and each subagent it starts, its place in the project
//   git     asks the person before a push, refuses one in a task's session, and refuses a branch folder outside the project
//   asked   in a task's session, writes down what a prompt asks, and answers nothing, so that the prompt stays
//   watch   in a lead's session, waits in the background, and wakes it when a task's session waits at a prompt
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findRoot } from '../runner/runner.mjs';
import { readPages, findTask } from '../runner/pages.mjs';
import { listSessions, sessionOf } from '../runner/sessions.mjs';
import { runnerDir, recordAsk, currentAsks, leadOf, tellLead } from '../runner/waits.mjs';
import { readCommand, base } from './shell-words.mjs';

const plugin = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// Claude Code cuts what a hook hands over at this many characters, and saves the rest to a file that the session may never open.
export const limit = 10000;

export function place(root, event, taskName) {
  const has = (f) => fs.existsSync(path.join(root, f));
  if (!taskName) {
    if (event !== 'SessionStart') return null;
    const status = spawnSync(process.execPath, [path.join(plugin, 'runner/runner.mjs'), 'status'], { cwd: root, encoding: 'utf8', timeout: 10000 });
    // A settings file that isn't there, or can't be read, names no agent.
    const agentIn = (f) => { try { return JSON.parse(fs.readFileSync(path.join(root, '.claude', f), 'utf8'))?.agent; } catch { return null; } };
    const noLead = ['settings.json', 'settings.local.json'].some(agentIn) ? '' :
      'This project sets no lead: its `.claude/settings.json` names no `agent`, so this session doesn\'t have the lead\'s instructions. ' +
      'Tell the person first. Adding `"agent": "leading-projects:lead"` there makes each new session the lead.\n\n';
    const head = `${noLead}The project's folder is ${root}. Its design starts at docs/architecture.md.\n` +
      `The templates for its pages are in ${path.join(plugin, 'templates')}.\n\n`;
    const whole = head + (status.stdout || 'project status gave no answer.');
    return whole.length <= limit ? whole : `${head}What project status answered is too long to include here. Read tasks/OVERVIEW.md, which it has just written.`;
  }
  const pages = readPages(root);
  const task = findTask(pages, taskName);
  if (!task) return null;
  const folder = `worktrees/${task.name}`;
  const repositories = has(folder) ? fs.readdirSync(path.join(root, folder)) : [];
  // A research task delivers its question, as research/{question}, whose page says what a good answer must do.
  const questions = task.fields.type === 'research' ? (task.fields.delivers || []).map((d) => `docs/${d}/README.md`) : [];
  const read = [
    ...questions,
    'docs/architecture.md',
    ...(task.fields.components || []).map((c) => `docs/components/${c}.md`),
    ...repositories.map((r) => `${folder}/${r}/CLAUDE.md`),
    ...(task.fields.contracts || []).map((c) => `contracts/${c.trim().split(/\s+/)[0]}`),
    'tools/README.md',
  ].filter(has);
  const where = `This session's task is ${task.file}, in ${folder}/, with a branch folder of ${repositories.join(', ') || 'no repository yet'}.\n`;
  const whole = `${where}Read before working: ${read.join(', ')}.\n\n${fs.readFileSync(path.join(root, task.file), 'utf8')}`;
  return whole.length <= limit ? whole :
    `${where}Read before working: ${[task.file, ...read].join(', ')}.\n\nThe task's page is too long to include here, so it is first in that list. Read all of it.`;
}

// What is done with a push, in this one place. In the lead's session the person is asked. A task's or research session,
// and their subagents, run where nobody sees a question, and a message can't get past one, so there it is refused.
function onPush(task) {
  if (task) return { permissionDecision: 'deny', permissionDecisionReason: 'This command wasn\'t run, because it would push. If it did other work too, run that part by itself. Nothing was pushed. A task\'s session doesn\'t push: its work reaches the main branches when the lead merges it. ' +
    'Go on with the task, and if something needs to be pushed, tell the lead.' };
  return { permissionDecision: 'ask', permissionDecisionReason: 'This pushes work off this computer. Nothing is pushed in this project without the architect\'s say.' };
}

// A git command's own options and what comes after them: { folders, rest, words }, where folders are the words of each -C.
function gitParts(words) {
  if (base(words[0].text) !== 'git') return null;
  const folders = [];
  let i = 1;
  for (; i < words.length && words[i].text.startsWith('-'); i++) {
    const t = words[i].text;
    if (t === '-C') folders.push(words[++i]);
    else if (['-c', '--git-dir', '--work-tree', '--namespace', '--config-env', '--exec-path', '--super-prefix', '--attr-source', '--list-cmds'].includes(t)) i++;
  }
  return { folders: folders.filter(Boolean), rest: words.slice(i).map((w) => w.text), words: words.slice(i) };
}

// Whether a command, as read, pushes: git push, git subtree push, gh pr create, and gh repo create --push.
function pushes({ words }) {
  const g = gitParts(words);
  if (g) {
    if (g.rest[0] === 'push') return true;
    if (g.rest[0] !== 'subtree') return false;
    let i = 1;
    for (; i < g.rest.length && g.rest[i].startsWith('-'); i++) if (['-P', '-m', '-b', '--prefix', '--message', '--branch'].includes(g.rest[i])) i++;
    return g.rest[i] === 'push';
  }
  const t = words.map((w) => w.text);
  if (base(t[0]) !== 'gh') return false;
  if (t[1] === 'pr') {
    let i = 2;
    for (; i < t.length && t[i].startsWith('-'); i++) if (t[i] === '-R' || t[i] === '--repo') i++;
    return t[i] === 'create' || t[i] === 'new'; // new is gh's other name for create
  }
  return t[1] === 'repo' && t[2] === 'create' && t.some((w) => w === '--push' || w === '--push=true');
}

// For a command that can't be read: whether the words of a push occur in it in order. It errs toward a push, and can't backtrack.
function namesPush(text) {
  const words = text.split(/[\s;&|()<>`"'$\\]+/).map(base);
  const inOrder = (...wanted) => { let k = 0; for (const w of words) if (w === wanted[k] && ++k === wanted.length) return true; return false; };
  return inOrder('git', 'push') || inOrder('gh', 'pr', 'create') || inOrder('gh', 'repo', 'create', '--push');
}

// Where a git worktree add would make its folder, or null where that can't be told, as with a variable.
function worktreeAt({ words, cds }, cwd) {
  const g = gitParts(words);
  if (!g || g.rest[0] !== 'worktree' || g.rest[1] !== 'add') return null;
  let where = null;
  for (let i = 2; i < g.words.length; i++) {
    if (['-b', '-B', '--reason'].includes(g.rest[i])) i++;
    else if (!g.rest[i].startsWith('-')) { where = g.words[i]; break; }
  }
  const steps = [...cds, ...g.folders, where];
  if (!where || steps.some((s) => s.dynamic)) return null;
  return path.resolve(cwd, ...steps.map((s) => s.text.replace(/^~(?=\/|$)/, process.env.HOME || '~')));
}

export function git(command, cwd, root, task) {
  const { ok, commands } = readCommand(command);
  if (commands.some(pushes) || (!ok && namesPush(command))) return onPush(task);
  for (const c of commands) {
    const at = worktreeAt(c, cwd);
    if (at && at !== root && !at.startsWith(`${root}${path.sep}`)) {
      return { permissionDecision: 'deny', permissionDecisionReason: `This would make a branch folder outside the project, at ${at}, where neither the overview nor the next session would find the work. ` +
        'A task\'s folder is made by `project start`, and `project add {task} {component}` gives it another repository; ask the lead for either.' };
    }
  }
  return null;
}

// ---- The watch ----

// How often the watch looks, and how long a prompt has to stand before it counts, so that one the person
// is answering just then isn't told. LEADING_WATCH_EVERY, in milliseconds, is for the tests.
const every = Number(process.env.LEADING_WATCH_EVERY) || 15000;
export const stands = 30000;

// A process's parent and command line, from ps, or null when it isn't there or ps can't say.
function processOf(pid) {
  const r = spawnSync('ps', ['-o', 'ppid=,args=', '-p', String(pid)], { encoding: 'utf8' });
  const m = r.status === 0 && (r.stdout || '').trim().match(/^(\d+)\s+([\s\S]*)$/);
  return m ? { pid, ppid: Number(m[1]), args: m[2] } : null;
}
const shells = new Set(['sh', 'bash', 'zsh', 'dash', 'fish']);
// The session's own process: the hook's parent, or above a shell that ran the hook; and the program that
// opened it, its parent. Null when ps can't say.
function sessionProcess() {
  let p = processOf(process.ppid);
  for (let i = 0; p && i < 3 && shells.has(base(p.args.split(/\s+/)[0]).replace(/^-/, '')); i++) p = processOf(p.ppid);
  return p;
}
// A one-off run, claude -p, doesn't end while the watch runs, so it has none. Its command line tells it;
// Claude Code's entry point and its list of sessions don't. A program driving Claude Code through its SDK is
// left out too.
export const oneOff = (args) => /(^|\s)(-p|--print)(?=\s|=|$)/.test(args) || /^sdk-/.test(process.env.CLAUDE_CODE_ENTRYPOINT || '');

// Whether this session is a lead, by its agent: the one the project's settings name, or one called lead.
function isLead(root, input) {
  const named = ['settings.json', 'settings.local.json'].map((f) => {
    try { return JSON.parse(fs.readFileSync(path.join(root, '.claude', f), 'utf8'))?.agent; } catch { return null; }
  }).filter(Boolean);
  // Claude Code gives the agent as agent_type, also when it comes from the settings; without it, the settings' agent is the session's.
  const agent = input.agent_type || process.env.CLAUDE_CODE_AGENT || named[0] || '';
  return Boolean(agent) && (named.includes(agent) || /(^|:)lead$/.test(agent));
}

const readJson = (file, otherwise) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return otherwise; } };
const writeJson = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value)); };
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// Waits in the lead's session, and gives what to tell it when a task's session waits at a prompt, or null when
// it ends without: in a session where it has nothing to do, when a newer watch of the same session takes over,
// or when the session or the program that opened it is gone. Each prompt is told once to each lead; what was
// told is kept, so that the next watch, set when the woken turn ends, doesn't tell it again.
export async function watch(root, input) {
  if (process.env.LEADING_TASK || !input?.session_id) return null;
  const session = sessionProcess();
  // A session that has already ended leaves the hook under process 1, which never goes, so there is nothing to watch.
  if (!session || session.pid <= 1 || oneOff(session.args)) return null;
  const opener = session.ppid;
  const parent = process.ppid;
  const dir = runnerDir(root);
  const me = input.session_id;
  // One watch for each session: a newer one takes over, and an older one that sees that ends.
  const mine = path.join(dir, `watch-${session.pid}`);
  const token = `${process.pid}-${crypto.randomUUID()}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(mine, token);
  const stateFile = path.join(dir, 'told', `${String(me).replace(/[^\w-]/g, '_')}.json`);
  const lead = isLead(root, input);
  let failed = 0;
  const ours = () => { try { return fs.readFileSync(mine, 'utf8') === token; } catch { return false; } };
  // Its file goes with it, unless a newer watch has taken it over.
  const end = (told) => { if (ours()) fs.rmSync(mine, { force: true }); return told; };
  for (;;) {
    if (!ours()) return null;
    // Gone when the hook's parent has ended, or the session's process has, or has lost the program that opened it.
    // Node gives process.ppid as it was at the start, so ps is asked each time.
    const self = processOf(process.pid);
    const now = processOf(session.pid);
    if (!self || self.ppid !== parent || !now || now.ppid !== opener) return end(null);
    // A look that fails, as while a page is being written, is tried again; one that keeps failing for a
    // minute ends the watch as a fault, so that it is seen.
    let told = null;
    try {
      told = await look(root, dir, me, lead, stateFile);
      failed = 0;
      fs.rmSync(path.join(dir, 'watch-fault'), { force: true });
    } catch (error) {
      if (++failed * every >= 60000) { end(null); throw error; }
    }
    if (told) return end(told);
    await sleep(every);
  }
}

// One look at the running tasks' sessions. Gives what to tell, or null.
async function look(root, dir, me, lead, stateFile) {
  const running = readPages(root).tasks.filter((t) => t.fields.status === 'running').map((t) => t.name);
  if (!running.length) return null;
  const { list, error } = await listSessions(root);
  if (error) return null;
  const state = readJson(stateFile, {});
  const told = new Set(Array.isArray(state.told) ? state.told : []);
  const blockedSince = state.blockedSince && typeof state.blockedSince === 'object' ? state.blockedSince : {};
  const meListed = list.find((x) => x.sessionId === me);
  const tell = [];
  const now = Date.now();
  for (const name of running) {
    const s = sessionOf(list.filter((x) => x.kind === 'background'), name);
    if (!s?.sessionId) continue;
    const sid = s.sessionId;
    if (!(s.running && s.state === 'blocked')) {
      // It went on: what was told of it is done with, and a later wait is a new one.
      delete blockedSince[sid];
      for (const k of told) if (k.startsWith(`${sid}@`) || k.startsWith(`${sid}#`)) told.delete(k);
      continue;
    }
    blockedSince[sid] ??= now;
    const asks = currentAsks(root, s, dir);
    const since = asks.length ? asks[0].at : blockedSince[sid];
    const key = asks.length ? `${sid}@${asks.at(-1).at}` : `${sid}#${blockedSince[sid]}`;
    if (now - since < stands || told.has(key)) continue;
    // The lead that started the task is told; where it isn't known or no longer runs, each lead open in the project.
    const starter = leadOf(root, name, dir);
    const starterRuns = starter?.sessionId && list.some((x) => x.sessionId === starter.sessionId && x.running);
    const target = starter?.sessionId === me || (!starterRuns && lead && meListed?.kind !== 'background');
    if (!target) continue;
    tell.push({ key, session: { ...s, task: name }, asks, since });
  }
  for (const t of tell) told.add(t.key);
  writeJson(stateFile, { told: [...told], blockedSince });
  return tell.length ? tellLead(tell) : null;
}

// ---- Run by Claude Code ----

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const mode = process.argv[2];
  let root = null;
  try {
    let input = null, unread = null;
    try { input = JSON.parse(fs.readFileSync(0, 'utf8')); } catch (error) { unread = error; }
    // Input that can't be read is a failure only in a project. Outside one, the hooks do nothing.
    root = findRoot(process.env.CLAUDE_PROJECT_DIR || input?.cwd || process.cwd());
    if (root) {
      if (unread) throw unread;
      const event = input.hook_event_name;
      let out = null;
      if (mode === 'place') { const text = place(root, event, process.env.LEADING_TASK); out = text && { additionalContext: text }; }
      if (mode === 'git') out = git(input.tool_input?.command || '', input.cwd || root, root, process.env.LEADING_TASK);
      if (mode === 'asked' && process.env.LEADING_TASK) recordAsk(root, input, process.env.LEADING_TASK);
      if (out) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: event, ...out } }));
      if (mode === 'watch') {
        const told = await watch(root, input);
        // Claude Code wakes the session with what a hook set with asyncRewake writes, when it ends with 2.
        if (told) { process.stderr.write(`${told}\n`); process.exitCode = 2; }
      }
    }
  } catch (error) {
    // Claude Code shows the message of a hook that ends with 1 as a notice, and still lets the action through.
    // One that ends with 0 it shows only in its debug log, and 2 would block.
    console.error(mode === 'watch'
      ? `leading-projects: the watch hook failed, so a task's session that waits at a prompt isn't told here until it works again: ${error.message}`
      : `leading-projects: the ${mode} hook failed, and let this through: ${error.message}`);
    process.exitCode = 1;
    // A watch runs in the background, where a failure isn't shown; it wakes the lead instead, once for each fault,
    // so that a lasting one doesn't wake it at the end of every turn.
    if (mode === 'watch' && root) {
      try {
        const file = path.join(runnerDir(root), 'watch-fault');
        if (readJson(file, null) !== error.message) { writeJson(file, error.message); process.exitCode = 2; }
      } catch { /* it stays a failure that ends with 1 */ }
    }
  }
}
