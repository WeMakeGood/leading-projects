// The plugin's hooks. Outside a project, one with no system.json, they do nothing.
//   place   gives a session, and each subagent it starts, its place in the project
//   git     asks the person before a push, refuses one in a task's session, and refuses a branch folder outside the project
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findRoot } from '../runner/runner.mjs';
import { readPages, findTask } from '../runner/pages.mjs';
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

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    let input = null, unread = null;
    try { input = JSON.parse(fs.readFileSync(0, 'utf8')); } catch (error) { unread = error; }
    // Input that can't be read is a failure only in a project. Outside one, the hooks do nothing.
    const root = findRoot(process.env.CLAUDE_PROJECT_DIR || input?.cwd || process.cwd());
    if (root) {
      if (unread) throw unread;
      const event = input.hook_event_name;
      let out = null;
      if (process.argv[2] === 'place') { const text = place(root, event, process.env.LEADING_TASK); out = text && { additionalContext: text }; }
      if (process.argv[2] === 'git') out = git(input.tool_input?.command || '', input.cwd || root, root, process.env.LEADING_TASK);
      if (out) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: event, ...out } }));
    }
  } catch (error) {
    // Claude Code shows the message of a hook that ends with 1 as a notice, and still lets the action through.
    // One that ends with 0 it shows only in its debug log, and 2 would block.
    console.error(`leading-projects: the ${process.argv[2]} hook failed, and let this through: ${error.message}`);
    process.exitCode = 1;
  }
}
