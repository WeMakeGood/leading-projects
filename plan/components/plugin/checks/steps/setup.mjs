// Runs setup on a project in a temporary folder, with a HOME and a Claude settings folder of its own.
// LP_PLUGIN_UNDER_TEST names another plugin folder, so a broken copy can be tried.
import { Given, When, Then, AfterAll } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { plugin, shipped, environment, write, list } from './project.mjs';
import { form } from './forms.mjs';

const skillDir = path.join(plugin, 'skills', 'leading-projects');

// The person's own git settings, which can ignore files too, take no part.
export const own = (world) => ({ HOME: path.join(world.base, 'home'), XDG_CONFIG_HOME: path.join(world.base, 'home', '.config'), GIT_CONFIG_NOSYSTEM: '1', CLAUDE_CONFIG_DIR: path.join(world.base, 'config') });
export function ran(world, command, args, env) {
  const r = spawnSync(command, args, { cwd: world.root, encoding: 'utf8', env, timeout: 30000 });
  world.run = { status: r.status, out: `${r.stdout || ''}${r.stderr || ''}` };
}
const slow = { timeout: 40000 };

// Every file and folder under a folder: relative path to a file's bytes, or to null for a folder.
export function tree(dir, at = dir, acc = new Map()) {
  for (const e of fs.readdirSync(at, { withFileTypes: true })) {
    const f = path.join(at, e.name);
    const rel = path.relative(dir, f).split(path.sep).join('/');
    if (e.isDirectory()) { acc.set(rel, null); tree(dir, f, acc); } else acc.set(rel, fs.readFileSync(f).toString('base64'));
  }
  return acc;
}
export const bytes = (world, rel) => {
  const f = path.join(world.root, rel);
  assert.ok(fs.existsSync(f), `there is no ${rel}\n${world.run?.out ?? ''}`);
  return fs.readFileSync(f);
};

When('setup is run in the project', slow, function () {
  ran(this, 'node', [path.join(shipped(this), path.relative(plugin, skillDir), 'scripts', 'setup.mjs'), '.'], environment(this, own(this)));
});

// ---- the plan's files

