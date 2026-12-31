// What start, add and stop share: a task's branch folders, the fields they write on its page,
// what it may not be started on, and its session in Claude Code.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { readPages, findTask, mainBranch } from './pages.mjs';
import { listSessions, claude as claudeCommand } from './sessions.mjs';

// The agent a task's session is opened with, by the task's type: research for a research task, task for
// any other. The plugin's own, or the project's where it has one of that name.
const plugin = JSON.parse(fs.readFileSync(new URL('../.claude-plugin/plugin.json', import.meta.url), 'utf8')).name;
export const agentFor = (root, task) => {
  const name = task.fields.type === 'research' ? 'research' : 'task';
  return fs.existsSync(path.join(root, `.claude/agents/${name}.md`)) ? name : `${plugin}:${name}`;
};

// Git, cut off from any repository the runner itself was started inside, such as from a hook.
// In the C locale, so that what git writes for the runner to read, such as the lock on a branch folder it
// is making, is in the words the runner looks for.
const gitEnv = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))), LC_ALL: 'C' };
export function git(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, env: gitEnv, encoding: 'utf8' });
  return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

// A refusal, in one form for every command: what didn't happen, what changed, why, what to do
// (one way or several), and where the details are. It is the last thing on the screen.
//
// What changed is set by stage, with changed(), by the command as it goes: before it has
// written anything, "Nothing has changed."; after, what it has done or where to look. A refusal
// made while no stage has said what changed is a fault in the runner, so that one can't be
// written without it.
export class Refusal extends Error {
  constructor(why, ways, { details, again } = {}) {
    super(why);
    this.ways = [ways].flat().filter(Boolean);
    Object.assign(this, { details, again });
  }
}
// refuse(why, way or [ways], { details, again }): why is a sentence, or several lines; details
// says where the whole of it is; again is what to run after the ways, as "merge again".
export const refuse = (why, ways, more) => { throw new Refusal(why, ways, more); };

let state = { stopped: null, changed: null, again: null };
// What didn't happen, as "task 3 was not merged", and the command to run again after doing what it says.
export const stopping = (stopped, again) => { Object.assign(state, { stopped }, again ? { again } : {}); };
// What has changed by this stage of the command, in words: "Nothing has changed." when nothing has.
export const changed = (text) => { state.changed = text; };

export function refusalText({ stopped, changed: what, why, ways, again, details }) {
  if (!what) throw new Error(`a refusal was made with nothing saying what changed: ${stopped}: ${why}`);
  const indent = (text, by) => String(text).split('\n').map((l, i) => (i ? ' '.repeat(by) : '') + l).join('\n');
  const then = again ? `, then ${again}` : '';
  const out = [`STOPPED: ${stopped}. ${what}`, '', why, ''];
  if (ways.length === 1) out.push(`What to do: ${indent(ways[0], 2)}${then ? ` Then ${again}.` : ''}`);
  else if (ways.length) out.push(`Do one of these${then}:`, ...ways.map((w) => `  - ${indent(w, 4)}`));
  if (details) out.push('', details);
  return out.join('\n');
}

// Runs a command's body, printing a refusal in its form. Anything else thrown is a fault in the
// runner, and is left to the runner to print as one. stopped and changed are where the command
// begins: nothing done, and nothing changed until a stage says otherwise.
export async function refusing(name, body, { stopped = `${name} did nothing`, again = '' } = {}) {
  state = { stopped, changed: null, again };
  try {
    return await body();
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    console.error(`\n${refusalText({ ...state, why: error.message, ways: error.ways, details: error.details, again: error.again ?? state.again })}`);
    return 1;
  }
}
// What a fault in the runner may have changed, for the runner to say: what the last stage set.
export const faultChanged = () => state.changed;

// The task, read from its page, or a refusal naming the tasks there are.
export function readTask(root, ref, command) {
  if (!ref) refuse('no task was given.', `run ${command} {task}, with the task's number or the name of its page.`);
  const pages = readPages(root);
  const task = findTask(pages, ref);
  if (!task) {
    refuse(`there is no task "${ref}" in tasks/.`,
      `give one of ${pages.tasks.map((t) => t.name).join(', ') || 'none: tasks/ has no task pages'}.`);
  }
  return { pages, task };
}

