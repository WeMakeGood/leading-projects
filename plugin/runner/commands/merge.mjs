// merge {task} --does "…" --unchecked "…": in each repository the task changed, merges its branch into
// the main branch without committing, runs the project's own tests on the result, and then commits
// every merge or cancels every one. Git holds the unfinished merges meanwhile, in the project's own folders.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { mainBranch, normalRepo, testOf } from '../pages.mjs';
import { git, refuse, refusing, stopping, changed, readTask, setField, branchOf, ignoredIn, rebuilt, keptWords } from '../task-work.mjs';

const USAGE = 'merge {task} --does "what the work does now" --unchecked "what wasn\'t checked"';
const lines = (text) => text.split('\n').filter(Boolean);
const split0 = (text) => text.split('\0').filter(Boolean);

export default (args, { root }) => refusing('merge', async () => {
  changed('Nothing has changed.');
  const given = parse(args);
  const { pages, task } = readTask(root, given.ref, 'merge');
  const n = task.name;
  stopping(`task ${n} was not merged`);
  const st = task.fields.status;
  if (st === 'proposed' || st === 'dropped') refuse(`task ${n} is ${st}.`, 'have the person approve it first.');
  if (st === 'merged' || st === 'done') refuse(`task ${n} is ${st} already.`, 'nothing; to change it further, write a new task.');
  if (!given.does || !given.unchecked) refuse('two sentences are needed for the log: what the work does now, and what wasn\'t checked.', `run it as ${USAGE}`);

  const system = pages.system || {};
  // Every repository with the task's branch, and of those the ones with work to merge.
  const all = repositories(root, system, task);
  const repos = all.filter((r) => git(r.dir, 'rev-list', '--count', `${r.main}..${branchOf(task)}`).out !== '0');
  if (!repos.length) refuse(`no repository has work on ${branchOf(task)} that isn't merged.`, 'commit the work in the task\'s folder, and merge again.');
  ready(root, all, task);
  writesOver(repos, task);

  // Merge each, without committing.
  const cancel = () => {
    const stuck = repos.filter((r) => r.merging && !git(r.dir, 'merge', '--abort').ok);
    if (stuck.length) changed(`The merge couldn't be canceled in ${stuck.map((r) => r.where).join(' and ')}: run git merge --abort there.`);
    else changed('Nothing has changed.');
  };
  changed(`A merge may be unfinished in ${repos.map((r) => r.where).join(' and ')}: git merge --abort there cancels it.`);
  const conflicts = [];
  for (const r of repos) {
    r.merging = true;
    const m = git(r.dir, 'merge', '--no-ff', '--no-commit', branchOf(task));
    if (m.ok) continue;
    const files = lines(git(r.dir, 'diff', '--name-only', '--diff-filter=U').out);
    if (!files.length) r.merging = fs.existsSync(path.join(git(r.dir, 'rev-parse', '--absolute-git-dir').out, 'MERGE_HEAD'));
    conflicts.push(files.length ? `${r.where}: ${files.join(', ')}` : `${r.where}: ${m.err || m.out}`);
  }
  if (conflicts.length) {
    cancel();
    refuse(`${branchOf(task)} doesn't merge into what is on the main branches now:\n${conflicts.map((c) => `  ${c}`).join('\n')}`,
      `in worktrees/${n}/, merge the main branch into the task's branch, settle it there, commit, and merge again.`);
  }

  // Test the result, where the project always runs. A component the task names, whose work is merged, with no test is said.
  const tests = repos.flatMap((r) => r.names.filter((c) => testOf(system, c))
    .map((c) => ({ what: `${c}'s tests`, command: testOf(system, c), dir: path.join(r.dir, system.components[c].folder || '') })));
  const untested = repos.flatMap((r) => r.names.filter((c) => !testOf(system, c)));
  if (system.systemTest) tests.push({ what: 'the system test', command: system.systemTest, dir: root });
  for (const t of tests) {
    console.log(`\n--- ${t.what}, with ${branchOf(task)} merged: ${t.command}`);
    if (run(t)) continue;
    cancel();
    console.log(`\n--- ${t.what}, on the main branches without the task: ${t.command}`);
    const before = run(t);
    refuse(`${t.what} failed; what the test says is above.\n` + (before
      ? `The error comes with ${branchOf(task)}, in ${repos.map((r) => r.where).join(' and ')}: without it, the same tests pass on the main branches.`
      : 'The error is on the main branches already: the same tests fail there without the task.'),
    before ? `put it right in worktrees/${n}/, commit, and merge again. If the components no longer fit each other, look at the task's scope first.`
      : 'put the main branches right first, and merge again.');
  }

  // Commit each, the system's own repository last, since its commit says the task is done.
  const look = worthALook(repos);
  // Nothing ran only where a component's work came in with no test. A merge with no component's work, such as a research task's, says nothing new;
  // one into the project's own repository that holds a component the task names has merged that component's work, so it is said.
  const noneRan = !tests.length && untested.length > 0;
  const notTested = [...(noneRan ? ['No tests were run.'] : []), ...untested.map((c) => `Nothing tested ${c}: system.json names no test for it.`)];
  const status = system.systemTest ? 'done' : 'merged';
  const tidy = (t) => t.replace(/\s+/g, ' ').trim().replace(/\.+$/, '');
  const result = `${tidy(given.does)}; not checked: ${tidy(given.unchecked)}${noneRan ? '; no tests were run' : ''}`;
  const tested = `${tests.map((t) => t.what).join(', ') || (untested.length ? 'nothing' : 'nothing; system.json names no system test')}` +
    `${untested.length ? `; no test in system.json for ${untested.join(', ')}` : ''}`;
  const message = [`${n}: ${task.title || tidy(given.does)}`, '', `${tidy(given.does)}.`, '',
    `Tested: ${tested}.`, `Not checked: ${tidy(given.unchecked)}.`,
    ...look, '', `Task: ${n}`].join('\n');
  const done = [];
  const commit = (where, dir, ...more) => {
    changed(`${done.length ? `Merged already: ${done.join(', ')}. ` : ''}In ${where} the merge is made and tested, and waits: git commit there finishes it.`);
    const c = git(dir, 'commit', '--quiet', '-m', message, ...more);
    if (!c.ok) refuse(`git didn't commit in ${where}: ${c.err || c.out}`, 'put right what git says, and finish each merge that waits with git commit.');
    done.push(where);
  };
  for (const r of repos.filter((x) => x.dir !== root)) commit(r.where, r.dir);
  const log = 'tasks/LOG.md';
  const file = path.join(root, task.file);
  fs.writeFileSync(file, setField(setField(fs.readFileSync(file, 'utf8'), 'status', status), 'result', result));
  const old = fs.existsSync(path.join(root, log)) ? fs.readFileSync(path.join(root, log), 'utf8') : '# Log\n\nA line for each task merged.\n\n';
  fs.writeFileSync(path.join(root, log), `${old.replace(/\n*$/, '\n')}- ${new Date().toISOString().slice(0, 10)} ${n}, ${status}: ${result}\n`);
  git(root, 'add', '--', task.file, log);
  const own = repos.find((r) => r.dir === root);
  commit('the project\'s own repository', root, ...(own ? [] : ['--only', '--', task.file, log]));

  // Everything committed in the task's folders is on a main branch now. What git ignores is in no branch, and
  // git worktree remove deletes it without a word, so a folder that holds any of it, but what is plainly
  // rebuilt, is kept with its branch, and said. So is one where git can't say what it ignores.
  const kept = [];
  for (const r of all) {
    const folder = path.join(root, 'worktrees', n, r.folder);
    if (fs.existsSync(folder)) {
      const ignored = ignoredIn(folder);
      const holds = ignored.error ? ignored : { paths: ignored.paths.filter((p) => !rebuilt(p)) };
      if (holds.error || holds.paths.length) {
        const rel = path.relative(root, folder);
        kept.push(`Kept ${rel}, with its branch: ${keptWords(path.relative(root, r.dir) || '.', rel, branchOf(task), holds)}`);
        continue;
      }
      const w = git(r.dir, 'worktree', 'remove', folder);
      if (!w.ok) { console.log(`Kept ${path.relative(root, folder)}: ${w.err}`); continue; }
    }
    git(r.dir, 'branch', '--quiet', '-d', branchOf(task));
  }
  try { fs.rmdirSync(path.join(root, 'worktrees', n)); } catch { /* something is kept in it */ }
  const said = [...notTested, ...look, ...kept];
  console.log(`\nTask ${n} is merged, in ${done.join(', ')}.${said.length ? `\nWorth a look:\n${said.map((l) => `- ${l}`).join('\n')}` : ''}`);
  return 0;
});

