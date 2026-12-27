// The reading refusal: agents read design pages, try to change files, are resumed, compacted and sent messages,
// each fed to every hook hooks.json registers for the event, in the form Claude Code gives it (see
// plan/research/compaction-setting-and-events/). Nothing here knows where or how the hook keeps what it keeps.
// What the research doesn't record was seen with its stand-in, on Claude Code 2.1.358: PostToolUse of Write and
// Edit, the send's type and content, and the fields of an agent's note beside its name.
//   "builder", "builder 2", "verifier", "project-manager"   an agent of the plugin, with its own agent_id
//   "builder in another session"                           the same agent_id as "builder", in another session
//   "the person", "the main session as {role}"             no agent_id
// A file's path is from the project's folder; a worktree's is that of the worktree and then the file's in it.
// A change that no hook refuses is made, as Claude Code would make it, and PostToolUse follows.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { write, readFile, list, plugin } from './project.mjs';
import { runHooks, runHooksAtOnce, refusals, failedRuns, shown, state, machine, configFolder } from './hooks.mjs';

const slow = { timeout: 60000 };
const pageFile = (name) => `plan/design/${name}.md`;

// A session keeps the hooks.json it started with, while the script that calls can change under it by an update.
// hooks-before-lock.json is the hooks.json as it was before the reading lock.
Given('the session loaded its hooks before the reading lock existed', function () {
  this.shipped = path.join(this.base, 'plugin');
  fs.cpSync(plugin, this.shipped, { recursive: true });
  fs.copyFileSync(new URL('hooks-before-lock.json', import.meta.url), path.join(this.shipped, 'hooks', 'hooks.json'));
});

// ---- the project

// A title and then one rule to a line, so that a part of the page is a part of what it says.
const rules = (name, count) => [`# ${name}`, ...Array.from({ length: count - 1 }, (_, i) => `Rule ${i + 2} of ${name}.`)].join('\n');
Given('the design page {string} has {int} lines', function (name, count) { write(this, pageFile(name), `${rules(name, count)}\n`); });
Given('the design page {string} has {int} lines and no newline at the end', function (name, count) { write(this, pageFile(name), rules(name, count)); });

// Where a statement is defined, and a line added right under its heading; a component's own is at the top.
function underHeading(world, statement, line) {
  const b = world.boxes.get(statement);
  assert.ok(b, `the fixture has no box "${statement}"`);
  const rel = `plan/components/${b.in}/README.md`;
  const lines = readFile(world, rel).split('\n');
  const at = lines.findIndex((l) => l === `# ${statement}` || l === `## ${statement}`);
  assert.ok(at >= 0, `the fixture is wrong: ${rel} has no heading "${statement}"`);
  let end = at + 1;
  while (end < lines.length && !lines[end].startsWith('#')) end++;
  const rest = lines.slice(at + 1, end).filter((l) => !(line.startsWith('- Check:') && l.startsWith('- Check:')));
  lines.splice(at + 1, end - at - 1, line, ...rest);
  write(world, rel, lines.join('\n'));
}
Given('the definition of {string} links the design page {string}', function (statement, name) {
  const [page, anchor] = name.split('#');
  underHeading(this, statement, `- Design: [The ${page} page](../../design/${page}.md${anchor ? `#${anchor}` : ''})`);
});
Given('the Check line of {string} names {string}', function (statement, file) {
  underHeading(this, statement, `- Check: \`npx cucumber-js --strict ${file}\``);
});
Given('the design pages are taken away', function () { fs.rmSync(path.join(this.root, 'plan', 'design'), { recursive: true, force: true }); });
// The files in it can still be opened and written by name.
Given('the hooks cannot list the folder {string}', function (rel) {
  const d = path.join(this.root, rel);
  fs.chmodSync(d, 0o333);
  (this.shut ??= []).push(d);
  assert.throws(() => fs.readdirSync(d), 'the folder can still be listed, so this run cannot make the error (is it run as root?)');
});

// ---- a worktree's own copy of the plan, made to differ from the project's

Given('in the worktree {string}, the design page {string} has {int} lines', function (copy, name, count) {
  write(this, `${copy}/${pageFile(name)}`, `${rules(name, count)}\n`);
});
Given('in the worktree {string}, every Design link to {string} now links {string}', function (copy, from, to) {
  const rel = `${copy}/plan/components/desk/README.md`;
  const text = readFile(this, rel);
  assert.ok(text.includes(`design/${from}.md`), `the fixture is wrong: ${rel} links no ${from}`);
  write(this, rel, text.replaceAll(`design/${from}.md`, `design/${to}.md`));
});

Given('{string} is a link to the folder {string}', function (link, folder) {
  fs.mkdirSync(path.join(this.root, folder), { recursive: true });
  fs.mkdirSync(path.dirname(path.join(this.root, link)), { recursive: true });
  fs.symlinkSync(path.join(this.root, folder), path.join(this.root, link), 'dir');
});

// ---- who does it

export function sessionOf(world, elsewhere) {
  world.sessions ??= [randomUUID(), randomUUID()];
  return world.sessions[elsewhere ? 1 : 0];
}
const newAgentId = () => `a${randomBytes(8).toString('hex')}`;
const transcript = (world, session) => path.join(configFolder(world), 'projects', 'p', `${session}.jsonl`);
const cwd = (world) => world.opened ?? world.root;
// A worktree beside the project is named without the "..", as Claude Code gives a full path.
const given = (world, rel) => (rel.startsWith('../') ? path.resolve(world.root, rel) : `${world.given ?? world.root}/${rel}`);
export const common = (world, session) => ({ session_id: session, transcript_path: transcript(world, session), cwd: cwd(world), prompt_id: 'p1' });
export const who = (a) => ({ ...(a.agent_id && { agent_id: a.agent_id }), ...(a.agent_type && { agent_type: a.agent_type }) });

// What Claude Code notes about each agent of a session, where a send by name is looked up.
function note(world, a) {
  const dir = path.join(transcript(world, a.session).replace(/\.jsonl$/, ''), 'subagents');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `agent-${a.agent_id}.meta.json`);
  fs.writeFileSync(file, JSON.stringify({ agentType: a.agent_type, description: 'A piece of work', name: a.name, toolUseId: `toolu_${a.agent_id}`, spawnDepth: 1 }));
  (world.notes ??= new Set()).add(file);
}

