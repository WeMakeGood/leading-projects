// A compaction of a session or an agent, and what the lead is then sent, run through every hook hooks.json gives
// for each event, with the JSON Claude Code gives it (see plan/research/keeping-decisions-through-a-compaction/).
// The record grows as it would, so that a hook may look there or keep its own note.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { repo } from './project.mjs';
import { runHooks, refusals, failedRuns, shown, state } from './hooks.mjs';
import { session, readAll, note, pasted, commands, argumentsOf } from './said.mjs';
import { recordsFolder, printed } from './record.mjs';

const slow = { timeout: 120000 };
const LEAD = { agent_type: 'leading-projects:lead' };
const AGENT = { agent_id: 'a0000000000000001', agent_type: 'leading-projects:builder' };
const OTHER = '5d1c0a8e-0000-4000-8000-000000000003';

function fire(world, rec, event, matched, input, who) {
  const before = state(world, world.root);
  const runs = runHooks(world, event, matched, JSON.stringify({ hook_event_name: event, session_id: rec.id, transcript_path: rec.file, cwd: world.root, ...input, ...who }));
  assert.deepEqual(state(world, world.root), before, `a hook changed a file of the project, on ${event}${shown(runs)}`);
  return runs;
}
const notStopped = (runs) => assert.deepEqual(refusals(runs), [], `something was refused or blocked${shown(runs)}`);

// What reaches the model's context from a start or a message: nothing may fail, warn or block on the way.
function context(runs) {
  assert.deepEqual(failedRuns(runs), [], `a hook failed${shown(runs)}`);
  notStopped(runs);
  assert.deepEqual(runs.map((r) => r.json?.systemMessage).filter(Boolean), [], `a warning was shown${shown(runs)}`);
  return runs.map((r) => {
    const out = r.json?.hookSpecificOutput;
    if (out?.additionalContext) assert.equal(out.hookEventName, r.event, `a text is given under another event's name${shown(runs)}`);
    // On these two events, plain output is context too.
    const plain = !r.json && ['SessionStart', 'UserPromptSubmit'].includes(r.event) ? r.stdout : '';
    return (out?.additionalContext ?? plain).trim();
  }).filter(Boolean);
}

const before = (world, rec, trigger, who) => fire(world, rec, 'PreCompact', trigger, { trigger, custom_instructions: trigger === 'manual' ? '' : null }, who);
const started = (world, rec, source, who) => fire(world, rec, 'SessionStart', source, { source }, who);
function compaction(world, rec, who = LEAD, trigger = 'auto') {
  const pre = before(world, rec, trigger, who);
  (who.agent_id ? rec.agent('scout') : rec).compaction('The work so far.', trigger);
  const start = started(world, rec, 'compact', who);
  const post = fire(world, rec, 'PostCompact', trigger, { trigger, compact_summary: 'The work so far.' }, who);
  for (const runs of [pre, post]) {
    assert.deepEqual(failedRuns(runs), [], `a hook failed around the compaction${shown(runs)}`);
    notStopped(runs);
  }
  return { pre, start };
}
// A message, a report or a notice reaching a session, and the entry it leaves in the record.
const KINDS = {
  'a message': (n) => `MINE-next-${n} and now the badge`,
  "an agent's report": () => '<task-notification>\n<task-id>a0b1c2d3</task-id>\n<status>completed</status>\n<summary>Agent "A piece of work" finished</summary>\n<result>The badge is built.</result>\n</task-notification>',
  'a notice': () => '<task-notification>\n<task-id>b7c8d9e0</task-id>\n<status>completed</status>\n<summary>Background command "Run the checks" completed (exit code 0)</summary>\n</task-notification>',
};
function sent(world, rec, kind, who = LEAD) {
  const words = KINDS[kind]((world.messages = (world.messages ?? 0) + 1));
  const runs = fire(world, rec, 'UserPromptSubmit', null, { prompt: words, permission_mode: 'default', prompt_id: `p${world.messages}` }, who);
  if (kind === 'a message') rec.typed(words); else rec.report(words);
  return context(runs);
}
const everyKind = (world, rec, who) => Object.keys(KINDS).map((kind) => ({ kind, texts: sent(world, rec, kind, who) }));

const lead = (world) => session(world);
const aboutIt = (texts) => texts.filter((t) => /said\.mjs|project[- ]manager/i.test(t));

// ---- the record and the events

