// Runs the hooks as Claude Code does: every command hooks.json gives for the event, where its matcher fits, with
// the event's JSON on stdin. Nothing here calls hook.mjs by name, so a hook that isn't wired up fails.
//   refused   exit 2, or a "deny", "ask" or "block" decision
//   warning   a systemMessage, which Claude Code shows the person
//   told      what reaches the session's or the agent's context
import { Given, When, Then, After } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { plugin, shipped, environment, write } from './project.mjs';
import { build } from './fixtures.mjs';

const PURPOSE = 'A visitor desk that greets each caller and tells their host they have arrived.';
const LATER = 'The desk runs on one shared tablet.';
const slow = { timeout: 60000 };

Given('the hooks have a planned project', function () {
  build(this, [
    { box: 'The desk service', in: 'desk', under: 'top', key: 'desk' },
    { box: 'Visitors sign in', in: 'desk', key: 'signin' },
    { box: 'A name is recorded', in: 'desk', under: 'Visitors sign in', key: 'name', ticked: 'x' },
    { box: 'A badge is printed', in: 'desk', under: 'Visitors sign in', key: 'badge' },
    { box: 'A host is told', in: 'desk', under: 'Visitors sign in', key: 'host' },
  ]);
  write(this, 'plan/outline.md', `# Outline\n\n## 1. Introduction and goals\n${PURPOSE}\n\n## 2. Constraints\n${LATER}\n`);
});
Given('the hooks have a project with no plan', function () { write(this, 'README.md', '# A project\n'); });
Given('the hooks cannot read {string}', function (rel) {
  const f = path.join(this.root, rel);
  fs.chmodSync(f, 0o000);
  (this.shut ??= []).push(f);
  assert.throws(() => fs.readFileSync(f), 'the file can still be read, so this run cannot make the error (is it run as root?)');
});
// A folder has to be opened as one again, or the scenario's folder can't be removed.
After(function () { for (const f of this.shut ?? []) if (fs.existsSync(f)) fs.chmodSync(f, fs.statSync(f).isDirectory() ? 0o755 : 0o644); });

// ---- running the hooks

// A matcher as Claude Code reads it: none or "*" fits all; plain names separated by | are exact; else a pattern.
const fits = (matcher, value) => !matcher || matcher === '*'
  || (/^[\w\- ,|]+$/.test(matcher) ? matcher.split(/[|,]/).map((s) => s.trim()).includes(value) : new RegExp(matcher).test(value));
const config = (from = plugin) => JSON.parse(fs.readFileSync(path.join(from, 'hooks', 'hooks.json'), 'utf8')).hooks ?? {};

export function runHooks(world, event, matched, stdin) {
  const opened = world.opened ?? world.root;
  const from = shipped(world);
  const env = environment(world, { CLAUDE_PROJECT_DIR: opened, CLAUDE_PLUGIN_ROOT: from });
  const sub = (s) => String(s).replaceAll('${CLAUDE_PLUGIN_ROOT}', from);
  return (config(from)[event] ?? []).filter((g) => matched === null || fits(g.matcher, matched)).flatMap((g) => g.hooks ?? []).map((h) => {
    const options = { cwd: opened, input: stdin, encoding: 'utf8', env, timeout: 20000 };
    const r = h.args
      ? spawnSync(h.command === 'node' ? process.execPath : sub(h.command), h.args.map(sub), options)
      : spawnSync(sub(h.command), [], { ...options, shell: true });
    const last = h.args?.at(-1);
    let json = null;
    try { json = JSON.parse((r.stdout ?? '').trim()); } catch { /* plain text */ }
    return { event, name: last && !last.includes('/') ? last : null, status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '', json };
  });
}

export const shown = (runs) => `\n--- the hooks answered ---\n${runs.map((r) => `exit ${r.status}: ${`${r.stdout}${r.stderr}`.trim() || '(nothing)'}`).join('\n') || '(no hook in hooks.json fits this)'}`;
export const refusals = (runs) => runs.flatMap((r) => {
  const d = r.json?.hookSpecificOutput;
  if (r.status === 2) return [r.stderr];
  if (['deny', 'ask'].includes(d?.permissionDecision)) return [d.permissionDecisionReason ?? ''];
  if (r.json?.decision === 'block' || r.json?.continue === false) return [r.json.reason ?? r.json.stopReason ?? ''];
  return [];
});
const warnings = (runs) => runs.map((r) => r.json?.systemMessage).filter(Boolean);
export const failedRuns = (runs) => runs.filter((r) => r.status !== 0 && r.status !== 2);
// On SessionStart plain output is context too; on SubagentStart only additionalContext is.
const told = (runs) => runs.map((r) => r.json?.hookSpecificOutput?.additionalContext
  ?? (r.event === 'SessionStart' && !r.json ? r.stdout : '')).join('\n').trim();

// ---- sessions and agents starting