export function actor(world, label) {
  world.actors ??= new Map();
  if (world.actors.has(label)) return world.actors.get(label);
  const elsewhere = / in another session$/.test(label);
  const plain = label.replace(/ in another session$/, '');
  const session = sessionOf(world, elsewhere);
  const main = /^the main session as (.+)$/.exec(label);
  let a;
  if (plain === 'the person') a = { session };
  else if (main) a = { session, agent_type: `leading-projects:${main[1]}` };
  else if (label === "another plugin's builder") a = { session, agent_id: newAgentId(), agent_type: 'other-plugin:builder' };
  else {
    const role = plain.replace(/ \d+$/, '');
    assert.ok(['builder', 'verifier', 'project-manager', 'researcher'].includes(role), `no such caller: ${label}`);
    const twin = elsewhere ? actor(world, plain) : null;
    a = { session, agent_id: twin?.agent_id ?? newAgentId(), agent_type: `leading-projects:${role}` };
  }
  a.label = label;
  a.name = `scout-${plain.replace(/\W+/g, '-')}`;
  world.actors.set(label, a);
  if (a.agent_id) { note(world, a); start(world, a); }
  return a;
}

// ---- events

// Runs one event through the hooks. No event may change a file of the project: what a hook keeps is kept outside it.
function fire(world, event, matched, input) {
  const before = state(world, world.root);
  const runs = runHooks(world, event, matched, JSON.stringify({ hook_event_name: event, ...input }));
  assert.deepEqual(state(world, world.root), before, `a hook changed a file of the project, on ${event}${shown(runs)}`);
  return runs;
}
// What is not a change is never refused, and breaks nothing.
function quiet(runs, what) {
  assert.deepEqual(failedRuns(runs), [], `a hook failed ${what}${shown(runs)}`);
  assert.deepEqual(refusals(runs), [], `a hook refused ${what}${shown(runs)}`);
  return runs;
}
function start(world, a) {
  return quiet(fire(world, 'SubagentStart', a.agent_type, { ...common(world, a.session), ...who(a) }), 'an agent starting');
}
// Starting again under the same agent_id is how a resumed agent is seen.
When('{string} is resumed', slow, function (label) { start(this, actor(this, label)); });
When('{string} starts', slow, function (label) {
  const known = this.actors?.has(label);
  const a = actor(this, label);
  this.hooks = known ? start(this, a) : fire(this, 'SubagentStart', a.agent_type, { ...common(this, a.session), ...who(a) });
});
const compacted = (world, a) => quiet(fire(world, 'SessionStart', 'compact', { ...common(world, a.session), source: 'compact', ...who(a) }), 'a start after compaction');
When('{string} is compacted', slow, function (label) { compacted(this, actor(this, label)); });
When('the session is compacted', slow, function () { compacted(this, { session: sessionOf(this), agent_type: 'leading-projects:lead' }); });

