// What someone meets who installs the plugin from its public repository: the README's commands, run as written,
// and the manifests and licence. LP_PLUGIN_UNDER_TEST names another plugin folder, so a broken copy can be tried.
// publish-repository.mjs uses the computer, the pasting and the reading of the README against the repository itself.
import { Given, When, Then, After } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { plugin } from './project.mjs';
import { serve, git } from './ready.mjs';
import { SESSION_MS, temporary, put, trust, session, quiet } from './sessions.mjs';

// The folder that holds the plugin looked at: this repository, unless a copy is named.
const beside = path.dirname(plugin);
export const PUBLIC = 'https://github.com/WeMakeGood/leading-projects';
const ID = 'leading-projects@leading-projects';
const LEAD = 'leading-projects:lead';
// Nothing answers here.
const NOWHERE = 'http://127.0.0.1:9';
const slow = { timeout: SESSION_MS + 10000 };
// A release as a tag names it, or the blank a README leaves for it.
const RELEASE = /leading-projects--v(\{[^}\n]*\}|<[^>\n]*>|X\.Y\.Z|\d+(\.\d+)*)/g;
// The sha256 of the Apache License 2.0 from its title to "END OF TERMS AND CONDITIONS", each run of white space
// made one space. Taken from copies shipped with many packages, which agree.
const APACHE_TERMS = '59d8f0ba87ad9a2f1a431123c8d16646e5b89ba53653e818f16d136d77263c99';

// Only folders that mkdtemp returned here are removed, held where no other step file can change them.
const made = new WeakMap();
const own = (world) => made.get(world) ?? made.set(world, { folders: [], servers: [] }).get(world);
After(function () {
  const { folders, servers } = own(this);
  for (const s of servers) { s.closeAllConnections(); s.close(); }
  for (const f of folders) fs.rmSync(f, { recursive: true, force: true });
});

const exists = (file, what) => assert.ok(fs.existsSync(file), `there is no ${what}`);
const json = (file, what) => { exists(file, what); return JSON.parse(fs.readFileSync(file, 'utf8')); };
const manifest = () => json(path.join(plugin, '.claude-plugin', 'plugin.json'), 'plugin.json');
const MARKETPLACE = path.join(beside, '.claude-plugin', 'marketplace.json');
const marketplace = () => json(MARKETPLACE, '.claude-plugin/marketplace.json at the top of the repository');
const cloneCommand = () => `claude plugin install leading-projects --marketplace ${PUBLIC} --scope project`;
// Turns it off for the person alone, in a project a team shares.
const OFF = `claude plugin disable ${ID} --scope local`;

// ---- the public repository

Given('release {word} is published', { timeout: 30000 }, async function (version) {
  marketplace();
  const mine = own(this);
  if (!this.public) {
    const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-releases-')));
    mine.folders.push(work);
    const env = { PATH: process.env.PATH, HOME: work };
    const tree = path.join(work, 'tree');
    fs.mkdirSync(tree);
    await git(tree, env, 'init', '-q', '-b', 'main');
    await git(work, env, 'init', '-q', '--bare', '-b', 'main', 'public.git');
    const { server, origin } = await serve(work);
    mine.servers.push(server);
    this.public = { work, tree, env, url: `${origin}/public.git` };
  }
  const { work, tree, env } = this.public;
  fs.cpSync(plugin, path.join(tree, 'plugin'), { recursive: true });
  const listed = marketplace();
  for (const p of listed.plugins ?? []) if (p.version) p.version = version;
  put(path.join(tree, '.claude-plugin', 'marketplace.json'), JSON.stringify(listed, null, 2));
  put(path.join(tree, 'plugin', '.claude-plugin', 'plugin.json'), JSON.stringify({ ...manifest(), version }, null, 2));
  await git(tree, env, 'add', '-A');
  await git(tree, env, 'commit', '-q', '-m', `release ${version}`);
  await git(tree, env, 'tag', '-a', `leading-projects--v${version}`, '-m', 'A made-up release.');
  await git(tree, env, 'push', '-q', '--follow-tags', path.join(work, 'public.git'), 'main');
});

