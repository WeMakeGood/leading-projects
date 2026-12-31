// A session that doesn't take up its task: start, stop and status say so, and what start does next.
// Against a throwaway system with real git, and a stand-in that records what Claude Code was asked.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { system, assertStarted, git, runner } from './task-system.mjs';

test('a session that stops at a question before it begins: start shows the question, status and stop say so, and start opens a new one once it is settled', () => {
  const s = system();
  s.env.STANDIN_BEGIN = 'question';
  const r = s.run('start', '2', '3');
  assert.strictEqual(r.code, 1);
  assert.doesNotMatch(r.out, /Opened|Resumed/);
  assert.match(r.err, /STOPPED: task 0002-greeting was not started[^\n]*\n\nClaude Code opened task 0002-greeting's session, 00000001, but it didn't take up its task: it waits at a question/m);
  assert.match(r.err, /^ {2}New MCP server found in this project: runner$/m, 'the question, as plain text');
  assert.match(r.err, /claude attach 00000001`; it then takes up its task, and running start 0002-greeting again marks the task running[\s\S]*disabledMcpjsonServers[\s\S]*run start 0002-greeting again, which opens a new session in its place/);
  const status = s.run('status');
  assert.match(status.out, /0002-greeting \(00000001\) never began: it waits at a question[^\n]*claude attach 00000001`, and then run start 0002-greeting, which marks the task running;[^\n]*run start 0002-greeting, which opens a new session in its place/);
  assert.doesNotMatch(status.out, /start it again to resume/);
  // Stop stops the one waiting, and says there was nothing to keep; again, it says what it found.
  const stopped = s.run('stop', '3');
  assert.match(stopped.out, /Stopped task 0003-quantity's session, 00000002, which was blocked and had never begun\. It never took up its task/);
  const again = s.run('stop', '3');
  assert.match(again.out, /0003-quantity's session 00000002 isn't running: it is stopped, and never began\. Nothing was stopped\. [^\n]*start 0003-quantity opens a new session/);
  assert.match(s.run('status').out, /0003-quantity \(00000002\) never began, and is stopped/);
  // Settled: start opens new sessions, resuming neither, and stops the one still waiting.
  delete s.env.STANDIN_BEGIN;
  const settled = s.run('start', '2', '3');
  assert.strictEqual(settled.code, 0, settled.err);
  assert.match(settled.out, /session 00000001 never began, and was stopped[\s\S]*Opened task 0002-greeting's session, 00000003, and saw it take up its task[\s\S]*Opened task 0003-quantity's session, 00000004/);
  assert.ok(s.opened().every((c) => !c.args.includes('--resume')), 'nothing that never began is resumed');
  assert.deepStrictEqual(s.sessions().map((x) => x.state), ['stopped', 'stopped', 'working', 'working']);
});

test('a session that fails before it begins: start says so and what Claude Code shows, and exits 1', () => {
  const s = system();
  s.env.STANDIN_BEGIN = 'fail';
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 1);
  assert.doesNotMatch(r.out, /Opened/);
  assert.match(r.err, /STOPPED: task 0003-quantity was not started[^\n]*\n\nClaude Code opened task 0003-quantity's session, 00000001, and it failed before it began\.\nIt shows:\n  Couldn't read logs/);
});

test('a resumed copy that never began: start, stop and status say start resumes the session that began, not that it opens a new one', () => {
  const s = system();
  assert.strictEqual(s.run('start', '3').code, 0);
  s.run('stop', '3');
  s.env.STANDIN_BEGIN = 'fail';
  const r = s.run('start', '3');
  assert.match(r.err, /session, 00000002, and it failed before it began[\s\S]*run start 0003-quantity again, which resumes 00000001, the newest of its sessions that began/);
  assert.match(s.run('stop', '3').out, /never began\. Nothing was stopped\. It never took up its task[^\n]*start 0003-quantity resumes 00000001/);
  assert.match(s.run('status').out, /\(00000002\) never began, and is failed[^\n]*run start 0003-quantity, which resumes 00000001/);
  delete s.env.STANDIN_BEGIN;
  assert.match(s.run('start', '3').out, /^Resumed task 0003-quantity's session, 00000003/m);
  const last = s.opened().at(-1).args;
  assert.strictEqual(last[last.indexOf('--resume') + 1], '00000001-session');
});
