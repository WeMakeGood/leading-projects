// status: where everything stands, from the pages, git and Claude Code's list of sessions,
// and from nothing remembered.
//
//   status          writes tasks/OVERVIEW.md, and answers in at most 60 lines, what needs the person first
//   status {x}      the detail of one component or task (a task by number or name), and writes nothing
//
// A task's state is the one on its own page. What git and Claude Code show is put beside it, never in its place.
// What can't be read is named, by page and line, or by folder, and the rest is shown.
//
// Claude Code's sessions are read through sessions.mjs: a task's session has its page's full name.
// When they come from a stand-in (RUNNER_CLAUDE), the overview says so.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { readPages, findTask, mainBranch, normalRepo as normal, testOf } from '../pages.mjs';
import { listSessions, sessionOf, startWould } from '../sessions.mjs';
import { refusalText, ignoredArgs, ignoredFrom, rebuilt, keptWords } from '../task-work.mjs';
import { runnerDir, currentAsks, waitWords, attachBy } from '../waits.mjs';

const states = ['proposed', 'approved', 'running', 'merged', 'done', 'dropped'];
const answerLines = 60;

// Git, cut off from any repository the runner itself was called from, such as by a hook.
const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
const exec = (file, args, options = {}) => new Promise((resolve, reject) => {
  execFile(file, args, { maxBuffer: 64 << 20, encoding: 'utf8', ...options }, (error, stdout, stderr) => {
    if (error) { error.message = (stderr || error.message).trim(); reject(error); } else resolve(stdout);
  });
});
const git = (cwd, ...args) => exec('git', args, { cwd, env: gitEnv });
const real = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
// What git ignores in a folder, but what is plainly rebuilt: { paths }, or { error } where git can't say all of it.
const ignoredOf = (dir) => new Promise((resolve) => {
  execFile('git', ignoredArgs(), { cwd: dir, env: gitEnv, encoding: 'utf8', maxBuffer: 64 << 20 }, (error, stdout, stderr) => {
    const err = (stderr || error?.message || '').trim();
    resolve(error || err ? { error: err.split('\n')[0] || 'git failed' } : { paths: ignoredFrom(stdout).filter((p) => !rebuilt(p)) });
  });
});

export default async function status(args, { root }) {
  const facts = await gather(root);
  if (args.length) {
    const ref = args.join(' ');
    const lines = detail(facts, ref);
    if (!lines) {
      // status writes nothing when it gives one component or task.
      console.error(`\n${refusalText({ stopped: 'status showed nothing', changed: 'Nothing has changed.',
        why: `there is no component or task "${ref}". Components: ${componentNames(facts).join(', ') || 'none'}. ` +
          `Tasks: ${facts.pages.tasks.map((t) => t.number ?? t.name).join(', ') || 'none'}.`,
        ways: ['give one of them, a task by its number or its name.'] })}`);
      return 1;
    }
    console.log(local(facts, lines).join('\n'));
    return 0;
  }
  fs.mkdirSync(path.join(root, 'tasks'), { recursive: true });
  fs.writeFileSync(path.join(root, 'tasks/OVERVIEW.md'), local(facts, overview(facts)).join('\n') + '\n');
  console.log(local(facts, answer(facts)).join('\n'));
  return 0;
}

// ---- What there is to know ----