// ---- messages

// The lead's send, as its PreToolUse hook sees it, before the message can arrive.
function send(world, to, kind) {
  const message = 'There is more to do on this piece.';
  const input = {
    ...common(world, sessionOf(world)), agent_type: 'leading-projects:lead', permission_mode: 'default', tool_name: 'SendMessage', tool_use_id: `toolu_${randomBytes(6).toString('hex')}`,
    tool_input: { to, summary: 'more work', message, type: 'message', recipient: to, recipient_kind: kind, content: message },
  };
  const runs = quiet(fire(world, 'PreToolUse', 'SendMessage', input), "the lead's message");
  assert.deepEqual(runs.filter((r) => r.json?.hookSpecificOutput?.updatedInput), [], `the message was changed${shown(runs)}`);
  world.sent = input;
}
When('the lead sends {string} a message by id', slow, function (label) { send(this, actor(this, label).agent_id, 'agent'); });
When('the lead sends {string} a message by name', slow, function (label) { send(this, actor(this, label).name, 'name'); });
When('the lead sends a message to {string}, a name the hook can\'t place', slow, function (name) { send(this, name, 'name'); });
// PostToolUse, which Claude Code may still be running when the agent has had the message and read again.
When('the send to {string} returns', slow, function (label) {
  const a = actor(this, label);
  const { tool_input: { to, summary, message }, ...rest } = this.sent;
  const response = { success: true, message: `Message queued for delivery to ${to} at its next tool round.`, queuedForAgent: true, pin: { id: a.agent_id, name: to, ref: 'abc123' } };
  quiet(fire(this, 'PostToolUse', 'SendMessage', { ...rest, tool_input: { to, summary, message }, tool_response: response }), 'the send returning');
});

// ---- reading

// One read, as Read reports it: the lines of the file split at each newline, so a last newline gives an empty one.
//   all              the whole page
//   all cut at N     asked for whole, and cut short by the token limit after N lines
//   A-B, A-          a part: offset and limit
//   from 0: N        offset 0 and limit N, as an older Claude Code reports it: startLine 0
//   failed           the read fails, and nothing comes back
//   no line counts   the content comes back without them
function oneRead(world, file, spec) {
  const content = fs.readFileSync(path.join(world.root, file), 'utf8');
  const lines = content.split('\n'), total = lines.length;
  const filePath = given(world, file);
  const answer = (from, count, startLine = from, more = {}) => ({ type: 'text', file: { filePath, content: lines.slice(from - 1, from - 1 + count).join('\n'), numLines: count, startLine, totalLines: total, ...more } });
  let m;
  if (spec === 'all') return { input: { file_path: filePath }, response: answer(1, total) };
  if ((m = /^all cut at (\d+)$/.exec(spec))) return { input: { file_path: filePath }, response: answer(1, +m[1], 1, { truncatedByTokenCap: true }) };
  if ((m = /^(\d+)-(\d*)$/.exec(spec))) {
    const from = +m[1], last = m[2] ? +m[2] : total;
    const count = Math.max(0, Math.min(last, total) - from + 1);
    return { input: { file_path: filePath, offset: from, ...(m[2] && { limit: last - from + 1 }) }, response: answer(from, count) };
  }
  if ((m = /^from 0: (\d+)$/.exec(spec))) return { input: { file_path: filePath, offset: 0, limit: +m[1] }, response: answer(1, Math.min(+m[1], total), 0) };
  if (spec === 'failed') return { input: { file_path: filePath }, error: 'File content (497KB) exceeds maximum allowed size (256KB). Use offset and limit parameters to read specific portions of the file, or search for specific content instead of reading the whole file.' };
  if (spec === 'no line counts') return { input: { file_path: filePath }, response: { type: 'text', file: { filePath, content } } };
  assert.fail(`no such way of reading: ${spec}`);
}
export const call = (world, a, tool, input) => ({ ...common(world, a.session), permission_mode: 'default', ...who(a), tool_name: tool, tool_input: input, tool_use_id: `toolu_${randomBytes(6).toString('hex')}` });
// The page in the project's own folder, or in the worktree named.
function read(world, a, name, spec, copy) {
  const r = oneRead(world, copy ? `${copy}/${pageFile(name)}` : pageFile(name), spec);
  const input = call(world, a, 'Read', r.input);
  const before = quiet(fire(world, 'PreToolUse', 'Read', input), 'a read');
  const after = r.error
    ? quiet(fire(world, 'PostToolUseFailure', 'Read', { ...input, error: r.error, is_interrupt: false }), 'a failed read')
    : quiet(fire(world, 'PostToolUse', 'Read', { ...input, tool_response: r.response, duration_ms: 1 }), 'a read');
  return [...before, ...after];
}
When('{string} reads {string} in full', slow, function (label, names) {
  const a = actor(this, label);
  for (const name of list(names)) read(this, a, name, 'all');
});
When('{string} reads {string} in full, in the worktree {string}', slow, function (label, names, copy) {
  const a = actor(this, label);
  for (const name of list(names)) read(this, a, name, 'all', copy);
});
// Several reads, one after another, divided by commas.
When('{string} reads {string} as {string}', slow, function (label, name, specs) {
  const a = actor(this, label);
  for (const spec of specs.split(',')) read(this, a, name, spec.trim());
});
When('{string} reads {string} in {int} parts, all at the same moment', slow, async function (label, name, parts) {
  const a = actor(this, label);
  const total = fs.readFileSync(path.join(this.root, pageFile(name)), 'utf8').split('\n').length;
  const size = Math.ceil(total / parts);
  const events = Array.from({ length: parts }, (_, i) => {
    const r = oneRead(this, pageFile(name), `${i * size + 1}-${Math.min(total, (i + 1) * size)}`);
    return JSON.stringify({ hook_event_name: 'PostToolUse', ...call(this, a, 'Read', r.input), tool_response: r.response, duration_ms: 1 });
  });
  quiet(await runHooksAtOnce(this, 'PostToolUse', 'Read', events), 'reads made at the same moment');
});

