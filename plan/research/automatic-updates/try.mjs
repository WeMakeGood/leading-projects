// Does a raised version reach a computer with nobody running a command, and what turns that on?
//   node plan/research/automatic-updates/try.mjs [case ...]      about 12 minutes, the cases side by side
// Claude Code waits a random delay of up to ten minutes before it updates, so each case waits up to eleven.
// EXTENSION_CLAUDE is the VS Code extension's own claude; without it the cases that need it are skipped.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { computer, session, json, put, sleep, PUBLIC, ID, NAME } from './computer.mjs';

const extensions = path.join(os.homedir(), '.vscode', 'extensions');
const found = fs.existsSync(extensions) ? fs.readdirSync(extensions).filter((d) => d.startsWith('anthropic.claude-code-')).sort().at(-1) : null;
const EXT = process.env.EXTENSION_CLAUDE || (found && path.join(extensions, found, 'resources', 'native-binary', 'claude'));
const CLI = 'claude';
const here = path.resolve(import.meta.dirname, '..', '..', '..');
const WAIT = 11 * 60000;
const INSTALL = ['plugin', 'install', 'leading-projects', '--marketplace', PUBLIC];

const settingsAt = (project) => path.join(project, '.claude', 'settings.json');
const entry = (file) => json(file)?.extraKnownMarketplaces?.[NAME];
function turnOn(file) {
  const s = json(file);
  s.extraKnownMarketplaces[NAME].autoUpdate = true;
  put(file, `${JSON.stringify(s, null, 2)}\n`);
}
// What setup writes in a project, with the one line added unless `on` is false.
function setUp(c, project, on = true) {
  const r = spawnSync(process.execPath, [path.join(here, 'plugin', 'skills', 'leading-projects', 'scripts', 'setup.mjs'), project], { env: { PATH: process.env.PATH, HOME: c.home }, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  if (on) turnOn(settingsAt(project));
}
const lines = (text, re) => [...new Set(text.split('\n').filter((l) => re.test(l)).map((l) => l.replace(/^.*?(?=\S*(Plugin|plugin))/, '').trim()))];

// The whole course of one computer: release 1.0.1 is pushed, then a session starts and one message is sent.
async function course(c, say, { bin, cwd, extension = false, before, message = true, after }) {
  c.release('1.0.1');
  say(`installed before the session: ${c.installed()}`);
  const t = session(c, { bin, cwd, extension });
  if (!(await t.ready())) say('NOT READY');
  if (before) await before(t);
  const started = Date.now();
  if (message) {
    await t.say('hello');
    say(`first message sent; copy in use: ${c.inUse()}`);
  } else say('no message is sent');
  const came = await t.until(() => c.installed().includes('=1.0.1'), WAIT);
  say(came ? `1.0.1 was on disk ${Math.round((Date.now() - started) / 1000)} s after the first message` : `nothing had changed after ${WAIT / 60000} minutes`);
  await sleep(2000);
  if (extension) say(`output names the update: ${/plugin[^\n]{0,40}updated/i.test(t.output())}`);
  else say(`screen says: ${lines(t.screen(), /updated|reload/i).join(' | ') || '(nothing about it)'}`);
  await sleep(8000);
  say(`installed: ${c.installed()}`);
  for (const l of t.debug().split('\n').filter((l) => /plugin autoupdate|leading-projects[^/]*(update|refresh|version|skip)|(refresh|pull|fetch).*leading-projects/i.test(l))) say(`debug: ${l.slice(11, 19)} ${l.slice(25, 260)}`);
  if (came) {
    await t.say('again');
    say(`same session, next message; copy in use: ${c.inUse()}`);
    await t.reload();
    say(`/reload-plugins: ${lines(extension ? t.output().split('\n').filter((l) => /Reloaded/.test(l)).join('\n').replace(/^.*?(Reloaded[^"\\<]*).*$/gm, '$1') : t.screen(), /Reloaded/i).join(' | ') || '(no reply seen)'}`);
    await t.say('after reload');
    say(`same session, after /reload-plugins; copy in use: ${c.inUse()}`);
  }
  await t.close();
  const next = session(c, { bin, cwd, extension });
  if (!(await next.ready())) say('NOT READY');
  await next.say('new session');
  say(`new session; copy in use: ${c.inUse()}`);
  await next.close();
  if (after) await after();
}

// /plugin, then `rights` tabs along to Marketplaces, the marketplace's row, and the third choice on its menu.
async function clicks(c, t, say, rights) {
  await t.key('/plugin', 700); await t.key('\r', 2500);
  for (let i = 0; i < rights; i++) await t.key('\x1b[C', 900);
  await t.key('\x1b[B', 600); await t.key('\x1b[B', 600); await t.key('\r', 1500);
  const menu = () => t.screen().split('\n').map((l) => l.trim()).filter((l) => /^(❯ )?(Browse|Update marketplace|Turn|Enable|Disable|Remove)/.test(l)).join(' | ');
  say(`menu: ${menu()}`);
  await t.key('\x1b[B', 600); await t.key('\x1b[B', 600); await t.key('\r', 2500);
  say(`chosen: ${menu()} | ${lines(t.screen(), /Auto-update/).join(' ')}`);
  await t.key('\x1b', 800); await t.key('\x1b', 800); await t.key('\x1b', 800);
  say(`user settings entry: ${JSON.stringify(entry(path.join(c.config, 'settings.json')))}`);
  say(`known_marketplaces autoUpdate: ${c.known()?.autoUpdate}`);
}

const cases = {
  // The control: everything as below, automatic updating left as it comes.
  async off(c, say) {
    await c.claude(CLI, INSTALL);
    say(`user settings entry: ${JSON.stringify(entry(path.join(c.config, 'settings.json')))}`);
    await course(c, say, { bin: CLI });
  },
  async 'own-settings'(c, say) {
    await c.claude(CLI, INSTALL);
    turnOn(path.join(c.config, 'settings.json'));
    say(`user settings entry, one line added: ${JSON.stringify(entry(path.join(c.config, 'settings.json')))}`);
    await course(c, say, { bin: CLI, after: () => say(`known_marketplaces autoUpdate: ${c.known()?.autoUpdate}`) });
  },
  async 'no-message'(c, say) {
    await c.claude(CLI, INSTALL);
    turnOn(path.join(c.config, 'settings.json'));
    await course(c, say, { bin: CLI, message: false });
  },
  // The clicks: /plugin, Marketplaces, the marketplace, "Turn on auto-update".
  async clicks(c, say) {
    if (!EXT) return say('skipped: no extension claude');
    await c.claude(EXT, INSTALL);
    await course(c, say, { bin: EXT, before: (t) => clicks(c, t, say, 3) });
  },
  // The same clicks with the older claude, whose words differ and which has one tab fewer.
  async 'clicks-cli'(c, say) {
    await c.claude(CLI, INSTALL);
    await course(c, say, { bin: CLI, before: (t) => clicks(c, t, say, 2) });
  },
  // Turned on by clicks, then quit, then a new session: the one the update pass can run in.
  async 'clicks-then-new-session'(c, say) {
    if (!EXT) return say('skipped: no extension claude');
    await c.claude(EXT, INSTALL);
    const t = session(c, { bin: EXT });
    await t.ready();
    await clicks(c, t, say, 3);
    await t.close();
    await course(c, say, { bin: EXT });
  },
  // The same line written by hand, on the extension's claude in a terminal.
  async 'own-settings-newer'(c, say) {
    if (!EXT) return say('skipped: no extension claude');
    await c.claude(EXT, INSTALL);
    turnOn(path.join(c.config, 'settings.json'));
    await course(c, say, { bin: EXT });
  },
  // A teammate: a clone of a set-up project whose shared settings have the line, and the README's one command.
  async 'project-settings'(c, say) {
    setUp(c, c.project);
    await c.claude(CLI, [...INSTALL, '--scope', 'project']);
    say(`shared entry after installing: ${JSON.stringify(entry(settingsAt(c.project)))}`);
    say(`teammate's own entry: ${JSON.stringify(entry(path.join(c.config, 'settings.json')) ?? null)}`);
    await course(c, say, { bin: CLI, after: () => say(`known_marketplaces autoUpdate: ${c.known()?.autoUpdate}`) });
  },
  // What else the shared line updates: the person's own install, and one for another project that has no such line.
  async reach(c, say) {
    const other = path.join(c.base, 'other'), third = path.join(c.base, 'third');
    for (const d of [other, third]) fs.mkdirSync(d);
    c.trust(c.project, other, third);
    await c.claude(CLI, INSTALL, third);
    await c.claude(CLI, [...INSTALL, '--scope', 'project'], other);
    setUp(c, c.project);
    await c.claude(CLI, [...INSTALL, '--scope', 'project']);
    await course(c, say, { bin: CLI });
  },
  // A set-up project without the line, and a teammate who has run the README's clone command. They turn it on by
  // clicks, in the project's folder and then in their home folder. Which files changed? No waiting.
  async 'which-file'(c, say) {
    if (!EXT) return say('skipped: no extension claude');
    c.trust(c.project, c.home);
    setUp(c, c.project, false);
    await c.claude(EXT, [...INSTALL, '--scope', 'project']);
    const files = {
      shared: settingsAt(c.project), local: path.join(c.project, '.claude', 'settings.local.json'),
      own: path.join(c.config, 'settings.json'), known: path.join(c.config, 'plugins', 'known_marketplaces.json'),
    };
    const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null);
    const before = Object.fromEntries(Object.entries(files).map(([k, f]) => [k, read(f)]));
    const state = (when) => say(`${when}: shared entry autoUpdate ${entry(files.shared)?.autoUpdate}; own entry ${JSON.stringify(entry(files.own) ?? null)}; settings.local.json ${read(files.local) === null ? 'absent' : JSON.stringify(entry(files.local) ?? 'no entry')}; known_marketplaces autoUpdate ${c.known()?.autoUpdate}`);
    state('after the clone command');
    for (const [where, cwd] of [['the project', c.project], ['the home folder', c.home]]) {
      for (const [k, f] of Object.entries(files)) if (before[k] === null) fs.rmSync(f, { force: true }); else put(f, before[k]);
      const t = session(c, { bin: EXT, cwd });
      await t.ready();
      await clicks(c, t, () => {}, 3);
      await t.close();
      state(`clicked on from ${where}`);
      say(`shared settings file changed: ${read(files.shared) !== before.shared}`);
    }
  },
  // As the VS Code extension runs it: its own claude, over stream-json, with no terminal.
  async extension(c, say) {
    if (!EXT) return say('skipped: no extension claude');
    await c.claude(EXT, INSTALL);
    turnOn(path.join(c.config, 'settings.json'));
    await course(c, say, { bin: EXT, extension: true });
  },
  // Someone in the set-up project turns it off on the screen: which files change?
  async 'turn-off'(c, say) {
    for (const [bin, rights] of [[CLI, 2], [EXT, 3]]) {
      if (!bin) continue;
      setUp(c, c.project);
      await c.claude(bin, [...INSTALL, '--scope', 'project']);
      const t = session(c, { bin });
      await t.ready();
      const before = fs.readFileSync(settingsAt(c.project), 'utf8');
      await t.key('/plugin', 700); await t.key('\r', 2500);
      for (let i = 0; i < rights; i++) await t.key('\x1b[C', 900);
      await t.key('\x1b[B', 600); await t.key('\x1b[B', 600); await t.key('\r', 1500);
      await t.key('\x1b[B', 600); await t.key('\x1b[B', 600);
      say(`${bin === CLI ? 'CLI' : 'extension claude'}, choosing: ${t.screen().split('\n').find((l) => l.includes('❯ '))?.trim()}`);
      await t.key('\r', 2500);
      say(`shared settings file changed: ${fs.readFileSync(settingsAt(c.project), 'utf8') !== before}; its entry now: ${JSON.stringify(entry(settingsAt(c.project)))}`);
      await t.close();
      fs.rmSync(path.join(c.project, '.claude'), { recursive: true, force: true });
    }
  },
};

const chosen = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(cases);
for (const bin of [CLI, EXT].filter(Boolean)) console.log(`${bin === CLI ? 'CLI' : 'extension claude'}: ${spawnSync(bin, ['--version'], { encoding: 'utf8' }).stdout.trim()}`);
await Promise.all(chosen.map(async (name) => {
  const c = await computer();
  const said = [];
  const say = (s) => { said.push(s.replaceAll(c.base, '{computer}').replaceAll(`/private${c.base}`, '{computer}')); process.stderr.write(`[${name}] ${said.at(-1)}\n`); };
  try { await cases[name](c, say); } catch (e) { say(`FAILED: ${e.message.replaceAll(c.base, '{computer}')}`); process.exitCode = 1; }
  c.close();
  console.log(`\n== ${name}\n${said.join('\n')}`);
}));