export async function gather(root) {
  const pages = readPages(root);
  const unreadable = [];
  // Each component's repository, and the system's own, with its main branch.
  const repoPaths = [...new Set(['.', ...Object.values(pages.system?.components || {})
    .map((c) => c?.repository).filter((r) => typeof r === 'string').map(normal)])];

  const [sessions, repos, folders, unsaved] = await Promise.all([
    listSessions(root),
    Promise.all(repoPaths.map((r) => readRepository(root, r, mainBranch(pages.system, r)))),
    readFolders(root),
    git(root, 'status', '--porcelain', '--', 'docs', 'contracts', 'tasks', 'tools').then(
      (out) => out.split('\n').filter(Boolean).map((l) => l.slice(3)).filter((f) => f !== 'tasks/OVERVIEW.md'),
      (e) => { unreadable.push({ where: '.', message: `git can't read the top folder, so pages not saved aren't shown: ${e.message}` }); return []; }),
  ]);
  if (sessions.error) unreadable.push({ where: 'Claude Code', message: `${sessions.error}. No session is shown` });
  // Each session with the task whose page has its name, or null; running ones first.
  const taskNames = new Set(pages.tasks.map((t) => t.name));
  sessions.list = sessions.list.map((x) => ({ ...x, task: taskNames.has(x.name) ? x.name : null }))
    .sort((a, b) => (b.running - a.running) || a.name.localeCompare(b.name) || (b.startedAt ?? 0) - (a.startedAt ?? 0));
  // What each session that waits asks, as its own hook wrote it down.
  if (sessions.list.some(waits)) {
    let dir = null;
    try { dir = runnerDir(root); } catch { /* what it asks isn't known, and Claude Code's word for the wait is given */ }
    for (const x of sessions.list.filter(waits)) x.asks = dir ? currentAsks(root, x, dir) : [];
  }
  for (const r of repos) if (r.error) unreadable.push({ where: r.path, message: r.error });

  // Each folder under worktrees/{task}/, with the repository it belongs to and its branch.
  const byGitDir = new Map(repos.filter((r) => r.gitDir).map((r) => [r.gitDir, r]));
  const work = [];
  for (const f of folders) {
    if (f.error) { unreadable.push({ where: f.folder, message: f.error }); continue; }
    const repo = byGitDir.get(f.gitDir);
    const known = repo?.branches[f.branch];
    work.push({ task: f.task, repo: repo ? repo.path : null, folder: f.folder, branch: f.branch, main: repo?.main ?? null,
      ahead: known ? known.ahead : null, behind: known ? known.behind : null, uncommitted: f.uncommitted, dir: f.dir });
  }
  // A folder whose branch its repository doesn't list, such as one on a detached HEAD, is counted from its HEAD.
  await Promise.all(work.filter((w) => w.ahead === null && w.main && w.dir).map(async (w) => {
    try {
      [w.ahead, w.behind] = (await git(w.dir, 'rev-list', '--left-right', '--count', `HEAD...refs/heads/${w.main}`)).trim().split(/\s+/).map(Number);
    } catch { /* how far it is stays unknown */ }
  }));
  // Task branches with no folder of their own, kept after their folder was removed, are work too.
  for (const r of repos) {
    for (const [branch, b] of Object.entries(r.branches)) {
      if (!branch.startsWith('task/') || work.some((w) => w.repo === r.path && w.branch === branch)) continue;
      work.push({ task: branch.slice(5), repo: r.path, folder: null, branch, main: r.main, ahead: b.ahead, behind: b.behind, uncommitted: [] });
    }
  }
  for (const w of work) w.taskPage = findTask(pages, w.task)?.name === w.task ? findTask(pages, w.task) : null;
  // A folder kept after its task was merged, for what git ignores in it, which is in no branch: what that is now.
  await Promise.all(work.filter((w) => w.dir && w.repo && ['merged', 'done'].includes(w.taskPage?.fields.status) && !unmerged(w))
    .map(async (w) => { w.kept = await ignoredOf(w.dir); }));
  for (const w of work) delete w.dir;

  return { root, now: new Date(), pages, sessions, repos, work, unsaved, unreadable, standIn: sessions.standIn };
}

// A repository: its task branches with how far each is from its main branch, and its version tags.
// `main` is mainBranch's answer for it: { branch } or { error }.
async function readRepository(root, rel, main) {
  const dir = path.join(root, rel);
  const repo = { path: rel, main: main.branch ?? null, branches: {}, tags: [], gitDir: null, error: null };
  if (!fs.existsSync(dir)) { repo.error = 'isn\'t there, so its work and versions aren\'t shown'; return repo; }
  try {
    const [gitDir, has] = await Promise.all([
      git(dir, 'rev-parse', '--path-format=absolute', '--git-common-dir'),
      repo.main ? git(dir, 'rev-parse', '--verify', '--quiet', `refs/heads/${repo.main}`).then(() => true, () => false) : false,
    ]);
    repo.gitDir = real(gitDir.trim());
    // Without its main branch, its branches are still listed, with how far each is from it unknown.
    // A conflict in system.json is named among its faults; here its work is only shown as not known.
    if (!main.error && !has) repo.error = `has no branch ${repo.main}, ${repo.main === 'main' ? 'and system.json names no other main branch' : 'its main branch by system.json'}, so how far its work is from it isn't known`;
    const refs = await git(dir, 'for-each-ref', `--format=%(refname)%00${has ? `%(ahead-behind:refs/heads/${repo.main})` : ''}`, 'refs/heads/', 'refs/tags/');
    for (const line of refs.split('\n').filter(Boolean)) {
      const [ref, counts] = line.split('\0');
      const [ahead, behind] = counts ? counts.split(' ').map(Number) : [null, null];
      if (ref.startsWith('refs/heads/')) repo.branches[ref.slice(11)] = { ahead, behind };
      else {
        const name = ref.slice(10);
        const v = name.match(/^v?(\d+)\.(\d+)\.(\d+)$/);
        if (v) repo.tags.push({ name, version: v.slice(1).map(Number), since: behind });
      }
    }
    repo.tags.sort((a, b) => b.version[0] - a.version[0] || b.version[1] - a.version[1] || b.version[2] - a.version[2]);
  } catch (e) {
    repo.error = `git can't read it, so its work and versions aren't shown: ${e.message.split('\n')[0]}`;
  }
  return repo;
}