When('a session starts, from {string}', slow, function (source) {
  this.hooks = runHooks(this, 'SessionStart', source, JSON.stringify({ hook_event_name: 'SessionStart', session_id: 's1', cwd: this.root, source, agent_type: 'leading-projects:lead' }));
});
When('the agent {string} starts', slow, function (type) {
  this.hooks = runHooks(this, 'SubagentStart', type, JSON.stringify({ hook_event_name: 'SubagentStart', session_id: 's1', cwd: this.root, agent_id: 'a1', agent_type: type }));
});

Then('it is told the purpose of the project', function () {
  const text = told(this.hooks);
  assert.ok(text.includes(PURPOSE), `the purpose is not given${shown(this.hooks)}`);
  assert.ok(!text.includes(LATER), `more than the outline's first section is given${shown(this.hooks)}`);
});
Then('it is told a command that runs report, and the command works', slow, function () {
  const m = /\bnode\s+(?:"([^"\n]*tasks\.mjs)"|'([^'\n]*tasks\.mjs)'|([^\s"'`]*tasks\.mjs))\s+report\b/.exec(told(this.hooks));
  assert.ok(m, `no command of the form "node .../tasks.mjs report" is given${shown(this.hooks)}`);
  const r = spawnSync(process.execPath, [m[1] ?? m[2] ?? m[3], 'report'], { cwd: this.root, encoding: 'utf8', env: environment(this), timeout: 20000 });
  assert.equal(r.status, 0, `the command given does not run: ${r.stderr}`);
  assert.ok(r.stdout.includes('[x] A name is recorded'), `the command given does not report this project:\n${r.stdout}`);
});
Then('it is told nothing', function () {
  assert.deepEqual(failedRuns(this.hooks), [], `a hook failed${shown(this.hooks)}`);
  assert.equal(told(this.hooks), '', `something was added to its context${shown(this.hooks)}`);
  assert.deepEqual(warnings(this.hooks), [], `a warning was shown${shown(this.hooks)}`);
});

// ---- writes and edits

// Who calls: a plugin agent has an agent_id and its agent_type; the main session has no agent_id.
const WHO = {
  'the person': {},
  'the main session as builder': { agent_type: 'leading-projects:builder' },
  "another plugin's builder": { agent_type: 'other-plugin:builder', agent_id: 'a2' },
};
function whoIs(name) {
  if (WHO[name]) return WHO[name];
  assert.ok(['builder', 'researcher', 'verifier', 'project-manager'].includes(name), `no such caller: ${name}`);
  return { agent_type: `leading-projects:${name}`, agent_id: 'a1' };
}
// Joined by hand, so that a ".." inside a path reaches the hook as written.
const full = (world, rel) => (rel.startsWith('../') ? path.resolve(world.root, rel) : `${world.given ?? world.root}/${rel}`);
const lineBreaks = (s) => s.replace(/\\n/g, '\n');
const now = (world, rel) => fs.readFileSync(path.join(world.root, rel), 'utf8');
const holds = (world, rel, text) => assert.ok(now(world, rel).replace(/\r\n/g, '\n').includes(text), `the fixture is wrong: ${rel} does not hold "${text}"`);

function state(world, dir = world.base, acc = {}) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isSymbolicLink() || world.shut?.includes(f)) continue;
    if (e.isDirectory()) state(world, f, acc);
    else acc[path.relative(world.base, f)] = fs.readFileSync(f, 'utf8');
  }
  return acc;
}
function call(world, who, tool, input) {
  world.before = state(world);
  world.hooks = runHooks(world, 'PreToolUse', tool, JSON.stringify({ hook_event_name: 'PreToolUse', session_id: 's1', cwd: world.opened ?? world.root, tool_name: tool, tool_input: input, ...whoIs(who) }));
}

// Each word is "real" or "symlink": how CLAUDE_PROJECT_DIR names the project, and how the tool names the file.
Given('the project is opened by its {word} path and files are given by their {word} path', function (opened, given) {
  const link = path.join(this.base, 'link');
  fs.symlinkSync(this.root, link, 'dir');
  const by = { real: this.root, symlink: link };
  this.opened = by[opened];
  this.given = by[given];
});