// One branch folder for each repository the task touches, named after the repository's last folder;
// components that share a repository share it. `system` is the top repository, for a task that
// changes a contract or a system test, and for a research task, whose answer goes in docs/research/. Each is { names, repository (absolute), folder (relative to root),
// main (the repository's main branch, which a new branch starts from) }.
export function folders(root, pages, task, components, withSystem) {
  const byRepo = new Map();
  for (const c of components) {
    const entry = pages.system?.components?.[c];
    if (!entry || typeof entry.repository !== 'string') {
      refuse(`system.json says nothing of where ${c}'s repository is.`,
        `add ${c} to system.json's components, with its repository, and run it again.`);
    }
    const repository = path.resolve(root, entry.repository);
    if (!byRepo.has(repository)) {
      const main = mainBranch(pages.system, entry.repository);
      if (main.error) refuse(`${main.error}.`, 'give them one main branch in system.json, and run it again.');
      byRepo.set(repository, { names: [], repository, folder: `worktrees/${task.name}/${path.basename(repository)}`, main: main.branch });
    }
    byRepo.get(repository).names.push(c);
  }
  const all = [...byRepo.values()];
  const named = all.map((f) => f.folder);
  const twice = named.find((f, i) => named.indexOf(f) !== i);
  if (twice) {
    refuse(`two repositories would share the branch folder ${twice}: ${all.filter((f) => f.folder === twice).map((f) => path.relative(root, f.repository)).join(' and ')}.`,
      'give one of them a folder with another last name, in system.json, and run it again.');
  }
  if (withSystem) {
    const main = mainBranch(pages.system, null);
    if (main.error) refuse(`${main.error}.`, 'give the system\'s own repository one main branch, as branch at the top of system.json, and run it again.');
    all.push({ names: ['system'], repository: root, folder: `worktrees/${task.name}/system`, main: main.branch });
  }
  // Each new branch starts from its repository's main branch, so every one is looked for before anything is made.
  for (const f of all) {
    const where = path.relative(root, f.repository) || 'the top repository';
    if (!git(f.repository, 'rev-parse', '--verify', '--quiet', `refs/heads/${branchOf(task)}`).ok &&
        !git(f.repository, 'rev-parse', '--verify', '--quiet', `refs/heads/${f.main}`).ok) {
      const named = f.main === 'main' ? ', since system.json names no other' : ' by system.json';
      refuse(`${where} has no branch ${f.main}, which is its main branch${named}, so ${branchOf(task)} has nothing to start from.`,
        f.names[0] === 'system'
          ? `name the system's own main branch at the top of system.json, as branch, and run it again.`
          : `name the main branch of ${f.names.join(' and ')} in system.json, as branch, and run it again.`);
    }
  }
  return all;
}

export const branchOf = (task) => `task/${task.name}`;