// Every folder in worktrees/{task}/, with its branch, its repository and what is uncommitted.
async function readFolders(root) {
  const top = path.join(root, 'worktrees');
  const found = [];
  let tasks = [];
  try { tasks = fs.readdirSync(top, { withFileTypes: true }).filter((d) => d.isDirectory()); } catch { return []; }
  for (const t of tasks) {
    for (const d of fs.readdirSync(path.join(top, t.name), { withFileTypes: true })) {
      if (d.isDirectory()) found.push({ task: t.name, folder: `worktrees/${t.name}/${d.name}` });
    }
  }
  return Promise.all(found.map(async (f) => {
    const dir = path.join(root, f.folder);
    if (!fs.existsSync(path.join(dir, '.git'))) return { ...f, error: 'isn\'t a git folder, so nothing in it is counted as work' };
    try {
      const [st, gitDir] = await Promise.all([
        git(dir, 'status', '--porcelain', '--branch'),
        git(dir, 'rev-parse', '--path-format=absolute', '--git-common-dir'),
      ]);
      const [head, ...rest] = st.split('\n').filter(Boolean);
      const branch = /^## HEAD \(no branch\)/.test(head) ? '(detached HEAD)' : head.replace(/^## (No commits yet on )?/, '').split('...')[0].split(' ')[0];
      return { ...f, dir, branch, gitDir: real(gitDir.trim()), uncommitted: rest.map((l) => l.slice(3)) };
    } catch (e) {
      return { ...f, error: `git can't read it, so its work isn't shown: ${e.message.split('\n')[0]}` };
    }
  }));
}

// ---- What follows from it ----

// A title is put in quotation marks, so that a sentence it stands in still reads as one.
const quoted = (title) => `"${title}"`;
const label = (t) => `${t.number ?? '?'}. ${t.title ? quoted(t.title) : t.name}`;
const iterationLabel = (it) => (it.title ? quoted(it.title) : it.name);
const ends = (it) => it.fields.ends || (it.fields.status === 'proposed' && !it.faults.some((x) => x.line === it.at.ends) ? 'when it is approved' : 'unreadable');
const stateOf = (t) => t.fields.status || 'unreadable';
const componentNames = (f) => [...new Set([...f.pages.components.map((c) => c.name), ...Object.keys(f.pages.system?.components || {})])];
const sessionsOf = (f, t) => { const s = sessionOf(f.sessions.list, t.name); return s ? [s] : []; };
// How many sessions a task has besides its newest: earlier ones, and resumed copies of it.
const earlier = (f, name) => Math.max(0, f.sessions.list.filter((x) => x.name === name).length - 1);
const andEarlier = (f, name) => { const n = earlier(f, name); return n ? `, and ${n} earlier session${n === 1 ? '' : 's'}` : ''; };
// The sessions to show: the newest of each task, and each one that has no task.
const shownSessions = (f) => f.sessions.list.filter((x) => !x.task || sessionOf(f.sessions.list, x.task) === x);
const workOf = (f, t) => f.work.filter((w) => w.taskPage === t);
const openDecisions = (f) => f.pages.decisions.filter((d) => d.fields.status === 'open');
const decisionLabel = (d) => `${d.file.startsWith('docs/research/') ? 'question' : 'decision'} ${d.name}`;
const decisionTitle = (d) => (d.title ? quoted(d.title) : '');
const tasksDelivering = (f, component, capability) => f.pages.tasks.filter((t) => (t.fields.delivers || []).includes(`${component}/${capability}`));
const tasksOf = (f, component) => f.pages.tasks.filter((t) => (t.fields.components || []).includes(component));
// A session in the background that waits for an answer, which nobody sees there.
const waits = (s) => s.running && s.state === 'blocked' && s.kind === 'background';
const sessionWord = (s) => (waits(s) ? ['waits for an answer', s.began === false && 'never began']
  : [s.running ? 'running' : 'stopped', s.state, s.status, s.began === false && 'never began']).filter(Boolean).join(', ');
