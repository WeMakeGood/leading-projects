// The plugin's hooks. Outside a project, one with no system.json, they do nothing.
//   place   gives a session, and each subagent it starts, its place in the project
//   git     asks the person before a git push, and refuses a branch folder outside the project
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findRoot } from '../runner/runner.mjs';
import { readPages, findTask } from '../runner/pages.mjs';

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

// One word of a shell command, in quotes or not, and git with whatever options come before what it is to do.
const word = '(?:"[^"]*"|\'[^\']*\'|[^\\s;&|]+)';
const gitTo = (what) => new RegExp(`\\bgit((?:\\s+(?:-[Cc]\\s+${word}|--?[\\w-]+(?:=${word})?))*)\\s+${what}(?=[\\s;&|)]|$)([^;&|\\n]*)`, 'g');
const bare = (w) => w.replace(/^(["'])(.*)\1$/, '$2');

export function git(command, cwd, root) {
  if (gitTo('push').test(command)) {
    return { permissionDecision: 'ask', permissionDecisionReason: 'This pushes work off this computer. Nothing is pushed in this project without the architect\'s say.' };
  }
  for (const m of command.matchAll(gitTo('worktree\\s+add'))) {
    const words = m[2].match(new RegExp(word, 'g')) || [];
    let where = null;
    for (let i = 0; i < words.length; i++) {
      if (['-b', '-B', '--reason'].includes(words[i])) i++;
      else if (!words[i].startsWith('-')) { where = bare(words[i]); break; }
    }
    const cd = [...command.slice(0, m.index).matchAll(new RegExp(`\\bcd\\s+(${word})`, 'g'))].map((x) => bare(x[1]));
    const c = m[1].match(new RegExp(`-C\\s+(${word})`));
    const steps = [cwd, ...cd, ...(c ? [bare(c[1])] : []), where];
    if (!where || steps.some((s) => /[$`*]/.test(s))) continue; // it can't be told from here
    const at = path.resolve(...steps.map((s) => s.replace(/^~(?=\/|$)/, process.env.HOME || '~')));
    if (at !== root && !at.startsWith(`${root}${path.sep}`)) {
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
      if (process.argv[2] === 'git') out = git(input.tool_input?.command || '', input.cwd || root, root);
      if (out) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: event, ...out } }));
    }
  } catch (error) {
    // Claude Code shows the message of a hook that ends with 1 as a notice, and still lets the action through.
    // One that ends with 0 it shows only in its debug log, and 2 would block.
    console.error(`leading-projects: the ${process.argv[2]} hook failed, and let this through: ${error.message}`);
    process.exitCode = 1;
  }
}
