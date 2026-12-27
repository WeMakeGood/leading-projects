// Setup from end to end: the plugin installed from a made-up public repository, setup run in a project, and the
// sessions that start there. LP_PLUGIN_UNDER_TEST names another plugin folder, so a broken copy can be tried.
import { Given, When, Then, After, AfterAll } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { plugin, files } from './project.mjs';
import { serve } from './serve.mjs';
import { setupCommand } from './setup.mjs';
import { SESSION_MS, temporary, put, trust, session, quiet, call } from './sessions.mjs';

export { serve };

const LEAD = 'leading-projects:lead';
const NOTE = '.claude/rules/leading-projects.md';
// Nothing answers here: these commands ask no model, and can't reach one.
const NOWHERE = 'http://127.0.0.1:9';
const slow = { timeout: SESSION_MS + 10000 };

// ---- commands, run without blocking, as the repository is served from this process

async function run(command, args, { cwd, env }) {
  const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], timeout: SESSION_MS });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  const status = await new Promise((ok, fail) => { child.on('error', fail); child.on('close', ok); });
  return { status, out };
}
async function must(command, args, options) {
  const r = await run(command, args, options);
  assert.equal(r.status, 0, `${command} ${args.join(' ')} failed:\n${r.out}`);
  return r.out;
}
export const git = (cwd, env, ...args) => must('git', ['-c', 'user.name=check', '-c', 'user.email=check@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd, env });

// ---- the public repository, made once

let published;
async function publish() {
  const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-public-')));
  const { server, origin } = await serve(work);
  const address = `${origin}/public.git`;

  const tree = path.join(work, 'tree');
  fs.cpSync(plugin, path.join(tree, 'plugin'), { recursive: true });
  fs.rmSync(path.join(tree, 'plugin', '.claude-plugin', 'marketplace.json'), { force: true });
  put(path.join(tree, '.claude-plugin', 'marketplace.json'), JSON.stringify({ name: 'leading-projects', owner: { name: 'made-up' }, plugins: [{ name: 'leading-projects', source: './plugin' }] }));
  const manifest = path.join(tree, 'plugin', '.claude-plugin', 'plugin.json');
  fs.writeFileSync(manifest, JSON.stringify({ ...JSON.parse(fs.readFileSync(manifest, 'utf8')), repository: address }, null, 2));
  const env = { PATH: process.env.PATH, HOME: work };
  await git(tree, env, 'init', '-q', '-b', 'main');
  await git(tree, env, 'add', '-A');
  await git(tree, env, 'commit', '-q', '-m', 'release');
  await git(work, env, 'clone', '-q', '--bare', tree, path.join(work, 'public.git'));

  const lead = fs.readFileSync(path.join(plugin, 'agents', 'lead.md'), 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
  return { work, server, address, lead };
}
AfterAll(async function () {
  if (!published) return;
  const { work, server } = await published;
  server.closeAllConnections();
  server.close();
  fs.rmSync(work, { recursive: true, force: true });
});

// ---- the computers and their projects

// Each scenario's computers, held here and not on the world, where any other step file could overwrite them.
const computers = new WeakMap();
After(function () { for (const c of computers.get(this) ?? []) fs.rmSync(c.base, { recursive: true, force: true }); });
function computer(world) {
  const c = temporary();
  computers.set(world, [...(computers.get(world) ?? []), c]);
  return c;
}

Given('a computer with the plugin installed from its public address', slow, async function () {
  this.public = await (published ??= publish());
  this.place = computer(this);
  const env = quiet(this.place, NOWHERE);
  await must('claude', ['plugin', 'install', 'leading-projects', '--marketplace', this.public.address], { cwd: this.place.home, env });
  const listed = JSON.parse(await must('claude', ['plugin', 'list', '--json'], { cwd: this.place.home, env }));
  this.installPath = listed.find((p) => p.id === 'leading-projects@leading-projects')?.installPath;
  assert.ok(this.installPath, `the fixture is wrong: the plugin isn't installed: ${JSON.stringify(listed)}`);
});

// The command SKILL.md gives, from the installed copy.
async function setUp(world) {
  const skill = path.join(world.installPath, 'skills', 'leading-projects');
  const command = setupCommand(skill).replaceAll('${CLAUDE_SKILL_DIR}', skill);
  await must('sh', ['-c', command], { cwd: world.place.project, env: quiet(world.place, NOWHERE) });
}
When('setup is run in an empty project there', slow, async function () { await setUp(this); });

const described = (name, more = '') => `---\nname: ${name}\ndescription: A made-up ${name}.\n${more}---\nDo the made-up thing.\n`;
Given('a project there with its own settings, instructions, agents, skills and hooks, and no agent set', function () {
  this.had = {
    '.claude/settings.json': `${JSON.stringify({
      env: { MADE_UP_PORT: '4100' },
      permissions: { allow: ['Bash(made-up-build:*)'] },
      hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'true' }] }] },
    }, null, 4)}\n`,
    '.claude/agents/lamp-keeper.md': described('lamp-keeper'),
    '.claude/skills/tide-tables/SKILL.md': described('tide-tables'),
    'CLAUDE.md': 'The desk, a made-up project.\r\n\r\nSign visitors in before anything else.',
    'README.md': '# The desk\n',
    'src/desk.js': 'export const desk = 1;\n',
  };
  for (const [f, text] of Object.entries(this.had)) put(path.join(this.place.project, f), text);
});
const TOP = 'MADE-UP-RULE: ring the harbour bell before each release.';
const FOLDER = 'MADE-UP-RULE: count the boats before the desk closes.';
Given('a project there whose instructions are in AGENTS.md, at its top and in a folder', function () {
  this.had = { 'AGENTS.md': `${TOP}\n`, 'desk/AGENTS.md': `${FOLDER}\n`, 'desk/notes.txt': 'A made-up note.\n' };
  for (const [f, text] of Object.entries(this.had)) put(path.join(this.place.project, f), text);
});
When('setup is run in it', slow, async function () { await setUp(this); });

// Settings may gain entries; what they held stays. Every other file that was there is byte for byte, and no
// instruction file is added beside them.
Then('nothing that was there has changed', function () {
  const now = files(this.place.project);
  for (const [f, text] of Object.entries(this.had)) {
    assert.ok(now.has(path.normalize(f)), `${f} is gone`);
    const held = now.get(path.normalize(f));
    if (f === '.claude/settings.json') {
      for (const [key, value] of Object.entries(JSON.parse(text))) assert.deepEqual(JSON.parse(held)[key], value, `"${key}" in ${f} was changed`);
    } else assert.equal(held, text, `${f} was changed`);
  }
  const added = [...now.keys()].map((f) => f.split(path.sep).join('/'))
    .filter((f) => /(^|\/)(CLAUDE(\.local)?|AGENTS)\.md$/.test(f) && !(f in this.had));
  assert.deepEqual(added, [], 'instruction files were added');
});

// Trusts the folder, as a person does at a first start, and runs one session there.
async function start(world) {
  trust(world.place);
  const { requests } = await session(world.place);
  return requests.find((r) => r.who === 'main');
}
Then('a new session there starts as the lead', slow, async function () {
  const main = await start(this);
  assert.ok(main.system.includes(this.public.lead), `the session is not sent the lead's file; its tools are ${main.tools.join(' ')}`);
});
// Runs a session, having it read the file named if one is, and looks in everything it was sent, over every
// request: a folder's instructions arrive with the read.
async function isGiven(world, wanted, file) {
  trust(world.place);
  const turns = file ? { main: [[call('Read', { file_path: path.join(world.place.project, file) })]] } : {};
  const { requests } = await session(world.place, { turns });
  const main = requests.filter((r) => r.who === 'main');
  if (file) assert.ok(main.length > 1 && !main.at(-1).results.at(-1)?.error, 'the fixture is wrong: the file was not read');
  const given = main.map((r) => [r.system, r.sent, ...r.results.map((x) => x.text)].join('\n')).join('\n');
  const missing = Object.entries({ ...wanted, 'the note, known by its address': `--marketplace ${world.public.address}` })
    .filter(([, words]) => !given.includes(words)).map(([what]) => what);
  assert.deepEqual(missing, [], 'the session is not given these');
}
Then('that session is given its CLAUDE.md and the note', slow, async function () {
  await isGiven(this, { 'its CLAUDE.md': 'Sign visitors in before anything else.' });
});
Then('that session, reading a file in the folder, is given both instructions and the note', slow, async function () {
  await isGiven(this, { 'the AGENTS.md at the top': TOP, 'the AGENTS.md in the folder': FOLDER }, path.join('desk', 'notes.txt'));
});
Then('a new session there is an ordinary one, and is given the note', slow, async function () {
  const main = await start(this);
  assert.ok(!main.system.includes(this.public.lead), 'the session is the lead, so the computer is not without the plugin');
  assert.ok(main.tools.includes('Bash'), `the session can't run a command; its tools are ${main.tools.join(' ')}`);
  assert.ok([main.sent, main.system].some((s) => s.includes(`--marketplace ${this.public.address}`)), 'the session is not given the note');
});

// What only git carried over: a folder with no file in it would not be here.
Then('the clone has the folder for design pages, holding none, and the blank form for one', function () {
  const has = (f) => fs.existsSync(path.join(this.place.project, f));
  assert.ok(has('plan/design'), 'the clone has no plan/design/');
  assert.deepEqual(fs.readdirSync(path.join(this.place.project, 'plan/design'), { recursive: true }).filter((f) => String(f).endsWith('.md')), [], 'plan/design/ holds a page');
  assert.ok(has('plan/templates/design.md'), 'the clone has no plan/templates/design.md');
});
// Claude Code answers /autocompact itself, with the window it would use here and where it has it from.
Then('Claude Code there takes a compaction window of {string} from the project\'s settings', slow, async function (size) {
  const said = await must('claude', ['-p', '/autocompact'], { cwd: this.place.project, env: quiet(this.place, NOWHERE) });
  assert.match(said, new RegExp(`\\b${size} tokens \\(from settings\\)`), `the window is another:\n${said}`);
});

Given('the project is committed and cloned to a computer without the plugin', slow, async function () {
  const from = this.place;
  const env = quiet(from, NOWHERE);
  await git(from.project, env, 'init', '-q', '-b', 'main');
  await git(from.project, env, 'add', '-A');
  await git(from.project, env, 'commit', '-q', '-m', 'set up');
  this.place = computer(this);
  await git(this.place.base, quiet(this.place, NOWHERE), 'clone', '-q', from.project, this.place.project);
});

// Run word for word as the note gives it.
When('the install command in the note is run in the clone', slow, async function () {
  const file = path.join(this.place.project, NOTE);
  assert.ok(fs.existsSync(file), `the clone has no ${NOTE}`);
  const note = fs.readFileSync(file, 'utf8');
  const command = /claude plugin install [^`\n]+/.exec(note)?.[0].trim();
  assert.ok(command, `the note gives no install command:\n${note}`);
  assert.ok(command.includes(this.public.address), `the command names another address than plugin.json's: ${command}`);
  await must('sh', ['-c', command], { cwd: this.place.project, env: quiet(this.place, NOWHERE) });
});