// One start or add of a task at a time on this computer: a lock file in the top repository's git
// folder, holding the process id, which counts as stale once that process is gone. Gives its release.
export function lockTask(root, task, command) {
  const dir = path.join(git(root, 'rev-parse', '--path-format=absolute', '--git-common-dir').out, 'runner');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${task.name}.lock`);
  for (let tries = 0; tries < 2; tries++) {
    try {
      fs.writeFileSync(file, String(process.pid), { flag: 'wx' });
      return () => { try { fs.unlinkSync(file); } catch { /* already gone */ } };
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    const pid = Number(fs.readFileSync(file, 'utf8'));
    if (alive(pid)) {
      refuse(`another start or add of task ${task.name} is running, as process ${pid}.`,
        `wait for it to finish, and run ${command} again if it is still needed.`);
    }
    fs.rmSync(file, { force: true });
  }
  refuse(`task ${task.name}'s lock, ${file}, couldn't be taken.`, `make sure no start or add of it is running, remove that file, and run ${command} again.`);
}

function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; }
}

const real = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };

// Git's own folder for a branch folder of `repository`, in {common}/worktrees/, or null. It is found in the
// repository itself, not by asking git: a `git worktree add` cut short can leave one half written, and
// then git's own worktree commands fail in the whole repository. Git writes, in order, a lock saying
// initializing, its folder's gitdir naming the branch folder's .git, that .git, and the rest; so it is
// found from the branch folder's .git, or, where that is empty or not there yet, from its gitdir.
function adminOf(repository, full) {
  const common = git(repository, 'rev-parse', '--path-format=absolute', '--git-common-dir').out;
  if (!common) return null;
  const dir = path.join(common, 'worktrees');
  const read = (p) => { try { return fs.readFileSync(p, 'utf8').trim(); } catch { return null; } };
  // The folder may not be there yet, so its own folder's real path is taken, with its name.
  const dotGit = path.join(real(path.dirname(full)), path.basename(full), '.git');
  const names = (g) => { const named = read(path.join(g, 'gitdir')); return named ? real(path.resolve(g, named)) === real(dotGit) : null; };
  const m = (read(path.join(full, '.git')) || '').match(/^gitdir: (.*)$/m);
  if (m) {
    const g = path.resolve(full, m[1].trim());
    // Git's folder has to name this one back, where it says anything yet: a .git copied from elsewhere is someone else's.
    return real(path.dirname(g)) === real(dir) && names(g) !== false ? g : null;
  }
  let all = [];
  try { all = fs.readdirSync(dir); } catch { return null; }
  return all.map((n) => path.join(dir, n)).find((g) => names(g) === true) || null;
}

// Whether git is still making the folder, or was cut short in making it: until `git worktree add`
// finishes, it keeps a lock saying initializing, and nothing else, which in the C locale the runner
// gives git is that word. Under the task's lock, that is a git left running, or one cut short. A lock
// with any other reason is someone's own, and its folder is left to the checks that follow.
function initializing(repository, full) {
  const admin = adminOf(repository, full);
  if (!admin) return false;
  try { return /^initializing\n?$/.test(fs.readFileSync(path.join(admin, 'locked'), 'utf8')); } catch { return false; }
}

// Takes away a branch folder git was cut short in making, with git's own folder for it, which git's
// commands can't be trusted to take away when it is half written. A file a dying git was still writing
// can arrive meanwhile, so removing is tried again.
function removeCutShort(f, full) {
  const admin = adminOf(f.repository, full);
  fs.rmSync(full, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  if (admin) fs.rmSync(admin, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  git(f.repository, 'worktree', 'prune');
}

// A folder git is making: how long it may stay still before it counts as cut short, and the longest
// it is waited for while it still changes.
const stillFor = 2000;
const waitAtMost = 120000;
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// What git has written so far in a branch folder and in its own folder for it: each file's name, size
// and time. It changes while git is still writing there.
function written(full) {
  const parts = [];
  const walk = (dir) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      let st;
      try { st = fs.lstatSync(p); } catch { continue; }
      parts.push(`${p}\0${st.size}\0${st.mtimeMs}`);
      if (e.isDirectory()) walk(p);
    }
  };
  walk(full);
  try { walk(path.resolve(full, fs.readFileSync(path.join(full, '.git'), 'utf8').match(/^gitdir: (.*)$/m)[1].trim())); } catch { /* none yet */ }
  return parts.sort().join('\n');
}

// Where the runner keeps the process id of the git making a branch folder, beside the tasks' locks, so
// that a later start can tell that git is still at work when nothing is written for a while, as with
// a slow filter or a large file.
const gitPidFile = (root, task, f) => path.join(git(root, 'rev-parse', '--path-format=absolute', '--git-common-dir').out,
  'runner', `${task.name}.${path.basename(f.folder)}.git-pid`);

// Waits while git is still making the folder: whoever ran it may be gone, and git with them or not.
// Gives 'made' once git has finished it, or 'cut short' once the git that was making it is gone and
// nothing in it has changed for stillFor, since a git dying can still write for a moment. A folder
// still being made after waitAtMost is refused, and left to the git making it.
function waitForGit(root, task, f, full) {
  const until = Date.now() + waitAtMost;
  const pidFile = gitPidFile(root, task, f);
  const gitAlive = () => { try { return alive(Number(fs.readFileSync(pidFile, 'utf8'))); } catch { return false; } };
  let last = written(full);
  let still = Date.now();
  for (;;) {
    if (!initializing(f.repository, full)) return 'made';
    if (gitAlive()) still = Date.now();
    if (Date.now() - still >= stillFor) return 'cut short';
    if (Date.now() >= until) {
      refuse(`git is still making ${f.folder}, after ${waitAtMost / 1000} seconds, so it was left to finish${gitAlive() ? ` (it is process ${fs.readFileSync(pidFile, 'utf8').trim()})` : ''}.`,
        'wait until nothing more is written in it, and run it again.');
    }
    sleep(100);
    const now = written(full);
    if (now !== last) { last = now; still = Date.now(); }
  }
}

// Makes one branch folder, or finds it already made. Gives true when it made it.
// Call it holding the task's lock.
export async function makeFolder(root, task, f) {
  const branch = branchOf(task);
  const full = path.join(root, f.folder);
  // A folder git is still making is waited for, and used once git has finished it. One it was cut short
  // in making holds only part of a checkout, and no session has worked in it, since the session is opened
  // once the folders are made: it is made again, and the branch is kept.
  if (initializing(f.repository, full)) {
    if (waitForGit(root, task, f, full) === 'made') {
      console.log(`git was still making ${f.folder}, and it was waited for until git had finished it.`);
    } else {
      removeCutShort(f, full);
      console.log(`git was cut short in making ${f.folder}, and nothing in it had changed for ${stillFor / 1000} seconds, so it is made again.`);
    }
  }
  // An empty folder is what a `git worktree add` cut short can leave; it holds nothing to lose.
  if (fs.existsSync(full) && fs.statSync(full).isDirectory() && fs.readdirSync(full).length === 0) {
    try { fs.rmdirSync(full); } catch (error) { if (error.code !== 'ENOTEMPTY') throw error; }
  }
  if (fs.existsSync(full)) {
    const common = git(full, 'rev-parse', '--path-format=absolute', '--git-common-dir');
    const mine = git(f.repository, 'rev-parse', '--path-format=absolute', '--git-common-dir');
    const on = git(full, 'symbolic-ref', '--quiet', '--short', 'HEAD');
    if (common.ok && mine.ok && common.out === mine.out && on.out === branch) return false;
    refuse(`${f.folder} is there, but isn't a branch folder of ${path.relative(root, f.repository) || 'the top repository'} ` +
      `on ${branch}${on.out ? ` (it is on ${on.out})` : ''}, so it was left as it is.`,
      `look at what is in it. If nothing there is needed, move it out of worktrees/ and run it again.`);
  }
  git(f.repository, 'worktree', 'prune');
  const has = git(f.repository, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`).ok;
  const where = path.relative(root, f.repository) || 'the top repository';
  const made = await gitMaking(root, task, f, has
    ? ['worktree', 'add', '--quiet', full, branch]
    : ['worktree', 'add', '--quiet', '-b', branch, full, f.main]);
  if (!made.ok) {
    refuse(`git couldn't make ${f.folder}: ${made.err}`,
      `put right what git says, in ${where}, and run it again.`);
  }
  return true;
}