const sessionLine = (f, s) => `${s.name || s.id || 'unnamed'}${s.task ? '' : ' (no task has this name)'}: ${sessionWord(s)}${s.task ? andEarlier(f, s.task) : ''}`;
// Work whose distance from its main branch isn't known is counted as not merged, so that it is shown.
const unmerged = (w) => w.ahead === null || w.ahead > 0 || w.uncommitted.length > 0;
const workWords = (w) => {
  const parts = [];
  if (w.ahead === null) parts.push(`how far it is from ${w.main ?? 'its main branch'} isn't known`);
  else if (w.ahead > 0) parts.push(`${w.ahead} commit${w.ahead === 1 ? '' : 's'} not on ${w.main}`);
  if (w.uncommitted.length) parts.push(`${w.uncommitted.length} file${w.uncommitted.length === 1 ? '' : 's'} uncommitted`);
  return `${w.repo ?? 'a repository not in system.json'}${w.folder ? ` (${w.folder})` : ', no folder'} on ${w.branch}: ${parts.join(', ') || 'all merged'}`;
};
const keptFolders = (f) => f.work.filter((w) => w.kept);
const keptLine = (w) => `${w.folder} is kept after the task was merged: ${keptWords(w.repo, w.folder, w.branch, w.kept)}`;
const waitsFor = (f, t) => (t.fields['rests-on'] || []).map((id) => findTask(f.pages, id))
  .filter((r) => r && stateOf(r) !== 'done').map((r) => `${r.number} (${stateOf(r)})`);
const done = (f, component, capability) => tasksDelivering(f, component, capability).some((t) => stateOf(t) === 'done');

// A running task whose newest session has ended its turn (Claude Code's done): it may have finished, or
// may wait for a message. What it left is said, and what to do; nothing is taken to be finished.
const stoppedWorking = (f, t) => !f.sessions.error && stateOf(t) === 'running' && sessionsOf(f, t)[0]?.state === 'done';
function whatItLeft(f, t) {
  const w = workOf(f, t);
  // A folder and a branch of one repository can hold the same commits, so each repository counts once, by its most.
  const most = new Map();
  for (const x of w.filter((x) => x.ahead > 0)) most.set(x.repo, Math.max(most.get(x.repo) || 0, x.ahead));
  const commits = [...most.values()].reduce((n, a) => n + a, 0);
  const unknown = w.filter((x) => x.ahead === null);
  const files = w.reduce((n, x) => n + x.uncommitted.length, 0);
  const parts = [];
  if (commits) parts.push(`${commits} commit${commits === 1 ? '' : 's'} wait${commits === 1 ? 's' : ''} to be merged`);
  if (unknown.length) parts.push(`how far ${unknown.map((x) => x.branch).join(', ')} in ${unknown.map((x) => x.repo ?? 'a repository not in system.json').join(', ')} is from its main branch isn't known`);
  if (files) parts.push(`it left ${files} file${files === 1 ? '' : 's'} uncommitted`);
  if (!parts.length) return { waits: false, words: 'there is nothing to merge, so read what it said' };
  return { waits: Boolean(commits || unknown.length), words: `${parts.join(', and ')}${files ? ', which merge would refuse' : ''}` };
}

// What needs the person, most pressing first.
function needs(f) {
  const out = [];
  // First, each session that waits for an answer: nothing gets past the question but the person's answer.
  // One that never began waits at a question Claude Code asked before it began.
  const neverBegan = (t) => ['approved', 'running'].includes(stateOf(t)) && sessionsOf(f, t)[0]?.began === false;
  if (!f.sessions.error) {
    for (const s of shownSessions(f).filter((x) => waits(x) && x.began !== false)) {
      const t = s.task && findTask(f.pages, s.task);
      out.push(`${t ? `Task ${label(t)}: its session` : 'The session'} ${s.name || s.id}${t ? '' : ', with no task page,'} waits for an answer: ` +
        `${waitWords(s, s.asks || [])}. Nothing sent to it gets past the question. Answer it with \`claude attach ${attachBy(s, f.sessions.list)}\``);
    }
    for (const t of f.pages.tasks.filter(neverBegan)) {
      const x = sessionsOf(f, t)[0];
      if (!x.running) continue;
      const is = stateOf(t) === 'running' ? 'is running, but' : 'was started, but';
      const mark = stateOf(t) === 'running' ? '' : `, and then run start ${t.name}, which marks the task running`;
      out.push(`Task ${label(t)} ${is} its session ${t.name} (${x.id}) never began: it ${x.state === 'blocked' ? 'waits' : 'may wait'} ` +
        `at a question Claude Code asked before it began. Answer it with \`claude attach ${x.id}\`${mark}; or settle it for every session ` +
        `(a tool server in .mcp.json, in .claude/settings.json) and run start ${t.name}, which ${startWould(f.sessions.list, t.name)}`);
    }
  }
  for (const d of openDecisions(f)) out.push(`Decide ${decisionLabel(d)}${d.title ? `, ${decisionTitle(d)}` : ''} (affects ${(d.fields.affects || []).join(', ') || 'nothing named'})`);
  for (const t of f.pages.tasks.filter((t) => stateOf(t) === 'proposed')) out.push(`Approve or drop task ${label(t)}: proposed`);
  for (const it of f.pages.iterations) {
    if (it.fields.status === 'proposed') out.push(`Approve or drop iteration ${iterationLabel(it)}: proposed`);
    if (it.fields.status === 'open' && it.fields.ends && Date.parse(it.fields.ends) < f.now) {
      out.push(`Iteration ${iterationLabel(it)} ran out of time at ${it.fields.ends}: extend it or close it`);
    }
  }
  for (const c of f.pages.components) {
    if (c.fields.status === 'proposed') out.push(`Approve or change component ${c.name}'s page: proposed`);
    for (const u of c.fields.unanswered || []) out.push(`Say what ${c.name}'s ${u}, not built yet, requires now`);
  }
  if (!f.sessions.error) {
    // A start that met a question leaves the page approved, with the session waiting: it is shown above.
    for (const t of f.pages.tasks.filter((t) => stateOf(t) === 'running' || neverBegan(t))) {
      const s = sessionsOf(f, t);
      const x = s[0];
      const is = stateOf(t) === 'running' ? 'is running, but' : 'was started, but';
      // One that never began has no conversation to resume: start resumes an earlier one that began, or opens a new one.
      const next = startWould(f.sessions.list, t.name);
      const mark = stateOf(t) === 'running' ? '' : `, and then run start ${t.name}, which marks the task running`;
      if (x?.began === false && x.running) {
        // Shown first, above.
      } else if (x?.began === false) {
        out.push(`Task ${label(t)} ${is} its session ${t.name} (${x.id}) never began, and is ${x.state || 'not running'}: ` +
          `\`claude logs ${x.id}\` may say why; put that right and run start ${t.name}, which ${next}`);
      } else if (stoppedWorking(f, t)) {
        out.push(`Task ${label(t)}: its session ${t.name} (${x.id}) has stopped working, and ${whatItLeft(f, t).words}`);
      } else if (x && waits(x)) {
        // Shown first, above.
      } else if (!s.some((x) => x.running)) {
        out.push(s.length
          ? `Task ${label(t)} is running, but its session ${t.name} has stopped (${s[0].state || 'no state given'}): read what it left, or start it again to resume`
          : `Task ${label(t)} is running, but Claude Code has no session named ${t.name}: start it again, or correct its page`);
      }
    }
  }
  return out;
}

