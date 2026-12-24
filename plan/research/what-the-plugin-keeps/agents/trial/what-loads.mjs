// Shows which lead a session starts as, and what each agent is given, in different setups.
// Run: node what-loads.mjs     Needs the claude CLI. Costs nothing: every request goes to a stand-in server on this
// machine that records it and answers with fixed text. Works in a new temporary folder with its own Claude settings folder.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '../../../../..');
const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'loads-'))), proj = path.join(work, 'project'), cfg = path.join(work, 'config');
const put = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const settings = (o) => put(path.join(proj, '.claude/settings.json'), JSON.stringify(o));

fs.cpSync(path.join(repo, 'plugin'), path.join(proj, 'plugin'), { recursive: true });
put(path.join(proj, 'CLAUDE.md'), 'PROJECT-INSTRUCTIONS\n');
const own = path.join(proj, '.claude/agents/lead.md');
const ownLead = () => put(own, '---\nname: lead\ndescription: own copy\ntools: Read\nmodel: haiku\n---\nYou are the lead of this repository only.\n');

let seen = [], start = [];
const server = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)).on('end', () => {
  if (!q.url.includes('/messages') || q.url.includes('count')) { r.writeHead(404); return r.end('{}'); }
  const j = JSON.parse(b), who = (JSON.stringify(j.system || '').match(/You are the (lead of this repository only|lead|researcher|verifier|builder|project manager|reader)/) || [])[1];
  if (who) seen.push(`${who}: ${j.model}, effort ${j.output_config?.effort}, CLAUDE.md ${b.includes('PROJECT-INSTRUCTIONS') ? 'yes' : 'no'}, tools ${(j.tools || []).map((t) => t.name).filter((t) => !/Placeholder/.test(t)).join(' ')}`);
  const calls = who === 'lead' ? start.splice(0) : [];
  r.writeHead(200, { 'content-type': 'text/event-stream' });
  const e = (type, d) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
  e('message_start', { message: { id: 'm' + Math.random(), type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } });
  (calls.length ? calls : [null]).forEach((t, index) => {
    e('content_block_start', { index, content_block: t ? { type: 'tool_use', id: 'toolu_' + index, name: 'Agent', input: {} } : { type: 'text', text: '' } });
    e('content_block_delta', { index, delta: t ? { type: 'input_json_delta', partial_json: JSON.stringify({ description: 't', prompt: 'read plan/x.md', subagent_type: t }) } : { type: 'text_delta', text: 'done' } });
    e('content_block_stop', { index });
  });
  e('message_delta', { delta: { stop_reason: calls.length ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } }); e('message_stop', {}); r.end();
}); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));

async function run(title, ...args) {
  seen = [];
  const env = { HOME: os.homedir(), PATH: process.env.PATH, CLAUDE_CONFIG_DIR: cfg, ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, ANTHROPIC_AUTH_TOKEN: 'stand-in' };
  const p = spawn('claude', ['-p', 'hello', '--output-format', 'stream-json', '--verbose', ...args], { cwd: proj, env, stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000 });
  let o = ''; for await (const d of p.stdout) o += d;
  const init = o.split('\n').map((l) => { try { return JSON.parse(l); } catch { return {}; } }).find((j) => j.subtype === 'init') || {};
  console.log(`\n${title}`);
  if (seen.length) [...new Set(seen)].forEach((s) => console.log('  ' + s));
  else console.log(`  an ordinary session, not the lead; can write files: ${(init.tools || []).includes('Write') ? 'yes' : 'no'}`);
}

const load = ['--plugin-dir', './plugin'], scoped = { agent: 'leading-projects:lead' };
ownLead(); settings({ agent: 'lead' }); await run('Own copy and plugin, "agent": "lead"', ...load);
settings(scoped); await run('Own copy and plugin, "agent": "leading-projects:lead"', ...load);
fs.rmSync(own); settings({ agent: 'lead' }); await run('Plugin only, "agent": "lead"', ...load);
settings({ ...scoped, effortLevel: 'high' }); await run('Plugin only, scoped name, "effortLevel": "high"', ...load);
start = ['researcher', 'verifier', 'project-manager', 'reader'].map((a) => `leading-projects:${a}`); await run('What each agent the lead starts is given', ...load);
start = ['reader']; await run('The lead starts "reader", without the plugin\'s name: no reader runs', ...load);

const enabled = { ...scoped, extraKnownMarketplaces: { 'leading-projects': { source: { source: 'directory', path: './plugin' } } }, enabledPlugins: { 'leading-projects@leading-projects': true } };
settings(enabled); await run('A clone with the plugin enabled in settings, folder not trusted');
put(path.join(cfg, '.claude.json'), JSON.stringify({ hasCompletedOnboarding: true, projects: { [proj]: { hasTrustDialogAccepted: true } } }));
await run('The same, trusted, first session'); await run('The same, second session');

const lead = path.join(proj, 'plugin/agents/lead.md'), good = fs.readFileSync(lead, 'utf8');
put(lead, good.replace('\nmodel:', '\n model:')); await run('The lead\'s frontmatter no longer parses');
fs.rmSync(lead); await run('The lead\'s file is missing'); put(lead, good);
await run('The lead loads, started with --agent claude', '--agent', 'claude');
server.close(); fs.rmSync(work, { recursive: true, force: true });
