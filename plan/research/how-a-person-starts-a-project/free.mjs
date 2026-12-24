// What happens between installing the plugin and the first session that is the lead, on made-up computers.
// Run: node free.mjs [stranger] [installed] [moved] [extension]     (with no name, all of them)
// Needs the claude CLI, git, python3 and Node 18 or later, on macOS or Linux. Costs nothing and leaves your own Claude
// settings alone: each computer has a temporary home and settings folder, and a stand-in answers for the model.
// LP_CLAUDE names another claude binary, such as the one inside the VS Code extension.
// The `installed`, `moved` and `extension` cases write the plugin's public address into settings, so those sessions may try to
// reach it on GitHub. Nothing is sent there but a read, with no sign-in.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { spawn, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { serve } from '../../components/plugin/checks/steps/serve.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '../../..');
const screenPy = path.join(here, '../how-a-clone-gets-the-plugin/screen.py');
const CLAUDE = process.env.LP_CLAUDE || 'claude';
const PUBLIC = 'https://github.com/WeMakeGood/leading-projects';
const LEAD = 'leading-projects:lead', ID = 'leading-projects@leading-projects';
const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-start-')));
const put = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const json = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const git = (cwd, ...a) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' });
const say = (s = '') => console.log(String(s).split(work).join('{work}'));