function cantRead(f) {
  return [
    ...f.pages.faults.map((x) => ({ file: x.file, text: `${x.file}:${x.line} ${x.message}` })),
    ...f.unreadable.map((x) => ({ file: null, text: `${x.where}: ${x.message}` })),
  ];
}

function gaps(f) {
  const out = [];
  const designed = new Set(f.pages.components.map((c) => c.name));
  for (const name of componentNames(f)) {
    if (!designed.has(name)) out.push(`${name} isn't designed yet: it is in system.json, with no page`);
    if (!tasksOf(f, name).length) out.push(`${name} has no tasks`);
    // What merge would run for it. A component only on a page has no entry to hold a test, which is a gap of its own.
    if (f.pages.system?.components && Object.hasOwn(f.pages.system.components, name) && !testOf(f.pages.system, name)) out.push(`${name} has no test in system.json`);
  }
  for (const c of f.pages.components) {
    for (const cap of c.fields.capabilities || []) {
      if (!tasksDelivering(f, c.name, cap).length) out.push(`${c.name}'s ${cap} has no task that delivers it`);
    }
    if (c.fields['existing-code'] === 'not-run') out.push(`${c.name}'s existing code hasn't been run`);
  }
  for (const w of f.work) if (!w.taskPage) out.push(`work with no task page: ${workWords(w)}`);
  return out;
}

// ---- tasks/OVERVIEW.md ----

