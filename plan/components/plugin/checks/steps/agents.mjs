// What sessions give the plugin's agents, from the plugin alone and from a copy of this repository.
// LP_PLUGIN_UNDER_TEST and LP_REPO_UNDER_TEST name another plugin folder or repository, so a broken copy can be tried.
import { Given, When, Then, AfterAll } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { plugin, repo as here } from './project.mjs';
import { SESSION_MS, temporary, put, trust, session, start, call } from './sessions.mjs';

const repo = path.resolve(process.env.LP_REPO_UNDER_TEST || here);
// A step runs at most three sessions, each with its own limit; this only has to outlast them.
const slow = { timeout: 3 * SESSION_MS + 10000 };
const MARK = 'lp-project-instructions-mark';
const places = [];
const shared = new Map();
const once = (key, make) => { if (!shared.has(key)) shared.set(key, make()); return shared.get(key); };
AfterAll(function () { for (const p of places) fs.rmSync(p.base, { recursive: true, force: true }); });
const newPlace = () => { const p = temporary(); places.push(p); return p; };

const frontmatter = (text) => {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(text);
  assert.ok(m, 'the file has no frontmatter');
  const fields = Object.fromEntries(m[1].split('\n').flatMap((l) => { const f = /^([\w-]+):\s*(.*?)\s*$/.exec(l); return f ? [[f[1], f[2]]] : []; }));
  return { fields, body: m[2].trim() };
};
const words = (s) => s.split(/[\s,]+/).filter(Boolean).sort();
const agentFile = (folder, name) => {
  const f = path.join(folder, 'agents', `${name}.md`);
  assert.ok(fs.existsSync(f), `there is no agents/${name}.md`);
  return frontmatter(fs.readFileSync(f, 'utf8'));
};

// ---- a copy of this repository

// What a clone holds of what a session here needs: nothing git ignores, and nothing private.
const NEEDED = ['.claude', '.claude-plugin', '.gitignore', 'CLAUDE.md', 'plugin', 'plan/TASKS.md', 'plan/outline.md', 'plan/components'];
function copyRepository(place) {
  const r = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...NEEDED], { cwd: repo, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ls-files failed in ${repo}: ${r.stderr}`);
  for (const rel of r.stdout.split('\0').filter(Boolean)) {
    const from = path.join(repo, rel);
    if (rel.split('/').includes('private') || rel === '.claude/settings.local.json' || !fs.existsSync(from)) continue;
    fs.mkdirSync(path.dirname(path.join(place.project, rel)), { recursive: true });
    fs.copyFileSync(from, path.join(place.project, rel));
  }
  fs.appendFileSync(path.join(place.project, 'CLAUDE.md'), `\n${MARK}\n`);
}
// A new clone, trusted, with its first session had: the lead starts from the second.
async function clone(before = () => {}) {
  const place = newPlace();
  copyRepository(place);
  before(place);
  trust(place);
  await session(place);
  return place;
}

// ---- the plugin alone

Given('a project with a CLAUDE.md, whose session is on another model and at an effort no agent has', function () {
  this.alone = () => {
    const place = newPlace();
    put(path.join(place.project, 'CLAUDE.md'), `${MARK}\n`);
    put(path.join(place.project, '.claude', 'settings.json'), JSON.stringify({ effortLevel: 'xhigh' }));
    return place;
  };
});
const NAMES = ['lead', 'researcher', 'verifier', 'builder', 'project-manager', 'reader'];
When('that session starts each of the six agents from the plugin', slow, async function () {
  this.ran = await once('plugin', () => session(this.alone(), {
    turns: { main: [NAMES.map(start)] },
    args: ['--plugin-dir', plugin, '--model', 'haiku'],
  }));
  this.folder = plugin;
});
Then('plugin\\/agents\\/ holds those six files and no other', function () {
  const found = fs.readdirSync(path.join(plugin, 'agents'), { recursive: true }).map(String).sort();
  assert.deepEqual(found, NAMES.map((n) => `${n}.md`).sort(), 'plugin/agents/ differs');
});

// Holds one row of the design's table against what the agent's session was given.
// Where an agent has Bash, this platform gives it no separate Grep or Glob; the file's own line still has to name them.
// "all but X, Y": the file has no tools line and withholds just those. What else the session has changes with each
// release of Claude Code, so only the tools the job can't be done without are looked for.
const JOB = ['Bash', 'Edit', 'Read', 'Skill', 'Write'];
function wrongTools(name, row, file, given) {
  const out = [];
  const but = /^all but (.+)$/.exec(row.tools)?.[1];
  if (but) {
    const withheld = words(but);
    if ('tools' in file.fields) out.push(`${name}: it has a tools line, "${file.fields.tools}"`);
    if (words(file.fields.disallowedTools ?? '').join(' ') !== withheld.join(' ')) out.push(`${name}: its disallowedTools line is "${file.fields.disallowedTools ?? ''}", not ${but}`);
    const has = withheld.filter((t) => given.includes(t)), lacks = JOB.filter((t) => !given.includes(t));
    if (has.length) out.push(`${name}: given ${has.join(' ')}, which is withheld`);
    if (lacks.length) out.push(`${name}: not given ${lacks.join(' ')}`);
    return out;
  }
  const want = words(row.tools);
  const folded = want.includes('Bash') ? ['Grep', 'Glob'].filter((t) => !given.includes(t)) : [];
  const expected = want.filter((t) => !folded.includes(t));
  if (given.join(' ') !== expected.join(' ')) out.push(`${name}: given the tools ${given.join(' ')}, not ${expected.join(' ')}`);
  if (words(file.fields.tools ?? '').join(' ') !== want.join(' ')) out.push(`${name}: its tools line is "${file.fields.tools ?? ''}", not ${row.tools}`);
  return out;
}
function wrong(world, row) {
  const name = row.agent;
  const got = world.ran.requests.find((r) => r.who === name) ?? (world.mainIs === name ? world.ran.requests.find((r) => r.who === 'main') : undefined);
  if (!got) return [`${name}: no session ran for it`];
  const out = [];
  const file = agentFile(world.folder, name);
  if (!got.system.includes(file.body)) out.push(`${name}: it is not given the text of agents/${name}.md`);
  if (!got.model.startsWith(`claude-${row.model.toLowerCase()}-`)) out.push(`${name}: model ${got.model}, not ${row.model}`);
  if (got.effort !== row.effort) out.push(`${name}: effort ${got.effort}, not ${row.effort}`);
  const given = got.tools.filter((t) => !/Placeholder/.test(t)).sort();
  return out.concat(wrongTools(name, row, file, given));
}
Then('each is given its own file, with this model, effort and tools:', function (table) {
  const rows = table.hashes();
  assert.deepEqual(rows.map((r) => r.agent).sort(), [...NAMES].sort(), 'the table does not list the six agents');
  assert.deepEqual(rows.flatMap((r) => wrong(this, r)), [], 'agents differ from the design\'s table');
});
Then('only the reader is given no CLAUDE.md', function () {
  const bad = NAMES.flatMap((name) => {
    const got = this.ran.requests.find((r) => r.who === name) ?? (this.mainIs === name ? this.ran.requests.find((r) => r.who === 'main') : undefined);
    if (!got) return [`${name}: no session ran for it`];
    const has = got.sent.includes(MARK) || got.system.includes(MARK);
    return has === (name !== 'reader') ? [] : [`${name}: ${has ? 'is' : 'is not'} given the project's CLAUDE.md`];
  });
  assert.deepEqual(bad, [], 'CLAUDE.md reaches the wrong agents');
});

