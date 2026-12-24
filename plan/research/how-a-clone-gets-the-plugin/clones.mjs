// What a person gets on a clone of a project set up with the plugin, on a computer that never installed it.
// Run: node clones.mjs     Needs the claude CLI, git and python3, on macOS or Linux. Costs nothing and leaves your own
// Claude settings alone: each "computer" has its own temporary home and settings folder, the public repository is a git
// repository served from this machine, and model requests go to a stand-in that answers with who was asked.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { spawn, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '../../..');
const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'clones-')));
const put = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const git = (cwd, ...a) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' });
const say = (s = '') => console.log(String(s).split(work).join('{work}'));
const LEAD = 'leading-projects:lead', ID = 'leading-projects@leading-projects';
const NOTE = 'BLOCK-FOR-A-NEWCOMER';

// The public repository: the plugin, with its marketplace file at the top, as publishing will lay it out.
const pub = path.join(work, 'public');
fs.cpSync(path.join(repo, 'plugin'), path.join(pub, 'plugin'), { recursive: true });
fs.rmSync(path.join(pub, 'plugin/.claude-plugin/marketplace.json'), { force: true });
put(path.join(pub, '.claude-plugin/marketplace.json'), JSON.stringify({ name: 'leading-projects', owner: { name: 'someone' }, plugins: [{ name: 'leading-projects', source: './plugin' }] }));
git(pub, 'init', '-q', '-b', 'main'); git(pub, 'add', '-A'); git(pub, 'commit', '-qm', 'release');
git(work, 'clone', '-q', '--bare', pub, path.join(work, 'public.git'));