When('the hooks see {string} write {string}', slow, function (who, rel) { call(this, who, 'Write', { file_path: full(this, rel), content: 'x\n' }); });
When('the hooks see {string} edit {string}', slow, function (who, rel) { call(this, who, 'Edit', { file_path: full(this, rel), old_string: 'a', new_string: 'b' }); });
When('the hooks see {string} notebook-edit {string}', slow, function (who, rel) { call(this, who, 'NotebookEdit', { notebook_path: full(this, rel), new_source: 'x\n' }); });
// The strings are given as a session reads them, without the carriage returns a file may hold.
When('the hooks see {string} edit {string}, replacing {string} with {string}', slow, function (who, rel, from, to) {
  const [a, b] = [lineBreaks(from), lineBreaks(to)];
  holds(this, rel, a);
  call(this, who, 'Edit', { file_path: full(this, rel), old_string: a, new_string: b });
});
When('the hooks see {string} write {string} with {string} replaced by {string}', slow, function (who, rel, from, to) {
  holds(this, rel, lineBreaks(from));
  call(this, who, 'Write', { file_path: full(this, rel), content: now(this, rel).replace(lineBreaks(from), () => lineBreaks(to)) });
});
When('the hooks see {string} write {string} holding:', slow, function (who, rel, doc) { call(this, who, 'Write', { file_path: full(this, rel), content: `${doc}\n` }); });

Then('the hooks let it through', function () {
  const r = this.hooks;
  assert.ok(r.length, `no hook in hooks.json sees this tool${shown(r)}`);
  assert.deepEqual(refusals(r), [], `it was refused${shown(r)}`);
  assert.deepEqual(failedRuns(r), [], `a hook failed${shown(r)}`);
  assert.deepEqual(warnings(r), [], `it went through with a warning${shown(r)}`);
});
function refused(world) {
  const reasons = refusals(world.hooks);
  assert.ok(reasons.length, `it was not refused${shown(world.hooks)}`);
  assert.deepEqual(state(world), world.before, `the hook refused and changed a file${shown(world.hooks)}`);
  return reasons.join('\n');
}
// A role's name of two words may be written with a hyphen or a space.
const named = (why, role) => new RegExp(`\\b${role.replace('-', '[- ]')}\\b`, 'i').test(why);
Then('the hooks refuse it, naming the {word}', function (role) {
  const why = refused(this);
  assert.ok(named(why, role), `the refusal does not name the ${role}:\n${why}`);
});
Then('the hooks refuse the tick, saying that a check ticks a box and how to run one', function () {
  const why = refused(this);
  assert.ok(/check/i.test(why) && /tick/i.test(why), `the refusal does not say that a check ticks a box:\n${why}`);
  assert.ok(/tasks\.mjs["'`]?\s+check\s+["'{]/.test(why), `the refusal does not give \`tasks.mjs check "{statement}"\`:\n${why}`);
});

// The command as it is printed, which PowerShell reads as sh does when the statement holds nothing either expands.
const COMMAND = /node\s+"[^"\n]*tasks\.mjs"\s+check\s+"(?:[^"\\\n]|\\.)*"/;
function commandGiven(world) {
  const why = refused(world);
  const m = COMMAND.exec(why);
  assert.ok(m, `the refusal gives no command of the form node "..." check "..."\n${why}`);
  return m[0];
}
Then('the refusal gives the command check with the statement {string}', function (statement) {
  const command = commandGiven(this);
  assert.ok(command.endsWith(`tasks.mjs" check "${statement}"`), `the command is not check "${statement}": ${command}`);
});
When('the command the refusal gives is run in sh from the project\'s folder', slow, function () {
  const command = commandGiven(this);
  fs.rmSync(this.log, { force: true });
  const r = spawnSync('sh', ['-c', command], { cwd: this.root, encoding: 'utf8', env: environment(this), timeout: 30000 });
  this.run = { status: r.status, out: `${r.stdout}${r.stderr}`, command };
});

// ---- a hook that fails

function warnsOfFailure(runs, cause) {
  assert.ok(runs.length, `no hook in hooks.json fits${shown(runs)}`);
  assert.ok(runs.every((r) => r.status === 0), `a hook did not exit 0${shown(runs)}`);
  assert.deepEqual(refusals(runs), [], `a hook refused on its own failure${shown(runs)}`);
  const said = warnings(runs);
  assert.ok(said.length, `no warning is shown${shown(runs)}`);
  const which = runs.flatMap((r) => [r.event, r.name]).filter(Boolean);
  assert.ok(said.some((s) => which.some((w) => s.includes(w))), `the warning does not say which hook failed (${which.join(' or ')})${shown(runs)}`);
  assert.ok(said.some((s) => cause.test(s)), `the warning does not say why${shown(runs)}`);
}
When('every hook in hooks.json is given input that is not JSON', slow, function () {
  const events = Object.keys(config());
  for (const e of ['SessionStart', 'SubagentStart', 'PreToolUse']) assert.ok(events.includes(e), `hooks.json wires no ${e} hook`);
  this.each = events.map((e) => runHooks(this, e, null, 'not json {'));
});
Then('each lets the action through, warning which hook failed and why', function () {
  for (const runs of this.each) for (const r of runs) warnsOfFailure([r], /JSON|parse|Unexpected/i);
});
Then('the hooks let it through, warning which hook failed and why', function () {
  warnsOfFailure(this.hooks, /EACCES|EPERM|permission|(can ?not|can't|could not|unable to) (be )?read/i);
});
