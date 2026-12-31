// Start: its folders, its page and its session, made once however often it is run or cut short.
// Against a throwaway system with real git, and a stand-in that records what Claude Code was asked.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { steps } from '../commands/start.mjs';
import { system, assertStarted, git, runner } from './task-system.mjs';

test('start makes a folder of each repository and of the system, marks the task running, and opens one session; again, it makes nothing twice', () => {
  const s = system();
  const before = s.commits();
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 0, r.err);
  assertStarted(s, before);
  const again = s.run('start', '0003-quantity');
  assert.strictEqual(again.code, 0, again.err);
  assert.match(again.out, /running already/);
  assertStarted(s, before);
});

test('start, cut short after each of its steps, finishes when run again', async () => {
  const count = (await (async () => {
    const s = system();
    Object.assign(process.env, { RUNNER_CLAUDE: s.env.RUNNER_CLAUDE, STANDIN_DIR: s.env.STANDIN_DIR, STANDIN_AGENTS: 'leading-projects:task', CLAUDE_CONFIG_DIR: s.env.CLAUDE_CONFIG_DIR });
    return steps(['3'], { root: s.root });
  })()).length;
  assert.strictEqual(count, 5, 'three folders, the page, the session');
  for (let cut = 1; cut < count; cut++) {
    const s = system();
    Object.assign(process.env, { RUNNER_CLAUDE: s.env.RUNNER_CLAUDE, STANDIN_DIR: s.env.STANDIN_DIR, STANDIN_AGENTS: 'leading-projects:task', CLAUDE_CONFIG_DIR: s.env.CLAUDE_CONFIG_DIR });
    const before = s.commits();
    for (const step of (await steps(['3'], { root: s.root })).slice(0, cut)) await step.run();
    const r = s.run('start', '3');
    assert.strictEqual(r.code, 0, `cut after ${cut}: ${r.err}`);
    assertStarted(s, before);
  }
});

test('start gives its lead, the session it was run from, by address and name, or the one known, at a first start and a resume; from elsewhere, none', () => {
  const s = system();
  fs.writeFileSync(path.join(s.env.STANDIN_DIR, 'sessions.json'), JSON.stringify([
    { pid: 1, cwd: s.root, kind: 'interactive', startedAt: 1, sessionId: 'lead-session', name: 'The lead' }]));
  const told = () => s.opened().at(-1).args.at(-1);
  const startFrom = ({ socket, id }, resumed) => {
    for (const [k, v] of [['CLAUDE_CODE_MESSAGING_SOCKET', socket], ['CLAUDE_CODE_SESSION_ID', id]]) if (v) s.env[k] = v; else delete s.env[k];
    const r = s.run('start', '2');
    assert.strictEqual(r.code, 0, r.err);
    assert.strictEqual(s.opened().at(-1).args.includes('--resume'), resumed, `resumed: ${JSON.stringify(s.opened().at(-1).args)}`);
    return r.out;
  };
  const both = { socket: '/tmp/lead.sock', id: 'lead-session' };
  const out = startFrom(both, false);
  assert.match(told(), /Your lead is the session at `uds:\/tmp\/lead\.sock`, named "The lead"\.$/, `first message: ${told()}`);
  assert.match(out, /Its lead: uds:\/tmp\/lead\.sock, "The lead"\./);
  // Each case resumes the session the one before it stopped.
  for (const [from, message, said] of [
    [both, /^You were stopped\.[\s\S]*Your lead is the session at `uds:\/tmp\/lead\.sock`, named "The lead"\.$/, /Its lead: uds:\/tmp\/lead\.sock, "The lead"\./],
    [{ socket: '/tmp/lead.sock', id: 'not-in-the-list' }, /Your lead is the session at `uds:\/tmp\/lead\.sock`\.$/, /Its lead: uds:\/tmp\/lead\.sock\./],
    [{ id: 'lead-session' }, /Your lead is the session named "The lead"\.$/, /Its lead: "The lead"\./],
    [{}, /No lead is known: start wasn't run from a session whose address or name it could read\.$/, /No lead is known to it\./],
  ]) {
    s.run('stop', '2');
    const r = startFrom(from, true);
    assert.match(told(), message, `from ${JSON.stringify(from)}, the message: ${told()}`);
    assert.match(r, said, `from ${JSON.stringify(from)}, start said: ${r}`);
  }
});

test('a start or add of a task waits for one running, and takes over the lock of one that died', () => {
  const s = system();
  const lock = path.join(s.root, '.git/runner/0003-quantity.lock');
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  fs.writeFileSync(lock, String(process.pid));
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 1);
  assert.match(r.err, new RegExp(`another start or add of task 0003-quantity is running, as process ${process.pid}[\\s\\S]*What to do:`));
  const gone = spawnSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8' });
  fs.writeFileSync(lock, gone.stdout.trim());
  const again = s.run('start', '3');
  assert.strictEqual(again.code, 0, again.err);
  assert.ok(!fs.existsSync(lock), 'the lock is let go');
});