let asked = [];
// When set, the stand-in has the session run this command with its Bash tool, and keeps what the command printed.
let toRun = null, printed = '';
const server = http.createServer((q, r) => {
  if (q.url.startsWith('/public.git')) return serveGit(q, r);
  let b = ''; q.on('data', (d) => (b += d)).on('end', () => {
    if (!q.url.includes('/messages') || q.url.includes('count')) { r.writeHead(404); return r.end('{}'); }
    const j = JSON.parse(b), lead = JSON.stringify(j.system || '').includes('You are the lead');
    asked.push({ lead, note: b.includes(NOTE) });
    r.writeHead(200, { 'content-type': 'text/event-stream' });
    const e = (type, d) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
    e('message_start', { message: { id: 'm' + Math.random(), type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } });
    const result = (j.messages || []).flatMap((m) => (Array.isArray(m.content) ? m.content : [])).find((x) => x.type === 'tool_result');
    if (result) printed = [result.content].flat().map((x) => (typeof x === 'string' ? x : x.text)).join('\n');
    const call = toRun && !result && (j.tools || []).some((t) => t.name === 'Bash');
    e('content_block_start', { index: 0, content_block: call ? { type: 'tool_use', id: 'toolu_1', name: 'Bash', input: {} } : { type: 'text', text: '' } });
    e('content_block_delta', { index: 0, delta: call ? { type: 'input_json_delta', partial_json: JSON.stringify({ command: toRun }) } : { type: 'text_delta', text: lead ? 'ANSWERED-BY-THE-LEAD' : 'ANSWERED-BY-AN-ORDINARY-SESSION' } });
    e('content_block_stop', { index: 0 });
    e('message_delta', { delta: { stop_reason: call ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } }); e('message_stop', {}); r.end();
  });
});
// git's own HTTP protocol, through git http-backend.
function serveGit(q, r) {
  const u = new URL(q.url, 'http://x');
  const p = spawn('git', ['http-backend'], { env: { PATH: process.env.PATH, GIT_PROJECT_ROOT: work, GIT_HTTP_EXPORT_ALL: '1', PATH_INFO: u.pathname, QUERY_STRING: u.search.slice(1), REQUEST_METHOD: q.method, CONTENT_TYPE: q.headers['content-type'] || '', HTTP_CONTENT_ENCODING: q.headers['content-encoding'] || '', GIT_PROTOCOL: q.headers['git-protocol'] || '' } });
  q.pipe(p.stdin);
  const out = []; p.stdout.on('data', (d) => out.push(d));
  p.on('close', () => {
    const all = Buffer.concat(out), at = all.indexOf('\r\n\r\n');
    const head = Object.fromEntries(all.subarray(0, at).toString().split('\r\n').map((l) => l.split(': ')));
    const status = parseInt(head.Status || '200', 10); delete head.Status;
    r.writeHead(status, head); r.end(all.subarray(at + 4));
  });
}
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`, ADDRESS = `${base}/public.git`;

// The keys in the order Claude Code itself writes them, so that an install has nothing to reorder.
const settings = (marketplace) => JSON.stringify({ enabledPlugins: { [ID]: true },
  ...(marketplace && { extraKnownMarketplaces: { 'leading-projects': { source: { source: 'git', url: ADDRESS } } } }),
  effortLevel: 'high', agent: LEAD }, null, 2) + '\n';

// A computer with nothing installed, holding a fresh clone of a project that was set up.
function computer(name, marketplace) {
  const c = { home: path.join(work, name, 'home'), config: path.join(work, name, 'config'), project: path.join(work, name, 'project') };
  put(path.join(c.project, '.claude/settings.json'), settings(marketplace));
  put(path.join(c.project, 'CLAUDE.md'), NOTE + '\n');
  put(path.join(c.project, 'plan/outline.md'), '# Outline\n\n## Purpose\nA made-up project.\n');
  put(path.join(c.config, '.claude.json'), '{"hasCompletedOnboarding":true,"theme":"dark"}');
  fs.mkdirSync(c.home, { recursive: true });
  git(c.project, 'init', '-q'); git(c.project, 'add', '-A'); git(c.project, 'commit', '-qm', 'set up');
  return c;
}
const envFor = (c) => ({ PATH: process.env.PATH, TERM: 'xterm-256color', LANG: 'en_US.UTF-8', HOME: c.home, CLAUDE_CONFIG_DIR: c.config,
  ANTHROPIC_BASE_URL: base, ANTHROPIC_AUTH_TOKEN: 'stand-in', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL: '1' });
async function run(c, cmd, args, cwd = c.project) {
  const p = spawn(cmd, args, { cwd, env: envFor(c), stdio: ['ignore', 'pipe', 'pipe'], timeout: 180000 });
  let o = ''; p.stdout.on('data', (d) => (o += d)); p.stderr.on('data', (d) => (o += d));
  await new Promise((ok) => p.on('close', ok));
  return o.trim();
}

const answered = () => (asked.length ? (asked.some((a) => a.lead) ? 'the lead' : 'an ordinary session') : 'nothing');
async function printMode(c, title, cwd) {
  asked = [];
  const o = await run(c, 'claude', ['-p', 'hello'], cwd);
  say(`  ${title}: answered by ${answered()}`);
  o.split('\n').filter((l) => !/^ANSWERED/.test(l) && l).forEach((l) => say(`    it printed: ${l}`));
}
async function command(c, ...args) {
  say(`  $ claude ${args.join(' ').replace(ADDRESS, '{address}')}`);
  (await run(c, 'claude', args)).split('\n').filter((l) => /✔|✘/.test(l)).forEach((l) => say('    ' + l.replace(/^.*?(?=[✔✘])/, '').replace(ADDRESS, '{address}')));
}

const toErrors = [['send', '/plugin'], ['send', '\r'], ['for', 3], ['send', '\t'], ['send', '\t'], ['send', '\t'], ['for', 2], ['show', 'errors']];
// One interactive session: trusts the folder if asked, sends "hello", and reports what the person sees and who answered.
// The 8 seconds before typing give a marketplace that the settings name time to be fetched in the background.
async function interactive(c, title, { showDialog = false, errors = false } = {}) {
  asked = [];
  const trusted = JSON.parse(fs.readFileSync(path.join(c.config, '.claude.json'))).projects?.[c.project]?.hasTrustDialogAccepted;
  const steps = [['wait', 'trust this folder|for agents|for shortcuts', 30], ...(trusted ? [] : [['show', 'dialog'], ['send', '\u001b[B'], ['send', '\r']]),
    ['wait', 'for agents|for shortcuts', 30], ['for', 8], ['show', 'start'], ['send', 'hello'], ['send', '\r'], ['wait', 'ANSWERED-BY', 30], ['show', 'reply'], ...(errors ? toErrors : [])];
  const o = await run(c, 'python3', ['-I', path.join(here, 'screen.py'), JSON.stringify(steps), 'claude']);
  const part = (label) => (o.split(`-- screen: ${label}\n`)[1] || '').split('\n-- screen: ')[0];
  if (showDialog) { say(`  ${title}: the only question asked`); part('dialog').split('\n').filter((l) => l.trim() && !/^─+$/.test(l)).forEach((l) => say('    | ' + l.trim())); }
  const reply = part('reply');
  say(`  ${title}: answered by ${answered()}; header says "@${LEAD}": ${part('start').includes('@' + LEAD) ? 'yes' : 'no'}; input box labelled "${LEAD}": ${new RegExp(`─ ${LEAD} ─`).test(reply) ? 'yes' : 'no'}; start screen mentions a plugin problem: ${/isn't installed|not installed|plugin error|failed to load/i.test(part('start')) ? 'yes' : 'no'}; CLAUDE.md reached it: ${asked.some((a) => a.note) ? 'yes' : 'no'}`);
  if (errors) { const t = part('errors'), at = t.indexOf('Discover'); say('    /plugin, Errors tab:'); t.slice(t.indexOf('\n', at)).split('\n').filter((l) => l.trim() && !/to navigate|Esc to|^─+/.test(l.trim())).forEach((l) => say('      | ' + l.trim())); }
}
const changed = (c) => say(`  the shared settings file changed: ${git(c.project, 'status', '--porcelain', '.claude/settings.json').trim() ? 'yes' : 'no'}`);
const userSettings = (c) => say(`  the person's own settings now: ${fs.existsSync(path.join(c.config, 'settings.json')) ? JSON.stringify(JSON.parse(fs.readFileSync(path.join(c.config, 'settings.json')))).replace(ADDRESS, '{address}') : 'none'}`);