// Runs the git that makes a branch folder, with its process id written down while it runs.
function gitMaking(root, task, f, args) {
  const pidFile = gitPidFile(root, task, f);
  return new Promise((resolve) => {
    fs.mkdirSync(path.dirname(pidFile), { recursive: true });
    const child = spawn('git', args, { cwd: f.repository, env: gitEnv });
    if (child.pid) fs.writeFileSync(pidFile, String(child.pid));
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    let ended = false;
    const done = (code, error) => {
      if (ended) return;
      ended = true;
      fs.rmSync(pidFile, { force: true });
      resolve({ ok: code === 0, out: out.trim(), err: (err || error?.message || '').trim() });
    };
    child.on('error', (error) => done(null, error));
    child.on('close', (code) => done(code));
  });
}

// The task's page, with one front-matter field set. Unchanged text when it already says so.
export function setField(text, key, value) {
  const end = text.indexOf('\n---', 3);
  const head = text.slice(0, end);
  const re = new RegExp(`^${key}:.*$`, 'm');
  const line = `${key}: ${value}`;
  const next = re.test(head) ? head.replace(re, line) : `${head}\n${line}`;
  return next + text.slice(end);
}

// Writes the page and commits only it, in the top repository. Nothing is committed when the page
// already says this and is committed. withEdits commits the page's other unsaved changes too.
export function writePage(root, task, change, message, { withEdits = false } = {}) {
  const file = path.join(root, task.file);
  const text = fs.readFileSync(file, 'utf8');
  const next = change(text);
  // Only what the runner writes is committed. Other unsaved changes on the page are the lead's, to save.
  const saved = git(root, 'show', `HEAD:${task.file}`);
  if (!withEdits && saved.ok && change(saved.out + (text.endsWith('\n') && !saved.out.endsWith('\n') ? '\n' : '')).trim() !== next.trim()) {
    refuse(`${task.file} has changes that aren't saved, and committing the runner's change would commit them too.`,
      'save the page (or undo the changes), and run it again.');
  }
  if (next !== text) fs.writeFileSync(file, next);
  if (git(root, 'status', '--porcelain', '--', task.file).out === '') return false;
  const done = git(root, 'commit', '--quiet', '--only', '-m', message, '--', task.file);
  if (!done.ok) {
    refuse(`git couldn't commit ${task.file}: ${done.err || 'it gave no reason'}`,
      'put right what git says in the top repository, and run it again. The page is written; only its commit is missing.');
  }
  return true;
}

