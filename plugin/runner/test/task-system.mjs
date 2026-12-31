// What the tests of start, add and stop share: a made system with a stand-in for Claude Code of its own,
// and the end a start of task 3 should come to. It holds no tests, so importing it runs none.
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const runner = path.join(here, '..', 'runner.mjs');
const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
export const git = (cwd, ...args) => execFileSync('git', args, { cwd, env: gitEnv, encoding: 'utf8' }).trim();

// A made system, and a stand-in for Claude Code of its own, which knows the plugin's agent unless told otherwise.
export function system({ agents = 'leading-projects:task', refuse } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-'));
  const root = path.join(tmp, 'system');
  const made = spawnSync(process.execPath, [path.join(here, 'make-system'), root], { encoding: 'utf8' });
  assert.strictEqual(made.status, 0, made.stderr);
  const standin = path.join(tmp, 'claude');
  fs.mkdirSync(standin);
  const env = { ...gitEnv, RUNNER_CLAUDE: path.join(here, 'claude-standin'), STANDIN_DIR: standin, STANDIN_AGENTS: agents,
    CLAUDE_CONFIG_DIR: path.join(standin, 'config') };
  if (refuse) env.STANDIN_REFUSE = refuse;
  // Run in a session, the tests would take up its task, its id and its address, as if run from it.
  for (const k of ['NODE_TEST_CONTEXT', 'LEADING_TASK', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_CODE_MESSAGING_SOCKET']) delete env[k];
  const s = {
    root: fs.realpathSync(root),
    env,
    run: (...args) => {
      const r = spawnSync(process.execPath, [runner, ...args], { cwd: s.root, env, encoding: 'utf8' });
      return { code: r.status, out: r.stdout, err: r.stderr };
    },
    calls: () => {
      const f = path.join(standin, 'calls.jsonl');
      return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
    },
    opened: () => s.calls().filter((c) => c.args.includes('--bg')),
    sessions: () => JSON.parse(fs.readFileSync(path.join(standin, 'sessions.json'), 'utf8')),
    page: (file) => fs.readFileSync(path.join(s.root, file), 'utf8'),
    edit: (file, from, to, commit) => {
      const full = path.join(s.root, file);
      const text = fs.readFileSync(full, 'utf8');
      assert.ok(text.includes(from), `${file} has no "${from}"`);
      fs.writeFileSync(full, text.replace(from, to));
      if (commit) git(s.root, 'commit', '-qm', commit, '--', file);
    },
    commits: () => Number(git(s.root, 'rev-list', '--count', 'HEAD')),
    branchOf: (folder) => git(path.join(s.root, folder), 'symbolic-ref', '--short', 'HEAD'),
  };
  return s;
}

// The end a start of task 3 should come to, however many times it is run.
export function assertStarted(s, before) {
  for (const f of ['store', 'core', 'system']) assert.strictEqual(s.branchOf(`worktrees/0003-quantity/${f}`), 'task/0003-quantity', f);
  assert.strictEqual(git(path.join(s.root, 'worktrees/0003-quantity/store'), 'rev-parse', 'HEAD'),
    git(path.join(s.root, 'components/store'), 'rev-parse', 'main'), 'store\'s branch starts from main');
  assert.match(s.page('tasks/0003-quantity.md'), /^status: running$/m);
  assert.strictEqual(git(s.root, 'status', '--porcelain'), '', 'the page is committed, and nothing else is left over');
  assert.strictEqual(s.commits(), before + 1, 'one commit, of the page');
  assert.strictEqual(git(s.root, 'show', '--name-only', '--format=', 'HEAD'), 'tasks/0003-quantity.md');
  const opened = s.opened();
  assert.strictEqual(opened.length, 1, 'one session opened');
  assert.strictEqual(opened[0].cwd, s.root, 'at the top folder');
  const a = opened[0].args;
  assert.strictEqual(a[a.indexOf('--name') + 1], '0003-quantity');
  assert.strictEqual(a[a.indexOf('--agent') + 1], 'leading-projects:task');
  assert.deepStrictEqual(JSON.parse(a[a.indexOf('--settings') + 1]), { env: { LEADING_TASK: '0003-quantity' } });
  assert.match(a.at(-1), /tasks\/0003-quantity\.md/);
}
