// A real interactive Claude Code session on a pseudo-terminal (relay.py, vt.mjs), answered by a stand-in for the model (after
// ../compaction-setting-and-events/standin-usage.mjs, which only drives `claude -p`). No paid calls: the
// model's address is this process, and the config folder is a scratch one.
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn } from 'node:child_process';
import { terminal } from './vt.mjs';
import { shape, files as records } from './records.mjs';

export const claude = process.env.CLAUDE_BIN || process.env.CLAUDE_CODE_EXECPATH || 'claude';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const flat = (c) => [c].flat().map((b) => (typeof b === 'string' ? b : b?.text ?? (b?.content ? flat(b.content) : ''))).join('\n');
const HOOK = path.join(import.meta.dirname, 'hook.mjs');
const EVENTS = ['SessionStart', 'UserPromptSubmit', 'UserPromptExpansion', 'PreToolUse', 'PermissionRequest', 'PostToolUse', 'PostToolUseFailure', 'PostToolBatch', 'PermissionDenied', 'Stop', 'Interrupt', 'SubagentStart', 'SubagentStop', 'PreCompact', 'PostCompact', 'Notification'];

// `turns` are taken in order by each side, the session ('lead') and the agent. A turn is { call: [tool, input] }
// or { text }, with `wait` and `tokens`, or { fail } to answer with an error. A request with no tools is Claude Code's own side work and takes none.
function standIn(state) {
  let n = 0;
  return http.createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += part;
    if (!req.url.startsWith('/v1/messages') || req.url.includes('count_tokens')) { res.writeHead(404); return res.end('{}'); }
    const sent = JSON.parse(body);
    const who = flat(sent.system ?? '').includes('PROBE-AGENT') ? 'agent' : 'lead';
    const summary = /create a detailed summary/i.test(flat(sent.messages.at(-1).content));
    const side = !summary && !sent.tools?.length;
    const turn = summary ? { text: '<summary>SUMMARY-MARK what was said.</summary>' } : side ? { text: '{"title":"test"}' } : state.turns[who].shift() ?? { text: `done ${who}` };
    state.seen.push({ who, summary, side, sent, at: Date.now() });
    if (turn.wait) await sleep(turn.wait);
    if (turn.fail) { res.writeHead(400, { 'content-type': 'application/json' }); return res.end('{"type":"error","error":{"type":"invalid_request_error","message":"made to fail"}}'); }
    const calls = turn.call ? [turn.call] : turn.calls;
    const blocks = calls ? calls.map(([name, input]) => ({ type: 'tool_use', id: `toolu_${who}_${++n}`, name, input })) : [{ type: 'text', text: turn.text }];
    const usage = { input_tokens: turn.tokens ?? 1000, output_tokens: 1 };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    send('message_start', { message: { id: `msg_${Math.random().toString(36).slice(2)}`, type: 'message', role: 'assistant', model: sent.model, content: [], stop_reason: null, stop_sequence: null, usage } });
    blocks.forEach((block, index) => {
      send('content_block_start', { index, content_block: block.type === 'text' ? { type: 'text', text: '' } : { ...block, input: {} } });
      send('content_block_delta', { index, delta: block.type === 'text' ? { type: 'text_delta', text: block.text } : { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } });
      send('content_block_stop', { index });
    });
    send('message_delta', { delta: { stop_reason: calls ? 'tool_use' : 'end_turn', stop_sequence: null }, usage });
    send('message_stop', {});
    res.end();
  });
}