Given('the lead\'s session has a record in which the person said {string}', function (words) {
  const rec = lead(this);
  rec.says('How should the desk greet a caller?');
  rec.typed(words);
  rec.says('Noted.');
});
Given('a second session of the lead has a record in which the person said {string}', function (words) {
  const rec = session(this, OTHER);
  rec.typed(words);
  rec.says('Noted.');
});
Given('the session keeps no record', function () {
  const rec = lead(this);
  rec.gone = true;
  fs.rmSync(rec.file);
});

When('the lead\'s session is compacted', slow, function () { this.compacted = compaction(this, lead(this)); });
When('the second session is compacted', slow, function () { this.compacted = compaction(this, session(this, OTHER)); });

// ---- before a compaction

When('a compaction of the main session starts, its trigger {string}', slow, function (trigger) {
  this.pre = before(this, lead(this), trigger, LEAD);
});
When('a compaction of an agent starts', slow, function () {
  this.pre = before(this, lead(this), 'auto', AGENT);
});
function instructions(runs) {
  assert.deepEqual(failedRuns(runs), [], `a hook failed${shown(runs)}`);
  notStopped(runs);
  for (const r of runs) {
    // Claude Code puts whatever is printed into the instructions, JSON included.
    assert.ok(!r.stdout.trim().startsWith('{'), `JSON is printed into the summary's instructions${shown(runs)}`);
    assert.ok(r.stdout.length <= 10000, `the instructions are ${r.stdout.length} characters, and Claude Code cuts them at 10,000`);
  }
  return runs.map((r) => r.stdout.trim()).filter(Boolean).join('\n');
}
Then('the summary is given instructions in plain text of at most 10000 characters', function () {
  this.instructions = instructions(this.pre);
  assert.ok(this.instructions, `no instructions are printed${shown(this.pre)}`);
});
Then('the summary was given instructions to keep the person\'s decisions in their own words', function () {
  const text = instructions(this.compacted.pre);
  assert.match(text, /decision|decided/i, `the summary is not told to keep the decisions:\n${text || '(nothing)'}`);
  assert.match(text, /own words|verbatim|word for word|as (they|the person) (said|wrote|put)/i, `the summary is not told to keep them in the person's words:\n${text}`);
});
Then('the summary is given no instructions', function () {
  assert.equal(instructions(this.pre), '', `instructions are printed${shown(this.pre)}`);
});
const asks = (world, wanted) => {
  for (const [what, pattern] of wanted) assert.match(world.instructions, pattern, `the instructions do not ask ${what}:\n${world.instructions}`);
};
Then('they ask to keep the person\'s decisions and corrections, in their own words', function () {
  asks(this, [['for decisions', /decision|decided/i], ['for corrections', /correct/i], ['for the person\'s own words', /own words|verbatim|word for word|as (they|the person) (said|wrote|put)/i]]);
});
Then('they ask to keep what isn\'t yet written into the plan', function () {
  asks(this, [['for what the plan does not have yet', /(\bnot\b|n't\b|\bun(written|recorded)\b|\bmissing\b)[^.;\n]{0,60}\bplan\b|\bplan\b[^.;\n]{0,60}(\bnot\b|n't\b|\black(s|ing)?\b|\bmissing\b)/i]]);
});
Then('they ask to keep the piece of work in progress and its brief', function () {
  asks(this, [['for the work in progress', /in progress|under ?way|in hand|current|being (done|worked)/i], ['for its brief', /brief/i]]);
});
Then('they ask to keep the names of its design pages, and not to retell them', function () {
  asks(this, [['for design pages by name', /design page[^\n]{0,120}\bname|\bname[^\n]{0,120}design page/i], ['that they not be retold', /retell|retold|(\bnot\b|n't\b|\bnever\b|\bwithout\b|rather than|instead of)[^.;\n]{0,60}(paraphras|summari[sz]|restat|describ|\bsay(s|ing)?\b|content|text)/i]]);
});
Then('they ask to keep its brief and the names of its design pages', function () {
  asks(this, [['for its brief', /brief/i], ['for design pages by name', /design page[^\n]{0,120}\bname|\bname[^\n]{0,120}design page/i]]);
});

// ---- a hook that fails before a compaction

const BROKEN = path.join(repo, 'plan', 'components', 'plugin', 'checks', 'stand-ins', 'plan-fails.mjs');
Given('every look at the project\'s plan fails', function () {
  this.env.NODE_OPTIONS = `--import "${pathToFileURL(BROKEN).href}"`;
  this.env.LP_FAILS_UNDER = path.join(this.root, 'plan');
});
Then('nothing is printed for the summary, the reason is on standard error, and the hook exits 1', function () {
  assert.ok(this.pre.length, `no hook in hooks.json fits a compaction${shown(this.pre)}`);
  notStopped(this.pre);
  assert.deepEqual(this.pre.map((r) => r.stdout), this.pre.map(() => ''), `something is printed into the summary's instructions${shown(this.pre)}`);
  const failed = this.pre.filter((r) => r.status !== 0);
  assert.ok(failed.length, `no hook reports that it failed${shown(this.pre)}`);
  for (const r of failed) {
    assert.equal(r.status, 1, `exit 2 would block the compaction, and the failure is to exit 1${shown(this.pre)}`);
    assert.match(r.stderr, /made to fail/, `the reason is not on standard error${shown(this.pre)}`);
  }
});
const toldPerson = (runs) => runs.map((r) => r.json?.systemMessage).filter(Boolean);
When('the plan can be read again, and the session starts after that compaction', slow, function () {
  delete this.env.NODE_OPTIONS;
  delete this.env.LP_FAILS_UNDER;
  const rec = lead(this);
  rec.compaction();
  this.hooks = started(this, rec, 'compact', LEAD);
});
Then('the person is told that the summary\'s instructions failed', function () {
  notStopped(this.hooks);
  assert.deepEqual(failedRuns(this.hooks), [], `a hook failed at the start${shown(this.hooks)}`);
  assert.ok(toldPerson(this.hooks).some((m) => /compact|summary/i.test(m) && /fail|could ?n[o']t|not given/i.test(m)), `the person is not told that the hook before the compaction failed${shown(this.hooks)}`);
});
Then('after the next compaction, which works, the person is told of no failure', slow, function () {
  const { pre, start } = compaction(this, lead(this));
  assert.ok(instructions(pre), `the next compaction is given no instructions${shown(pre)}`);
  assert.deepEqual(toldPerson(start), [], `the person is told again of a failure${shown(start)}`);
});

// ---- the start after a compaction

// The one command among texts, which is for the lead to put in a brief.
function briefCommand(world, rec, texts) {
  const found = texts.flatMap(commands);
  assert.equal(found.length, 1, `${found.length} commands for said.mjs are given, not one, each on a line of its own:\n${texts.join('\n---\n')}`);
  assert.deepEqual(argumentsOf(world, found[0]), [printed(rec.file)], `the command does not read this session's record: ${found[0]}`);
  return found[0];
}
const startTexts = (world) => context(world.compacted.start);
function comparisonText(world) {
  const texts = startTexts(world).filter((t) => /said\.mjs|session record/i.test(t) || t.includes(printed(lead(world).file)));
  assert.ok(texts.length, `the start after the compaction says nothing of the record or the comparison${shown(world.compacted.start)}`);
  return texts.join('\n');
}
const says = (text, wanted) => {
  for (const [what, pattern] of wanted) assert.match(text, pattern, `the lead is not told ${what}:\n${text}`);
};
Then('the lead is told where the person\'s own words are kept, to search them with Grep and never open the record whole', function () {
  const text = comparisonText(this);
  const prose = text.split('\n').filter((l) => !commands(l).length).join('\n');
  assert.ok(prose.includes(printed(lead(this).file)), `the record's path is not given for the lead to search:\n${text}`);
  says(text, [['that the record holds the person\'s own words', /own words|the person said|what the person/i], ['to search with Grep', /\bGrep\b/], ['to print only the matching text with a little around it', /around|surrounding|either side/i], ['not to open it whole', /\bwhole\b|\bin full\b|\bentire/i]]);
});
Then('it is told the comparison is due and what to do about it, with the command for the brief', function () {
  const text = comparisonText(this);
  says(text, [['that the comparison is due', /\bdue\b|compar/i], ['to finish or hold the present step', /finish[^\n]*\bhold|\bhold[^\n]*finish/i], ['to start a new project manager on it', /new project[- ]manager/i], ['to ask the person about what comes back unclear', /\bask\b[^\n]*(unclear|not clear|isn't clear)|(unclear|not clear|isn't clear)[^\n]*\bask\b/i], ['that the command is for the brief', /brief/i]]);
  this.command = briefCommand(this, lead(this), startTexts(this));
});
Then('each text given at that start is within 10000 characters', function () {
  for (const t of startTexts(this)) assert.ok(t.length <= 10000, `a text is ${t.length} characters, and Claude Code would cut it`);
});
Then('that command, pasted and run, prints {string}', slow, function (words) {
  const reading = readAll(this, lead(this), { command: this.command });
  assert.ok(reading.words.includes(words), `"${words}" is not printed:\n${reading.words}`);
});
Then('the start after the compaction gives no word of the record or of a comparison', function () {
  assert.deepEqual(startTexts(this).filter((t) => /said\.mjs|session record|comparison|project[- ]manager/i.test(t) || t.includes(printed(recordsFolder(this)))), [], `it is told of the comparison${shown(this.compacted.start)}`);
});

// Who is not the lead's session after a compaction: what happens to each, and the start texts it brings.
const OTHERS = {
  'an agent of the lead\'s session is compacted': (world, rec) => context(compaction(world, rec, AGENT).start),
  'a session run as another agent is compacted': (world, rec) => context(compaction(world, rec, { agent_type: 'claude' }).start),
  'a session run as no agent is compacted': (world, rec) => context(compaction(world, rec, {}).start),
  'the lead\'s session starts for the first time': (world, rec) => context(started(world, rec, 'startup', LEAD)),
};
When(/^(an agent of the lead's session is compacted|a session run as another agent is compacted|a session run as no agent is compacted|the lead's session starts for the first time)$/, slow, function (what) {
  this.brought = OTHERS[what](this, lead(this));
});
Then('that start says nothing of the record or of a comparison', function () {
  assert.deepEqual(this.brought.filter((t) => /said\.mjs|session record|comparison|project[- ]manager/i.test(t) || t.includes(printed(recordsFolder(this)))), [], `it is told of the comparison:\n${this.brought.join('\n---\n')}`);
});

// ---- each message after it

When('the lead gets a message, an agent\'s report and a notice', slow, function () { this.got = everyKind(this, lead(this)); });
When('the second session gets a message, an agent\'s report and a notice', slow, function () { this.got = everyKind(this, session(this, OTHER)); });
When('a session run as another agent gets a message', slow, function () { this.got = [{ kind: 'a message', texts: sent(this, lead(this), 'a message', { agent_type: 'claude' }) }]; });
When('a session run as no agent gets a message', slow, function () { this.got = [{ kind: 'a message', texts: sent(this, lead(this), 'a message', {}) }]; });

function reminded(world, rec) {
  assert.ok(world.got?.length, 'the fixture is wrong: nothing was sent');
  for (const { kind, texts } of world.got) {
    const lines = texts.join('\n').split('\n').map((l) => l.trim()).filter(Boolean);
    assert.equal(lines.length, 2, `with ${kind} comes ${lines.length} lines, not one short line and then the command:\n${lines.join('\n') || '(nothing)'}`);
    const [line] = lines;
    assert.ok(line.length <= 300, `the line with ${kind} is ${line.length} characters, not short: ${line}`);
    says(line, [['to finish or hold the present step', /(finish.*\bhold)|(\bhold.*finish)/i], ['to start a new project manager on the comparison', /new project[- ]manager/i], ['to ask the person about what comes back unclear', /(\bask\b.*(unclear|not clear|isn't clear))|((unclear|not clear|isn't clear).*\bask\b)/i]]);
    assert.deepEqual(commands(lines[1]), [lines[1]], `the second line is not the command: ${lines[1]}`);
    world.command = briefCommand(world, rec, texts);
  }
}
Then('each comes with the reminder, one short line and then the command for the brief', function () { reminded(this, lead(this)); });
Then('each of the second session\'s comes with the reminder', function () { reminded(this, session(this, OTHER)); });
Then('none comes with a reminder', function () {
  assert.ok(this.got?.length, 'the fixture is wrong: nothing was sent');
  for (const { kind, texts } of this.got) assert.deepEqual(aboutIt(texts), [], `a reminder comes with ${kind}:\n${texts.join('\n')}`);
});

// ---- the comparison

const read = (world, rec) => { world.reading = readAll(world, rec, { command: world.command }); };
When('the project manager reads what was said with the reminder\'s command', slow, function () { read(this, lead(this)); });
When('the project manager notes the comparison done', slow, function () { note(this, lead(this), this.reading.compared); });
When('the comparison of the first session is made and noted done', slow, function () {
  read(this, lead(this));
  note(this, lead(this), this.reading.compared);
});
// With no record there is nothing to read: the script's own last line is what the project manager runs.
When('the project manager finds no record and notes the comparison done as told', slow, function () {
  const rec = lead(this);
  const r = pasted(this, rec, this.command);
  const last = r.stdout.trim().split('\n').at(-1).trim();
  assert.deepEqual(argumentsOf(this, last), ['compared', printed(rec.file)], `it does not end with compared without a place:\n${r.stdout}${r.stderr}`);
  note(this, rec, last);
});
