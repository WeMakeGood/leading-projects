// What the hooks say after a shell command, to the agent that ran it and to the lead. The command is a real one,
// run with sh on the scenario's files, between the hooks Claude Code fires before it and after it.
// The events are in the form Claude Code 2.1.358 gives them, seen with the stand-in of
// plan/research/compaction-setting-and-events/: PreToolUse, PostToolUse, PostToolUseFailure and PostToolBatch for
// Bash; SubagentStop; and in the main session PostToolUse and PostToolBatch for Agent, in the foreground and as it
// is launched in the background, and the UserPromptSubmit that brings a background agent's report.
// PowerShell wasn't seen: its events are taken to be Bash's under its own tool name, and sh runs the command.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { write, environment, files, list, plugin } from './project.mjs';
import { runHooks, refusals, failedRuns, shown, state, machine } from './hooks.mjs';
import { actor, call, common, who, sessionOf } from './hooks-reading.mjs';

const slow = { timeout: 60000 };

Given('the files {string} each hold a line', function (names) {
  for (const rel of list(names)) write(this, rel, 'one\n');
});
When('the person changes {string} by hand', function (rel) { fs.appendFileSync(path.join(this.root, rel), 'by hand\n'); });

// ---- one event

// The files of the project and of every worktree, but for git's own, which a look may refresh. The steps' own
// notes, under state/, are none of them.
const projectFiles = (world) => Object.fromEntries(Object.entries(state(world)).filter(([f]) => !f.split(path.sep).includes('.git') && f.split(path.sep)[0] !== 'state'));

// Nothing about a shell command or a hand-back is ever refused, held back or changed by a hook.
function fire(world, event, matched, input) {
  const before = projectFiles(world);
  const runs = runHooks(world, event, matched, JSON.stringify({ hook_event_name: event, ...input }));
  assert.deepEqual(projectFiles(world), before, `a hook changed a file of the project, on ${event}${shown(runs)}`);
  assert.deepEqual(refusals(runs), [], `a hook refused or blocked, on ${event}${shown(runs)}`);
  assert.deepEqual(failedRuns(runs), [], `a hook did not exit 0, on ${event}${shown(runs)}`);
  for (const r of runs) {
    const d = r.json?.hookSpecificOutput ?? {};
    const held = ['permissionDecision', 'updatedInput', 'updatedToolOutput', 'updatedMCPToolOutput'].filter((k) => d[k] !== undefined);
    assert.deepEqual(held, [], `a hook decided for the person or changed what passes, on ${event}${shown(runs)}`);
  }
  return runs;
}
const context = (runs) => runs.map((r) => r.json?.hookSpecificOutput?.additionalContext).filter(Boolean);
const warnings = (runs) => runs.map((r) => r.json?.systemMessage).filter(Boolean);

// ---- a shell command

function begin(world, label, command, { tool = 'Bash', copy } = {}) {
  const a = actor(world, label);
  const at = copy ? path.resolve(world.root, copy) : world.root;
  const input = { ...call(world, a, tool, { command, description: 'Run it' }), cwd: at };
  const before = fire(world, 'PreToolUse', tool, input);
  // MAIN is the project's main folder, for a command run in a worktree. No setting of this computer's git reaches it.
  const env = environment(world, {
    MAIN: world.root, HOME: world.state, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'check', GIT_AUTHOR_EMAIL: 'check@example.invalid', GIT_COMMITTER_NAME: 'check', GIT_COMMITTER_EMAIL: 'check@example.invalid',
  });
  const r = spawnSync('sh', ['-c', command], { cwd: at, env, encoding: 'utf8', timeout: 20000 });
  assert.ok(r.status === 0 || /\bexit \d/.test(command), `the fixture is wrong: "${command}" failed: ${r.stderr}`);
  return { tool, input, before, status: r.status, stdout: r.stdout, stderr: r.stderr };
}
// What the agent gets with the command's result.
function finish(world, c) {
  const runs = c.status === 0
    ? fire(world, 'PostToolUse', c.tool, { ...c.input, tool_response: { stdout: c.stdout, stderr: c.stderr, interrupted: false, isImage: false, noOutputExpected: false }, duration_ms: 5 })
    : fire(world, 'PostToolUseFailure', c.tool, { ...c.input, error: `Exit code ${c.status}`, is_interrupt: false, duration_ms: 5 });
  const { tool_name, tool_input, tool_use_id, cwd, session_id, transcript_path, prompt_id, permission_mode, agent_id, agent_type } = c.input;
  const batch = fire(world, 'PostToolBatch', null, {
    session_id, transcript_path, cwd, prompt_id, permission_mode, ...(agent_id && { agent_id }), ...(agent_type && { agent_type }),
    tool_calls: [{ tool_name, tool_input, tool_use_id, tool_response: '(Bash completed with no output)' }],
  });
  const after = [...runs, ...batch];
  world.command = { all: [...c.before, ...after], told: context(after), warned: warnings([...c.before, ...after]) };
}
const run = (world, label, command, more) => finish(world, begin(world, label, command, more));

