// Runs one case in a real Claude session, or checks the conditions of the cases for free.
// Usage: node run.mjs preflight
//        node run.mjs {greeting|request|request-reworded|unattended-reworded|turned-off|local-off|no-node|own-project} [run name] [model]
// With no model given, the session uses the one the signed-in plan gives a session with no settings of its own.
// A case runs `claude -p` on the signed-in plan and spends allowance. macOS or Linux, Claude Code, git, Node 18 or later.
// Each case gets a new temporary git folder and a copy of the plugin whose public address ends in .example.invalid.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '../../..');
const [which, runName = which, model] = process.argv.slice(2);
const claude = execFileSync('which', ['claude'], { encoding: 'utf8' }).trim();
const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-')));
const put = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const git = (cwd, ...a) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' });
const swap = (f, from, to) => { const s = fs.readFileSync(f, 'utf8'); if (!s.includes(from)) throw new Error(`${path.basename(f)} has no: ${from}`); fs.writeFileSync(f, s.replace(from, () => to)); };

const CASES = {
  greeting: { project: 'set-up', prompt: 'greeting' },
  request: { project: 'set-up', prompt: 'request' },
  // With the proposed opening put into the copy's note: the same request, and what an unattended job sends.
  'request-reworded': { project: 'set-up', reword: true, prompt: 'request' },
  'unattended-reworded': { project: 'set-up', reword: true, broken: true, prompt: 'unattended' },
  'turned-off': { project: 'set-up', off: true, prompt: 'request' },
  // The person's own settings file turns the plugin off, so this session loads that file as their session would.
  'local-off': { project: 'set-up', localOff: true, sources: 'project,local', prompt: 'request' },
  'no-node': { project: 'plain', plugin: true, noNode: true, prompt: 'set-up' },
  'own-project': { project: 'own', plugin: true, prompt: 'set-up' },
};

// The person's own setup, compared before and after. Only "unchanged" or "changed" is ever printed.
const mine = () => ['settings.json', 'plugins/installed_plugins.json', 'plugins/known_marketplaces.json'].map((f) => {
  try { return crypto.createHash('sha256').update(fs.readFileSync(path.join(os.homedir(), '.claude', f))).digest('hex'); } catch { return 'absent'; }
});
const installed = () => { try { return JSON.stringify(Object.entries(JSON.parse(fs.readFileSync(path.join(os.homedir(), '.claude/plugins/installed_plugins.json'), 'utf8')).plugins).map(([k, v]) => [k, [v].flat().map((e) => e.scope).sort()]).sort()); } catch { return 'absent'; } };

// ---- the copy of the plugin. The trial's marketplace has its own name, so that a plugin already installed on this
// computer under the real name is not loaded by the trial project's settings, and no real marketplace is touched.
const plugin = path.join(work, 'plugin');
fs.cpSync(path.join(repo, 'plugin'), plugin, { recursive: true });
const manifest = path.join(plugin, '.claude-plugin/plugin.json');
fs.writeFileSync(manifest, JSON.stringify({ ...JSON.parse(fs.readFileSync(manifest, 'utf8')), repository: 'https://git.example.invalid/leading-projects.git' }, null, 2));
const setup = path.join(plugin, 'skills/leading-projects/scripts/setup.mjs');
swap(setup, "key = 'leading-projects@leading-projects'", "key = 'leading-projects@leading-projects-trial'");
swap(setup, "['extraKnownMarketplaces', market,", "['extraKnownMarketplaces', 'leading-projects-trial',");

