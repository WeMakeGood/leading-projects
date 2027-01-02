// Reading Claude Code's sessions, through a stand-in that answers as `claude agents --json` does.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { listSessions, sessionOf } from '../sessions.mjs';
import { standIn } from './helpers.mjs';

test('sessions are read from Claude Code, and a task\'s is the newest with its full name', async () => {
  const claude = standIn([
    { id: 'a1', name: '0003-quantity', kind: 'background', startedAt: 1, state: 'done' },
    { pid: 7, id: 'b2', name: '0003-quantity', kind: 'background', startedAt: 2, status: 'idle', state: 'working' },
    { pid: 8, name: '0003 Quantity', kind: 'interactive', startedAt: 3, status: 'busy' },
    { id: 'c3', name: 'under the daemon', kind: 'background', startedAt: 4, state: 'working' },
  ]);
  process.env.RUNNER_CLAUDE = claude.file;
  try {
    const s = await listSessions('/some/system');
    assert.strictEqual(s.error, null);
    assert.strictEqual(s.standIn, true);
    assert.match(claude.asked(), /agents --json --all --cwd \/some\/system/);
    const mine = sessionOf(s.list, '0003-quantity');
    assert.deepStrictEqual([mine.id, mine.running, mine.state], ['b2', true, 'working']);
    assert.strictEqual(sessionOf(s.list, '0003'), null);
    assert.deepStrictEqual(s.list.map((x) => x.running), [false, true, true, true]);
  } finally { delete process.env.RUNNER_CLAUDE; }
});

test('when Claude Code can\'t be asked, it says so and why, with no sessions', async () => {
  process.env.RUNNER_CLAUDE = standIn([], { fail: true }).file;
  try {
    const s = await listSessions('/some/system');
    assert.deepStrictEqual(s.list, []);
    assert.match(s.error, /couldn't be read .*not logged in/);
  } finally { delete process.env.RUNNER_CLAUDE; }
});

test('a session began once its conversation holds a message, not when the file holds only settings; a message counts as taking up a prompt only after the time given', async () => {
  const { began, tookUpSince } = await import('../sessions.mjs');
  const config = fs.mkdtempSync(path.join(os.tmpdir(), 'config-'));
  process.env.CLAUDE_CONFIG_DIR = config;
  const s = { sessionId: 'abc-1', cwd: '/some/where/folder.x' };
  const dir = path.join(config, 'projects', '-some-where-folder-x');
  fs.mkdirSync(dir, { recursive: true });
  assert.strictEqual(began(s), false, 'no file');
  const file = path.join(dir, 'abc-1.jsonl');
  fs.writeFileSync(file, '{"type":"permission-mode","permissionMode":"auto"}\n{"type":"system","content":"x"}\n');
  assert.strictEqual(began(s), false, 'settings only');
  fs.appendFileSync(file, `{"type":"user","message":{"role":"user","content":"Do the task"},"timestamp":"2026-01-01T00:00:00.000Z"}\n`);
  assert.strictEqual(began(s), true);
  assert.strictEqual(began({ ...s, cwd: '/elsewhere' }), true, 'found in another project folder');
  assert.strictEqual(began({ cwd: '/x' }), null, 'no sessionId: can\'t be told');
  process.env.CLAUDE_CONFIG_DIR = path.join(config, 'not-there');
  assert.strictEqual(began({ sessionId: 'abc-2', cwd: '/x' }), null, 'no folder of conversations: can\'t be told, not never began');
  process.env.CLAUDE_CONFIG_DIR = config;
  fs.appendFileSync(file, `{"type":"assistant","message":{"role":"assistant","content":"ok"},"timestamp":"2026-01-01T00:00:05.000Z"}\n`);
  assert.strictEqual(tookUpSince(s, Date.parse('2026-01-01T00:00:01Z')), true);
  assert.strictEqual(tookUpSince(s, Date.parse('2026-01-01T00:00:06Z')), false, 'old messages, as a resumed copy carries');
  delete process.env.CLAUDE_CONFIG_DIR;
});

test('a message is found since the time given however much Claude Code writes after it, as the request blobs it writes while a prompt stands', async () => {
  const { tookUpSince } = await import('../sessions.mjs');
  const config = fs.mkdtempSync(path.join(os.tmpdir(), 'config-'));
  process.env.CLAUDE_CONFIG_DIR = config;
  const s = { sessionId: 'abc-3', cwd: '/some/where' };
  const dir = path.join(config, 'projects', '-some-where');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'abc-3.jsonl');
  // A blob holds the messages it sent, so the words of a message are in it too; its own type isn't a message's.
  const blob = (n) => JSON.stringify({ type: 'api-request-blob', timestamp: '2026-01-01T00:00:09.000Z', body: { messages: [{ type: 'user', timestamp: '2026-01-01T00:00:09.000Z' }] }, pad: 'x'.repeat(n) });
  fs.writeFileSync(file, `{"type":"user","message":{"role":"user","content":"Do the task"},"timestamp":"2026-01-01T00:00:05.000Z"}\n` +
    `${blob(100000)}\n${blob(150000)}\n${blob(70000)}\n${blob(1 << 19)}\n`);
  try {
    assert.ok(fs.statSync(file).size > 800000, `${fs.statSync(file).size} bytes`);
    assert.strictEqual(tookUpSince(s, Date.parse('2026-01-01T00:00:01Z')), true, 'the message before the blobs, written since');
    assert.strictEqual(tookUpSince(s, Date.parse('2026-01-01T00:00:06Z')), false, 'nothing since but blobs');
  } finally { delete process.env.CLAUDE_CONFIG_DIR; }
});