// ---- changing

// What each tool would leave in the file, and what PostToolUse is then given.
function change(world, tool, rel) {
  const file = path.join(world.root, rel), filePath = given(world, rel);
  const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  const patch = (now) => (old === null ? [] : [{ oldStart: 1, oldLines: old.split('\n').length, newStart: 1, newLines: now.split('\n').length, lines: [...old.split('\n').map((l) => `-${l}`), ...now.split('\n').map((l) => `+${l}`)] }]);
  if (tool === 'Write') {
    const content = old === null ? '# A new page\n\nHow this works.\n' : `${old}One more rule.\n`;
    return { input: { file_path: filePath, content }, content, response: { type: old === null ? 'create' : 'update', filePath, content, structuredPatch: patch(content), originalFile: old, userModified: false } };
  }
  if (tool === 'Edit') {
    // A file not yet there is put there first, since Edit changes one that is.
    if (old === null) write(world, rel, 'a line\n');
    const was = fs.readFileSync(file, 'utf8');
    const from = was.trimEnd().split('\n').at(-1), to = `${from} And more.`;
    const content = was.replace(from, () => to);
    return { input: { file_path: filePath, old_string: from, new_string: to, replace_all: false }, content, response: { filePath, oldString: from, newString: to, originalFile: was, structuredPatch: patch(content), userModified: false, replaceAll: false } };
  }
  // As seen with the research's stand-in on Claude Code 2.1.358.
  const input = { notebook_path: filePath, cell_id: 'c1', new_source: 'x = 1\n' };
  return { input, content: 'x = 1\n', response: { ...input, old_source: 'x = 0\n', old_cell_type: 'code', cell_type: 'code', language: 'python', edit_mode: 'replace', error: '', original_file: old ?? '', updated_file: 'x = 1\n' } };
}
function attempt(world, label, tool, rel) {
  const a = actor(world, label);
  const made = change(world, tool, rel);
  const input = call(world, a, tool, made.input);
  world.hooks = fire(world, 'PreToolUse', tool, input);
  world.target = rel;
  if (refusals(world.hooks).length) return;
  write(world, rel, made.content);
  quiet(fire(world, 'PostToolUse', tool, { ...input, tool_response: made.response, duration_ms: 1 }), 'after a change that was made');
}
When('{string} writes {string}', slow, function (label, rel) { attempt(this, label, 'Write', rel); });
When('{string} edits {string}', slow, function (label, rel) { attempt(this, label, 'Edit', rel); });
When('{string} notebook-edits {string}', slow, function (label, rel) { attempt(this, label, 'NotebookEdit', rel); });

// By hand, or by anyone whose change the hooks never saw. The page keeps its length.
function changedByAnother(world, rel) {
  const file = path.join(world.root, rel);
  const text = fs.readFileSync(file, 'utf8');
  const changed = text.replace(/\bRule 3\b/, 'Law 33');
  assert.ok(changed !== text && changed.length === text.length, `the fixture is wrong: ${rel} has no third rule`);
  fs.writeFileSync(file, changed);
}
When('someone else changes the design page {string}', function (name) { changedByAnother(this, pageFile(name)); });
Given('someone else changes the design page {string} in the worktree {string}', function (name, copy) { changedByAnother(this, `${copy}/${pageFile(name)}`); });