function parse(args) {
  const given = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--does') given.does = args[++i];
    else if (args[i] === '--unchecked') given.unchecked = args[++i];
    else if (args[i].startsWith('--') || given.ref) refuse(`${args[i]} isn't something merge takes.`, `run it as ${USAGE}`);
    else given.ref = args[i];
  }
  return given;
}

// The repositories that have the task's branch, the system's own last.
function repositories(root, system, task) {
  const byDir = new Map();
  for (const [name, c] of Object.entries(system.components || {})) {
    if (typeof c?.repository !== 'string') continue;
    const dir = path.resolve(root, c.repository);
    if (!byDir.has(dir)) byDir.set(dir, { dir, key: c.repository, where: normalRepo(c.repository), folder: path.basename(dir), names: [] });
    if ((task.fields.components || []).includes(name)) byDir.get(dir).names.push(name);
  }
  if (!byDir.has(root)) byDir.set(root, { dir: root, key: null, where: 'the project\'s own repository', folder: 'system', names: [] });
  return [...byDir.values()].filter((r) => git(r.dir, 'rev-parse', '--verify', '--quiet', `refs/heads/${branchOf(task)}`).ok).map((r) => {
    const main = mainBranch(system, r.key);
    if (main.error) refuse(`${main.error}.`, 'give each repository one main branch in system.json, and merge again.');
    return { ...r, main: main.branch };
  });
}

