// What a starting lead is told is new in the plugin, run through hooks.json on a copy of the plugin whose version
// and notes are made up, so that no scenario depends on the real ones.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { plugin, environment, write, files, list } from './project.mjs';
import { runHooks, hookEnvironment, texts, failedRuns, refusals, shown } from './hooks.mjs';

const slow = { timeout: 60000 };
const here = path.dirname(fileURLToPath(import.meta.url));
const BEFORE = path.join(here, 'hooks-before-news.json');
const LEAD = 'leading-projects:lead';

// ---- the copy of the plugin

const inCopy = (world, ...parts) => path.join(world.shipped, ...parts);
const notesFile = (world) => inCopy(world, 'whats-new.md');
const manifest = (from) => path.join(from, '.claude-plugin', 'plugin.json');

// As numbers, part by part: 0.10.0 is newer than 0.9.0.
function compare(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}
const section = (v, body = `Visitors will notice the change marked [news ${v}].\n\nTake the step marked [do ${v}].`) => ({ version: v, body });

Given('a copy of the plugin whose notes have sections for {string}', function (versions) {
  this.shipped = path.join(this.base, 'copy-of-plugin');
  fs.cpSync(plugin, this.shipped, { recursive: true });
  this.sections = list(versions).map((v) => section(v));
});
// The version is raised, or put back, and the notes are those that version ships: none of a later one.
Given('the plugin is at version {string}', function (version) {
  const m = JSON.parse(fs.readFileSync(manifest(this.shipped), 'utf8'));
  fs.writeFileSync(manifest(this.shipped), JSON.stringify({ ...m, version }, null, 2));
  const had = this.sections.filter((s) => compare(s.version, version) <= 0).sort((a, b) => compare(b.version, a.version));
  fs.writeFileSync(notesFile(this), `# What is new\n\n${had.map((s) => `## ${s.version}\n\n${s.body}\n`).join('\n')}`);
});
const filler = (length) => Array.from({ length: Math.ceil(length / 75) }, (_, i) => `- Line ${i} says more about what visitors and hosts will see at the desk.`).join('\n').slice(0, length);
const LONG = {
  'twelve sections of 1500 characters': () => Array.from({ length: 12 }, (_, i) => `0.${12 - i}.0`)
    .map((v) => section(v, `[news ${v}]\n${filler(1500)}\n[do ${v}]`)),
  'a newest section of 30000 characters': () => [section('0.12.0', `[news 0.12.0]\n${filler(30000)}\n[do 0.12.0]`), section('0.11.0')],
};
Given(/^the notes are instead (twelve sections of 1500 characters|a newest section of 30000 characters)$/, function (which) {
  this.sections = LONG[which]();
});

// ---- the projects, made by the copy's own setup

function setUp(world) {
  const r = spawnSync(process.execPath, [inCopy(world, 'skills', 'leading-projects', 'scripts', 'setup.mjs'), world.root], { cwd: world.root, encoding: 'utf8', env: environment(world), timeout: 30000 });
  assert.equal(r.status, 0, `setup did not run: ${r.stdout}${r.stderr}`);
  assert.ok(fs.existsSync(path.join(world.root, 'plan', 'templates', 'design.md')), 'the fixture is wrong: setup wrote no forms');
}
Given('a project set up with every form', slow, function () { setUp(this); });
Given('a project set up by an earlier version, without the form {string}', slow, function (name) {
  setUp(this);
  fs.rmSync(path.join(this.root, 'plan', 'templates', name));
});
Given('a project set up with every form, one of them changed by the project', slow, function () {
  setUp(this);
  fs.appendFileSync(path.join(this.root, 'plan', 'templates', 'question.md'), '\nA line this project added.\n');
});
Given('a project with a plan folder and no folder of forms', function () {
  write(this, 'plan/outline.md', '# Outline\n\n## 1. Introduction and goals\nA visitor desk.\n');
});
Given('two projects, each set up with every form', slow, function () {
  this.projects = ['visitor-desk-north', 'visitor-desk-south'].map((name) => path.join(this.base, name));
  for (const root of this.projects) {
    fs.mkdirSync(root);
    this.root = root;
    setUp(this);
  }
  this.asSetUp = this.projects.map((root) => files(root));
});

// ---- starts

function start(world, source, agent = LEAD, more = {}) {
  const input = { hook_event_name: 'SessionStart', session_id: `s-${(world.sessions = (world.sessions ?? 0) + 1)}`, cwd: world.root, source, ...(agent ? { agent_type: agent } : {}), ...more };
  input.transcript_path = path.join(world.base, 'machine', 'home', '.claude', 'projects', 'p', `${input.session_id}.jsonl`);
  world.hooks = runHooks(world, 'SessionStart', source, JSON.stringify(input));
  (world.starts ??= []).push(...world.hooks);
  return world.hooks;
}
When('a new session of the lead starts', slow, function () { start(this, 'startup'); });
When('a new session of the lead starts, from {string}', slow, function (source) { start(this, source); });
When('a session run as another agent starts', slow, function () { start(this, 'startup', 'claude'); });
When('a session run as no agent starts', slow, function () { start(this, 'startup', null); });
When('the lead\'s session starts again after a compaction', slow, function () { start(this, 'compact'); });
When('an agent of the lead\'s session starts again after a compaction', slow, function () {
  start(this, 'compact', 'leading-projects:builder', { agent_id: 'a1' });
});
When('a new session of the lead starts in each project', slow, function () {
  for (const root of this.projects) {
    this.root = root;
    start(this, 'startup');
  }
});

// ---- what is told

const given = (world) => texts(world.hooks).join('\n');
const changes = (text) => [...text.matchAll(/\[news (\d+\.\d+\.\d+)\]/g)].map((m) => m[1]);
function toldChanges(world, versions) {
  const text = given(world);
  assert.deepEqual(changes(text), list(versions), `the sections given are not those of ${versions}, in that order${shown(world.hooks)}`);
  for (const v of list(versions)) assert.ok(text.includes(`[do ${v}]`), `the section for ${v} is not given whole${shown(world.hooks)}`);
}
Then('the lead is told the changes of {string}, newest first, and no others', function (versions) { toldChanges(this, versions); });
Then('it is told to tell the person in its opening', function () {
  const text = given(this);
  assert.match(text, /\btell\b/i, `the lead is not told to tell the person${shown(this.hooks)}`);
  assert.match(text, /\bopening\b|\bfirst (message|reply|answer|words)\b|\bopens? (by|with)\b|\bgreet/i, `the lead is not told to say it in its opening${shown(this.hooks)}`);
});
Then('it is told that the project needs setup run again, and to offer to have it done', function () {
  const text = given(this);
  assert.match(text, /\bsetup\b[^.\n]{0,80}\bagain\b|\bre-?run[^.\n]{0,40}\bsetup\b/i, `it is not told that setup has to run again${shown(this.hooks)}`);
  assert.match(text, /\boffer/i, `the lead is not told to offer to have it done${shown(this.hooks)}`);
});
Then('nothing is said of running setup again', function () {
  assert.doesNotMatch(given(this), /\bset[- ]?up\b/i, `setup is spoken of, though no form is missing${shown(this.hooks)}`);
});

// ---- the limit

Then('every text given at that start is within 10000 characters', function () {
  const all = texts(this.hooks);
  assert.ok(all.length, `nothing is given${shown(this.hooks)}`);
  for (const t of all) assert.ok(t.length <= 10000, `a text is ${t.length} characters, and Claude Code would cut it`);
});
Then('the newest section is given, at least {int} in all, newest first, with none passed over', function (least) {
  const got = changes(given(this));
  assert.deepEqual(got, this.sections.map((s) => s.version).slice(0, got.length), `the sections given are not the newest, in order: ${got.join(', ')}`);
  assert.ok(got.length >= least, `only ${got.length} sections are given, and ${least} or more fit: ${got.join(', ') || '(none)'}`);
});
Then('it names whats-new.md for the rest', function () {
  assert.ok(given(this).includes('whats-new.md'), `what was left out is not said to be in whats-new.md:\n${given(this).slice(0, 600)}`);
});

// ---- what is kept

const dataFolder = (world) => hookEnvironment(world, world.shipped, world.root).CLAUDE_PLUGIN_DATA;
const under = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const f = path.join(dir, e.name);
  return e.isDirectory() ? [...under(f), f] : [f];
});
Then('the plugin\'s data folder holds a small file for each project, with {string} and nothing that names the project', function (version) {
  const dir = dataFolder(this);
  const kept = under(dir).filter((f) => fs.statSync(f).isFile());
  assert.equal(kept.length, this.projects.length, `not one file for each project: ${kept.map((f) => path.relative(dir, f)).join(', ') || '(none)'}`);
  const all = kept.map((f) => fs.readFileSync(f, 'utf8'));
  for (const [i, f] of kept.entries()) {
    const name = path.relative(dir, f), both = `${name}\n${all[i]}`;
    assert.ok(all[i].includes(version), `${name} does not hold ${version}: ${all[i]}`);
    assert.ok(all[i].length <= 200, `${name} holds ${all[i].length} characters, more than a version and a hash`);
    assert.ok(!both.includes('visitor-desk') && !both.includes(path.basename(this.base)), `${name} names the project's folder: ${all[i]}`);
    assert.match(both, /[0-9a-f]{12}/i, `${name} has no hash of the project's folder: ${all[i]}`);
  }
});
Then('no file of either project has changed', function () {
  assert.deepEqual(this.projects.map((root) => files(root)), this.asSetUp, 'a start changed a file of a project');
});
When('everything in the plugin\'s data folder is {int} days old', function (days) {
  const then = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const all = under(dataFolder(this));
  assert.ok(all.length, 'nothing is kept in the data folder');
  for (const f of all) fs.utimesSync(f, then, then);
});
Then('a new session of the lead in each project is told the changes of {string}, and the next one nothing', slow, function (versions) {
  for (const root of this.projects) {
    this.root = root;
    start(this, 'startup');
    toldChanges(this, versions);
    start(this, 'startup');
    assert.equal(given(this), '', `the same project is told twice${shown(this.hooks)}`);
  }
});