// Every place a hook could choose for what it keeps is under this folder, so none of them takes anything.
Given('nothing the hooks keep can be written', function () {
  const top = machine(this);
  const all = [top, ...fs.readdirSync(top, { recursive: true }).map((f) => path.join(top, f))];
  for (const f of all) fs.chmodSync(f, fs.statSync(f).isDirectory() ? 0o555 : 0o444);
  (this.shut ??= []).push(...all);
  assert.throws(() => fs.writeFileSync(path.join(top, 'home', 'probe'), ''), 'a file can still be made there, so this run cannot make the error (is it run as root?)');
});

// Everything a hook could have kept, but for what the steps themselves put where Claude Code keeps its own.
When('what the hooks have kept is lost', function () {
  const found = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f); else if (!this.notes.has(f)) found.push(f);
    }
  };
  walk(machine(this));
  assert.ok(found.length, 'no hook has kept anything of the reads under HOME, the temporary folder, CLAUDE_CONFIG_DIR or CLAUDE_PLUGIN_DATA');
  for (const f of found) fs.rmSync(f, { force: true });
});

// ---- what came of it

const PAGE = /plan\/design\/[\w./-]*?\.md/g;
function reason() {
  const why = refusals(this.hooks);
  assert.ok(why.length, `it was not refused${shown(this.hooks)}`);
  assert.deepEqual(failedRuns(this.hooks), [], `a hook failed${shown(this.hooks)}`);
  return why.join('\n');
}
const saysRead = (why) => assert.match(why, /\bRead\b/, `the refusal does not say to use Read:\n${why}`);
// The pages still to read are named, and no other design page but the one being changed.
function namesToRead(names) {
  const why = reason.call(this);
  const needed = list(names).map(pageFile);
  for (const page of needed) assert.ok(why.includes(page), `the refusal does not name ${page}:\n${why}`);
  const others = (why.match(PAGE) ?? []).filter((p) => !needed.includes(p) && !this.target.endsWith(p));
  assert.deepEqual(others, [], `the refusal names pages that are not left to read:\n${why}`);
  saysRead(why);
  return why;
}
Then('the change is refused, naming {string} to read', function (names) { namesToRead.call(this, names); });
// Where only the worktree's copy will do, the path given has to lead there, or the agent reads the other and is stuck.
Then('the change is refused, naming {string} to read, {string} by its path in the worktree {string}', function (names, name, copy) {
  const why = namesToRead.call(this, names);
  const there = `${copy.replace(/^(\.\.\/)+/, '')}/${pageFile(name)}`;
  assert.ok(why.includes(there), `the refusal does not lead to the worktree's copy, ${there}:\n${why}`);
});
Then('the change is refused, asking for one design page and naming none', function () {
  const why = reason.call(this);
  assert.deepEqual(why.match(PAGE) ?? [], [], `the refusal names a page as the right one:\n${why}`);
  assert.match(why, /\bone\b/i, `the refusal does not say that one page is needed:\n${why}`);
  assert.match(why, /\btree\b/i, `the refusal does not point to the tree of design pages:\n${why}`);
  saysRead(why);
});
Then('the change is refused', function () { reason.call(this); });
Then('the refusal says the page has changed since it was read', function () {
  assert.match(reason.call(this), /changed/i, 'the refusal does not say that the page has changed');
});
Then('the refusal says to file the page under the one it depends on', function () {
  const why = reason.call(this);
  assert.ok(/\bunder\b/i.test(why) && /depend/i.test(why), `the refusal does not say to file it under the page it depends on:\n${why}`);
});
Then('the change goes through with a warning to the person', function () {
  assert.deepEqual(refusals(this.hooks), [], `it was refused${shown(this.hooks)}`);
  assert.deepEqual(failedRuns(this.hooks), [], `a hook failed${shown(this.hooks)}`);
  assert.ok(this.hooks.some((r) => r.json?.systemMessage), `the person is not warned${shown(this.hooks)}`);
});
// As a hook that fails warns: shown to the person, at the change that goes through.
Then('the change goes through, warning the person that {string} is not held', function (name) {
  assert.deepEqual(refusals(this.hooks), [], `it was refused${shown(this.hooks)}`);
  assert.deepEqual(failedRuns(this.hooks), [], `a hook failed${shown(this.hooks)}`);
  const warned = this.hooks.map((r) => r.json?.systemMessage).filter(Boolean);
  assert.ok(warned.some((w) => w.includes(pageFile(name))), `the person is not warned that the change is not held for ${pageFile(name)}${shown(this.hooks)}`);
});