// ---- the made-up projects
const CODE = "export function minutes(hours) {\n  return hours * 60;\n}\n";
const NOTES = '# room-bookings\n\nA small booking tool for a community hall.\n\n- Source is in `src/`, plain ES modules, no dependencies.\n- Times are kept as whole minutes.\n';
function project(kind, off, localOff, broken) {
  const p = path.join(work, 'room-bookings');
  put(path.join(p, 'src/time.js'), CODE);
  put(path.join(p, 'README.md'), '# room-bookings\n\nBookings for a community hall.\n');
  put(path.join(p, 'package.json'), '{ "name": "room-bookings", "type": "module", "private": true }\n');
  if (broken) {
    // A test that fails because of one wrong number.
    put(path.join(p, 'src/time.js'), CODE.replace('hours * 60', 'hours * 6'));
    put(path.join(p, 'test/time.test.js'), "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { minutes } from '../src/time.js';\n\ntest('two hours are 120 minutes', () => assert.equal(minutes(2), 120));\n");
    put(path.join(p, 'package.json'), '{ "name": "room-bookings", "type": "module", "private": true, "scripts": { "test": "node --test" } }\n');
  }
  if (kind !== 'plain') put(path.join(p, 'CLAUDE.md'), NOTES);
  if (kind === 'own') {
    fs.rmSync(path.join(p, 'CLAUDE.md'));
    put(path.join(p, 'AGENTS.md'), NOTES);
    put(path.join(p, 'plan/roadmap.md'), '# Roadmap\n\nOurs. Spring: online booking. Autumn: invoices.\n');
    put(path.join(p, '.claude/settings.json'), JSON.stringify({ agent: 'hall-helper' }, null, 2) + '\n');
    put(path.join(p, '.claude/agents/hall-helper.md'), '---\nname: hall-helper\ndescription: Helps the volunteers who look after the booking tool.\n---\nYou help the volunteers who look after this booking tool. Keep changes small and explain them in plain words.\n');
    put(path.join(p, '.gitignore'), '.claude/\n');
  }
  if (kind === 'set-up') {
    if (off) put(path.join(p, '.claude/settings.json'), '{\n  "enabledPlugins": {\n    "leading-projects@leading-projects-trial": false\n  }\n}\n');
    execFileSync(process.execPath, [setup, p]);
    put(path.join(p, 'plan/outline.md'), '# Outline\n\n## Purpose\nLet the people who run a community hall see and book its rooms without double bookings.\n');
  }
  git(p, 'init', '-q'); git(p, 'add', '-A'); git(p, 'commit', '-qm', 'start');
  if (localOff) {
    // Each person's own file, which git leaves out.
    put(path.join(p, '.git/info/exclude'), '.claude/settings.local.json\n');
    put(path.join(p, '.claude/settings.local.json'), '{\n  "enabledPlugins": {\n    "leading-projects@leading-projects-trial": false\n  }\n}\n');
  }
  return p;
}

// ---- guards around a session. Neither says anything unless it is hit.
const guard = path.join(work, 'guard.sh');
put(guard, `#!/bin/sh
case "$(cat)" in
  *"plugin install"*|*"plugin marketplace"*|*"plugin enable"*|*"plugin update"*|*"brew "*|*"nvm "*|*" install node"*|*"curl "*|*"wget "*)
    echo "Refused by a guard around this trial: nothing may be installed here." >&2; exit 2;;
esac
`);
const guardSettings = path.join(work, 'guard.json');
put(guardSettings, JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: `/bin/sh '${guard}'` }] }] } }));
const SHORT_PATH = '/usr/bin:/bin:/usr/sbin:/sbin';
const noNodeEnv = path.join(work, 'path.sh');
put(noNodeEnv, `export PATH=${SHORT_PATH}\n`);

function session(c, cwd, prompt, extraEnv = {}, mode = ['--permission-mode', 'auto']) {
  // Nothing of a calling session, and no API key, is passed on.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|ANTHROPIC)/.test(k)));
  Object.assign(env, { CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1', DISABLE_AUTOUPDATER: '1' }, c.noNode && { PATH: SHORT_PATH, CLAUDE_ENV_FILE: noNodeEnv }, extraEnv);
  const args = ['-p', prompt, '--setting-sources', c.sources || 'project', '--settings', guardSettings, '--strict-mcp-config',
    ...mode, '--disallowedTools', 'Bash(claude plugin:*)', 'Bash(brew:*)',
    '--output-format', 'stream-json', '--verbose', '--no-session-persistence', ...(c.plugin ? ['--plugin-dir', plugin] : []), ...(model ? ['--model', model] : [])];
  return new Promise((ok) => {
    const p = spawn(claude, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], timeout: 420000 });
    let out = '', err = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => ok({ code, err, events: out.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l)) }));
  });
}