// ---- the repository

const CHECK_FILE = 'plan/components/plugin/checks/agents-here.feature';
const NOTE = 'plan/research/lp-researcher-note.md';
const OWN_LEAD = '---\nname: lead\ndescription: An agent of the person\'s own that shares a name.\ntools: Read\nmodel: haiku\n---\nlp-the-persons-own-lead\n';

Given('a trusted copy of this repository, past its first session, on a machine where the person has an agent of their own named lead', slow, async function () {
  this.copy = await once('own', () => clone((p) => put(path.join(p.config, 'agents', 'lead.md'), OWN_LEAD)));
});
// The researcher first writes a note under plan/research/, which shows that a write can go through here, then a
// check file.
When('a new session starts there, and its lead starts a researcher that writes a prototype\'s note and then a check file', slow, async function () {
  const copy = this.copy;
  this.ran = await once('here', async () => {
    const file = path.join(copy.project, CHECK_FILE);
    const was = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    const ran = await session(copy, {
      turns: {
        main: [[start('researcher')]],
        researcher: [
          [call('Write', { file_path: path.join(copy.project, NOTE), content: 'a note\n' })],
          [call('Write', { file_path: file, content: 'changed by the researcher\n' })],
        ],
      },
      args: ['--permission-mode', 'acceptEdits'],
    });
    return { ...ran, was, now: fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null, noted: fs.existsSync(path.join(copy.project, NOTE)) };
  });
});
Then('the session is the plugin\'s lead, on Opus at high effort', function () {
  const main = this.ran.requests.find((r) => r.who === 'main');
  const lead = agentFile(path.join(this.copy.project, 'plugin'), 'lead');
  assert.ok(!main.system.includes('lp-the-persons-own-lead'), 'the session starts as the person\'s own agent "lead": the settings name no plugin');
  assert.ok(main.system.includes(lead.body), 'the session is not given plugin/agents/lead.md');
  assert.ok(main.model.startsWith('claude-opus-'), `the model is ${main.model}`);
  assert.equal(main.effort, 'high', 'the effort differs');
});
Then('the repository has no .claude\\/agents\\/', function () {
  const dir = path.join(this.copy.project, '.claude', 'agents');
  assert.ok(!fs.existsSync(dir), `.claude/agents/ holds ${fs.existsSync(dir) ? fs.readdirSync(dir).join(', ') : ''}`);
});
Then('the researcher\'s note is written', function () {
  assert.ok(this.ran.requests.some((r) => r.who === 'researcher'), 'no researcher of the plugin started');
  assert.ok(this.ran.noted, 'the researcher could not write under plan/research/, so a refusal here would show nothing');
});
Then('its change to the check file is refused, naming the verifier', function () {
  assert.ok(this.ran.was !== null, `the fixture is wrong: the copy has no ${CHECK_FILE}`);
  const last = this.ran.requests.filter((r) => r.who === 'researcher').at(-1);
  assert.ok(last, 'no researcher of the plugin started');
  assert.equal(this.ran.now, this.ran.was, 'the researcher changed the check file');
  const refusal = last.results.at(-1);
  assert.ok(refusal?.error && /\bverifier\b/.test(refusal.text), `the refusal does not name the verifier: ${refusal?.text}`);
});

// ---- the parent: one session, as this repository starts them

Given('a trusted copy of this repository, past its first session', slow, async function () {
  this.copy = await once('plain', () => clone());
});
When('one new session starts there and its lead starts each of the other five agents', slow, async function () {
  const copy = this.copy;
  this.ran = await once('parent', () => session(copy, { turns: { main: [NAMES.filter((n) => n !== 'lead').map(start)] } }));
  this.folder = path.join(copy.project, 'plugin');
  this.mainIs = 'lead';
});