When('{string} runs {string}', slow, function (label, command) { run(this, label, command); });
When('{string} runs {string} with PowerShell', slow, function (label, command) { run(this, label, command, { tool: 'PowerShell' }); });
When('{string} runs {string} in the worktree {string}', slow, function (label, command, copy) { run(this, label, command, { copy }); });
// A command whose result comes later, so that others can act while it runs.
When('{string} starts {string}', slow, function (label, command) {
  (this.pending ??= new Map()).set(label, begin(this, label, command));
});
When('the command of {string} returns', slow, function (label) {
  const c = this.pending?.get(label);
  assert.ok(c, `the fixture is wrong: "${label}" has no command running`);
  this.pending.delete(label);
  finish(this, c);
});

// ---- what the agent is told

const PAGE = /[^\s"'`()<>[\],;]*plan\/design\/[\w./-]*?\.md/g;
const whole = (copy, page) => path.join(copy, 'plan', 'design', `${page}.md`);
// The files a notice could wrongly name: every one in this working copy that a change was not made to.
const others = (copy, changed) => [...files(copy).keys()].map((f) => f.split(path.sep).join('/'))
  .filter((f) => (f.startsWith('code/') || f.startsWith('plan/components/desk/checks/') || f === 'CLAUDE.md') && !changed.includes(f));

// What every notice has to do, whatever its words.
function notice(world, { changed, copy = world.root }) {
  const { told, warned, all } = world.command;
  const text = told.join('\n');
  assert.ok(text, `the agent is told nothing${shown(all)}`);
  assert.deepEqual(warned, [], `a warning was shown${shown(all)}`);
  for (const f of changed) assert.ok(text.includes(f), `the notice does not name ${f}, which changed:\n${text}`);
  for (const f of others(copy, changed)) assert.ok(!text.includes(f), `the notice names ${f}, which is no news to this agent:\n${text}`);
  says(text);
  return text;
}
// What the notice tells the agent, apart from which files and which pages.
function says(text) {
  assert.match(text, /\bchanged\b/i, `the notice does not say that the files changed:\n${text}`);
  assert.match(text, /\bcommand\b/i, `the notice does not say that this was while the command ran:\n${text}`);
  assert.match(text, /\bRead\b/, `the notice does not say to use Read:\n${text}`);
  assert.match(text, /\b(go(es)? over|check|review|compare|look (back )?over)\b/i, `the notice does not say to go over the change:\n${text}`);
  const carryOn = text.split(/(?<=[.!?])\s+|\n/).filter((s) => /\b(carry on|continue|go on|proceed)\b/i.test(s) && /(\bnot\b|n['’]t\b|\bsomeone\b|\banother\b)/i.test(s));
  assert.ok(carryOn.length, `the notice does not say to carry on if the change wasn't the agent's own:\n${text}`);
}
// The pages to read are each given by their full path, and no other design page but one that changed.
function toRead(text, pages, { changed, copy }) {
  for (const p of pages) assert.ok(text.includes(whole(copy, p)), `the notice does not give ${whole(copy, p)} to read:\n${text}`);
  const fine = (named) => pages.some((p) => named === whole(copy, p) || named === `plan/design/${p}.md`)
    || changed.some((f) => f.startsWith('plan/design/') && named.endsWith(f));
  assert.deepEqual((text.match(PAGE) ?? []).filter((n) => !fine(n)), [], `the notice names design pages that are not left to read:\n${text}`);
}

Then('the agent is told that {string} changed, to read {string}', function (changedList, pages) {
  const changed = list(changedList);
  const text = notice(this, { changed });
  toRead(text, list(pages), { changed, copy: this.root });
});
Then('the agent is told that {string} changed, to read any one design page and those above it', function (changedList) {
  const changed = list(changedList);
  const text = notice(this, { changed });
  assert.deepEqual(text.match(PAGE) ?? [], [], `the notice names a page as the right one:\n${text}`);
  assert.match(text, /\bone\b/i, `the notice does not say that one page will do:\n${text}`);
  assert.match(text, /design page/i, `the notice does not say to read a design page:\n${text}`);
});
Then('the agent is told, in the worktree {string}, that {string} changed, to read {string}', function (rel, changedList, pages) {
  const changed = list(changedList), copy = path.resolve(this.root, rel);
  const text = notice(this, { changed, copy });
  toRead(text, list(pages), { changed, copy });
});
// From a worktree, a path from the project's folder would lead the agent to its own copy.
Then('the agent is told that {string} changed in the main folder, to read {string} there', function (changedList, pages) {
  const changed = list(changedList);
  const text = notice(this, { changed });
  for (const f of changed) assert.ok(text.includes(path.join(this.root, f)), `the notice does not give ${f} by its path in the main folder:\n${text}`);
  toRead(text, list(pages), { changed, copy: this.root });
});
Then('the agent is told nothing', function () {
  const { told, warned, all } = this.command;
  assert.deepEqual(told, [], `something was added to its context${shown(all)}`);
  assert.deepEqual(warned, [], `a warning was shown${shown(all)}`);
});
Then('the command goes through, with a warning that says which hook failed and why', function () {
  const { all, warned } = this.command;
  assert.ok(warned.length, `no warning is shown${shown(all)}`);
  assert.ok(warned.some((w) => all.some((r) => (r.name && w.includes(r.name)) || w.includes(r.event))), `the warning does not say which hook failed${shown(all)}`);
  assert.ok(warned.some((w) => /EACCES|EPERM|EROFS|permission|read-only|(can ?not|can't|could not|unable to) (be )?(read|writ|kept)/i.test(w)), `the warning does not say why${shown(all)}`);
});

// ---- a list too long for one notice

// Claude Code shows only a preview of a longer text from a hook.
const LIMIT = 10000;
// Names long enough that 130 of them can't all be listed within it, by any path.
Given('the folder {string} holds {int} design pages with long names', function (folder, count) {
  for (let i = 1; i <= count; i++) write(this, `${folder}/the-set-menu-served-in-the-private-dining-room-on-a-weekday-evening-number-${String(i).padStart(3, '0')}.md`, `# Set menu ${i}\n`);
});
// What one hook's run tells of `total` changed pages in a folder, where they can't all be listed.
function cut(world, texts, runs, folder, total) {
  assert.ok(texts.length, `nothing is told of the files${shown(runs)}`);
  for (const t of texts) assert.ok(t.length <= LIMIT, `Claude Code would show only a preview of a text of ${t.length} characters:\n${t.slice(0, 1000)}\n...`);
  const text = texts.join('\n');
  assert.ok(Math.max(...texts.map((t) => t.length)) >= 7000, `the list stops well short of what fits:\n${text}`);
  for (const n of text.match(PAGE) ?? []) assert.ok(fs.existsSync(path.resolve(world.root, n)), `${n} is named and is not there, as a name cut short would be:\n${text}`);
  const all = [...files(world.root).keys()].map((f) => f.split(path.sep).join('/')).filter((f) => f.startsWith(`${folder}/`));
  assert.equal(all.length, total, 'the fixture is wrong: the folder does not hold that many pages');
  const named = all.filter((f) => text.includes(f));
  assert.ok(named.length > 0 && named.length < total, `${named.length} of the ${total} changed pages are named:\n${text}`);
  // Each count of the rest, with whether its line says where they are, page names aside.
  const rest = text.split('\n').flatMap((line) => [...line.matchAll(/\b(\d+) (?:more|others?|further)\b/gi)]
    .map((m) => ({ count: Number(m[1]), where: line.replace(PAGE, '').includes('/') })));
  return { text, named, rest };
}

Then('the agent is told, within 10,000 characters, what fits of the {int} changed pages in {string}, how many more there are and where', function (total, folder) {
  const { told, all } = this.command;
  const { text, named, rest } = cut(this, told, all, folder, total);
  says(text);
  assert.ok(named.some((f) => text.includes(path.join(this.root, f))), `no changed page is given to read by its full path:\n${text}`);
  // A list of the pages to read may hold the page above them too.
  assert.ok(rest.some((r) => r.where && r.count >= total - named.length && r.count <= total + 1), `the notice does not say how many more there are and where, ${named.length} of ${total} being named:\n${text}`);
});
Then('the lead is told, within 10,000 characters, what fits of the {int} changed pages in {string}, how many more there are and where', function (total, folder) {
  const { told, runs } = this.lead;
  const { text, named, rest } = cut(this, told, runs, folder, total);
  assert.match(text, /\b(command|shell)/i, `the lead is not told that they changed during shell commands:\n${text}`);
  assert.deepEqual([...saidOf(text, named[0])], ['unread'], `of ${named[0]} the lead should be told that its pages are still unread:\n${text}`);
  assert.ok(rest.some((r) => r.where && r.count === total - named.length), `the lead is not told how many more there are and where, ${named.length} of ${total} being named:\n${text}`);
  sendBack(text);
});

// ---- the session, the plugin and what a hook opens

// As a session whose hooks.json has the look after a shell command and none before it.
Given('the session loaded its hooks with no look before a shell command', function () {
  const copy = path.join(this.base, 'plugin');
  fs.cpSync(plugin, copy, { recursive: true });
  const file = path.join(copy, 'hooks', 'hooks.json');
  const config = JSON.parse(fs.readFileSync(file, 'utf8'));
  const shell = (m) => !m || m === '*' || ['Bash', 'PowerShell'].some((t) => new RegExp(`^(?:${m})$`).test(t));
  config.hooks.PreToolUse = (config.hooks.PreToolUse ?? []).filter((g) => !shell(g.matcher));
  fs.writeFileSync(file, JSON.stringify(config));
  this.shipped = copy;
});

const spy = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'stand-ins', 'opened-files.mjs')).href;
const openedLog = (world) => path.join(world.state, 'opened.log');
const opened = (world) => (fs.existsSync(openedLog(world)) ? fs.readFileSync(openedLog(world), 'utf8').split('\n').filter(Boolean) : []);
Given('the files the hooks open are noted', function () {
  this.env.NODE_OPTIONS = `--import=${spy}`;
  this.env.LP_OPENED = openedLog(this);
  // Written well before the first command, so that none of them looks as if it could still be changing.
  const then = new Date(Date.now() - 3600000);
  for (const f of files(this.root).keys()) fs.utimesSync(path.join(this.root, f), then, then);
});
When('what has been noted is cleared', function () { fs.writeFileSync(openedLog(this), ''); });
Then('the hooks opened each of {string}', function (names) {
  const all = opened(this);
  for (const f of list(names)) assert.ok(all.includes(path.join(this.root, f)), `no hook opened ${f}, so its content can't have been looked at:\n${all.join('\n')}`);
});
Then('the hooks opened none of {string}', function (names) {
  const all = opened(this);
  assert.ok(all.includes('(loaded)'), 'the fixture is wrong: no hook ran with its opens noted');
  for (const f of list(names)) assert.ok(!all.includes(path.join(this.root, f)), `a hook opened ${f}, which has not changed:\n${all.join('\n')}`);
});

// ---- the hand-back

// What the main session is given by the events of its own.
function main(world, a, event, matched, input) {
  const runs = fire(world, event, matched, { ...common(world, a.session), permission_mode: 'default', agent_type: 'leading-projects:lead', ...input });
  // On UserPromptSubmit plain output is context too.
  const told = runs.map((r) => r.json?.hookSpecificOutput?.additionalContext ?? (event === 'UserPromptSubmit' && !r.json ? r.stdout.trim() : '')).filter(Boolean);
  world.lead.runs.push(...runs);
  world.lead.told.push(...told);
}
const spawned = (a, background) => ({ description: 'A piece of work', prompt: 'Do this piece.', subagent_type: a.agent_type, run_in_background: background });
const batch = (tool_input, tool_use_id, text) => ({ tool_calls: [{ tool_name: 'Agent', tool_input, tool_use_id, tool_response: [{ type: 'text', text }] }] });
const agentStops = (world, a) => fire(world, 'SubagentStop', a.agent_type, {
  ...common(world, a.session), permission_mode: 'default', ...who(a), stop_hook_active: false,
  agent_transcript_path: path.join(machine(world), 'home', '.claude', 'projects', 'p', a.session, 'subagents', `agent-${a.agent_id}.jsonl`),
  last_assistant_message: 'Done.', background_tasks: [], session_crons: [],
});
const report = (a, status = 'completed') => `<task-notification>\n<task-id>${a.agent_id}</task-id>\n<tool-use-id>toolu_${a.agent_id}</tool-use-id>\n<status>${status}</status>\n<summary>Agent "A piece of work" ${status === 'completed' ? 'finished' : status}</summary>\n${status === 'completed' ? '<result>Done.</result>\n' : ''}</task-notification>`;

// An agent that failed or was stopped reaches the lead only as a notification with that status (see
// plan/research/keeping-decisions-through-a-compaction/), and fires no SubagentStop. The rest of the notification
// is taken to be as for one that completed.
When('{string} is reported {word}', slow, function (label, status) {
  assert.ok(['failed', 'killed'].includes(status), `no such status: ${status}`);
  const a = actor(this, label);
  this.lead = { runs: [], told: [] };
  main(this, a, 'UserPromptSubmit', null, { prompt: report(a, status) });
});

When('{string} fails in the foreground', slow, function (label) {
  const a = actor(this, label);
  this.lead = { runs: [], told: [] };
  main(this, a, 'PostToolUseFailure', 'Agent', { tool_name: 'Agent', tool_input: spawned(a, false), tool_use_id: `toolu_${a.agent_id}`, error: 'The agent failed', is_interrupt: false, duration_ms: 400 });
});

// As the lead sees an agent it launches behind it: a result that is no hand-back.
When('{string} is launched in the background', slow, function (label) {
  const a = actor(this, label);
  this.lead = { runs: [], told: [] };
  const tool_input = spawned(a, true), tool_use_id = `toolu_${a.agent_id}`;
  main(this, a, 'PostToolUse', 'Agent', { tool_name: 'Agent', tool_input, tool_use_id, duration_ms: 2, tool_response: { isAsync: true, status: 'async_launched', agentId: a.agent_id, description: 'A piece of work', prompt: 'Do this piece.', canContinueAgent: true } });
  main(this, a, 'PostToolBatch', null, batch(tool_input, tool_use_id, `Async agent launched successfully.\nagentId: ${a.agent_id}`));
});
When('{string} hands back in the {word}', slow, function (label, where) {
  assert.ok(['foreground', 'background'].includes(where), `no such hand-back: ${where}`);
  const a = actor(this, label);
  this.lead = { runs: [], told: [] };
  agentStops(this, a);
  if (where === 'background') {
    main(this, a, 'UserPromptSubmit', null, { prompt: report(a) });
    return;
  }
  const tool_input = spawned(a, false), tool_use_id = `toolu_${a.agent_id}`;
  const content = [{ type: 'text', text: 'Done.' }];
  main(this, a, 'PostToolUse', 'Agent', { tool_name: 'Agent', tool_input, tool_use_id, duration_ms: 400, tool_response: { status: 'completed', prompt: 'Do this piece.', agentId: a.agent_id, agentType: a.agent_type, content, totalDurationMs: 400, totalTokens: 1000, totalToolUseCount: 2 } });
  main(this, a, 'PostToolBatch', null, batch(tool_input, tool_use_id, `Done.\nagentId: ${a.agent_id} (use SendMessage with to: '${a.agent_id}' to continue this agent)`));
});
// What reaches the lead's session while no agent of this scenario is handing back.
When('the person sends the lead a message', slow, function () {
  this.lead = { runs: [], told: [] };
  main(this, { session: sessionOf(this) }, 'UserPromptSubmit', null, { prompt: 'How is it going?' });
});
When('a background command of the lead\'s session ends', slow, function () {
  this.lead = { runs: [], told: [] };
  main(this, { session: sessionOf(this) }, 'UserPromptSubmit', null, { prompt: '<task-notification>\n<task-id>b7c8d9e0</task-id>\n<status>completed</status>\n<summary>Background command "Watch the desk" completed (exit code 0)</summary>\n</task-notification>' });
});
When('the lead reads {string}', slow, function (rel) {
  this.lead = { runs: [], told: [] };
  const a = { session: sessionOf(this) };
  const tool_input = { file_path: path.join(this.root, rel) }, tool_use_id = `toolu_${randomBytes(6).toString('hex')}`;
  const tool_response = { type: 'text', file: { filePath: tool_input.file_path, content: 'one\n', numLines: 2, startLine: 1, totalLines: 2 } };
  main(this, a, 'PostToolUse', 'Read', { tool_name: 'Read', tool_input, tool_use_id, tool_response, duration_ms: 1 });
  main(this, a, 'PostToolBatch', null, { tool_calls: [{ tool_name: 'Read', tool_input, tool_use_id, tool_response: [{ type: 'text', text: 'one' }] }] });
});
When('the lead of another session gets a message', slow, function () {
  this.lead = { runs: [], told: [] };
  main(this, { session: sessionOf(this, true) }, 'UserPromptSubmit', null, { prompt: 'Where were we?' });
});

// ---- what the lead is told

// Whether a line says of a file's pages that they have been read since, or have not.
function since(line) {
  if (/\bunread\b|(\bnot\b|n['’]t\b)( yet| been| since| all)* read\b|\bstill to (be )?read\b/i.test(line)) return 'unread';
  if (/\bread\b[^.:;]{0,30}\bsince\b|\bsince\b[^.:;]{0,30}\bread\b|\bhas been read\b|\bhave been read\b|\bnow read\b|\bread now\b/i.test(line)) return 'read';
}
// Said on the line that names the file, or else on the nearest line above it that says, as a heading does.
function saidOf(text, file) {
  const lines = text.split('\n');
  return new Set(lines.flatMap((line, i) => {
    if (!line.includes(file)) return [];
    for (let j = i; j >= 0; j--) if (since(lines[j])) return [since(lines[j])];
    return ['nothing'];
  }));
}
Then('the lead is told that {string} changed with its pages still unread, and {string} with its pages read since', function (unread, read) {
  const { told, runs } = this.lead;
  const text = told.join('\n');
  assert.ok(text, `the lead is told nothing of the files${shown(runs)}`);
  assert.deepEqual(warnings(runs), [], `a warning was shown${shown(runs)}`);
  assert.match(text, /\bchang/i, `the lead is not told that files changed:\n${text}`);
  assert.match(text, /\b(command|shell)/i, `the lead is not told that they changed during shell commands:\n${text}`);
  const expected = [...list(unread).map((f) => [f, 'unread']), ...list(read).map((f) => [f, 'read'])];
  for (const [f, what] of expected) {
    assert.ok(text.includes(f), `the lead is not told of ${f}:\n${text}`);
    assert.deepEqual([...saidOf(text, f)], [what], `of ${f} the lead should be told that its pages are ${what === 'read' ? 'read since' : 'still unread'}:\n${text}`);
  }
  // The path of a worktree's file holds the main folder's, so what is expected is taken out before looking.
  const rest = expected.reduce((t, [f]) => t.replaceAll(f, ''), text);
  for (const f of others(this.root, expected.map(([f]) => f))) assert.ok(!rest.includes(f), `the lead is told of ${f}, which is no news to it now:\n${text}`);
});
// To send the work back, with the one exception.
function sendBack(text) {
  const sentences = text.split(/(?<=[.!?])\s+|\n/);
  const ok = sentences.some((s, i) => {
    if (!/\b(send|sent|give|hand|return)\b[^.]*\bback\b/i.test(s)) return false;
    const near = sentences.slice(Math.max(0, i - 1), i + 2).join(' ');
    return /\b(unless|except|if|otherwise)\b/i.test(near)
      && /\b(said|says|say|reports?|reported|states?|stated|told (you|the lead))\b/i.test(near)
      && /(\bnot\b|n['’]t\b)[^.]{0,30}\bown\b|\bsomeone else\b|\banother(['’]s)?\b/i.test(near);
  });
  assert.ok(ok, `the lead is not told to send the work back unless the agent has said that the change wasn't its own:\n${text}`);
}
Then('the lead is told to send the work back unless the agent has said that the change wasn\'t its own', function () {
  sendBack(this.lead.told.join('\n'));
});
Then('the lead is told nothing', function () {
  const { told, runs } = this.lead;
  assert.deepEqual(told, [], `the lead is told something${shown(runs)}`);
  assert.deepEqual(warnings(runs), [], `a warning was shown${shown(runs)}`);
});

// Every entry the hooks made where they keep things is shut, whatever its name or layout.
Given('what the hooks have kept cannot be read', function () {
  const home = path.join(machine(this), 'home');
  // The folders the steps themselves made for a hook to write in; a hook's own are under them.
  const given = ['', 'tmp', 'run', 'home', ...['AppData', 'AppData/Roaming', 'AppData/Local', '.config', '.cache', '.local', '.local/state', '.local/share', '.claude', '.claude/plugins', '.claude/plugins/data', '.claude/plugins/data/leading-projects-inline', '.claude/projects'].map((d) => `home/${d}`)]
    .map((d) => path.join(machine(this), d));
  assert.ok(fs.existsSync(home), 'the fixture is wrong: no hook has run');
  const made = given.filter((d) => fs.existsSync(d) && !d.endsWith('projects'))
    .flatMap((d) => fs.readdirSync(d).map((f) => path.join(d, f))).filter((f) => !given.includes(f));
  assert.ok(made.length, 'the hooks have kept nothing under HOME, the temporary folder or CLAUDE_PLUGIN_DATA');
  for (const f of made) fs.chmodSync(f, 0o000);
  (this.shut ??= []).push(...made);
});
Then('the hand-back reaches the lead, with a warning that says which hook failed and why', function () {
  const { runs } = this.lead; // fire() has already held every run to no refusal and exit 0
  const warned = warnings(runs);
  assert.ok(warned.length, `no warning is shown${shown(runs)}`);
  assert.ok(warned.some((w) => runs.some((r) => (r.name && w.includes(r.name)) || w.includes(r.event))), `the warning does not say which hook failed${shown(runs)}`);
  assert.ok(warned.some((w) => /EACCES|EPERM|permission|(can ?not|can't|could not|unable to) (be )?read/i.test(w)), `the warning does not say why${shown(runs)}`);
});