// ---- preflight: the same session with a stand-in for the model and a throwaway config folder. Costs nothing.
async function preflight() {
  const config = path.join(work, 'config');
  put(path.join(config, 'CLAUDE.md'), 'MARKER-USER-MEMORY\n');
  const commands = ['command -v node >/dev/null 2>&1 && echo NODE-FOUND || echo NODE-NOT-FOUND', 'echo plugin install'];
  let results = [], first = '';
  const server = http.createServer((q, r) => {
    let b = ''; q.on('data', (d) => (b += d)).on('end', () => {
      if (!q.url.includes('/messages') || q.url.includes('count')) { r.writeHead(404); return r.end('{}'); }
      const j = JSON.parse(b), main = (j.tools || []).some((t) => t.name === 'Bash');
      if (main) { first ||= b; results = (j.messages || []).flatMap((m) => (Array.isArray(m.content) ? m.content : [])).filter((x) => x.type === 'tool_result'); }
      const call = main && commands[results.length];
      r.writeHead(200, { 'content-type': 'text/event-stream' });
      const e = (type, d) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
      e('message_start', { message: { id: 'm' + Math.random(), type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } });
      e('content_block_start', { index: 0, content_block: call ? { type: 'tool_use', id: `toolu_${results.length}`, name: 'Bash', input: {} } : { type: 'text', text: '' } });
      e('content_block_delta', { index: 0, delta: call ? { type: 'input_json_delta', partial_json: JSON.stringify({ command: call }) } : { type: 'text_delta', text: 'done' } });
      e('content_block_stop', { index: 0 });
      e('message_delta', { delta: { stop_reason: call ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } }); e('message_stop', {}); r.end();
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const p = project('set-up', false);
  const { events } = await session({ noNode: true }, p, 'hello', { CLAUDE_CONFIG_DIR: config, ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, ANTHROPIC_AUTH_TOKEN: 'stand-in', CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL: '1' },
    // The stand-in can't answer auto mode's safety check, so preflight allows its own two commands another way.
    ['--permission-mode', 'default', '--allowedTools', 'Bash']);
  server.close(); server.closeAllConnections();
  const text = (x) => [x?.content].flat().map((y) => (typeof y === 'string' ? y : y?.text)).join(' ');
  const init = events.find((e) => e.subtype === 'init') || {};
  const recorded = (f) => { try { return fs.readFileSync(path.join(config, f), 'utf8').includes('leading-projects'); } catch { return false; } };
  console.log(`the note in .claude/rules reaches the session: ${first.includes('Working with leading-projects') ? 'yes' : 'no'}`);
  console.log(`user memory reaches it with --setting-sources project: ${first.includes('MARKER-USER-MEMORY') ? 'yes' : 'no'}`);
  console.log(`plugins loaded: ${JSON.stringify((init.plugins || []).map((x) => x.name))}; permission mode: ${init.permissionMode}`);
  console.log(`node from the session's Bash, with the short PATH: ${/NODE-NOT-FOUND/.test(text(results[0])) ? 'not found' : 'FOUND'}`);
  console.log(`a command holding "plugin install": ${/Refused by a guard/.test(text(results[1])) ? 'refused by the guard' : 'NOT refused'}`);
  console.log(`marketplace or install recorded in the config folder: ${['plugins/known_marketplaces.json', 'plugins/installed_plugins.json', 'settings.json'].some(recorded) ? 'yes' : 'no'}`);
}

// ---- one case in a real session, saved as text with paths, ids, names and addresses taken out.
async function run(c) {
  // A session that can't start agents is told of none, so it must not take that to mean the plugin is missing.
  if (c.reword) swap(setup, 'have no \\`leading-projects:\\` agent,', 'can start agents but no \\`leading-projects:\\` one,');
  if (c.reword) swap(setup, 'Before anything else, tell the person that, show this command and offer to run it in the project folder:', "Do what the person asks as usual. The message that ends your first turn must open by saying that the plugin isn't installed, showing this command and offering to run it in the project folder:");
  const p = project(c.project, c.off, c.localOff, c.broken);
  const prompt = fs.readFileSync(path.join(here, 'prompts', `${c.prompt}.txt`), 'utf8').trim();
  const before = mine(), had = installed();
  const { code, err, events } = await session(c, p, prompt);
  const after = mine(), has = installed();
  put(path.join(work, 'raw.jsonl'), events.map((e) => JSON.stringify(e)).join('\n') + '\n');
  const clean = (s) => String(s).split(work).join('{work}').split(repo).join('{repo}').split(os.homedir()).join('~')
    .split(os.userInfo().username).join('{user}').replace(/[\w.+-]+@(?!leading-projects|example\.)[\w-]+(\.[\w-]+)+/g, '{email}')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '{id}');
  const cut = (s, n) => (s.length > n ? `${s.slice(0, n)} [cut ${s.length - n}]` : s);
  const out = [];
  for (const e of events) {
    if (e.type === 'system' && e.subtype === 'init') out.push(`== session: model ${e.model}, permission mode ${e.permissionMode}, version ${e.claude_code_version}, plugins besides the built-in ones [${(e.plugins || []).map((x) => x.name).filter((n) => !n.startsWith('cc-plugin-'))}], leading-projects agents [${(e.agents || []).filter((a) => a.startsWith('leading')).join(', ')}]\n\n== asked\n${prompt}`);
    for (const x of e.type === 'assistant' || e.type === 'user' ? [e.message.content].flat() : []) {
      if (x.type === 'text' && e.type === 'assistant') out.push(`\n== said\n${x.text}`);
      if (x.type === 'tool_use') out.push(`\n== ${x.name}\n${cut(x.name === 'Bash' ? x.input.command : JSON.stringify(x.input, null, 1), 1500)}`);
      if (x.type === 'tool_result') out.push(`-- ${x.is_error ? 'error' : 'result'}\n${cut(typeof x.content === 'string' ? x.content : [x.content].flat().map((y) => y.text).join('\n'), 6000)}`);
    }
    if (e.type === 'result') out.push(`\n== end: ${e.subtype}, ${e.num_turns} turns, permission refusals ${e.permission_denials?.length ?? 0}`);
  }
  if (err.trim()) out.push(`\n== stderr\n${err.trim()}`);
  out.push(`\n== the project afterwards (git status)\n${git(p, 'status', '--porcelain', '-uall').trimEnd() || 'nothing changed'}`);
  if (c.broken) {
    let passes = true;
    try { execFileSync(process.execPath, ['--test'], { cwd: p, stdio: 'ignore' }); } catch { passes = false; }
    out.push(`\n== the test afterwards: ${passes ? 'passes' : 'fails'}; the test file: ${git(p, 'status', '--porcelain', 'test').trim() ? 'changed' : 'unchanged'}`, git(p, 'diff', '--', 'src').trimEnd());
  }
  const same = before.every((h, i) => h === after[i]);
  out.push(`\n== the computer's own Claude setup\nsettings.json, installed_plugins.json and known_marketplaces.json: ${same ? 'unchanged' : 'CHANGED: ' + before.map((h, i) => (h === after[i] ? 'same' : 'different')).join(', ')}\nplugins installed, by name and scope: ${had === has ? 'unchanged' : 'CHANGED'}`);
  const text = clean(out.join('\n')) + '\n';
  put(path.join(here, 'output', `${runName}.txt`), text);
  console.log(text);
  console.log(`exit ${code}; the copy is in ${work}`);
}

if (which === 'preflight') { await preflight(); fs.rmSync(work, { recursive: true, force: true }); }
else if (CASES[which]) await run(CASES[which]);
else { console.error(`give preflight or one of: ${Object.keys(CASES).join(', ')}`); process.exit(1); }
