// A research task: opened with the research agent and a branch folder of the project's own repository,
// resumed the same way, given its question's page, and merged. Against a throwaway system with real git,
// and a stand-in that records what Claude Code was asked.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { system, git } from './task-system.mjs';

const hook = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../hooks/hook.mjs');
const TASK = '0004-price-research';
const QUESTION = 'docs/research/1-how-a-price-is-found/README.md';
const both = () => system({ agents: 'leading-projects:task,leading-projects:research' });
const agentOf = (call) => call.args[call.args.indexOf('--agent') + 1];
const folders = (s) => fs.readdirSync(path.join(s.root, 'worktrees', TASK)).sort();
// Task 4 with no component, as a question of the project's own.
const withNone = (s) => s.edit(`tasks/${TASK}.md`, 'components: [core]', 'components: []', 'Name no component');

for (const [what, given, expected] of [['a component', () => {}, ['core', 'system']], ['none', withNone, ['system']]]) {
  test(`a research task with ${what} opens with the research agent and system/, and is resumed the same way`, () => {
    const s = both();
    given(s);
    const r = s.run('start', '4');
    assert.strictEqual(r.code, 0, r.err);
    assert.deepStrictEqual(folders(s), expected, 'its branch folders');
    assert.strictEqual(s.branchOf(`worktrees/${TASK}/system`), `task/${TASK}`);
    assert.strictEqual(agentOf(s.opened().at(-1)), 'leading-projects:research', `it was opened with: ${s.opened().at(-1).args.join(' ')}`);
    assert.match(s.page(`tasks/${TASK}.md`), /^status: running$/m);
    s.run('stop', '4');
    assert.strictEqual(s.run('start', '4').code, 0);
    const resumed = s.opened().at(-1);
    assert.ok(resumed.args.includes('--resume'), `it was opened again, not resumed: ${resumed.args.join(' ')}`);
    assert.strictEqual(agentOf(resumed), 'leading-projects:research');
  });
}

test('a project\'s own research agent is used where there is one; its own task agent doesn\'t reach research', () => {
  const s = system({ agents: 'task,research,leading-projects:task,leading-projects:research' });
  fs.mkdirSync(path.join(s.root, '.claude/agents'), { recursive: true });
  fs.writeFileSync(path.join(s.root, '.claude/agents/task.md'), '---\nname: task\n---\nThe project\'s own.\n');
  assert.strictEqual(s.run('start', '4').code, 0);
  assert.strictEqual(agentOf(s.opened().at(-1)), 'leading-projects:research', 'only a task agent of its own');
  s.run('stop', '4');
  fs.writeFileSync(path.join(s.root, '.claude/agents/research.md'), '---\nname: research\n---\nThe project\'s own.\n');
  assert.strictEqual(s.run('start', '4').code, 0);
  assert.strictEqual(agentOf(s.opened().at(-1)), 'research', 'a research agent of its own');
  assert.strictEqual(s.run('start', '3').code, 0);
  assert.strictEqual(agentOf(s.opened().at(-1)), 'task', 'a task that isn\'t research keeps the project\'s task agent');
});

test('a research session and its subagents are told to read the question\'s page; a task\'s session isn\'t', () => {
  const s = both();
  withNone(s);
  s.run('start', '4');
  s.run('start', '3');
  const told = (event, task) => {
    const r = spawnSync(process.execPath, [hook, 'place'], { input: JSON.stringify({ hook_event_name: event }), encoding: 'utf8', cwd: s.root,
      env: { ...s.env, CLAUDE_PROJECT_DIR: s.root, LEADING_TASK: task } });
    assert.strictEqual(r.status, 0, r.stderr);
    return JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
  };
  for (const event of ['SessionStart', 'SubagentStart']) {
    const text = told(event, TASK);
    assert.match(text.split('\n')[1], new RegExp(`^Read before working: ${QUESTION}, docs/architecture\\.md`), `${event} was told: ${text.split('\n').slice(0, 2).join('\n')}`);
    assert.match(text, /with a branch folder of system\.[\s\S]*# How is an order's price found\?/);
  }
  assert.doesNotMatch(told('SessionStart', '0003-quantity'), /docs\/research\//);
});

test('a research task with no component is merged into the project\'s own repository, with its answer', () => {
  const s = both();
  withNone(s);
  assert.strictEqual(s.run('start', '4').code, 0);
  const dir = path.join(s.root, 'worktrees', TASK, 'system');
  fs.appendFileSync(path.join(dir, QUESTION), '\n## Recommendation\n\nKeep prices in a table.\n');
  git(dir, 'commit', '-qam', 'Answer the question');
  const r = s.run('merge', '4', '--does', 'Answers how a price is found.', '--unchecked', 'nothing else');
  assert.strictEqual(r.code, 0, `${r.out}\n${r.err}`);
  assert.match(s.page(QUESTION), /Keep prices in a table/);
  assert.match(s.page(`tasks/${TASK}.md`), /^status: (merged|done)$/m);
  assert.doesNotMatch(r.out, /core's tests/, 'no component\'s tests are run');
  assert.ok(!fs.existsSync(path.join(s.root, 'worktrees', TASK)), 'its folder is cleared away');
});

test('a research task\'s merge, which changes only the project\'s own repository, says nothing of tests, whatever system.json names', () => {
  const s = both();
  const file = path.join(s.root, 'system.json');
  const sys = JSON.parse(fs.readFileSync(file, 'utf8'));
  sys.components.core.test = null;
  sys.components.store.test = null;
  sys.systemTest = null;
  fs.writeFileSync(file, JSON.stringify(sys, null, 2));
  git(s.root, 'commit', '-qm', 'Name no tests', '--', 'system.json');
  assert.strictEqual(s.run('start', '4').code, 0);
  const dir = path.join(s.root, 'worktrees', TASK, 'system');
  fs.appendFileSync(path.join(dir, QUESTION), '\n## Recommendation\n\nKeep prices in a table.\n');
  git(dir, 'commit', '-qam', 'Answer the question');
  const r = s.run('merge', '4', '--does', 'Answers how a price is found.', '--unchecked', 'nothing else');
  assert.strictEqual(r.code, 0, `${r.out}\n${r.err}`);
  assert.doesNotMatch(r.out, /Worth a look|No tests were run|Nothing tested/, `merge said:\n${r.out}`);
  assert.match(s.page(`tasks/${TASK}.md`), /^result: Answers how a price is found; not checked: nothing else$/m);
  assert.doesNotMatch(git(s.root, 'log', '-1', '--format=%B'), /no test in system\.json/);
});