// ---- the stand-in. A message holding SETUP-NOW is answered with a Bash call that runs `toRun`, once.
let asked = [], toRun = null;
const textOf = (c) => (typeof c === 'string' ? c : (c ?? []).map((x) => x.text ?? (x.type === 'tool_result' ? textOf(x.content) : '')).join('\n'));
const model = http.createServer((q, r) => {
  let b = ''; q.on('data', (d) => (b += d)).on('end', () => {
    if (!q.url.includes('/messages') || q.url.includes('count')) { r.writeHead(404); return r.end('{}'); }
    const j = JSON.parse(b), lead = textOf(j.system).includes('You are the lead');
    const main = (j.tools || []).length > 0;
    const last = j.messages.at(-1), results = [last.content].flat().filter((x) => x?.type === 'tool_result');
    if (main) asked.push({ lead, model: j.model, effort: j.output_config?.effort, sent: j.messages.map((m) => textOf(m.content)).join('\n'), result: results.map((x) => textOf(x.content)).join('\n') });
    // Claude Code may add messages of its own after the person's, so the whole conversation is looked through.
    const ran = j.messages.some((m) => [m.content].flat().some((x) => x?.type === 'tool_result'));
    const call = main && toRun && !ran && j.messages.some((m) => textOf(m.content).includes('SETUP-NOW')) && j.tools.some((t) => t.name === 'Bash');
    r.writeHead(200, { 'content-type': 'text/event-stream' });
    const e = (type, d) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
    e('message_start', { message: { id: 'm' + Math.random(), type: 'message', role: 'assistant', model: j.model, content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } });
    e('content_block_start', { index: 0, content_block: call ? { type: 'tool_use', id: 'toolu_1', name: 'Bash', input: {} } : { type: 'text', text: '' } });
    e('content_block_delta', { index: 0, delta: call ? { type: 'input_json_delta', partial_json: JSON.stringify({ command: toRun }) } : { type: 'text_delta', text: lead ? 'ANSWERED-BY-THE-LEAD' : 'ANSWERED-BY-AN-ORDINARY-SESSION' } });
    e('content_block_stop', { index: 0 });
    e('message_delta', { delta: { stop_reason: call ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } }); e('message_stop', {}); r.end();
  });
});
await new Promise((ok) => model.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${model.address().port}`;

// ---- computers
function computer(name) {
  const c = { home: path.join(work, name, 'home'), config: path.join(work, name, 'config'), dir: path.join(work, name) };
  fs.mkdirSync(c.home, { recursive: true });
  put(path.join(c.config, '.claude.json'), '{"hasCompletedOnboarding":true,"theme":"dark"}');
  return c;
}
const emptyFolder = (c, name) => { const p = path.join(c.dir, name); fs.mkdirSync(p); return p; };
const envFor = (c) => ({ PATH: process.env.PATH, TERM: 'xterm-256color', LANG: 'en_US.UTF-8', HOME: c.home, CLAUDE_CONFIG_DIR: c.config,
  ANTHROPIC_BASE_URL: base, ANTHROPIC_AUTH_TOKEN: 'stand-in', DISABLE_AUTOUPDATER: '1', DISABLE_TELEMETRY: '1',
  CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL: '1', GIT_TERMINAL_PROMPT: '0' });
async function run(c, cwd, cmd, args, input) {
  const p = spawn(cmd, args, { cwd, env: envFor(c), stdio: ['pipe', 'pipe', 'pipe'], timeout: 180000 });
  let o = ''; p.stdout.on('data', (d) => (o += d)); p.stderr.on('data', (d) => (o += d));
  p.stdin.end(input || '');
  await new Promise((ok) => p.on('close', ok));
  return o.trim();
}
async function command(c, cwd, ...args) {
  const out = await run(c, cwd, CLAUDE, args);
  say(`  $ claude ${args.join(' ').split(work).join('{work}')}`);
  out.split('\n').filter((l) => /✔|✘|rror|warning/i.test(l)).forEach((l) => say('    ' + l.trim()));
  return out;
}
const answered = () => (!asked.length ? 'nothing' : asked.at(-1).lead ? 'the lead' : 'an ordinary session');
const who = () => (asked.length ? `${answered()} (model ${asked.at(-1).model}, effort ${asked.at(-1).effort ?? 'none sent'})` : 'nothing');

async function printMode(c, cwd, title, args = []) {
  asked = [];
  const o = await run(c, cwd, CLAUDE, ['-p', 'hello', ...args]);
  say(`  ${title}: answered by ${who()}`);
  o.split('\n').filter((l) => !/^ANSWERED/.test(l) && l.trim()).slice(0, 6).forEach((l) => say(`    it printed: ${l}`));
}

// The skills and agents a session in this folder is offered.
async function offered(c, cwd, title) {
  const o = await run(c, cwd, CLAUDE, ['-p', 'hello', '--output-format', 'stream-json', '--verbose']);
  const init = o.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }).find((e) => e.subtype === 'init') || {};
  say(`  ${title}: plugin skill offered: ${(init.slash_commands || []).includes('leading-projects:leading-projects') ? 'yes' : 'no'}; plugin lead offered: ${(init.agents || []).includes(LEAD) ? 'yes' : 'no'}; plugin errors: ${JSON.stringify(init.plugin_errors ?? [])}`);
}

// The input box's label ends its top line.
const LABEL = new RegExp(`─ ${LEAD}(?![\\w-])`);

// One interactive session in a terminal. `typed` is a list of lines sent one after another.
async function interactive(c, cwd, title, typed, { errorsTab = false, showScreens = [] } = {}) {
  const steps = [['wait', 'trust this folder|for agents|for shortcuts', 30], ['show', 'first']];
  const trusted = json(path.join(c.config, '.claude.json'))?.projects?.[cwd]?.hasTrustDialogAccepted;
  if (!trusted) steps.push(['send', '\u001b[B'], ['send', '\r']);
  steps.push(['wait', 'for agents|for shortcuts', 30], ['for', 6], ['show', 'start']);
  typed.forEach((line, i) => steps.push(['send', line], ['for', 1], ['send', '\r'], ['for', line === '/clear' ? 3 : 8], ['show', `after${i}`]));
  if (errorsTab) steps.push(['send', '/plugin'], ['send', '\r'], ['for', 3], ['send', '\t'], ['send', '\t'], ['send', '\t'], ['for', 2], ['show', 'errors']);
  const log = [];
  asked = [];
  const before = asked;
  // Who answered each typed line is read from the screen, as the person would.
  const o = await run(c, cwd, 'python3', ['-I', screenPy, JSON.stringify(steps), CLAUDE, '--permission-mode', 'default', '--allowedTools', 'Bash']);
  const part = (label) => (o.split(`-- screen: ${label}\n`)[1] || '').split('\n-- screen: ')[0];
  const lines = (t) => t.split('\n').map((l) => l.trim()).filter((l) => l && !/^[─╌]+$/.test(l));
  say(`  ${title}`);
  if (!trusted) { say('    the trust question:'); lines(part('first')).forEach((l) => say('      | ' + l)); }
  const start = part('start');
  say(`    start screen: header names "@${LEAD}": ${start.includes('@' + LEAD) ? 'yes' : 'no'}; input box labelled "${LEAD}": ${LABEL.test(start) ? 'yes' : 'no'}; mentions a plugin or marketplace: ${lines(start).filter((l) => /isn't installed|not installed|marketplace|plugin error|failed/i.test(l)).join(' / ') || 'no'}`);
  typed.forEach((line, i) => {
    const t = part(`after${i}`);
    const by = [...t.matchAll(/ANSWERED-BY-(THE-LEAD|AN-ORDINARY-SESSION)/g)].at(-1)?.[1];
    say(`    typed "${line}": ${line === '/clear' ? 'screen cleared' : by ? `answered by ${by === 'THE-LEAD' ? 'the lead' : 'an ordinary session'}` : 'no stand-in answer on screen'}; input box labelled "${LEAD}": ${LABEL.test(t) ? 'yes' : 'no'}`);
    if (showScreens.includes(i)) lines(t).slice(-25).forEach((l) => say('      | ' + l));
  });
  if (errorsTab) { const t = part('errors'), at = t.indexOf('Discover'); say('    /plugin, Errors tab:'); lines(t.slice(t.indexOf('\n', at))).filter((l) => !/to navigate|Esc to/.test(l)).forEach((l) => say('      | ' + l)); }
}
const settingsOf = (p) => json(path.join(p, '.claude/settings.json'));

// ---- the plugin as it will be published: marketplace file at the top, listing ./plugin, and the address in plugin.json
function finalLayout(tree, address) {
  fs.rmSync(path.join(tree, 'plugin/.claude-plugin/marketplace.json'), { force: true });
  put(path.join(tree, '.claude-plugin/marketplace.json'), JSON.stringify({ name: 'leading-projects', owner: { name: 'made-up' }, plugins: [{ name: 'leading-projects', source: './plugin' }] }, null, 2));
  const m = path.join(tree, 'plugin/.claude-plugin/plugin.json');
  fs.writeFileSync(m, JSON.stringify({ ...json(m), repository: address }, null, 2));
}
const installPath = async (c) => JSON.parse(await run(c, c.dir, CLAUDE, ['plugin', 'list', '--json'])).find((p) => p.id === ID)?.installPath;
const setupScript = (root) => path.join(root, 'skills/leading-projects/scripts/setup.mjs');

// A computer as it is before the move, with the plugin installed from a clone's plugin folder; then the move.
async function asToday(name) {
  const c = computer(name);
  const clone = path.join(c.dir, 'repository');
  git(work, 'clone', '-q', '--no-hardlinks', repo, clone);
  fs.cpSync(path.join(repo, 'plugin'), path.join(clone, 'plugin'), { recursive: true });
  // The layout before the move is made here, so that the case runs whichever layout the repository now has.
  fs.rmSync(path.join(clone, '.claude-plugin'), { recursive: true, force: true });
  put(path.join(clone, 'plugin/.claude-plugin/marketplace.json'), JSON.stringify({ name: 'leading-projects', owner: { name: 'made-up' }, plugins: [{ name: 'leading-projects', source: './' }] }));
  await command(c, c.dir, 'plugin', 'marketplace', 'add', path.join(clone, 'plugin'));
  await command(c, c.dir, 'plugin', 'install', ID);
  finalLayout(clone, PUBLIC);
  const s = path.join(clone, '.claude/settings.json');
  const own = json(s); own.extraKnownMarketplaces['leading-projects'].source.path = './'; put(s, JSON.stringify(own, null, 2) + '\n');
  return { c, clone };
}

const CASES = {
  // Someone who has only the README: the install command, an empty folder that isn't a git repository.
  async stranger() {
    say('\nSTRANGER. Installs from the public address, then opens an empty folder that is not a git repository.');
    const server = await serve(path.join(work, 'served'));
    const address = `${server.origin}/public.git`;
    const tree = path.join(work, 'served/tree');
    fs.cpSync(path.join(repo, 'plugin'), path.join(tree, 'plugin'), { recursive: true });
    finalLayout(tree, address);
    git(tree, 'init', '-q', '-b', 'main'); git(tree, 'add', '-A'); git(tree, 'commit', '-qm', 'release');
    git(path.join(work, 'served'), 'clone', '-q', '--bare', tree, path.join(work, 'served/public.git'));

    const c = computer('stranger');
    await command(c, c.dir, 'plugin', 'install', 'leading-projects', '--marketplace', address);
    const at = await installPath(c);
    const project = emptyFolder(c, 'project');
    await offered(c, project, 'before setup, in the empty folder');
    toRun = `node "${setupScript(at)}" .`;
    await interactive(c, project, 'first session: setup runs in it (SETUP-NOW), then /clear, then another message', ['SETUP-NOW please', '/clear', 'hello'], {});
    toRun = null;
    const s = settingsOf(project);
    say(`  settings written: agent ${s?.agent}, effortLevel ${s?.effortLevel}, marketplace ${s?.extraKnownMarketplaces?.['leading-projects']?.source?.url === address ? 'the address' : JSON.stringify(s?.extraKnownMarketplaces)}; a git repository: ${fs.existsSync(path.join(project, '.git')) ? 'yes' : 'no'}`);
    await interactive(c, project, 'after quitting and starting Claude Code again', ['hello']);
    await printMode(c, project, 'claude -p there');

    say('\n  The same computer, a second empty folder, the skill typed by name:');
    const second = emptyFolder(c, 'second');
    for (const typed of ['/leading-projects:leading-projects', '/leading-projects']) {
      await interactive(c, second, `typed ${typed}`, [typed]);
      say(`      the skill's text reached the model: ${asked.some((a) => a.sent.includes('First you make the list')) ? 'yes' : 'no'}`);
    }

    say('\n  Ticking a box in a folder that is not a git repository:');
    const third = emptyFolder(c, 'third');
    execFileSync(process.execPath, [setupScript(at), third]);
    put(path.join(third, 'plan/TASKS.md'), '# Tasks\n\n- [ ] [A made-up statement](README.md#a-made-up-statement)\n');
    put(path.join(third, 'plan/README.md'), '## A made-up statement\n- Where: `plan`\n- In: nothing\n- Out: nothing\n- Check: `node -e "process.exit(0)"`\n');
    const tasks = path.join(at, 'skills/leading-projects/scripts/tasks.mjs');
    say((await run(c, third, process.execPath, [tasks, 'check', 'A made-up statement'])).split('\n').map((l) => '    ' + l).join('\n'));
    server.server.closeAllConnections(); server.server.close();
  },

  // A computer with the marketplace added from the plugin folder of a clone of this repository, and the plugin
  // installed for the user. Then the marketplace file moves to the top of the repository.
  async installed() {
    say('\nINSTALLED. The plugin already installed from a folder of this repository, then the marketplace file moves to the top.');
    const { c, clone } = await asToday('installed');
    say('  the marketplace file has moved; nothing else done:');
    const first = emptyFolder(c, 'before');
    await offered(c, first, 'a session in a new empty folder');
    await command(c, first, 'plugin', 'list');

    say('  one command, run once, from the home folder:');
    await command(c, c.home, 'plugin', 'marketplace', 'add', clone);
    await command(c, c.home, 'plugin', 'list');
    const known = () => JSON.stringify(json(path.join(c.config, 'plugins/known_marketplaces.json'))?.['leading-projects']?.source);
    const declared = () => JSON.stringify(json(path.join(c.config, 'settings.json'))?.extraKnownMarketplaces?.['leading-projects']?.source);
    say(`  marketplace known: ${known()}; in the person's settings: ${declared()}`.split(work).join('{work}'));
    await offered(c, emptyFolder(c, 'between'), 'a session in a new empty folder');

    say('\n  A folder prepared by an agent: made, git init, setup run from the clone, committed. Never opened or trusted.');
    const project = emptyFolder(c, 'trial');
    git(project, 'init', '-q');
    const out = execFileSync(process.execPath, [setupScript(path.join(clone, 'plugin')), project], { encoding: 'utf8' });
    out.split('\n').filter((l) => /added|warning|skipped/.test(l)).forEach((l) => say('    ' + l));
    git(project, 'add', '-A'); git(project, 'commit', '-qm', 'set up');
    const t0 = known();
    await interactive(c, project, `first time it is opened; the settings name ${PUBLIC}, which may not exist yet`, ['hello']);
    await interactive(c, project, 'second session', ['hello'], { errorsTab: true });
    await printMode(c, project, 'claude -p there');
    say(`  marketplace known afterwards: ${known() === t0 ? 'unchanged' : known()}; in the person's settings: ${declared()}`.split(work).join('{work}'));
    say(`  git status in the prepared folder: ${git(project, 'status', '--porcelain').trim() || 'clean'}`);
    try { execFileSync('git', ['ls-remote', PUBLIC], { env: envFor(c), stdio: 'pipe', timeout: 30000 }); say('  the public address answers git: yes'); }
    catch (e) { say(`  the public address answers git: no (${String(e.stderr).trim().split('\n').at(-1).replace(PUBLIC, '{public address}')})`); }
  },

  // What that computer holds after the move, and what it takes to put it right.
  async moved() {
    say('\nMOVED. The same computer just after the move: does it put itself right?');
    const state = async (c) => (await run(c, c.home, CLAUDE, ['plugin', 'list'])).split('\n').filter((l) => /Status|Error/.test(l)).map((l) => l.trim()).join('; ');
    const a = await asToday('moved-a');
    const folder = emptyFolder(a.c, 'new');
    await interactive(a.c, folder, 'two terminal sessions in a new empty folder: the first', ['hello']);
    await interactive(a.c, folder, 'the second', ['hello']);
    say(`  plugin now: ${await state(a.c)}`);
    const b = await asToday('moved-b');
    await interactive(b.c, b.clone, 'two terminal sessions in the repository itself, whose settings name its new path: the first', ['hello']);
    await interactive(b.c, b.clone, 'the second', ['hello']);
    say(`  plugin now, from the home folder: ${await state(b.c)}`);
    await offered(b.c, emptyFolder(b.c, 'new'), 'a session in a new empty folder');
  },

  // The flags the VS Code extension starts Claude Code with, for a folder it has trust for and one it has not.
  async extension() {
    say('\nEXTENSION. A set-up folder, run as the extension runs a chat.');
    const c = computer('extension');
    const clone = path.join(c.dir, 'repository');
    fs.cpSync(path.join(repo, 'plugin'), path.join(clone, 'plugin'), { recursive: true });
    finalLayout(clone, PUBLIC);
    await command(c, c.dir, 'plugin', 'marketplace', 'add', clone);
    await command(c, c.dir, 'plugin', 'install', ID);
    const project = emptyFolder(c, 'trial');
    execFileSync(process.execPath, [setupScript(path.join(clone, 'plugin')), project]);
    say(`  trust record before: ${await run(c, project, CLAUDE, ['workspace-trust', '--json'])}`);
    const message = JSON.stringify({ type: 'user', message: { role: 'user', content: 'hello' } }) + '\n';
    const flags = ['--output-format', 'stream-json', '--verbose', '--input-format', 'stream-json'];
    // The panel passes no model: a model picked there is saved in the person's own settings.
    const mine = path.join(c.config, 'settings.json');
    for (const [title, sources, picked] of [['trusted folder (user,project,local)', 'user,project,local'], ['folder not trusted (user settings only)', 'user'], ['trusted, the person having picked Sonnet as their model', 'user,project,local', 'sonnet']]) {
      if (picked) put(mine, JSON.stringify({ ...json(mine), model: picked }, null, 2));
      asked = [];
      await run(c, project, CLAUDE, [...flags, `--setting-sources=${sources}`], message);
      say(`  ${title}: answered by ${who()}`);
    }
  },
};

const wanted = process.argv.slice(2);
say(`Claude Code ${execFileSync(CLAUDE, ['--version'], { encoding: 'utf8' }).trim().split(' ')[0]}.`);
for (const name of wanted.length ? wanted : Object.keys(CASES)) await CASES[name]();
model.closeAllConnections(); model.close();
fs.rmSync(work, { recursive: true, force: true });