function overview(f) {
  const L = [];
  const link = (file) => path.posix.relative('tasks', file);
  const taskLink = (t) => `[${label(t)}](${link(t.file)})`;
  L.push('# Overview', '',
    `Written by \`status\` at ${stamp(f.now)}, from the pages, git and Claude Code's list of sessions. It is written again each time, so don't edit it.`);
  if (f.standIn) L.push('', '**The sessions here are from a stand-in for Claude Code, not from Claude Code itself.**');

  L.push('', '## Needs you', '', ...list(needs(f)));
  L.push('', '## Can\'t be read', '', ...list(cantRead(f).map((x) => x.text)));

  L.push('', '## Tasks', '', '| Task | State | Components | Session | Work not merged | Waits for |', '| --- | --- | --- | --- | --- | --- |');
  for (const t of [...f.pages.tasks].sort((a, b) => order(a) - order(b) || (a.number ?? 0) - (b.number ?? 0))) {
    const s = sessionsOf(f, t).map((x) => `${x.name}: ${sessionWord(x)}${andEarlier(f, t.name)}`).join('; ');
    const w = workOf(f, t).filter(unmerged).map(workWords).join('; ');
    const state = stateOf(t) + (t.fields.type === 'research' ? ', research' : '') +
      (stateOf(t) === 'merged' ? ' (system test not passed yet)' : '') +
      (stoppedWorking(f, t) && whatItLeft(f, t).waits ? ', its session stopped working, waits to be merged' : '') + (t.fields.result ? `. ${t.fields.result}` : '');
    L.push(`| ${cell(taskLink(t))} | ${cell(state)} | ${(t.fields.components || []).join(', ')} | ${cell(s || '—')} | ${cell(w || '—')} | ${waitsFor(f, t).join(', ') || '—'} |`);
  }

  L.push('', '## Iterations', '');
  L.push(...list(f.pages.iterations.map((it) =>
    `[${iterationLabel(it)}](${link(it.file)}): ${it.fields.status || 'unreadable'}, ends ${ends(it)}, tasks ${(it.fields.tasks || []).join(', ') || 'none'}`)));

  L.push('', '## Components');
  const designed = Object.fromEntries(f.pages.components.map((c) => [c.name, c]));
  for (const name of componentNames(f)) {
    const c = designed[name];
    L.push('', c ? `### [${c.title || name}](${link(c.file)}): ${c.fields.status || 'unreadable'}` : `### ${name}: not designed yet`, '');
    L.push(versions(f, name));
    if (!c) {
      L.push('', `Tasks: ${tasksOf(f, name).map((t) => `${t.number} ${stateOf(t)}`).join(', ') || 'none'}.`);
      continue;
    }
    L.push('', '| Capability | Tasks | Open decisions |', '| --- | --- | --- |');
    for (const cap of [...(c.fields.capabilities || []), ...(c.fields['not-built'] || [])]) {
      const notBuilt = (c.fields['not-built'] || []).includes(cap);
      const name2 = notBuilt ? `${cap} (not built yet${(c.fields.unanswered || []).includes(cap) ? '; what it requires now is unanswered' : ''})` : cap;
      const ts = tasksDelivering(f, name, cap).map((t) => `${t.number} ${stateOf(t)}`).join(', ') || '—';
      const ds = openDecisions(f).filter((d) => (d.fields.affects || []).includes(`${name}/${cap}`)).map(decisionLabel).join(', ') || '—';
      L.push(`| ${cell(name2)} | ${ts} | ${ds} |`);
    }
  }

  L.push('', '## Sessions', '');
  L.push(...list(shownSessions(f).map((s) => sessionLine(f, s))));

  L.push('', '## Work not merged', '');
  L.push(...list([
    ...f.work.filter(unmerged).map((w) => `${w.task}: ${workWords(w)}`),
    ...(f.unsaved.length ? [`The top folder: ${f.unsaved.length} page${f.unsaved.length === 1 ? '' : 's'} not saved: ${f.unsaved.join(', ')}`] : []),
  ]));

  L.push('', '## Kept after a merge', '');
  L.push(...list(keptFolders(f).map((w) => `${w.task}: ${keptLine(w)}`)));

  L.push('', '## Open decisions and questions', '');
  L.push(...list(openDecisions(f).map((d) => `[${decisionLabel(d)}](${link(d.file)})${d.title ? `: ${decisionTitle(d)}` : ''} (affects ${(d.fields.affects || []).join(', ') || 'nothing named'})`)));

  L.push('', '## Minimum checks', '');
  const stories = readStories(f.root);
  if (stories === null) L.push('There is no docs/stories.md.');
  else L.push('From [the stories](../docs/stories.md). Whether each passes isn\'t recorded anywhere status reads.', '', ...(stories.length ? stories : ['None written.']));

  L.push('', '## Gaps', '', ...list(gaps(f)));
  return L;
}

function versions(f, name) {
  const entry = f.pages.system?.components?.[name];
  const repo = f.repos.find((r) => typeof entry?.repository === 'string' && r.path === normal(entry.repository));
  const deployed = Object.entries(f.pages.system?.deployed || {})
    .filter(([, v]) => v && typeof v === 'object' && name in v).map(([env, v]) => `${env} ${v[name]}`);
  let tag = 'its versions can\'t be read';
  if (repo && !repo.error) {
    tag = repo.tags.length
      ? (repo.tags[0].since === null
        ? `latest version ${repo.tags[0].name}; how many commits are on ${repo.main ?? 'its main branch'} since isn't known`
        : `latest version ${repo.tags[0].name}, with ${repo.tags[0].since} commit${repo.tags[0].since === 1 ? '' : 's'} on ${repo.main} since`)
      : 'no version tagged';
  }
  return `Repository ${entry?.repository ?? 'not named in system.json'}. Deployed: ${deployed.join(', ') || 'nowhere'}. ${tag[0].toUpperCase()}${tag.slice(1)}.`;
}

function readStories(root) {
  try {
    return fs.readFileSync(path.join(root, 'docs/stories.md'), 'utf8').split('\n').filter((l) => /^\d+\.\s/.test(l));
  } catch { return null; }
}