// ---- the computers

// A made-up computer with no GitHub sign-in: a home of its own, no ssh and no credential helper. With `to`, git on
// it sends the public address, however it is written, to that repository on this machine instead, and everything
// else is shut: no other git protocol, and web requests go where nothing answers. With `to` null, it reaches the
// public address itself, over https.
export function computer(world, to) {
  const c = temporary();
  own(world).folders.push(c.base);
  const bin = path.join(c.base, 'bin');
  put(path.join(bin, 'ssh'), '#!/bin/sh\nexit 255\n');
  fs.chmodSync(path.join(bin, 'ssh'), 0o755);
  c.shut = {
    PATH: `${bin}${path.delimiter}${process.env.PATH}`, GIT_SSH_COMMAND: 'false', GIT_CONFIG_NOSYSTEM: '1',
    // An empty helper drops every one set before it.
    GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'credential.helper', GIT_CONFIG_VALUE_0: '',
    GIT_ALLOW_PROTOCOL: to === null ? 'https' : 'http',
  };
  if (to !== null) {
    const host = 'github.com', name = PUBLIC.split(`${host}/`)[1];
    const forms = [PUBLIC, `${PUBLIC}.git`, ...[`git@${host}:${name}`, `ssh://git@${host}/${name}`].flatMap((s) => [s, `${s}.git`])];
    put(path.join(c.home, '.gitconfig'), `[url "${to}"]\n${forms.map((f) => `\tinsteadOf = ${f}\n`).join('')}`);
    Object.assign(c.shut, {
      HTTP_PROXY: NOWHERE, HTTPS_PROXY: NOWHERE, ALL_PROXY: NOWHERE, http_proxy: NOWHERE, https_proxy: NOWHERE, all_proxy: NOWHERE,
      NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost',
    });
  }
  c.at = c.home;
  world.computer = c;
  return c;
}

// The project holds what a clone of a set-up one holds: what the plugin's setup really writes, with the address its
// plugin.json names. Setup reaches no network. The folder is trusted, as it is once the person has opened Claude
// Code there, and only then does `claude` read the project's marketplace when it installs.
function setUpProject(world) {
  const c = world.computer;
  const setup = path.join(plugin, 'skills', 'leading-projects', 'scripts', 'setup.mjs');
  const ran = spawnSync(process.execPath, [setup, c.project], { env: { PATH: process.env.PATH, HOME: c.home }, encoding: 'utf8' });
  assert.equal(ran.status, 0, `setup failed:\n${ran.stderr}`);
  c.settings = json(path.join(c.project, '.claude', 'settings.json'), 'settings file from setup');
  // Another address, or none, and the README's command would have nothing here to disagree with.
  const url = c.settings.extraKnownMarketplaces?.['leading-projects']?.source?.url;
  assert.ok([PUBLIC, `${PUBLIC}.git`].includes(url), `the settings setup wrote don't take the marketplace from ${PUBLIC}: ${url}`);
  trust(c);
  c.at = c.project;
}

// As a person pastes into a terminal: one shell, which stops at the first command that fails.
export async function paste(c, commands) {
  const child = spawn('sh', ['-e', '-c', commands], { cwd: c.at, env: { ...quiet(c, NOWHERE), ...c.shut }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let stdout = '', out = '';
  child.stdout.on('data', (d) => { stdout += d; out += d; });
  child.stderr.on('data', (d) => (out += d));
  // The whole group, or a command the shell started would outlive it and hold the run.
  const timer = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ } }, SESSION_MS);
  const status = await new Promise((ok, fail) => { child.on('error', fail); child.on('close', ok); });
  clearTimeout(timer);
  assert.equal(status, 0, `this failed on a made-up computer:\n${commands}\n--- it printed:\n${out}`);
  return stdout;
}

// ---- the README

function readme() {
  const file = path.join(beside, 'README.md');
  exists(file, 'README.md at the top of the repository');
  return fs.readFileSync(file, 'utf8');
}

