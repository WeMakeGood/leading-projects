// Claude Code's sessions, as the runner reads them.
//
// RUNNER_CLAUDE names a program to run in place of `claude`, as a stand-in in tests. Whatever
// it answers is marked as coming from a stand-in.
//
// A task's session has the full name of the task's page, as in `0003-quantity`, and is matched
// by exactly that. When several have it, the newest is the task's.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';

// The program run as Claude Code, and whether it is a stand-in.
export const claude = () => process.env.RUNNER_CLAUDE || 'claude';
export const standIn = () => Boolean(process.env.RUNNER_CLAUDE);

// The sessions Claude Code knows of that were started at or under `root`, running or not.
// Gives { list, error, standIn }. Each session is { name, id, sessionId, cwd, pid, running, began, state, status, waitingFor, kind, startedAt }.
// `running` means it is alive: it has a process, or Claude Code says it is working or blocked (one
// run by Claude Code's daemon can have no pid). `state` (working, blocked, done, stopped, failed) and
// `status` (busy, idle, waiting) are Claude Code's own words, or null; a running session can be idle or
// waiting for an answer. `waitingFor` is Claude Code's word for what a waiting one waits at, as
// "permission prompt", "sandbox request" or "input needed", or null. `began` says whether it took up its task, by `began` below: true, false,
// or null when it can't be told. On failure the list is empty and `error` says why.
// It waits at most 1.5 seconds, so that status keeps within its 2; Claude Code answers in a fraction of that.
const wait = 1500;
// One line, short enough to read: what Claude Code says is put into answers of a limited length.
const oneLine = (s, max = 200) => { const t = String(s).replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max)}…` : t; };

export function listSessions(root) {
  return new Promise((resolve) => {
    execFile(claude(), ['agents', '--json', '--all', '--cwd', root], { encoding: 'utf8', timeout: wait, maxBuffer: 16 << 20 },
      (error, stdout, stderr) => {
        const fail = (why) => resolve({ list: [], standIn: standIn(), error:
          `Claude Code's list of sessions couldn't be read (\`${path.basename(claude())} agents --json\`): ${oneLine(why)}` });
        if (error) {
          if (error.killed) return fail(`it didn't answer within ${wait / 1000} seconds`);
          if (error.code === 'ENOENT') return fail(`there is no program ${path.basename(claude())} to run`);
          return fail(String(stderr).trim() ? String(stderr).trim().split('\n')[0] : `it stopped with code ${error.code}`);
        }
        let raw;
        try { raw = JSON.parse(stdout); } catch (e) { return fail(`its answer isn't JSON: ${e.message}`); }
        if (!Array.isArray(raw) || raw.some((s) => !s || typeof s !== 'object' || Array.isArray(s))) {
          return fail('its answer isn\'t a list of sessions');
        }
        const list = raw.map((s) => ({
          name: oneLine(s.name ?? ''),
          id: s.id ?? null,
          sessionId: s.sessionId ?? null,
          cwd: typeof s.cwd === 'string' ? s.cwd : null,
          pid: s.pid ?? null,
          running: s.pid != null || s.state === 'working' || s.state === 'blocked',
          // An interactive session is the person's own window, with no task to take up.
          began: s.kind === 'background' ? began(s) : null,
          state: s.state ?? null,
          status: s.status ?? null,
          waitingFor: typeof s.waitingFor === 'string' ? oneLine(s.waitingFor, 80) : null,
          kind: s.kind ?? null,
          startedAt: typeof s.startedAt === 'number' ? s.startedAt : null,
        }));
        resolve({ list, error: null, standIn: standIn() });
      });
  });
}