// ---- notes that can't be read

Given('the plugin\'s notes cannot be read', function () {
  fs.chmodSync(notesFile(this), 0o000);
  (this.shut ??= []).push(notesFile(this));
  assert.throws(() => fs.readFileSync(notesFile(this)), 'the file can still be read, so this run cannot make the error (is it run as root?)');
});
Given('the plugin\'s notes can be read again', function () { fs.chmodSync(notesFile(this), 0o644); });

// ---- an older hooks.json

When('a session that has the hooks.json from before starts, is cleared and is resumed', slow, function () {
  const wired = inCopy(this, 'hooks', 'hooks.json');
  const now = fs.readFileSync(wired, 'utf8');
  fs.copyFileSync(BEFORE, wired);
  this.starts = [];
  for (const source of ['startup', 'clear', 'resume']) start(this, source);
  fs.writeFileSync(wired, now);
});
Then('in all of those starts the lead was told the changes of {string} just once, and nothing failed', function (versions) {
  assert.deepEqual(failedRuns(this.starts), [], `a hook failed${shown(this.starts)}`);
  assert.deepEqual(refusals(this.starts), [], `something was blocked${shown(this.starts)}`);
  assert.deepEqual(this.starts.map((r) => r.json?.systemMessage).filter(Boolean), [], `a warning was shown${shown(this.starts)}`);
  assert.deepEqual(changes(texts(this.starts).join('\n')), list(versions), `not told just once${shown(this.starts)}`);
});