// Its code blocks that a shell would run, each with the headings it stands under, and its prose.
function parts(text = readme()) {
  const blocks = [], prose = [];
  let headings = [], fence = null, block = null;
  for (const line of text.split(/\r?\n/)) {
    const mark = /^\s*(```+|~~~+)\s*([\w-]*)/.exec(line);
    if (fence) {
      if (mark && mark[1].startsWith(fence) && !mark[2]) { fence = null; block = null; } else block?.lines.push(line.trim());
    } else if (mark) {
      fence = mark[1];
      if (['', 'sh', 'bash', 'shell', 'console', 'zsh'].includes(mark[2])) blocks.push((block = { under: headings.map((h) => h.title), lines: [] }));
    } else {
      const h = /^(#{1,6})\s+(.*?)\s*#*$/.exec(line);
      if (h) headings = [...headings.filter((x) => x.level < h[1].length), { level: h[1].length, title: h[2] }];
      prose.push({ under: headings.map((x) => x.title), line });
    }
  }
  for (const b of blocks) {
    // Where a block shows a prompt, the other lines are what was printed.
    if (b.lines.some((l) => l.startsWith('$ '))) b.lines = b.lines.filter((l) => l.startsWith('$ ')).map((l) => l.slice(2));
    b.lines = b.lines.filter((l) => l && !l.startsWith('#'));
  }
  return { blocks, prose };
}
const HEADINGS = { Install: /^install/i, Update: /^updat/i, 'Go back': /^go(ing)? back/i, Remove: /^(remov|uninstall)/i };
const under = (name) => (x) => x.under.some((t) => HEADINGS[name].test(t));

const commands = (lines) => lines.some((l) => /\bclaude\b/.test(l));
export function section(name, text) {
  const elsewhere = [cloneCommand(), OFF];
  const all = parts(text).blocks.filter(under(name)).flatMap((b) => b.lines);
  assert.ok(commands(all), `the README gives no claude command in a code block under a heading that starts "${name}"`);
  // The commands for a clone and for turning it off may sit under one of these headings, and each is run by its
  // own scenario. Where that is all the heading gives, it is what the reader would paste.
  const rest = all.filter((l) => !elsewhere.includes(l));
  return runnable((commands(rest) ? rest : all).join('\n'));
}
// What a README says is run on this machine, so only what installing takes is: the plugin commands, moving
// folder and listing a repository's tags, with nothing piped, redirected or substituted.
function runnable(script) {
  const bare = script.replace(RELEASE, 'leading-projects--v0');
  const other = bare.split(/\n|&&|;/).map((s) => s.trim()).filter((s) => s && (!/^(claude plugin |git ls-remote |cd( |$))/.test(s) || /[`|<>&]|\$\(/.test(s)));
  assert.deepEqual(other, [], 'the check runs only "claude plugin", "cd" and "git ls-remote", so it can\'t try these');
  return script;
}

// A command the definition words in full, taken from whichever code block of the README holds it.
async function runAsGiven(world, command) {
  assert.ok(parts().blocks.some((b) => b.lines.includes(command)), `no code block of the README holds this line:\n${command}`);
  await paste(world.computer, command);
}
const runClone = (world) => runAsGiven(world, cloneCommand());

Given('a computer without the plugin', function () { computer(this, this.public.url); });
Given('a computer without the plugin, holding a clone of a set-up project, its folder trusted', function () {
  computer(this, this.public.url);
  setUpProject(this);
});
Given('a computer with the plugin installed by the command for a clone', slow, async function () {
  computer(this, this.public.url);
  setUpProject(this);
  await runClone(this);
});

