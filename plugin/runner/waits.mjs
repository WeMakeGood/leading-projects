// Sessions that wait for an answer, which nobody sees in a task's window: what a task's session
// asks, as its PermissionRequest hook writes it down; which session started each task, its lead;
// and the words the lead's watch and status give.
//
// All of it is kept beside the runner's lock, in the top repository's git folder, under runner/:
// it holds for this computer only, and what is asked, such as a command, may hold what shouldn't
// be committed.
//   asks/{sessionId}.json    what the session asked, newest last, at most `kept` of them
//   leads/{task}.json        the session start was run from: { sessionId, address, name, at }
//   told/{sessionId}.json    what the watch in that (lead's) session has told it: { told, blockedSince }
//   watch-{pid}              the watch now running for the session whose process this is
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { tookUpSince } from './sessions.mjs';

const kept = 10;
// What is kept of a long command or input, and what is shown of it.
const keep = 2000;
const show = 300;

const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

// The runner's folder in the top repository's git folder, as lockTask has it; made if it isn't there.
export function runnerDir(root) {
  const r = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, env: gitEnv, encoding: 'utf8' });
  const common = (r.stdout || '').trim();
  if (r.status !== 0 || !common) throw new Error(`git can't say where ${root}'s git folder is: ${(r.stderr || '').trim() || `it ended with ${r.status}`}`);
  return path.join(common, 'runner');
}

const readJson = (file, otherwise) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return otherwise; } };
// Written whole or not at all, so that a reader never finds half of it.
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const part = `${file}.${process.pid}.part`;
  fs.writeFileSync(part, JSON.stringify(value, null, 1));
  fs.renameSync(part, file);
}
// A session id is a file's name here only when it can't reach outside the folder.
const safe = (id) => typeof id === 'string' && /^[\w-]+$/.test(id);

const cut = (s, max) => { const t = String(s); return t.length > max ? `${t.slice(0, max)}…` : t; };
const oneLine = (s) => String(s).replace(/\s+/g, ' ').trim();

// ---- What a session asks ----

// What a tool asks to do, from its input: the command, or what it acts on, and what it says it is for.
export function whatAsked(tool, input = {}) {
  const i = input && typeof input === 'object' ? input : {};
  const str = (v) => (typeof v === 'string' && v.trim() ? cut(v, keep) : null);
  const target = str(i.command) ?? str(i.file_path) ?? str(i.notebook_path) ?? str(i.path) ?? str(i.url) ??
    str(i.pattern) ?? str(i.query) ?? (Object.keys(i).length ? cut(JSON.stringify(i), keep) : null);
  return { tool: String(tool || 'a tool'), command: tool === 'Bash' ? str(i.command) : null, target, purpose: str(i.description) };
}

// Writes down what a task's session asks, from its PermissionRequest hook's input. Nothing is answered.
export function recordAsk(root, input, task) {
  if (!safe(input?.session_id)) return;
  const file = path.join(runnerDir(root), 'asks', `${input.session_id}.json`);
  const asks = readJson(file, []);
  asks.push({ at: Date.now(), task, sessionId: input.session_id, agent: input.agent_id ?? null, ...whatAsked(input.tool_name, input.tool_input) });
  writeJson(file, asks.slice(-kept));
}

// What the session waits on now, of what it asked: each ask it hasn't gone past, oldest first. It has
// gone past one once its conversation has a message written after it, as the tool's result or a
// refusal. One whose conversation can't be found is taken to be still asked.
export function currentAsks(root, session, dir = null) {
  if (!safe(session?.sessionId)) return [];
  let asks;
  try { asks = readJson(path.join(dir || runnerDir(root), 'asks', `${session.sessionId}.json`), []); } catch { return []; }
  if (!Array.isArray(asks)) return [];
  const open = asks.filter((a) => a && typeof a.at === 'number');
  const last = open.at(-1);
  // Something written after the newest means every one before it was gone past too.
  if (!last || tookUpSince(session, last.at + 1)) return [];
  return open.filter((a) => !tookUpSince(session, a.at + 1));
}

// Text as inline code, with a fence longer than any run of backticks in it, so that one in a command doesn't end it.
const code = (t) => {
  const fence = '`'.repeat(Math.max(0, ...(t.match(/`+/g) || []).map((r) => r.length)) + 1);
  const pad = fence.length > 1 ? ' ' : '';
  return `${fence}${pad}${t}${pad}${fence}`;
};

// In words, what one ask is for: "to run `npm publish` (it says this is to publish the package)".
export function askWords(a) {
  const what = a.command ? `to run ${code(oneLine(cut(a.command, show)))}`
    : `to use ${a.tool}${a.target ? ` on ${oneLine(cut(a.target, show))}` : ''}`;
  return `${what}${a.purpose ? ` (it says this is to ${oneLine(cut(a.purpose, show)).replace(/^to /i, '')})` : ''}`;
}

// ---- The session start was run from ----

export function recordLead(root, taskName, lead) {
  writeJson(path.join(runnerDir(root), 'leads', `${taskName}.json`), { ...lead, at: Date.now() });
}
// { sessionId, address, name } of the session that last started the task, or null when none is written.
export function leadOf(root, taskName, dir = null) {
  try { return readJson(path.join(dir || runnerDir(root), 'leads', `${taskName}.json`), null); } catch { return null; }
}

// ---- What is said ----

const minutes = (ms) => { const m = Math.round(ms / 60000); return m < 1 ? 'less than a minute' : `${m} minute${m === 1 ? '' : 's'}`; };

// How the person answers: by the session's id. Claude Code's attach looks for a name among every session on the
// computer, stopped ones and their tasks' text included, so a name can match several, and a resumed task's does.
export const attachBy = (s) => s.id || JSON.stringify(s.name || '');

// What a session waits on, in words: what it asks, or where that isn't known, Claude Code's own word for the wait.
export function waitWords(s, asks) {
  if (asks.length) {
    const each = asks.map(askWords);
    return `it asks ${each.length === 1 ? each[0] : `${each.slice(0, -1).join(', ')} and ${each.at(-1)}`}`;
  }
  return `what it asks wasn't written down; Claude Code says it waits at a ${s.waitingFor || s.status || 'question'}`;
}

// What the lead is told of the sessions that wait, each { session, asks, since, task, list }.
export function tellLead(waiting) {
  const one = waiting.length === 1;
  return [
    `leading-projects: ${one ? 'a session waits' : `${waiting.length} sessions wait`} for the person's answer, where nobody sees ${one ? 'it' : 'them'}.`,
    ...waiting.map(({ session: s, asks, since }) => {
      const by = attachBy(s);
      return `- ${s.name || s.id}${s.task ? ` (task ${s.task})` : ''} has waited ${minutes(Date.now() - since)}: ${waitWords(s, asks)}. ` +
        `The person answers it with \`claude attach ${by}\`.`;
    }),
    `Nothing you send ${one ? 'that session' : 'those sessions'} gets past the prompt, so tell the person first. The answer is theirs to give.`,
  ].join('\n');
}