say(`Claude Code ${execFileSync('claude', ['--version'], { encoding: 'utf8' }).trim().split(' ')[0]}. {address} is the public repository.`);

say('\nA. Settings enable the plugin and name the lead. No marketplace.');
const a = computer('a', false);
await interactive(a, 'session 1', { showDialog: true });
await interactive(a, 'session 2', { errors: true });
await printMode(a, 'claude -p');

say('\nB. The same, and the settings name the marketplace.');
const b = computer('b', true);
await interactive(b, 'session 1');
const has = (f, name) => fs.existsSync(path.join(b.config, 'plugins', f)) && fs.readFileSync(path.join(b.config, 'plugins', f), 'utf8').includes(name);
say(`  after that session, unasked, their computer has the marketplace: ${has('known_marketplaces.json', 'leading-projects') ? 'yes' : 'no'}; the plugin recorded as installed: ${has('installed_plugins.json', ID) ? 'yes' : 'no'}`);
await interactive(b, 'session 2', { errors: true });
await printMode(b, 'claude -p');
await command(b, 'plugin', 'install', ID, '--scope', 'project');
changed(b);
await interactive(b, 'next session');

say('\nC. Marketplace named, the folder never opened: the command is run first.');
const c = computer('c', true);
await command(c, 'plugin', 'install', ID, '--scope', 'project');
await command(c, 'plugin', 'install', 'leading-projects', '--marketplace', ADDRESS, '--scope', 'project');
changed(c); userSettings(c);
await interactive(c, 'first session ever');

say('\nD. No marketplace named, one command.');
const d = computer('d', false);
await command(d, 'plugin', 'install', 'leading-projects', '--marketplace', ADDRESS, '--scope', 'project');
changed(d); userSettings(d);
await interactive(d, 'first session ever');
git(d.project, 'worktree', 'add', '-q', '../worktree');
await printMode(d, 'claude -p in a git worktree of that clone', path.join(work, 'd/worktree'));
git(work, 'clone', '-q', d.project, path.join(work, 'd/second'));
await printMode(d, 'claude -p in a second clone on the same computer', path.join(work, 'd/second'));

say('\nE. The person already has a marketplace of the same name, from a local folder; the project names the public address.');
const e = computer('e', true);
const local = path.join(work, 'e/local-copy');
fs.cpSync(pub, local, { recursive: true });
await command(e, 'plugin', 'marketplace', 'add', local);
await command(e, 'plugin', 'install', ID);
await interactive(e, 'session 1');
await interactive(e, 'session 2', { errors: true });
say(`  their marketplace afterwards: ${(await run(e, 'claude', ['plugin', 'marketplace', 'list', '--json'])).includes(local) ? 'still the local folder' : 'replaced'}`);

say('\nF. No marketplace, no install: a copy of the plugin is committed at .claude/skills/leading-projects/.');
const f = computer('f', false);
fs.cpSync(path.join(pub, 'plugin'), path.join(f.project, '.claude/skills/leading-projects'), { recursive: true });
git(f.project, 'add', '-A'); git(f.project, 'commit', '-qm', 'copy');
await interactive(f, 'session 1');
await interactive(f, 'session 2');

say('\nG. What Claude Code records about where a marketplace came from.');
for (const [title, x] of [['added from the address', d], ['added from a local folder', e]]) say(`  ${title}: ${(await run(x, 'claude', ['plugin', 'marketplace', 'list', '--json'])).replace(/\s+/g, ' ').replace(ADDRESS, '{address}')}`);

say('\nH. Marketplace named: the ordinary session runs the command itself, with its Bash tool.');
const h = computer('h', true);
await interactive(h, 'session 1');
asked = []; toRun = `claude plugin install leading-projects --marketplace ${ADDRESS} --scope project`;
await run(h, 'claude', ['-p', 'yes, install it', '--permission-mode', 'default', '--allowedTools', 'Bash(claude plugin install:*)']);
toRun = null;
say(`  the session that ran it: ${answered()}`);
printed.split('\n').filter((l) => /✔|✘|rror|denied|permission/.test(l)).forEach((l) => say('    it was told: ' + l.replace(/^.*?(?=[✔✘])/, '').replace(ADDRESS, '{address}')));
changed(h);
await interactive(h, 'next session');

server.close(); server.closeAllConnections(); fs.rmSync(work, { recursive: true, force: true });