When('the commands under {string} in the README are pasted into a terminal there', slow, async function (name) {
  await paste(this.computer, section(name));
});
When('the commands under {string} in the README are pasted into a terminal there, naming release {word}', slow, async function (name, version) {
  const commands = section(name);
  assert.ok(commands.match(RELEASE), `the commands under "${name}" name no release; write it leading-projects--v{version}:\n${commands}`);
  this.printed = await paste(this.computer, commands.replace(RELEASE, `leading-projects--v${version}`));
});
When('the README\'s command for a clone is run in the project folder', slow, async function () { await runClone(this); });
When('the README\'s command for turning it off for yourself is run in the project folder', slow, async function () { await runAsGiven(this, OFF); });
Then('the plugin is no longer installed there', slow, async function () {
  const left = JSON.parse(await paste(this.computer, 'claude plugin list --json')).filter((p) => p.id === ID);
  assert.deepEqual(left.map((p) => p.scope), [], 'the plugin is still installed');
});
Then('a new session in the project folder is an ordinary one', slow, async function () {
  const { main } = await start(this.computer);
  assert.ok(!main.system.includes(body(plugin)) && ['Write', 'Bash'].every((t) => main.tools.includes(t)), `the session is not an ordinary one; its tools are ${main.tools.join(' ')}`);
});
// The README gives this as a sentence: remove the marketplace as under "Go back", then what is under "Install".
When('the way back to the latest that the README gives is taken', slow, async function () {
  const removal = section('Go back').split('\n').filter((l) => /^(cd\b|claude plugin marketplace remove )/.test(l));
  await paste(this.computer, [...removal, section('Install')].join('\n'));
});
// How a person learns which release to name.
Then('they listed releases {word} and {word}', function (first, second) {
  const unlisted = [first, second].filter((v) => !this.printed.includes(`refs/tags/leading-projects--v${v}`));
  assert.deepEqual(unlisted, [], `the commands don't show the releases there are:\n${this.printed}`);
});

// Where the plugin is installed on a computer, once it is shown to be that release, enabled and without errors.
export async function installed(c, version) {
  const found = JSON.parse(await paste(c, 'claude plugin list --json')).filter((p) => p.id === ID);
  assert.ok(found.length, 'the plugin is not installed');
  for (const p of found) {
    assert.deepEqual([p.version, p.enabled, p.errors ?? []], [version, true, []], `installed for ${p.scope}: version, enabled, errors`);
    exists(path.join(p.installPath, 'agents', 'lead.md'), 'agents/lead.md in what was installed');
  }
  return found[0].installPath;
}
Then('the plugin installed there is release {word}', slow, async function (version) { await installed(this.computer, version); });
Then('the project\'s shared settings hold what they held', function () {
  const file = path.join(this.computer.project, '.claude', 'settings.json');
  assert.deepEqual(json(file, 'shared settings file any more'), this.computer.settings, 'the commands changed the settings the team shares');
});