// ---- The answer, in at most 60 lines ----

function answer(f) {
  const L = [`Status at ${stamp(f.now)}. All of it is in tasks/OVERVIEW.md.`];
  if (f.standIn) L.push('The sessions are from a stand-in for Claude Code, not Claude Code itself.');
  const n = needs(f);
  L.push('', n.length ? `Needs you (${n.length}):` : 'Nothing needs you.', ...n.map((x) => `- ${x}`));
  const c = cantRead(f);
  if (c.length) L.push('', `Can't be read (${c.length}):`, ...c.map((x) => `- ${x.text}`));
  L.push('', 'Tasks by state:');
  for (const s of [...states, 'unreadable']) {
    const ts = f.pages.tasks.filter((t) => stateOf(t) === s);
    if (ts.length || s !== 'unreadable') L.push(`- ${s}: ${ts.map((t) => t.number ?? t.name).join(', ') || 'none'}`);
  }
  const waiting = f.pages.tasks.filter((t) => stoppedWorking(f, t) && whatItLeft(f, t).waits);
  if (waiting.length) L.push(`- running, with its session stopped working and work waiting to be merged: ${waiting.map((t) => t.number ?? t.name).join(', ')}`);
  L.push('', 'Sessions:', ...(f.sessions.list.length
    ? shownSessions(f).map((s) => `- ${sessionLine(f, s)}`)
    : [f.sessions.error ? '- can\'t be read' : '- none']));
  const w = f.work.filter(unmerged);
  L.push('', 'Work not merged:', ...(w.length ? w.map((x) => `- ${x.task}: ${workWords(x)}`) : ['- none']));
  if (f.unsaved.length) L.push(`- the top folder: ${f.unsaved.length} page${f.unsaved.length === 1 ? '' : 's'} not saved`);
  const k = keptFolders(f);
  if (k.length) L.push('', 'Kept after a merge:', ...k.map((x) => `- ${x.task}: ${keptLine(x)}`));
  L.push('', 'Components:');
  for (const name of componentNames(f)) {
    const p = f.pages.components.find((x) => x.name === name);
    if (!p) { L.push(`- ${name}: not designed yet`); continue; }
    const caps = p.fields.capabilities || [];
    const nb = p.fields['not-built'] || [];
    L.push(`- ${name}, ${p.fields.status || 'unreadable'}: ${caps.filter((x) => done(f, name, x)).length} of ${caps.length} capabilities done` +
      `${nb.length ? `; not built yet: ${nb.join(', ')}` : ''}`);
  }
  const g = gaps(f);
  if (g.length) L.push('', 'Gaps:', ...g.map((x) => `- ${x}`));
  return fit(L, answerLines);
}

// Cut to `max` lines, saying how much more there is and where.
function fit(entries, max) {
  const lines = entries.join('\n').split('\n');
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max - 1);
  return [...kept, `… and ${lines.length - kept.length} more lines: read tasks/OVERVIEW.md.`];
}

// ---- status {component or task} ----

function detail(f, ref) {
  const designed = f.pages.components.find((c) => c.name === ref);
  const inSystem = f.pages.system?.components && ref in f.pages.system.components;
  const task = /^\d+$/.test(ref) || !(designed || inSystem) ? findTask(f.pages, ref) : null;
  if (task) return taskDetail(f, task);
  if (designed || inSystem) return componentDetail(f, ref, designed);
  return null;
}

function taskDetail(f, t) {
  const L = [`Task ${label(t)} (${t.file})`];
  if (f.standIn) L.push('Its sessions are from a stand-in for Claude Code, not Claude Code itself.');
  L.push(`State: ${stateOf(t)}${t.fields.type ? `, ${t.fields.type}` : ''}`);
  if (t.fields.result) L.push(`Result: ${t.fields.result}`);
  L.push(`Components: ${(t.fields.components || []).join(', ') || 'none'}`);
  L.push(`Delivers: ${(t.fields.delivers || []).join(', ') || 'nothing named'}`);
  if ((t.fields.contracts || []).length) L.push(`Contracts: ${t.fields.contracts.join(', ')}`);
  const rests = (t.fields['rests-on'] || []).map((id) => { const r = findTask(f.pages, id); return `${id} (${r ? stateOf(r) : 'no such task'})`; });
  L.push(`Rests on: ${rests.join(', ') || 'nothing'}`);
  const its = f.pages.iterations.filter((it) => (it.fields.tasks || []).includes(t.number));
  L.push(`Iteration: ${its.map((it) => `${iterationLabel(it)}, ${it.fields.status || 'unreadable'}, ends ${ends(it)}`).join('; ') || 'none'}`);
  const ds = openDecisions(f).filter((d) => (d.fields.affects || []).some((a) => (t.fields.delivers || []).includes(a)));
  if (ds.length) L.push(`Open decisions on what it delivers: ${ds.map(decisionLabel).join(', ')}`);
  const s = sessionsOf(f, t);
  L.push('', 'Sessions:', ...(f.sessions.error ? [`- can't be read: ${f.sessions.error}`] : s.length ? s.map((x) => `- ${x.name}${x.id ? ` [${x.id}]` : ''}: ${sessionWord(x)}${andEarlier(f, t.name)}`) : ['- none']));
  if (stoppedWorking(f, t)) L.push(`Its session has stopped working, and ${whatItLeft(f, t).words}.`);
  const w = workOf(f, t);
  L.push('', 'Work:', ...(w.length ? w.flatMap((x) => [`- ${workWords(x)}${x.kept ? `; kept after the task was merged: ${keptWords(x.repo, x.folder, x.branch, x.kept)}` : ''}`, ...x.uncommitted.map((u) => `    uncommitted: ${u}`)]) : ['- no folders or branches']));
  if (t.faults.length) L.push('', 'Can\'t be read:', ...t.faults.map((x) => `- ${t.file}:${x.line} ${x.message}`));
  return L;
}