// Claude Code, or what stands in for it in a quick test.
export function claude(root, args) {
  const r = spawnSync(claudeCommand(), args, { cwd: root, encoding: 'utf8' });
  if (r.error) {
    refuse(`Claude Code couldn't be run (${claudeCommand()}): ${r.error.message}`,
      'install Claude Code, or put it on the PATH, and run it again.');
  }
  return { code: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

// The task's sessions in Claude Code's list, newest first; the first is the task's. A refusal when
// the list can't be read, since then a second session could be opened beside one that is running.
export async function sessionsOfTask(root, task) {
  const { list, error } = await listSessions(root);
  if (error) refuse(error, 'run `claude agents --json --all` to see what is wrong, put it right, and run it again.');
  return list.filter((s) => s.kind === 'background' && s.name === task.name)
    .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
}

// The task's session in Claude Code's list, or null.
export const sessionOfTask = async (root, task) => (await sessionsOfTask(root, task))[0] || null;

// What a session shows now, as `claude logs` gives it, as plain lines: its last screen, such as a
// question it waits at. Empty when Claude Code shows nothing.
export function screenOf(root, id) {
  const r = spawnSync(claudeCommand(), ['logs', id], { cwd: root, encoding: 'utf8', timeout: 5000 });
  const text = `${r.stdout || ''}\n${r.stderr || ''}`
    .replace(/\x1b\[\d*G/g, ' ')
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
    .replace(/\x1b[()][0-9A-Za-z]/g, '');
  return text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l && !/^[─━-]+$/.test(l) && !/^\d+$/.test(l)).slice(-12);
}

// ---- What git ignores, which is in no branch ----

// What is plainly rebuilt from what is committed, by its name at any depth. A task's folder that holds only
// these, of what git ignores, is removed after a merge. Anything else keeps it: a name such as build or cache
// doesn't say that nothing in it is needed.
export const REBUILT = ['node_modules', '__pycache__', '.venv', '.DS_Store'];
export const rebuilt = (p) => p.replace(/\/$/, '').split('/').some((part) => REBUILT.includes(part));

// The arguments for git status that list what git ignores, as each rule matches it: a folder a rule matches is
// one entry, ending in "/". `paths`, when given, limits it to those paths, taken as written, and without regard
// to case where the repository's files are (core.ignorecase), as on macOS, where git would write over them so.
export const ignoredArgs = (paths, icase) => ['status', '--porcelain', '-z', '--ignored=matching', '--untracked-files=all',
  ...(paths ? ['--', ...paths.map((p) => `:(literal${icase ? ',icase' : ''})${p}`)] : [])];
// The paths in what those arguments give.
export const ignoredFrom = (out) => out.split('\0').filter((e) => e.startsWith('!! ')).map((e) => e.slice(3));

// What git ignores in a folder, as { paths }, or { error } where git can't say all of it: it fails, or
// warns that it couldn't read something, such as a folder it can't open, and lists the rest.
export function ignoredIn(dir, paths) {
  const icase = Boolean(paths) && git(dir, 'config', '--bool', 'core.ignorecase').out === 'true';
  const r = spawnSync('git', ignoredArgs(paths, icase), { cwd: dir, env: gitEnv, encoding: 'utf8', maxBuffer: 64 << 20 });
  const err = (r.stderr || r.error?.message || '').trim();
  if (r.status !== 0 || err) return { error: err.split('\n')[0] || `git ended with ${r.status}` };
  return { paths: ignoredFrom(r.stdout), icase };
}

// What a folder kept for what git ignores in it holds, and how to remove it with its branch once what is
// needed is moved out, in commands run in the top folder. `repo` and `folder` are relative to it.
export function keptWords(repo, folder, branch, { paths, error }) {
  const q = (s) => (/^[\w./@:+-]+$/.test(s) ? s : `'${s.replace(/'/g, '\'\\\'\'')}'`);
  const c = repo === '.' ? '' : `-C ${q(repo)} `;
  const remove = `git ${c}worktree remove ${q(path.posix.relative(repo, folder))} && git ${c}branch -d ${q(branch)}`;
  const shown = paths ? [...paths.slice(0, 10), ...(paths.length > 10 ? [`and ${paths.length - 10} more`] : [])].join(', ') : '';
  const holds = error ? `git couldn't say what it ignores in it (${error}), so it may hold what is in no branch`
    : paths.length ? `git ignores ${shown} in it, which ${paths.length === 1 ? 'is' : 'are'} in no branch`
      : 'git ignores nothing in it now but what is rebuilt';
  return `${holds}. Once what is needed is moved out, remove it with \`${remove}\`.`;
}
