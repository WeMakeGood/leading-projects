// A made-up computer, a made-up public repository served by this computer, a stand-in for the model, and a real Claude
// Code session on them: in a terminal, or driven over stream-json as the VS Code extension drives its own copy.
// Nothing reaches the network or this computer's own Claude Code settings and plugins.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { serve } from '../../components/plugin/checks/steps/serve.mjs';
import { temporary, put } from '../../components/plugin/checks/steps/sessions.mjs';
import { terminal } from '../keeping-decisions-through-a-compaction/vt.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..');
const RELAY = path.join(here, '..', 'keeping-decisions-through-a-compaction', 'relay.py');
export const PUBLIC = 'https://github.com/WeMakeGood/leading-projects';
export const ID = 'leading-projects@leading-projects';
export const NAME = 'leading-projects';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const json = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
export { put };

// A computer of its own, with its own public repository holding this repository's marketplace file and plugin as
// release 1.0.0. Each release adds a hook that says which copy is in use, at every message.
export async function computer() {
  const c = temporary();
  c.config = path.join(c.home, '.claude');
  fs.mkdirSync(c.config);
  const work = path.join(c.base, 'public'), tree = path.join(work, 'tree');
  fs.mkdirSync(tree, { recursive: true });
  const gitEnv = { PATH: process.env.PATH, HOME: work, GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'made-up', GIT_AUTHOR_EMAIL: 'made-up@example.invalid', GIT_COMMITTER_NAME: 'made-up', GIT_COMMITTER_EMAIL: 'made-up@example.invalid' };
  const git = (cwd, ...args) => {
    const r = spawnSync('git', args, { cwd, env: gitEnv, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  git(work, 'init', '-q', '--bare', '-b', 'main', 'public.git');
  git(tree, 'init', '-q', '-b', 'main');
  fs.cpSync(path.join(repo, 'plugin'), path.join(tree, 'plugin'), { recursive: true });
  fs.cpSync(path.join(repo, '.claude-plugin'), path.join(tree, '.claude-plugin'), { recursive: true });
  c.release = (version) => {
    const manifest = path.join(tree, 'plugin', '.claude-plugin', 'plugin.json');
    put(manifest, JSON.stringify({ ...json(manifest), version }, null, 2));
    const file = path.join(tree, 'plugin', 'hooks', 'hooks.json');
    const hooks = json(file);
    const others = (hooks.hooks.UserPromptSubmit ?? []).filter((h) => !JSON.stringify(h).includes('LP-COPY'));
    hooks.hooks.UserPromptSubmit = [...others, { hooks: [{ type: 'command', command: `echo LP-COPY-${version}` }] }];
    put(file, JSON.stringify(hooks, null, 2));
    git(tree, 'add', '-A');
    git(tree, 'commit', '-q', '-m', `release ${version}`);
    git(tree, 'push', '-q', path.join(work, 'public.git'), 'main');
  };
  c.release('1.0.0');
  const { server, origin } = await serve(work);
  // git here sends the public address, however it is written, to that repository.
  const forms = [PUBLIC, `${PUBLIC}.git`, 'git@github.com:WeMakeGood/leading-projects.git', 'git@github.com:WeMakeGood/leading-projects'];
  put(path.join(c.home, '.gitconfig'), `[url "${origin}/public.git"]\n${forms.map((f) => `\tinsteadOf = ${f}\n`).join('')}`);

  // The stand-in for the model: it keeps what it was sent and answers "done".
  c.seen = [];
  const model = http.createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += part;
    if (!req.url.startsWith('/v1/messages') || req.url.includes('count_tokens')) { res.writeHead(404); return res.end('{}'); }
    const sent = JSON.parse(body);
    if (sent.tools?.length) c.seen.push({ at: Date.now(), sent });
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    const usage = { input_tokens: 1000, output_tokens: 1 };
    send('message_start', { message: { id: `msg_${Math.random().toString(36).slice(2)}`, type: 'message', role: 'assistant', model: sent.model, content: [], stop_reason: null, stop_sequence: null, usage } });
    send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
    send('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'done' } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage });
    send('message_stop', {});
    res.end();
  });
  await new Promise((ok) => model.listen(0, '127.0.0.1', ok));
  // The copy named by the last hook output the model was sent.
  c.inUse = () => {
    const all = JSON.stringify(c.seen.at(-1)?.sent.messages ?? []).match(/LP-COPY-[\d.]+/g);
    return all ? all.at(-1).slice('LP-COPY-'.length) : null;
  };

  // DISABLE_AUTOUPDATER keeps Claude Code from updating itself here; FORCE_AUTOUPDATE_PLUGINS keeps plugin updates on
  // beside it, as they are by default. Web requests to anywhere but this computer go nowhere.
  const NOWHERE = 'http://127.0.0.1:9';
  c.env = {
    HOME: c.home, PATH: process.env.PATH, CLAUDE_CONFIG_DIR: c.config, CLAUDE_SECURESTORAGE_CONFIG_DIR: c.config,
    TERM: 'xterm-256color', LANG: 'en_US.UTF-8', GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_NOSYSTEM: '1',
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${model.address().port}`, ANTHROPIC_API_KEY: 'made-up', CLAUDE_CODE_MAX_RETRIES: '0',
    DISABLE_TELEMETRY: '1', DISABLE_ERROR_REPORTING: '1', DISABLE_AUTOUPDATER: '1', FORCE_AUTOUPDATE_PLUGINS: '1',
    CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL: '1', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
    HTTP_PROXY: NOWHERE, HTTPS_PROXY: NOWHERE, ALL_PROXY: NOWHERE, NO_PROXY: '127.0.0.1,localhost',
  };
  // Folders already trusted, as after the person has opened Claude Code there.
  c.trust = (...folders) => put(path.join(c.config, '.claude.json'), JSON.stringify({
    hasCompletedOnboarding: true, theme: 'dark', customApiKeyResponses: { approved: ['made-up'], rejected: [] },
    projects: Object.fromEntries(folders.map((f) => [f, { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true }])),
  }));
  c.trust(c.project);
  // Not spawnSync, which would stop this process from serving the repository meanwhile.
  c.claude = async (bin, args, cwd = c.project) => {
    const child = spawn(bin, args, { cwd, env: c.env, stdio: ['ignore', 'pipe', 'pipe'], timeout: 90000 });
    let printed = '';
    child.stdout.on('data', (d) => (printed += d));
    child.stderr.on('data', (d) => (printed += d));
    const status = await new Promise((ok, fail) => { child.on('error', fail); child.on('close', ok); });
    if (status !== 0) throw new Error(`claude ${args.join(' ')}: ${printed}`);
    return printed;
  };
  // Version installed, by scope (and project), as Claude Code records it.
  c.installed = () => (json(path.join(c.config, 'plugins', 'installed_plugins.json'))?.plugins?.[ID] ?? [])
    .map((e) => `${e.scope}${e.projectPath ? `:${path.basename(e.projectPath)}` : ''}=${e.version}`).sort().join(' ');
  c.settings = () => json(path.join(c.config, 'settings.json'));
  c.known = () => json(path.join(c.config, 'plugins', 'known_marketplaces.json'))?.[NAME];
  c.close = () => {
    for (const s of [server, model]) { s.closeAllConnections(); s.close(); }
    fs.rmSync(c.base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  return c;
}

// A session. In a terminal it runs on a pseudo-terminal; with `extension`, as the VS Code extension runs it.
export function session(c, { bin = 'claude', cwd = c.project, extension = false } = {}) {
  const which = bin.includes('/') ? bin : process.env.PATH.split(':').map((d) => path.join(d, bin)).find((f) => fs.existsSync(f));
  const env = { ...c.env, ...(extension ? { CLAUDE_CODE_ENTRYPOINT: 'claude-vscode' } : {}) };
  const vars = Object.entries(env).map(([k, v]) => `${k}=${v}`);
  const debug = path.join(c.base, `debug-${Math.random().toString(36).slice(2)}.log`);
  const args = ['--model', 'claude-sonnet-5-6', '--strict-mcp-config', '--debug-file', debug];
  const child = extension
    ? spawn('/usr/bin/env', ['-i', ...vars, which, '--output-format', 'stream-json', '--verbose', '--input-format', 'stream-json', ...args], { cwd, stdio: ['pipe', 'pipe', 'pipe'], detached: true })
    : spawn('python3', ['-I', RELAY, '140', '50', '/usr/bin/env', '-i', ...vars, which, ...args], { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
  const vt = terminal(140, 50);
  let out = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => { out += d; if (!extension) vt.write(d); });
  child.stderr.on('data', () => {});
  const t = {
    screen: () => (extension ? out.slice(-3000) : vt.screen()),
    output: () => out,
    debug: () => { try { return fs.readFileSync(debug, 'utf8'); } catch { return ''; } },
    async until(test, ms = 30000) {
      for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) if (test()) return true;
      return false;
    },
    async key(k, ms = 700) { child.stdin.write(k); await sleep(ms); },
    control(request) { child.stdin.write(`${JSON.stringify({ type: 'control_request', request_id: `r${Math.random().toString(36).slice(2)}`, request })}\n`); },
    async ready() {
      if (extension) { t.control({ subtype: 'initialize' }); return t.until(() => out.includes('control_response'), 40000); }
      const ok = await t.until(() => /[❯>]\s/.test(vt.screen()), 40000);
      await sleep(1500);
      return ok;
    },
    // Sends a message and waits for the model to be asked.
    async say(text) {
      const before = c.seen.length;
      if (extension) child.stdin.write(`${JSON.stringify({ type: 'user', message: { role: 'user', content: text } })}\n`);
      else { await t.key(text, 400); await t.key('\r', 400); }
      const ok = await t.until(() => c.seen.length > before, 30000);
      await sleep(1500);
      return ok;
    },
    // Typed, in both: the extension's prompt box hands what is typed to its claude as a message.
    async reload() {
      if (extension) child.stdin.write(`${JSON.stringify({ type: 'user', message: { role: 'user', content: '/reload-plugins' } })}\n`);
      else { await t.key('/reload-plugins', 500); await t.key('\r', 500); }
      await sleep(6000);
    },
    async close() {
      child.stdin.end();
      for (let i = 0; i < 50 && child.exitCode === null; i++) await sleep(100);
      // Only the program started above, and what it started.
      if (child.exitCode === null) { try { process.kill(extension ? -child.pid : child.pid, 'SIGKILL'); } catch { /* gone */ } }
      await sleep(1000);
    },
  };
  return t;
}