function componentDetail(f, name, c) {
  const L = [c ? `Component ${c.title ? quoted(c.title) : name} (${c.file})` : `Component ${name}: not designed yet, with no page`];
  if (c) {
    L.push(`State: ${c.fields.status || 'unreadable'}. Existing code: ${c.fields['existing-code'] || 'unreadable'}`);
    if ((c.fields.takes || []).length || (c.fields.sends || []).length) {
      L.push(`Takes: ${(c.fields.takes || []).join(', ') || 'nothing'}. Sends: ${(c.fields.sends || []).join(', ') || 'nothing'}`);
    }
  }
  L.push(versions(f, name));
  if (c) {
    L.push('', 'Capabilities:');
    for (const cap of [...(c.fields.capabilities || []), ...(c.fields['not-built'] || [])]) {
      const notBuilt = (c.fields['not-built'] || []).includes(cap);
      const ts = tasksDelivering(f, name, cap).map((t) => `${label(t)} (${stateOf(t)})`);
      const ds = f.pages.decisions.filter((d) => (d.fields.affects || []).includes(`${name}/${cap}`))
        .map((d) => `${decisionLabel(d)} (${d.fields.status || 'unreadable'})`);
      L.push(`- ${cap}${notBuilt ? ` (not built yet${(c.fields.unanswered || []).includes(cap) ? '; what it requires now is unanswered' : ''})` : ''}: ` +
        `${ts.join('; ') || 'no task'}${ds.length ? `. Decisions: ${ds.join(', ')}` : ''}`);
    }
  }
  const ts = tasksOf(f, name);
  L.push('', 'Tasks:', ...(ts.length ? ts.map((t) => `- ${label(t)}: ${stateOf(t)}`) : ['- none']));
  const given = f.pages.system?.components?.[name]?.repository;
  const repo = typeof given === 'string' ? normal(given) : null;
  const w = f.work.filter((x) => x.repo === repo && unmerged(x));
  L.push('', 'Work not merged in its repository:', ...(w.length ? w.map((x) => `- ${x.task}: ${workWords(x)}`) : ['- none']));
  const faults = [...(c ? c.faults.map((x) => `${c.file}:${x.line} ${x.message}`) : []),
    ...f.unreadable.filter((x) => x.where === repo).map((x) => `${x.where}: ${x.message}`)];
  if (faults.length) L.push('', 'Can\'t be read:', ...faults.map((x) => `- ${x}`));
  return L;
}

// ---- Small things ----

// What is written holds no path only true on this computer: the top folder is ".", and the home folder "~".
function local(f, lines) {
  const swaps = [...new Set([f.root, real(f.root)])].map((p) => [p, '.']);
  if (process.env.HOME) swaps.push([process.env.HOME, '~']);
  return lines.map((l) => swaps.reduce((s, [from, to]) => s.split(from).join(to), l));
}

const list = (items) => (items.length ? items.map((x) => `- ${x}`) : ['Nothing.']);
const cell = (s) => String(s).replace(/\|/g, '\\|');
const order = (t) => { const i = states.indexOf(stateOf(t)); return i < 0 ? -1 : i; };

// The local time, in ISO 8601 with its offset.
function stamp(d) {
  const off = -d.getTimezoneOffset();
  const pad = (n) => String(Math.floor(Math.abs(n))).padStart(2, '0');
  const local = new Date(d.getTime() + off * 60000).toISOString().slice(0, 19);
  return `${local}${off >= 0 ? '+' : '-'}${pad(off / 60)}:${pad(off % 60)}`;
}