// Whether a session took up its task: whether Claude Code has written a message of its
// conversation. A session that stops at a question before it begins, such as whether to use a tool
// server in the project's .mcp.json, has none, and its list can call it working meanwhile, with or
// without a pid; so neither its state nor its pid tells. Nor does the file alone: one opened and
// left before anything was said holds only settings. Its conversation is where Claude Code keeps
// it, which Claude Code doesn't document: {config}/projects/{its folder, with each character but a
// letter or digit made a dash}/{sessionId}.jsonl, where {config} is $CLAUDE_CONFIG_DIR or ~/.claude,
// one JSON object a line, a message's `type` being user or assistant. Seen on 2.1.325. A long
// folder's name is shortened, so when it isn't found there, each project's folder is looked in.
// Gives null when the session has no sessionId to look for.
export function began(s) {
  const file = conversationOf(s);
  if (file === undefined) return null;
  if (!file) return false;
  // The first message comes soon after the settings, so the file is read from its start only until one is found.
  return readChunks(file, (text) => /^\{[^\n]*"type":"(user|assistant)"/m.test(text));
}

// Whether the session has taken up a prompt since `since` (a time in ms): a message, the prompt
// itself or an answer, written after it. Claude Code writes the prompt once the session takes it,
// which one stuck at a question before it begins doesn't. A resumed copy carries the conversation
// it was copied from, so a message alone doesn't show that it took up the prompt it was given now;
// that the copied messages keep their old times is taken, not seen. Messages are written in the order
// of their times, so the file is read back from its end, a line at a time, until a message says: one
// since the time is there, or the newest is older. Whatever follows the message, as the request blobs
// Claude Code 2.1.325 writes after it (over 300 KB, with nothing more while a prompt stands), is passed over.
export function tookUpSince(s, since) {
  const file = conversationOf(s);
  if (!file) return false;
  let found = null;
  backLines(file, (line) => {
    if (!/"type":"(user|assistant)"/.test(line)) return false;
    let m;
    try { m = JSON.parse(line); } catch { return false; }
    if (!['user', 'assistant'].includes(m?.type)) return false;
    const at = Date.parse(m.timestamp);
    if (Number.isNaN(at)) return false;
    found = at >= since;
    return true;
  });
  return found === true;
}

// Gives each line of the file to `stop`, the last first, until it says yes or the file's start is reached.
// A line as long as it may be is read in chunks, and joined only once it is whole.
function backLines(file, stop) {
  const fd = fs.openSync(file, 'r');
  try {
    let pos = fs.fstatSync(fd).size;
    let parts = [];
    while (pos > 0) {
      const n = Math.min(1 << 16, pos);
      pos -= n;
      const chunk = Buffer.alloc(n);
      fs.readSync(fd, chunk, 0, n, pos);
      let end = n;
      for (let i = n - 1; i >= 0; i--) {
        if (chunk[i] !== 0x0a) continue;
        const line = Buffer.concat([chunk.subarray(i + 1, end), ...parts]).toString('utf8');
        parts = [];
        end = i;
        if (line && stop(line)) return;
      }
      parts.unshift(chunk.subarray(0, end));
    }
    const first = Buffer.concat(parts).toString('utf8');
    if (first) stop(first);
  } finally { fs.closeSync(fd); }
}

// The session's conversation file; null when there is none, undefined when it can't be looked for
// or the folder Claude Code keeps them in can't be read, so that nothing is taken as never begun on that.
function conversationOf(s) {
  if (typeof s?.sessionId !== 'string' || !/^[\w-]+$/.test(s.sessionId)) return undefined;
  const projects = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
  const name = `${s.sessionId}.jsonl`;
  const direct = typeof s.cwd === 'string' && path.join(projects, s.cwd.replace(/[^a-zA-Z0-9]/g, '-'), name);
  if (direct && fs.existsSync(direct)) return direct;
  let dirs = [];
  try { dirs = fs.readdirSync(projects); } catch { return undefined; }
  const found = dirs.map((d) => path.join(projects, d, name)).find((f) => fs.existsSync(f));
  return found || null;
}

// Reads the file from its start, a chunk at a time, until `found` says yes or it ends.
function readChunks(file, found) {
  const fd = fs.openSync(file, 'r');
  try {
    const chunk = Buffer.alloc(1 << 16);
    let text = '';
    for (let n; (n = fs.readSync(fd, chunk, 0, chunk.length, null)) > 0;) {
      text = text.slice(text.lastIndexOf('\n') + 1) + chunk.toString('utf8', 0, n);
      if (found(text)) return true;
    }
    return false;
  } finally { fs.closeSync(fd); }
}

// The session of the task whose page is `taskName` (its file's name without .md), or null.
export function sessionOf(list, taskName) {
  return list.filter((s) => s.name === taskName)
    .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))[0] || null;
}

// The session the runner was run from, the lead of a task it starts: { address, name }, each null when
// it isn't known, as when run from a plain terminal. Claude Code gives what a session runs the socket
// it takes messages at, as CLAUDE_CODE_MESSAGING_SOCKET, and its id, as CLAUDE_CODE_SESSION_ID; the
// address holds while its name changes, early in a session, and the name, from this list, after a restart.
export function runFrom(list) {
  const socket = process.env.CLAUDE_CODE_MESSAGING_SOCKET;
  const id = process.env.CLAUDE_CODE_SESSION_ID;
  return {
    address: socket ? `uds:${socket}` : null,
    name: (id && list.find((s) => s.sessionId === id && s.name)?.name) || null,
  };
}

// What `start` does next for a task whose sessions are these (any order), in words: resumes the
// newest that began, or, when none did, opens a new one.
export function startWould(list, taskName) {
  const begun = list.filter((s) => s.name === taskName && s.kind === 'background' && s.began !== false)
    .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))[0];
  return begun ? `resumes ${begun.id}, the newest of its sessions that began` : 'opens a new session in its place';
}
