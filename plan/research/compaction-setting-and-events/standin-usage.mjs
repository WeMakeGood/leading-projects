// A stand-in for the model's address, made after ../how-agents-find-what-is-decided/standin.mjs, that can also say
// how full the context is. Claude Code compacts on the token count a reply reports, so a reply that reports a
// large one makes it compact, at no cost. Each side, the session and the agent, is answered from its own list of
// turns. A turn is { call: [tool, input] } or { text }, and may give `tokens` (the count reported) and `wait`
// (milliseconds before answering). `input` may be a function of the request, for an ID the run makes up.
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn } from 'node:child_process';

const claude = process.env.CLAUDE_BIN || process.env.CLAUDE_CODE_EXECPATH || 'claude';
const EVENTS = ['SessionStart', 'SubagentStart', 'SubagentStop', 'PreCompact', 'PostCompact', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'Stop'];

// Every piece of text in a request's messages.
const flat = (c) => [c].flat().map((b) => (typeof b === 'string' ? b : b?.text ?? (b?.content ? flat(b.content) : ''))).join('\n');
export const said = (sent) => sent.messages.map((m) => flat(m.content)).join('\n');
const isSummaryRequest = (sent) => /create a detailed summary of (the|this) conversation|Your task is to create a detailed summary|summary of the conversation so far/i.test(flat(sent.messages.at(-1).content));

async function standIn({ session = [], agent = [], seen }) {
  const turns = { session: [...session], agent: [...agent] };
  let n = 0;
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += part;
    if (!req.url.startsWith('/v1/messages') || req.url.includes('count_tokens')) { res.writeHead(404); return res.end('{}'); }
    const sent = JSON.parse(body);
    // The agent is told apart by a mark its own definition puts in its system prompt.
    const who = flat(sent.system ?? '').includes('PROBE-AGENT') ? 'agent' : 'session';
    const summary = isSummaryRequest(sent);
    let turn = summary ? { text: `<summary>${who} summary</summary>` } : turns[who].shift() ?? { text: 'done' };
    seen.push({ who, summary, model: sent.model, sent, at: Date.now() });
    if (turn.wait) await new Promise((r) => setTimeout(r, turn.wait));
    const block = turn.call ? { type: 'tool_use', id: `toolu_${who}_${++n}`, name: turn.call[0], input: typeof turn.call[1] === 'function' ? turn.call[1](sent) : turn.call[1] } : { type: 'text', text: turn.text };
    const usage = { input_tokens: turn.tokens ?? 1000, output_tokens: 1 };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    send('message_start', { message: { id: `msg_${Math.random().toString(36).slice(2)}`, type: 'message', role: 'assistant', model: sent.model, content: [], stop_reason: null, stop_sequence: null, usage } });
    send('content_block_start', { index: 0, content_block: block.type === 'text' ? { type: 'text', text: '' } : { ...block, input: {} } });
    send('content_block_delta', { index: 0, delta: block.type === 'text' ? { type: 'text_delta', text: block.text } : { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: turn.call ? 'tool_use' : 'end_turn', stop_sequence: null }, usage });
    send('message_stop', {});
    res.end();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => { server.close(); server.closeAllConnections(); } };
}

// A scratch project with a hook on every event that matters here, which only writes down what it is given.
// With `asPlugin`, the hooks and the agent come from a plugin, `probing`, and not from the project.
// `events` and `command` change which events have the hook and what it runs.
export function scratch({ window = 700000, files = {}, agentModel, asPlugin = false, events = EVENTS, command = (log) => `{ cat; echo; } >> '${log}'` } = {}) {
  const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-events-')));
  const project = path.join(work, 'project'), config = path.join(work, 'config'), log = path.join(work, 'hooks.jsonl');
  fs.mkdirSync(path.join(project, '.claude', 'agents'), { recursive: true }); fs.mkdirSync(config);
  const hooks = Object.fromEntries(events.map((e) => [e, [{ hooks: [{ type: 'command', command: command(log) }] }]]));
  const plugin = path.join(work, 'plugin');
  fs.writeFileSync(path.join(project, '.claude', 'settings.json'), JSON.stringify({ ...(window && { autoCompactWindow: window }), ...(!asPlugin && { hooks }) }));
  const home = asPlugin ? plugin : path.join(project, '.claude');
  if (asPlugin) {
    for (const d of ['.claude-plugin', 'agents', 'hooks']) fs.mkdirSync(path.join(plugin, d), { recursive: true });
    fs.writeFileSync(path.join(plugin, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'probing', version: '1.0.0' }));
    fs.writeFileSync(path.join(plugin, 'hooks', 'hooks.json'), JSON.stringify({ hooks }));
  }
  fs.writeFileSync(path.join(home, 'agents', 'probe.md'), `---\nname: probe\ndescription: Reads what it is told to.\ntools: Read\n${agentModel ? `model: ${agentModel}\n` : ''}---\nPROBE-AGENT. Do as told.\n`);
  for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(project, f), text);
  const at = (f) => path.join(project, f);
  const run = async ({ session, agent, prompt = 'Start.', args = [], env = {} }) => {
    const seen = [];
    const model = await standIn({ session, agent, seen });
    fs.writeFileSync(log, '');
    const debug = path.join(work, 'debug.log');
    fs.writeFileSync(debug, '');
    let out = '';
    await new Promise((done) => {
      const child = spawn(claude, ['-p', prompt, '--model', 'claude-sonnet-5-6', '--setting-sources', 'project', '--strict-mcp-config', '--debug-file', debug, ...(asPlugin ? ['--plugin-dir', plugin] : []), ...args], {
        cwd: project, stdio: ['ignore', 'pipe', 'pipe'], env: { HOME: os.homedir(), USER: os.userInfo().username, PATH: process.env.PATH, CLAUDE_CONFIG_DIR: config, CLAUDE_SECURESTORAGE_CONFIG_DIR: config, CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1', DISABLE_AUTOUPDATER: '1', ENABLE_TOOL_SEARCH: 'false', ANTHROPIC_BASE_URL: model.url, ANTHROPIC_API_KEY: 'made-up', CLAUDE_CODE_MAX_RETRIES: '0', ...env } });
      child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { out += d; });
      const limit = setTimeout(() => child.kill(), 90000);
      child.on('close', () => { clearTimeout(limit); done(); });
    });
    model.close();
    const fired = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    // What the program says of compaction in its own debug log, without the time stamps.
    const notes = fs.readFileSync(debug, 'utf8').split('\n').filter((l) => /effectiveWindow=|[Rr]eactive compact/.test(l)).map((l) => l.replace(/^\S+ /, ''));
    return { fired, seen, out, notes };
  };
  // This run's own folders, named by mkdtemp.
  return { at, run, project, clean: () => fs.rmSync(work, { recursive: true, force: true }), short: (v) => JSON.stringify(v).split(work).join('<work>') };
}

// One line for a hook's input: the event and the fields that say which agent and why.
export const line = (h) => [h.hook_event_name, h.source && `source=${h.source}`, h.trigger && `trigger=${h.trigger}`, h.tool_name && `tool=${h.tool_name}`, h.agent_id ? `agent_id=${h.agent_id.slice(0, 6)}…` : 'no agent_id', h.agent_type ? `agent_type=${h.agent_type}` : 'no agent_type'].filter(Boolean).join('  ');
