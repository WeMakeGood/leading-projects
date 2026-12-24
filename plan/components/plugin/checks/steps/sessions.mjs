// Real `claude` sessions against a stand-in server on this machine, at no cost to anyone's plan.
// The server records what each request gives its caller and answers with the tool calls a scenario asks for.
// Each place has its own HOME and Claude settings folder, so nothing of the person's own setup takes part.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';

// A session here answers in seconds. The limit only stops a hung one from blocking the run.
export const SESSION_MS = 60000;

export function temporary() {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-session-')));
  const place = { base, project: path.join(base, 'project'), config: path.join(base, 'config'), home: path.join(base, 'home') };
  for (const d of [place.project, place.config, place.home]) fs.mkdirSync(d);
  return place;
}
export function put(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
// Accepts the folder-trust question for a place's project, as a person would at first start.
export const trust = (place) => put(path.join(place.config, '.claude.json'),
  JSON.stringify({ hasCompletedOnboarding: true, projects: { [place.project]: { hasTrustDialogAccepted: true } } }));

const textOf = (content) => (typeof content === 'string' ? content
  : (content ?? []).map((c) => c.text ?? (c.type === 'tool_result' ? textOf(c.content) : '')).join('\n'));

// The tag a lead's Agent call puts in the prompt, by which the agent it starts is known.
export const tag = (agent) => `lp-call:${agent}`;
export const call = (name, input) => ({ name, input });
export const start = (agent) => call('Agent', { description: 'check', prompt: `${tag(agent)} read plan/TASKS.md`, subagent_type: `leading-projects:${agent}` });

// The environment of anything `claude` runs for a place. Only these reach it: a session that runs these checks must
// not hand its own settings on. Nothing is sent anywhere but to `url`, and the check doesn't update the person's claude.
export const quiet = (place, url) => ({
  HOME: place.home, PATH: process.env.PATH, CLAUDE_CONFIG_DIR: place.config,
  ANTHROPIC_BASE_URL: url, ANTHROPIC_AUTH_TOKEN: 'stand-in',
  DISABLE_TELEMETRY: '1', DISABLE_ERROR_REPORTING: '1', DISABLE_AUTOUPDATER: '1',
  CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL: '1', GIT_TERMINAL_PROMPT: '0',
});

// Runs one session. `turns` maps a caller ('main', or an agent's short name) to a list of turns, each a list of
// tool calls. A caller with no turns left answers with text, which ends it.
export async function session(place, { turns = {}, args = [], env: more = {} } = {}) {
  const requests = [];
  let ids = 0;
  const server = http.createServer((q, r) => {
    let body = '';
    q.setEncoding('utf8');
    q.on('data', (d) => (body += d)).on('end', () => {
      if (!q.url.includes('/messages') || q.url.includes('count_tokens')) { r.writeHead(404); return r.end('{}'); }
      const j = JSON.parse(body);
      const first = textOf(j.messages?.[0]?.content);
      const who = /lp-call:([\w-]+)/.exec(first)?.[1] ?? (first.includes('lp-main') ? 'main' : null);
      const turn = (j.messages ?? []).filter((m) => m.role === 'assistant').length;
      const results = (j.messages ?? []).flatMap((m) => (Array.isArray(m.content) ? m.content : []))
        .filter((c) => c.type === 'tool_result').map((c) => ({ text: textOf(c.content), error: Boolean(c.is_error) }));
      if (who) {
        requests.push({
          who, turn, results, model: j.model, effort: j.output_config?.effort,
          system: textOf(j.system), tools: (j.tools ?? []).map((t) => t.name), sent: (j.messages ?? []).map((m) => textOf(m.content)).join('\n'),
        });
      }
      const calls = (who && turns[who]?.[turn]) || [];
      r.writeHead(200, { 'content-type': 'text/event-stream' });
      const e = (type, d) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
      e('message_start', { message: { id: `msg_${++ids}`, type: 'message', role: 'assistant', model: j.model, content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } });
      (calls.length ? calls : [null]).forEach((t, index) => {
        e('content_block_start', { index, content_block: t ? { type: 'tool_use', id: `toolu_${++ids}`, name: t.name, input: {} } : { type: 'text', text: '' } });
        e('content_block_delta', { index, delta: t ? { type: 'input_json_delta', partial_json: JSON.stringify(t.input) } : { type: 'text_delta', text: 'done' } });
        e('content_block_stop', { index });
      });
      e('message_delta', { delta: { stop_reason: calls.length ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } });
      e('message_stop', {});
      r.end();
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const env = { ...quiet(place, `http://127.0.0.1:${server.address().port}`), ...more };
  const started = Date.now();
  const child = spawn('claude', ['-p', 'lp-main', '--output-format', 'stream-json', '--verbose', ...args],
    { cwd: place.project, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let out = '', err = '', hung = false;
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (err += d));
  const timer = setTimeout(() => { hung = true; try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ } }, SESSION_MS);
  const status = await new Promise((ok, fail) => { child.on('error', fail); child.on('close', ok); });
  clearTimeout(timer);
  server.closeAllConnections();
  server.close();
  const events = out.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
  const init = events.find((j) => j.subtype === 'init');
  // A session that never ran is a fault of the run, not an answer about the plugin.
  if (hung || !init || !requests.some((x) => x.who === 'main')) {
    throw new Error(`the session did not run (${hung ? `stopped after ${SESSION_MS / 1000} s` : `exit ${status}`}): ${err.slice(-800) || out.slice(-800)}`);
  }
  return { requests, init, ms: Date.now() - started };
}