// A scratch project, config folder and plugin, `probing`, whose hooks write down what they are given.
// `beside` starts a second session in the first one's project and config folder.
export async function open({ files = {}, settings = {}, args = [], env = {}, spec = {}, quiet = false, beside, stream = false } = {}) {
  const work = beside?.work ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-tui-')));
  const project = path.join(work, 'project'), config = path.join(work, 'config'), plugin = path.join(work, 'plugin');
  const log = path.join(work, 'hooks.jsonl');
  for (const d of [path.join(project, '.claude', 'commands'), config, path.join(plugin, '.claude-plugin'), path.join(plugin, 'agents'), path.join(plugin, 'hooks')]) fs.mkdirSync(d, { recursive: true });
  const hooks = Object.fromEntries(EVENTS.map((e) => [e, [{ hooks: [{ type: 'command', command: `node '${HOOK}' '${log}'` }] }]]));
  fs.writeFileSync(path.join(plugin, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'probing', version: '1.0.0' }));
  fs.writeFileSync(path.join(plugin, 'hooks', 'hooks.json'), JSON.stringify({ hooks }));
  fs.writeFileSync(path.join(plugin, 'agents', 'probe.md'), '---\nname: probe\ndescription: Does what it is told.\ntools: Read, Grep, Glob\n---\nPROBE-AGENT. Do as told.\n');
  if (!beside) fs.writeFileSync(path.join(project, '.claude', 'settings.json'), JSON.stringify(settings));
  if (!beside) fs.writeFileSync(path.join(config, '.claude.json'), JSON.stringify({ hasCompletedOnboarding: true, theme: 'dark', customApiKeyResponses: { approved: ['made-up'], rejected: [] }, projects: { [project]: { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true } } }));
  for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(project, f)), { recursive: true }); fs.writeFileSync(path.join(project, f), text); }

  const state = { turns: { lead: [], agent: [] }, seen: [] };
  const server = standIn(state);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const vars = { HOME: os.homedir(), USER: os.userInfo().username, PATH: process.env.PATH, TERM: 'xterm-256color', LANG: 'en_US.UTF-8', CLAUDE_CONFIG_DIR: config, CLAUDE_SECURESTORAGE_CONFIG_DIR: config, CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', ENABLE_TOOL_SEARCH: 'false', ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, ANTHROPIC_API_KEY: 'made-up', CLAUDE_CODE_MAX_RETRIES: '0', LP_SPEC: JSON.stringify(spec), ...env };
  const which = claude.includes('/') ? claude : process.env.PATH.split(':').map((d) => path.join(d, claude)).find((f) => fs.existsSync(f));
  const vt = terminal(140, 50);
  // `stream` drives the program as an editor extension or an app does, over stream-json and not a terminal.
  const lead = stream ? ['/usr/bin/env', '-i'] : ['python3', '-I', path.join(import.meta.dirname, 'relay.py'), '140', '50', '/usr/bin/env', '-i'];
  const how = stream ? ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose'] : [];
  const child = spawn(lead[0], [...lead.slice(1), ...Object.entries(vars).map(([k, v]) => `${k}=${v}`), which, ...how, '--model', 'claude-sonnet-5-6', '--setting-sources', 'project', '--strict-mcp-config', '--plugin-dir', plugin, '--debug-file', path.join(work, 'debug.log'), ...args], { cwd: project, stdio: ['pipe', 'pipe', 'inherit'] });
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => vt.write(d));
  // Where each thing typed in the test ended up on disk, and in what shape of entry.
  const saved = () => {
    const found = new Map();
    for (const file of records(config)) {
      const where = path.basename(file) === 'history.jsonl' ? 'history.jsonl' : file.includes('subagents') ? "agent's record" : 'session record';
      for (const line of fs.readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
        const e = JSON.parse(line);
        if (e.type === 'assistant' || e.type === 'last-prompt' || e.type === 'ai-title' || e.type === 'request') continue;
        for (const mark of new Set(line.match(/[A-Z0-9]+-MARK|QUEUEDTEXT-[A-Z]+|PASTE-SHORT|PASTE-LINE-1(?![0-9])/g))) {
          if (!found.has(mark)) found.set(mark, new Set());
          found.get(mark).add(`${where}: ${where === 'history.jsonl' ? `keys ${Object.keys(e).join(',')}` : shape(e)}`);
        }
      }
    }
    console.log('   saved on disk:');
    for (const [mark, at] of found) console.log(`   ${mark}\n      ${[...at].join('\n      ')}`);
  };

  const t = {
    work, project, config, log, state,
    at: (f) => path.join(project, f),
    fired: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []),
    screen: () => vt.screen(),
    history: () => vt.history(),
    send: (s) => child.stdin.write(s),
    say: (text) => child.stdin.write(`${JSON.stringify({ type: 'user', message: { role: 'user', content: text } })}\n`),
    async type(text, then = '\r') { t.send(text); await sleep(400); if (then) { t.send(then); await sleep(400); } },
    async paste(text) { t.send(`\x1b[200~${text}\x1b[201~`); await sleep(600); },
    async until(test, ms = 20000, what = '') {
      for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) if (test()) return true;
      if (!quiet) console.log(`  (gave up waiting${what && ` for ${what}`})\n${t.screen().split('\n').slice(-30).join('\n')}`);
      return false;
    },
    saw: (re, ms, what) => t.until(() => re.test(t.screen()), ms, what ?? String(re)),
    ready: () => t.until(() => t.fired().some((h) => h.hook_event_name === 'SessionStart') && /[❯>]\s/.test(t.screen()), 30000, 'the prompt'),
    async close() {
      child.stdin.end(); // the relay then stops the program it started
      server.close(); server.closeAllConnections();
      for (let i = 0; i < 50 && child.exitCode === null; i++) await sleep(100);
      await sleep(500); // for hooks that were still running
      if (process.env.LP_RECORDS && !beside) saved();
      if (!beside) fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
  return t;
}