Then('these files are copies of these forms:', function (table) {
  for (const [file, name] of table.raw()) assert.equal(bytes(this, file).toString(), form(name), `${file} is not a copy of the form ${name}`);
});
Then('{string} holds just {string}', function (folder, names) {
  assert.deepEqual(fs.readdirSync(path.join(this.root, folder)).sort(), list(names).sort(), `${folder} differs`);
});
Then('the folders {string} are there', function (folders) {
  for (const f of list(folders)) assert.ok(fs.statSync(path.join(this.root, f), { throwIfNoEntry: false })?.isDirectory(), `there is no folder ${f}`);
});
// git drops an empty folder, so a folder reaches a teammate only with a file in it that git takes.
Then('git keeps each of the folders {string}', function (folders) {
  const git = (...args) => {
    const r = spawnSync('git', args, { cwd: this.root, encoding: 'utf8', env: environment(this, own(this)) });
    assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`);
    return r.stdout;
  };
  git('init', '-q');
  git('add', '-A');
  const taken = git('ls-files').split('\n');
  fs.rmSync(path.join(this.root, '.git'), { recursive: true, force: true });
  assert.deepEqual(list(folders).filter((f) => !taken.some((t) => t.startsWith(`${f}/`))), [], 'git takes nothing from these folders');
});
// The blank form is not a page of the project's design.
Then('there is no design page in {string}', function (folder) {
  const pages = [...tree(path.join(this.root, folder)).keys()].filter((f) => f.endsWith('.md'));
  assert.deepEqual(pages, [], `setup wrote a page into ${folder}`);
});
Then('{string} has the line {string}', function (file, line) {
  assert.ok(bytes(this, file).toString().split(/\r?\n/).includes(line), `${file} has no line "${line}"`);
});
Then('there is no file {string}', function (file) { assert.ok(!fs.existsSync(path.join(this.root, file)), `${file} was written`); });

Then('each file and folder it made under {string} is named on a line that says how to undo it', function (folder) {
  const made = tree(this.root);
  const names = [...made].filter(([f, content]) => f.startsWith(`${folder}/`)
    // A folder with something in it is named by what it holds; a placeholder stands for its folder.
    && (content !== null || ![...made.keys()].some((g) => g.startsWith(`${f}/`))))
    .map(([f]) => (path.posix.basename(f) === '.keep' ? path.posix.dirname(f) : f));
  assert.ok(names.includes(`${folder}/outline.md`), `setup made no plan:\n${this.run.out}`);
  const lines = this.run.out.split('\n');
  const unsaid = names.filter((n) => !lines.some((l) => l.includes(n) && /\b(undo|delete|remove)\b/i.test(l)));
  assert.deepEqual(unsaid, [], `made with no line saying how to undo it:\n${this.run.out}`);
});

Given('the project already has these files, none of them like its form:', function (table) {
  this.had = new Map();
  for (const [file] of table.raw()) {
    // CRLF and no final newline, so that any rewrite shows.
    const text = path.basename(file) === '.gitignore' ? 'made-up-scratch/\r\nprivate/' : `The project's own ${file}\r\nwith no final newline`;
    write(this, file, text);
    this.had.set(file, text);
  }
});
// The lines that are there only mention private/, so that looking for the letters alone isn't enough.
Given('the project has a {string} that does not list {string}', function (file, line) {
  const text = `made-up-scratch/\r\n# ${line}\r\nnot-${line}\r\n`;
  write(this, file, text);
  this.had = new Map([[file, text]]);
});
Then('a line of the output says {string} lacks {string}, and that it keeps something out of git', function (file, line) {
  const said = this.run.out.split('\n').filter((l) => l.includes(file) && l.replaceAll(file, '').includes(line)
    && /\b(missing|lacks?|without|no|not|add)\b|n't\b/i.test(l) && /\bgit\b|\bcommit|publish/i.test(l));
  assert.ok(said.length, `nothing says ${file} lacks ${line}, and what that line is for:\n${this.run.out}`);
});
Then('those files are byte for byte as they were', function () {
  for (const [file, text] of this.had) assert.equal(bytes(this, file).toString(), text, `${file} was changed`);
});
Given('what the project holds is noted', function () {
  assert.equal(this.run.status, 0, `the first run failed:\n${this.run.out}`);
  assert.ok(fs.existsSync(path.join(this.root, 'plan')), 'the first run wrote no plan');
  this.noted = tree(this.root);
});
Then('the project holds just what was noted', function () {
  assert.deepEqual(Object.fromEntries(tree(this.root)), Object.fromEntries(this.noted), `the second run changed something:\n${this.run.out}`);
});

// ---- forms from an earlier version

Given('the project has {string} just like the form {string}', function (file, name) {
  write(this, file, form(name));
  this.had.set(file, form(name));
});
Given('the project has {string} just like the form {string}, with Windows line endings', function (file, name) {
  const text = form(name).replace(/\r?\n/g, '\r\n');
  write(this, file, text);
  this.had.set(file, text);
});
const DIFFERS =/\bdiffers?\b|\bdifferent\b|\bnot the same\b|\bout of date\b|\boutdated\b|\bolder\b/i;
const names = (name) => new RegExp(`(?<![\\w.-])${name.replace(/\./g, '\\.')}(?![\\w-])`);
// An indented line is read with the heading it sits under.
const differing = (world) => said(world).filter((l) => DIFFERS.test(l));
Then('the output says the forms {string} differ from the plugin\'s own', function (forms) {
  const lines = differing(this);
  assert.deepEqual(list(forms).filter((f) => !lines.some((l) => names(f).test(l))), [], `not named as differing:\n${this.run.out}`);
});
Then('no line says {string} differs', function (files) {
  const bad = differing(this).filter((l) => list(files).some((f) => names(f).test(l)));
  assert.deepEqual(bad, [], `said to differ:\n${this.run.out}`);
});

// ---- something that isn't a folder where setup makes one

// The path itself, not something under it.
const itself = (place) => new RegExp(`(?<![\\w.-])${place.replace(/\./g, '\\.')}(?![\\w-]|/[\\w.])`);
Then('a line of the output says {string} is in the way', function (place) {
  const why = /\bin the way\b|(\bnot|n't) a (folder|directory)\b|\bis a file\b|\bblocks?\b/i;
  assert.ok(this.run.out.split('\n').some((l) => itself(place).test(l) && why.test(l)), `nothing says ${place} is in the way:\n${this.run.out}`);
});
Then('the output holds no stack trace', function () {
  assert.doesNotMatch(this.run.out, /^\s+at .+:\d+:\d+\)?$|node:internal/m, 'setup printed a stack trace');
});
Then('no line says anything was made under {string}', function (place) {
  const bad = this.run.out.split('\n').filter((l) => new RegExp(`^(created|added)\\s+${place.replace(/\./g, '\\.')}/`).test(l));
  assert.deepEqual(bad, [], `said to be made, and could not be:\n${this.run.out}`);
});
Then('all else setup writes is there, but for what goes under {string}:', function (place, table) {
  const missing = table.raw().flat().filter((f) => f !== place && !f.startsWith(`${place}/`) && !fs.existsSync(path.join(this.root, f)));
  assert.deepEqual(missing, [], `not written:\n${this.run.out}`);
});

// ---- what would act beside the plugin

const json = (v) => `${JSON.stringify(v)}\n`;
const SHARED = {
  agent: 'desk-helper',
  effortLevel: 'low',
  enabledPlugins: { 'leading-projects@leading-projects': false },
  disableAllHooks: true,
  hooks: {
    PreToolUse: [
      { matcher: 'Bash', hooks: [{ type: 'command', command: 'sh .claude/hooks/count-the-boats.sh' }] },
      { matcher: 'Write', hooks: [{ type: 'command', command: 'sh .claude/hooks/sweep-the-quay.sh' }] },
    ],
  },
};
const LOCAL = {
  agent: 'night-clerk',
  hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node', args: ['.claude/hooks/close-the-harbour.mjs'] }] }] },
};
const described = (name) => `---\nname: ${name}\ndescription: A made-up ${name}.\n---\nDo the made-up thing.\n`;

Given('a project with its own settings, agents, skills, commands and hooks', function () {
  const files = {
    '.claude/settings.json': json(SHARED),
    '.claude/settings.local.json': json(LOCAL),
    '.claude/agents/lamp-keeper.md': described('lamp-keeper'),
    '.claude/agents/night/porter-of-keys.md': described('porter-of-keys'),
    '.claude/skills/tide-tables/SKILL.md': described('tide-tables'),
    '.claude/commands/ring-the-bell.md': 'Ring the made-up bell.\n',
    '.claude/hooks/count-the-boats.sh': 'exit 0\n',
    '.claude/hooks/sweep-the-quay.sh': 'exit 0\n',
    '.claude/hooks/close-the-harbour.mjs': 'process.exit(0);\n',
  };
  for (const [f, text] of Object.entries(files)) write(this, f, text);
  this.had = new Map(Object.entries(files));
});
Then('a line of the output names each of these:', function (table) {
  const lines = this.run.out.split('\n');
  const word = (s) => new RegExp(`(?<![\\w-])${s.replace(/\./g, '\\.')}(?![\\w-])`);
  const unsaid = table.raw().filter((row) => !lines.some((l) => row.every((s) => word(s).test(l))));
  assert.deepEqual(unsaid.map((r) => r.join(' with ')), [], `not named on a line:\n${this.run.out}`);
});
Then('each file the project had under {string}, but for its shared settings, is byte for byte as it was', function (folder) {
  const files = [...this.had].filter(([f]) => f.startsWith(`${folder}/`) && f !== `${folder}/settings.json`);
  assert.ok(files.length, 'the fixture holds no such file');
  for (const [file, text] of files) assert.equal(bytes(this, file).toString(), text, `${file} was changed`);
});
// Setup may add keys to the shared settings, which is another statement's; none that was there changes.
Then('each setting its shared settings had still has the value it had', function () {
  const now = JSON.parse(bytes(this, '.claude/settings.json'));
  for (const [key, value] of Object.entries(SHARED)) assert.deepEqual(now[key], value, `"${key}" was changed`);
});

// ---- what stops applying once sessions start as the lead

Given('its {string} also sets the model {string}', function (file, model) {
  write(this, file, json({ ...JSON.parse(bytes(this, file)), model }));
});
const MCP = '.mcp.json';
const mcp = (world, text) => { write(world, MCP, text); world.mcp = text; };
Given('its .mcp.json lists the servers {string} and {string}', function (one, two) {
  const server = { command: 'node', args: ['made-up-server.mjs'], env: { MADE_UP_KEY: 'made-up-secret' } };
  mcp(this, json({ mcpServers: { [one]: server, [two]: server } }));
});
Given('the project\'s .mcp.json is:', function (text) { mcp(this, `${text}\n`); });
Then('the .mcp.json is as it was',function () { assert.equal(bytes(this, MCP).toString(), this.mcp, `${MCP} was changed`); });

// Each line, an indented one led by the unindented line it sits under.
function said(world) {
  let under = '';
  return world.run.out.split('\n').map((l) => (/^\s/.test(l) ? `${under} ${l.trim()}` : (under = l)));
}
const sayOne = (world, wanted, what) => assert.ok(said(world).some((s) => wanted.every((re) => re.test(s))), `nothing says ${what}:\n${world.run.out}`);
const PLUGINS = [/\bplugin\b/i, /\bagents\b/i];
Then('the output says the plugin\'s agents use their own model, not {string}', function (model) {
  sayOne(this, [new RegExp(`(?<![\\w-])${model}(?![\\w-])`), /\bmodel\b/i, ...PLUGINS, /\bown\b|\binstead\b|(\bnot|n't) (use|used)\b/i], `the plugin's agents use their own model, not ${model}`);
});
Then('the output says the researcher, builder and verifier can call the server {string}, and the lead can\'t', function (name) {
  sayOne(this, [new RegExp(`(?<![\\w-])${name}(?![\\w-])`), /\bresearcher\b/i, /\bbuilder\b/i, /\bverifier\b/i, /\bcan (call|use|reach)\b|\bcan be (called|used|reached) by\b/i,
    /\blead\b[^.;,]{0,20}(\bcannot|\bcan not|\bcan't)|\bnot (by )?(the |its )?lead\b/i], `the researcher, builder and verifier can call the server ${name} and the lead can't`);
});
// The lead is one of the plugin's agents and can't; what is said of it is not said of them all.
Then('no line says the plugin\'s agents can\'t call them', function () {
  const bad = this.run.out.split('\n').filter((l) => /\bagents\b((?!\blead\b)[^.;])*?(\bcannot|\bcan not|\bcan't)\b[^.;]{0,20}\b(call|use|reach)\b/i.test(l));
  assert.deepEqual(bad, [], `no longer so:\n${this.run.out}`);
});
// The rule may be given with the server's own name, or with a blank for it.
Then('the output names the permissions.deny rule that blocks one for every session', function () {
  for (const [what, re] of [['the setting', /permissions\.deny/], ['the rule', /mcp__(\{server\}|<server>|\{name\}|<name>|harbour-log|bell-rota)/], ['that it holds for every session', /\bevery session\b|\ball sessions\b/i]]) {
    assert.match(this.run.out, re, `the output does not give ${what}:\n${this.run.out}`);
  }
});
const SCRIPTS = /\bscripts?\b|\bscripted\b|claude -p\b/i;
Then('the output says sessions started by scripts start as the lead, and that {string} gives an ordinary one', function (flag) {
  sayOne(this, [SCRIPTS, /\bstart/i, /\blead\b/i], 'sessions started by scripts start as the lead too');
  assert.ok(this.run.out.includes(flag), `nothing says ${flag} gives an ordinary session:\n${this.run.out}`);
});
Given('the project\'s local settings are:', function (text) {
  this.local = `${text}\n`;
  write(this, '.claude/settings.local.json', this.local);
});
const ORDINARY = new RegExp(`${SCRIPTS.source}|--agent claude`, 'i');
Then('the output says the effortLevel setup set still applies to a script\'s session', function () {
  sayOne(this, [ORDINARY, /\beffort/i, /\bstill\b|\bkeeps?\b|\bstays?\b|\bremains?\b|\b(appl(y|ies)|used)\b[^.]{0,20}\btoo\b/i], 'the effortLevel setup set still applies to a script\'s session');
});
Then('the output says it couldn\'t list the servers', function () {
  sayOne(this, [/\bservers?\b/i, /(\bcould ?n.t|\bcould not|\bcannot|\bcan.t|\bunable to|\bnot able to)\b[^;]{0,40}\b(list|name)|(\bnot|n.t)\b( be| been)? (listed|named)/i], 'the servers couldn\'t be listed');
});
// ---- Node

// A PATH with the system's tools and no node, made once.
let tools;
function withoutNode() {
  if (tools) return tools;
  tools = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-tools-'));
  for (const from of ['/usr/bin', '/bin']) {
    for (const name of fs.readdirSync(from)) {
      if (/^node(js)?$/.test(name)) continue;
      try { fs.symlinkSync(path.join(from, name), path.join(tools, name)); } catch (e) { if (e.code !== 'EEXIST') throw e; }
    }
  }
  return tools;
}
AfterAll(function () { if (tools) fs.rmSync(tools, { recursive: true, force: true }); });

// The command of SKILL.md's setup step, in the plugin under test or in the skill folder given.
export function setupCommand(dir = skillDir) {
  const skill = fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8');
  const step = /^## Set up[ \t]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(skill)?.[1];
  assert.ok(step, 'SKILL.md has no "## Set up" section');
  const blocks = [...step.matchAll(/^```[^\n]*\n([\s\S]*?)^```/gm)].map((m) => m[1]);
  const spans = [...step.replace(/^```[\s\S]*?^```/gm, '').matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);
  const named = (all) => all.filter((c) => c.includes('${CLAUDE_SKILL_DIR}'));
  const found = named(blocks).length ? named(blocks) : named(spans);
  assert.equal(found.length, 1, `the setup step gives ${found.length} commands that name \${CLAUDE_SKILL_DIR}, not one`);
  return found[0].trim();
}

Then('the setup command is node, the quoted path of setup.mjs and a dot, and nothing else', function () {
  assert.match(setupCommand(), /^node "\$\{CLAUDE_SKILL_DIR\}\/scripts\/setup\.mjs" \.$/, 'the command holds more than a plain node command, which not every shell reads alike');
});

Given('a machine whose node is version {string}', function (version) {
  const bin = path.join(this.state, 'bin');
  fs.mkdirSync(bin);
  const preload = path.join(this.state, 'version.cjs');
  fs.writeFileSync(preload, `for (const [o, k, v] of [[process.versions, 'node', '${version}'], [process, 'version', 'v${version}']]) Object.defineProperty(o, k, { value: v, enumerable: true });\n`);
  fs.writeFileSync(path.join(bin, 'node'), `#!/bin/sh\ncase "$1" in -v|--version) echo v${version}; exit 0;; esac\nexec "${process.execPath}" --require "${preload}" "$@"\n`, { mode: 0o755 });
  this.path = `${bin}${path.delimiter}${withoutNode()}`;
  const r = spawnSync('/bin/sh', ['-c', 'node -p process.versions.node; node --version'], { env: { PATH: this.path }, encoding: 'utf8' });
  assert.equal(r.stdout, `${version}\nv${version}\n`, `the stand-in node is wrong: ${r.stderr}`);
});
When('setup is run as SKILL.md gives it', slow, function () {
  const command = setupCommand().replaceAll('${CLAUDE_SKILL_DIR}', skillDir);
  this.before = tree(this.base);
  ran(this, '/bin/sh', ['-c', command], environment(this, { ...own(this), PATH: this.path }));
});
// Looks at the whole of the scenario's folder, the HOME the command was given included.
Then('setup stops, saying how to install Node 18 or later', function () {
  assert.deepEqual(Object.fromEntries(tree(this.base)), Object.fromEntries(this.before), `something was written:\n${this.run.out}`);
  for (const part of [/node/i, /(?<![\d.])18(?!\d)/, /install/i, /nodejs\.org|\b(brew|winget|apt|apt-get|dnf|apk) (install|add)\b/i]) {
    assert.match(this.run.out, part, `the output does not say how to install Node 18 or later:\n${this.run.out}`);
  }
  assert.ok(this.run.status > 0, `setup did not fail: exit ${this.run.status}\n${this.run.out}`);
});
Then('setup goes ahead', function () {
  assert.equal(this.run.status, 0, this.run.out);
  bytes(this, 'plan/outline.md');
});
Then('the plan has been written', function () { bytes(this, 'plan/outline.md'); });