// What would lose work, or keep git from merging and canceling cleanly.
function ready(root, repos, task) {
  const unsaved = [];
  for (const r of repos) {
    const folder = path.join(root, 'worktrees', task.name, r.folder);
    if (fs.existsSync(folder)) lines(git(folder, 'status', '--porcelain').out).forEach((l) => unsaved.push(`worktrees/${task.name}/${r.folder}: ${l.slice(2).trim()}`));
    if (r.dir !== root) lines(git(r.dir, 'status', '--porcelain', '--untracked-files=no').out).forEach((l) => unsaved.push(`${r.where}: ${l.slice(2).trim()}`));
  }
  lines(git(root, 'diff', '--cached', '--name-only').out).forEach((f) => unsaved.push(`the project's own repository: ${f}`));
  for (const r of [...repos, { dir: root, where: 'the project\'s own repository' }]) {
    if (fs.existsSync(path.join(git(r.dir, 'rev-parse', '--absolute-git-dir').out, 'MERGE_HEAD'))) {
      refuse(`${r.where} has a merge that was started and not finished.`, [`finish it there with git commit, if it was tested.`, 'cancel it there with git merge --abort.']);
    }
  }
  if (unsaved.length) refuse(`there is work that isn't committed:\n${unsaved.map((u) => `  ${u}`).join('\n')}`, 'commit it where it belongs, and merge again.');
  for (const r of repos) {
    const on = git(r.dir, 'symbolic-ref', '--quiet', '--short', 'HEAD').out;
    if (on !== r.main) refuse(`${r.where} has ${on || 'no branch'} checked out, not its main branch, ${r.main}.`, `check out ${r.main} there, and merge again.`);
  }
}