// ---- the real notes

const headings = () => {
  const f = path.join(plugin, 'whats-new.md');
  assert.ok(fs.existsSync(f), 'the plugin has no whats-new.md');
  const found = fs.readFileSync(f, 'utf8').split(/\r?\n/).filter((l) => /^##(?!#)/.test(l));
  assert.ok(found.length, 'whats-new.md has no section');
  return found;
};
const versionsOf = () => headings().map((l) => {
  const m = /^## (\d+\.\d+\.\d+)$/.exec(l);
  assert.ok(m, `a heading is not a version alone: "${l}"`);
  return m[1];
});
Then('each {string} heading of the plugin\'s own whats-new.md is a version alone, newest first', function (mark) {
  assert.equal(mark, '##');
  const found = versionsOf();
  for (let i = 1; i < found.length; i++) assert.ok(compare(found[i - 1], found[i]) > 0, `${found[i]} comes after ${found[i - 1]}, which is not newer`);
});
Then('none of them is newer than the version of the plugin\'s own plugin.json', function () {
  const { version } = JSON.parse(fs.readFileSync(manifest(plugin), 'utf8'));
  for (const v of versionsOf()) assert.ok(compare(v, version) <= 0, `a section is for ${v}, and the plugin is at ${version}`);
});
Then('among them are {string}', function (wanted) {
  const found = versionsOf();
  for (const v of list(wanted)) assert.ok(found.includes(v), `there is no section for ${v}`);
});