async function start(c) {
  trust(c);
  const { requests, init } = await session(c, { env: c.shut });
  return { main: requests.find((r) => r.who === 'main'), init };
}
export const body = (folder) => fs.readFileSync(path.join(folder, 'agents', 'lead.md'), 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
const loaded = (init) => init.plugins?.find((p) => p.source === ID);
Then('a session in another folder there has the plugin\'s lead to start', slow, async function () {
  const { init } = await start(this.computer);
  assert.ok(init.agents?.includes(LEAD), `a session outside the folder the commands ran in has no ${LEAD}`);
});
Then('a new session in the project folder starts as the lead, on release {word}', slow, async function (version) {
  const { main, init } = await start(this.computer);
  assert.ok(main.system.includes(body(plugin)), `the session is not the lead; its tools are ${main.tools.join(' ')}`);
  assert.equal(loaded(init)?.version, version, 'the release the session loads');
});

// ---- what the files say

const flat = (s) => s.replace(/`/g, '').replace(/\s+/g, ' ');
Then('every claude command in the README is one the scenarios above run', function () {
  const elsewhere = [cloneCommand(), OFF];
  const untried = parts().blocks.filter((b) => !Object.keys(HEADINGS).some((name) => under(name)(b)))
    .flatMap((b) => b.lines).filter((l) => /^claude\b/.test(l) && !elsewhere.includes(l));
  assert.deepEqual(untried, [], 'nothing shows that these work');
});

// The way back is prose, which the scenario then takes.
Then('the README says under {string} how to return to the latest', function (name) {
  const said = parts().prose.filter(under(name)).some((p) => /\blatest\b/i.test(p.line));
  assert.ok(said, `nothing under the "${name}" heading says how to return to the latest release`);
});

const BLANK = /[{}<>]|\.invalid\b|\bexample\.(com|org|net)\b/i;
Then('the one README is at the top of the repository, with none in plugin\\/', function () {
  readme();
  const second = fs.readdirSync(plugin).filter((f) => /^readme(\.|$)/i.test(f));
  assert.deepEqual(second, [], 'plugin/ holds a README of its own, and two would drift apart');
});
Then('plugin.json\'s description is not left blank', function () {
  const said = manifest().description;
  assert.ok(typeof said === 'string' && said.trim() && !BLANK.test(said), `plugin.json's "description" is unset or blank: ${said}`);
});
Then('its author is {string} at {string}', function (name, url) {
  assert.deepEqual(manifest().author, { name, url }, 'plugin.json\'s "author"');
});
Then('its homepage and its repository are {string}', function (at) {
  const { homepage, repository } = manifest();
  assert.deepEqual({ homepage, repository }, { homepage: at, repository: at }, 'plugin.json names another address, or none');
});
Then('the marketplace\'s owner is named {string}, with no email', function (name) {
  const { owner } = marketplace();
  assert.equal(owner?.name, name, 'the marketplace\'s owner');
  assert.ok(!('email' in owner), 'the marketplace\'s owner gives an email, which is a person\'s choice to publish');
});
Then('its license is {string}', function (id) { assert.equal(manifest().license, id); });
Then('the one marketplace file is at the top and lists {string}', function (source) {
  const listed = marketplace();
  assert.ok(!fs.existsSync(path.join(plugin, '.claude-plugin', 'marketplace.json')), 'plugin/ still holds a marketplace file');
  assert.deepEqual(listed.plugins.map((p) => [p.name, p.source]), [['leading-projects', source]]);
});
// Claude Code shows a marketplace's own description and each listed plugin's.
Then('the marketplace\'s own description and the plugin\'s entry there say {string}', function (line) {
  const listed = marketplace();
  const said = { 'the marketplace\'s own': listed.description ?? listed.metadata?.description, 'the plugin\'s entry': listed.plugins[0]?.description };
  const silent = Object.entries(said).filter(([, s]) => !flat(s ?? '').includes(flat(line))).map(([what]) => what);
  assert.deepEqual(silent, [], `these descriptions don't say: ${line}`);
});

const licences = () => [['LICENSE at the top of the repository', path.join(beside, 'LICENSE')], ['plugin/LICENSE', path.join(plugin, 'LICENSE')]];
Then('LICENSE at the top and in the plugin both hold the full terms of Apache-2.0', function () {
  for (const [what, file] of licences()) {
    exists(file, what);
    const terms = /Apache License Version 2\.0, January 2004.*?END OF TERMS AND CONDITIONS/.exec(fs.readFileSync(file, 'utf8').split(/\s+/).join(' '))?.[0];
    assert.ok(terms, `${what} does not run from "Apache License Version 2.0, January 2004" to "END OF TERMS AND CONDITIONS"`);
    assert.equal(createHash('sha256').update(terms).digest('hex'), APACHE_TERMS, `the terms in ${what} differ from the Apache License 2.0`);
  }
});
Then('the two are the same, byte for byte, and neither is a link', function () {
  for (const [what, file] of licences()) assert.ok(fs.lstatSync(file).isFile(), `${what} is a link and not a file`);
  const [top, inside] = licences().map(([, file]) => fs.readFileSync(file));
  assert.ok(top.equals(inside), 'LICENSE at the top and plugin/LICENSE differ');
});

Then(/^"claude plugin validate --strict" passes on (the repository|the plugin)$/, slow, async function (what) {
  const c = temporary();
  own(this).folders.push(c.base);
  c.at = c.home;
  const folder = what === 'the plugin' ? plugin : beside;
  await paste(c, `claude plugin validate --strict '${folder.replaceAll('\'', '\'\\\'\'')}'`);
});