// What merging would write over that git ignores, in the project's own folders: it is in no branch, so it
// couldn't be brought back, and canceling the merge would remove what git wrote in its place. Git writes over
// an ignored file where the branch brings one, an ignored file where it brings a folder, and an ignored folder
// where it brings a file. Refused before anything is merged, naming each.
function writesOver(repos, task) {
  const found = [];
  for (const r of repos) {
    const tracked = new Set(split0(git(r.dir, 'ls-files', '-z').out));
    // What the branch brings that isn't here already: something on disk where it goes, or where one of its folders goes.
    const there = new Set();
    for (const p of brings(r, task)) {
      if (tracked.has(p)) continue;
      const parts = p.split('/');
      for (let i = 1; i <= parts.length; i++) {
        const q = parts.slice(0, i).join('/');
        let st;
        try { st = fs.lstatSync(path.join(r.dir, q)); } catch { break; }
        if (i === parts.length || !st.isDirectory()) { there.add(q); break; }
      }
    }
    if (!there.size) continue;
    const ignored = ignoredIn(r.dir, [...there]);
    if (ignored.error) {
      refuse(`git couldn't say whether merging would write over what it ignores in ${r.where} (${ignored.error}), which is in no branch.`,
        'put right what git says, and merge again.');
    }
    // A folder git names whole is named by what the branch brings inside it, where that is what is in the way.
    const same = (s) => (ignored.icase ? s.toLowerCase() : s);
    const names = ignored.paths.flatMap((e) => {
      const inside = e.endsWith('/') ? [...there].filter((t) => same(t).startsWith(same(e))) : [];
      return inside.length ? inside : [e];
    });
    if (names.length) found.push(`${r.where}: ${[...new Set(names)].join(', ')}`);
  }
  if (found.length) {
    refuse(`merging would write over what git ignores, which is in no branch, so it couldn't be brought back:\n${found.map((f) => `  ${f}`).join('\n')}`,
      'move each away, and merge again.');
  }
}

// The paths a merge of the task's branch would write: those in the tree git would make of it, conflicts and
// git's renames of folders included, that differ from the main branch. Where git can't make that tree, before
// version 2.38, those the branch changed since it began, which misses what git's renames would move.
function brings(r, task) {
  const made = git(r.dir, 'merge-tree', '--write-tree', '--no-messages', r.main, branchOf(task));
  const tree = made.out.split('\n')[0];
  const against = /^[0-9a-f]{40,64}$/.test(tree) ? [r.main, tree] : [`${r.main}...${branchOf(task)}`];
  return split0(git(r.dir, 'diff', '--name-only', '-z', '--no-renames', '--diff-filter=d', ...against).out);
}

// A changed test, or a changed contract, may mean that the task reached further than it was scoped.
function worthALook(repos) {
  const tests = [];
  const contracts = [];
  for (const r of repos) {
    for (const l of lines(git(r.dir, 'diff', '--cached', '--numstat', '--no-renames', '--diff-filter=MD').out)) {
      const [, minus, file] = l.split('\t');
      if (minus !== '0' && /(^|[/._-])(tests?|specs?|__tests__)([/._-]|$)/i.test(file)) tests.push(`${r.where}/${file}`);
      else if (r.folder === 'system' && file.startsWith('contracts/')) contracts.push(file);
    }
  }
  return [...(tests.length ? [`Tests changed or removed that were there before: ${tests.join(', ')}.`] : []),
    ...(contracts.length ? [`What components agree on was changed: ${contracts.join(', ')}.`] : [])];
}

// Runs one of the project's commands, its output shown as it comes. Without what a surrounding test
// run or git sets, which would make the project's own tests report to it instead.
function run({ command, dir }) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'NODE_TEST_CONTEXT' && !k.startsWith('GIT_')));
  return spawnSync(command, { cwd: dir, env, shell: true, stdio: ['ignore', 'inherit', 'inherit'] }).status === 0;
}
