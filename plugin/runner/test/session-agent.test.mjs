// A session Claude Code opens without its agent, or won't open: start stops it and says so.
// Against a throwaway system with real git, and a stand-in that records what Claude Code was asked.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { system, assertStarted, git, runner } from './task-system.mjs';

test('a session that opened without its agent is stopped at once and taken off the list, and start says so', () => {
  const s = system({ agents: 'someone-else' });
  const r = s.run('start', '2');
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /no agent named "leading-projects:task"[\s\S]*stopped at once[\s\S]*What to do:/);
  assert.deepStrictEqual(s.calls().slice(-2).map((c) => c.args[0]), ['stop', 'rm']);
  assert.deepStrictEqual(s.sessions(), []);
  // With the agent there, running it again opens a new session, not the one without it.
  s.env.STANDIN_AGENTS = 'leading-projects:task';
  assert.strictEqual(s.run('start', '2').code, 0);
  assert.ok(!s.opened().at(-1).args.includes('--resume'));
});

test('a resumed session that comes back without its agent is stopped, and kept as the task\'s', () => {
  const s = system();
  assert.strictEqual(s.run('start', '2').code, 0);
  s.run('stop', '2');
  s.env.STANDIN_AGENTS = 'someone-else';
  const r = s.run('start', '2');
  assert.strictEqual(r.code, 1);
  assert.ok(!s.calls().some((c) => c.args[0] === 'rm'), 'the task\'s own session isn\'t taken off the list');
  assert.strictEqual(s.sessions().length, 2);
  s.env.STANDIN_AGENTS = 'leading-projects:task';
  assert.strictEqual(s.run('start', '2').code, 0);
  assert.ok(s.opened().at(-1).args.includes('--resume'), 'its conversation is resumed, not begun again');
  assert.strictEqual(s.opened().at(-1).args[s.opened().at(-1).args.indexOf('--name') + 1], '0002-greeting', 'and keeps its name');
});

test('when Claude Code refuses to open a session, start says what it said, and keeps the folders', () => {
  const s = system({ refuse: 'Workspace not trusted. Run `claude` in this folder once and accept the trust prompt, then retry.' });
  const r = s.run('start', '2');
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /Workspace not trusted[\s\S]*What to do:/);
  assert.ok(fs.existsSync(path.join(s.root, 'worktrees/0002-greeting/core')));
});

test('a start refused by Claude Code leaves the page approved', () => {
  const s = system({ agents: 'someone-else' });
  s.run('start', '2');
  assert.match(s.page('tasks/0002-greeting.md'), /^status: approved$/m);
});
