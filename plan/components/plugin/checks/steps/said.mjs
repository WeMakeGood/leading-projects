// What the person said, read back with said.mjs as a project manager would: the first command by its form, and
// every later one pasted into sh exactly as it was printed. Nothing here knows how the script finds the words or
// where it keeps its note.
import { Given, When, Then, After } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { plugin, shipped, files, write } from './project.mjs';
import { hookEnvironment } from './hooks.mjs';
import { record, recordsFolder, odd, printed } from './record.mjs';

const slow = { timeout: 60000 };
// How much of a command's output Claude Code gives an agent back, so more than this isn't one reading. It counts
// bytes: past that, 2.1.325 gives the agent the first 2 KB and writes the whole to a file of its own.
const ONE_READING = 30000;
export const SESSION = '5d1c0a8e-0000-4000-8000-000000000001';
const OTHER = '5d1c0a8e-0000-4000-8000-000000000002';

// The record of the lead's session. The plugin it runs with is a copy in a folder with spaces and quotes in its
// name, as the record is, so that every command printed has to quote both.
export function session(world, id = SESSION) {
  world.records ??= new Map();
  if (!world.records.size) {
    const copy = path.join(world.base, odd, 'plugin');
    fs.cpSync(plugin, copy, { recursive: true });
    world.shipped = copy;
    // Not the name a hook would have in a session started with --plugin-dir, which a script could guess.
    world.pluginData = 'leading-projects-a-marketplace';
  }
  if (!world.records.has(id)) world.records.set(id, record(world, id));
  return world.records.get(id);
}
const theirs = (world) => session(world);

export const script = (world) => path.join(shipped(world), 'skills', 'leading-projects', 'scripts', 'said.mjs');

// What a command an agent runs with Bash is given: not what only a hook is, such as the plugin's data folder.
function bash(world, rec) {
  const env = hookEnvironment(world, shipped(world), world.root);
  for (const k of ['CLAUDE_PLUGIN_DATA', 'CLAUDE_PLUGIN_ROOT', 'CLAUDE_PROJECT_DIR']) delete env[k];
  return { ...env, CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: rec.id };
}
const options = (world, rec) => ({ cwd: world.root, env: bash(world, rec), encoding: 'utf8', timeout: 20000, maxBuffer: 20 * 1024 * 1024 });
const shown = (r) => `\n--- exit ${r.status} ---\n${`${r.stdout}${r.stderr}`.slice(-3000) || '(nothing)'}`;

export function pasted(world, rec, command) { return spawnSync('sh', ['-c', command], options(world, rec)); }
function first(world, rec) {
  assert.ok(fs.existsSync(script(world)), 'the plugin has no skills/leading-projects/scripts/said.mjs');
  return spawnSync(process.execPath, [script(world), rec.file], options(world, rec));
}

const nonEmpty = (text) => text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
export const isCommand = (line) => /^node\s.*said\.mjs/.test(line.trim());
export const commands = (text) => nonEmpty(text).filter(isCommand);
// The words a shell would pass to node, so that the quoting is judged by what it comes to.
export function argv(line) {
  const r = spawnSync('sh', ['-c', line.replace(/^node\s+/, "printf '%s\\0' ")], { encoding: 'utf8' });
  assert.equal(r.status, 0, `the command can't be read by sh: ${line}\n${r.stderr}`);
  return r.stdout.split('\0').slice(0, -1);
}
// The command's arguments, having made sure that it runs this plugin's said.mjs.
export function argumentsOf(world, line) {
  const [run, ...rest] = argv(line);
  assert.ok(run && fs.existsSync(run) && fs.realpathSync(run) === fs.realpathSync(script(world)), `the command does not run this plugin's said.mjs: ${line}`);
  return rest;
}
const without = (text) => text.split(/\r?\n/).filter((l) => !isCommand(l)).join('\n');

// Reads to the end, one command after another. `after` is run once the first part is printed.
export function readAll(world, rec, { command, after } = {}) {
  let r = command ? pasted(world, rec, command) : first(world, rec);
  const parts = [];
  for (;;) {
    assert.equal(r.status, 0, `the reading failed${shown(r)}`);
    const size = Buffer.byteLength(r.stdout);
    assert.ok(size <= ONE_READING, `a part is ${size} bytes, more than one reading`);
    parts.push(r.stdout);
    const last = nonEmpty(r.stdout).at(-1) ?? '';
    assert.ok(isCommand(last), `the part does not end with the next command${shown(r)}`);
    const args = argumentsOf(world, last);
    if (args[0] === 'compared') {
      assert.equal(args[1], printed(rec.file), `the compared command names another record: ${last}`);
      assert.ok(args[2], `the compared command gives no place, though the record was read: ${last}`);
      return { parts, words: parts.map(without).join('\n'), compared: last };
    }
    assert.deepEqual([args[0], args[1], args.length], [printed(rec.file), '--from', 3], `the next command is not for the next part of this record: ${last}`);
    assert.deepEqual(commands(r.stdout).filter((c) => argv(c)[1] === 'compared'), [], 'compared is offered before the last part');
    assert.ok(parts.length < 40, 'the reading never ends');
    if (parts.length === 1) after?.();
    r = pasted(world, rec, last);
  }
}
export function note(world, rec, command) {
  const r = pasted(world, rec, command);
  assert.equal(r.status, 0, `the compared command failed${shown(r)}`);
}

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const times = (text, marker) => (text.match(new RegExp(`${escaped(marker)}(?![\\w-])`, 'g')) ?? []).length;
// The words of a table row or a step start with a marker of their own, MINE-... or NOT-...
const marker = (words) => words.split(/\s/)[0];
function printsOnceInOrder(text, list) {
  let from = -1;
  for (const words of list) {
    assert.equal(times(text, marker(words)), 1, `"${words}" is printed ${times(text, marker(words))} times, not once:\n${text.slice(0, 4000)}`);
    const at = text.indexOf(marker(words));
    assert.ok(at > from, `"${words}" is out of the order it was said in:\n${text.slice(0, 4000)}`);
    from = at;
  }
}
// The lines of an output that name an entry of a file by its line.
const places = (text, file) => text.split('\n').filter((l) => l.includes(path.basename(file))).map((l) => l.split(printed(file)).join(' '))
  .flatMap((l) => [...l.matchAll(/(?::|\blines?\s+)(\d+)\b/gi)].map((m) => Number(m[1])));

// ---- what the record holds

const SAID = {
  'typed': (rec, row) => rec.typed(row.words),
  'sent while the lead worked': (rec, row, marked) => rec.midTurn(row.words, { marked }),
  'sent by an app': (rec, row) => rec.sent(row.words),
  'picked in a dialog': (rec, row) => rec.answered({ [row.asked]: row.words }),
  'their own words in a dialog': (rec, row) => rec.answered({ [row.asked]: row.words }),
  'on a permission they approved': (rec, row) => rec.approved(row.words),
  'on a permission they refused': (rec, row) => rec.refused(row.words),
  'pasted': (rec, row) => rec.pasted(row.words),
  'given to a command': (rec, row) => rec.command(row.words, `NOT-expanded the command's own text, run with ${row.words.replace('MINE-', '')}`),
  'beside an image': (rec, row, marked) => rec.withImage(row.words, { marked }),
  'a note on a dialog answer': (rec, row, marked, world) => {
    rec.answered({ [row.asked]: 'MINE-notedanswer by the door' }, { [row.asked]: row.words });
    (world.also ??= []).push('MINE-notedanswer');
  },
  'as words to a built-in command': (rec, row, marked, world) => {
    rec.builtIn('autocompact', row.words);
    (world.also ??= []).push('/autocompact');
  },
  'as words to a command written as a system entry': (rec, row, marked, world) => {
    rec.systemCommand('rename', row.words);
    (world.also ??= []).push('/rename');
    (world.never ??= []).push('NOT-answered');
  },
  "as words to a command that isn't available there": (rec, row, marked, world) => {
    rec.systemCommand('plan', row.words, { plain: true });
    (world.also ??= []).push('/plan');
    (world.never ??= []).push('NOT-answered');
  },
  'with a browser block in front': (rec, row, marked, world) => {
    rec.inBrowser(row.words);
    (world.never ??= []).push('NOT-browser');
  },
  'typed to an agent': (rec, row) => rec.agent('scout').toldByPerson(row.words),
  "on an agent's permission they approved": (rec, row) => rec.agent('scout').approved(row.words),
  "on an agent's permission they refused": (rec, row) => rec.agent('scout').refused(row.words),
};
const NOT_SAID = {
  "an agent's report": (rec, words) => rec.report(words),
  'a report that arrives while the lead works': (rec, words) => rec.reportMidTurn(words),
  "another session's message": (rec, words) => rec.peer(words),
  'a prompt the model scheduled': (rec, words) => rec.scheduled(words),
  'the summary of a compaction': (rec, words) => rec.compaction(words),
  'what a tool returned': (rec, words) => rec.toolOutput(words),
  'a ! command they ran': (rec, words) => rec.bang(words),
  'the words typed after /compact': (rec, words) => rec.compactedByHand(words),
  'a /compact typed alone': (rec) => rec.compactedByHand(''),
  'a built-in command typed alone': (rec) => rec.builtIn('context', ''),
  "a shell command's output": (rec, words) => rec.shellOutput(words),
  'a message taken back before it was sent': (rec, words) => rec.takenBack(words),
  "an agent's brief": (rec, words) => rec.agent('scout').brief(words),
  "the lead's message to an agent": (rec, words) => rec.agent('scout').toldByLead(words),
};
function said(world, rows, marked) {
  const rec = theirs(world);
  world.said ??= [];
  if (!rec.lines()) rec.says('What shall we do first?');
  for (const row of rows) {
    assert.ok(SAID[row.how], `the fixture is wrong: no such way of saying: ${row.how}`);
    SAID[row.how](rec, row, marked, world);
    world.said.push(row);
    // An agent has been told something: its file holds Claude Code's copy of it too.
    if (row.how === 'typed' && marked && fs.existsSync(rec.file.replace(/\.jsonl$/, ''))) rec.agent('scout').copied(row.words);
    rec.bookkeeping();
    rec.says('Noted. And next?');
  }
}
Given('the record holds, said by the person:', function (table) { said(this, table.hashes(), true); });
Given('the record holds, as an app sends it and nothing marks the sender:', function (table) {
  said(this, table.hashes().map((r) => ({ ...r, how: r.how === 'typed' ? 'sent by an app' : r.how })), false);
});
Given('the record holds, not said by the person:', function (table) {
  const rec = theirs(this);
  for (const { what, words } of table.hashes()) {
    assert.ok(NOT_SAID[what], `the fixture is wrong: no such thing: ${what}`);
    NOT_SAID[what](rec, words);
    (this.notSaid ??= []).push(words);
    rec.says('Noted.');
  }
  rec.dismissed('Shall the sheet be printed?');
});

// A reply of some 3,500 characters, with a mark about 1,200 characters before its end and one about 2,200.
const filler = (n) => 'Here is what I found at the desk. '.repeat(n);
const reply = (end) => `BEGIN-${end} ${filler(40)}FAR-${end} ${filler(30)}NEAR-${end} ${filler(34)}Shall I go on? ${end}`;
Given('the lead ends a long reply with {string}, and the person answers {string}', function (end, words) {
  const rec = theirs(this);
  rec.says(reply(end));
  const line = rec.lines();
  rec.typed(words);
  (this.replies ??= []).push({ end, words, file: rec.file, line });
});
Given('an agent ends a long reply with {string}, and the person types {string} to it', function (end, words) {
  const agent = theirs(this).agent('scout');
  agent.says(reply(end));
  const line = agent.lines();
  agent.toldByPerson(words);
  (this.replies ??= []).push({ end, words, file: agent.file, line });
});

const long = (name) => `${name} ${'the desk opens at eight and the sheet goes by the door. '.repeat(36)}`;
Given('the record holds {int} long messages from the person, and then one of {int} characters', function (count, size) {
  const rec = theirs(this);
  this.markers = [];
  for (let i = 1; i <= count; i++) {
    const name = `MINE-${String(i).padStart(3, '0')}`;
    this.markers.push(name);
    rec.typed(long(name));
    rec.says('Noted.');
  }
  const third = 'and the tablet stays on the desk. '.repeat(Math.ceil(size / 102)).slice(0, Math.floor(size / 3));
  rec.typed(`MINE-head ${third} MINE-middle ${third} MINE-tail`);
  this.markers.push('MINE-head', 'MINE-middle', 'MINE-tail');
});

Given('the record holds {int} long messages from the person in letters of two bytes each', function (count) {
  const rec = theirs(this);
  this.markers = [];
  for (let i = 1; i <= count; i++) {
    const name = `MINE-${String(i).padStart(3, '0')}`;
    this.markers.push(name);
    rec.typed(`${name} ${'το σήμα πάει δίπλα στην πόρτα. '.repeat(60)}`);
    rec.says('Noted.');
  }
});

Given('a session in which the person typed {string}', function (words) {
  const rec = theirs(this);
  rec.says('What shall we do?');
  rec.typed(words);
});
Given('another session in which the person typed {string}', function (words) {
  session(this, OTHER).typed(words);
});
Given('the person then types {string}', function (words) { theirs(this).typed(words); });
Given('the person then sends {string} while the lead works', function (words) { theirs(this).midTurn(words); });
Given('the person then types {string} to an agent', function (words) { theirs(this).agent('scout').toldByPerson(words); });
Given('the person then types {string} to another agent', function (words) { theirs(this).agent('second').toldByPerson(words); });

// ---- records that can't be read

function shut(world, file) {
  fs.chmodSync(file, 0o000);
  (world.closed ??= []).push(file);
  assert.throws(() => fs.readFileSync(file), 'the file can still be read, so this run cannot make the error (is it run as root?)');
}
const open = (world) => { for (const f of world.closed ?? []) if (fs.existsSync(f)) fs.chmodSync(f, 0o644); };
After(function () { open(this); });

const BROKEN = {
  'is missing': (world, rec) => fs.rmSync(rec.file),
  // What the session writes afterwards is left out, since the test can't write to it either.
  'may not be read': (world, rec) => { rec.gone = true; shut(world, rec.file); },
  'is empty': (world, rec) => fs.writeFileSync(rec.file, ''),
  'is not a record at all': (world, rec) => fs.writeFileSync(rec.file, Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0xff, 0xfe, 0x00, 0x0a, 0x93, 0x00, 0xc3, 0x28, 0x0a])),
};
Given(/^the record (is missing|may not be read|is empty|is not a record at all)$/, function (how) { BROKEN[how](this, theirs(this)); });
Given('the record is in a form nothing knows', function () {
  const rec = theirs(this);
  const turns = [['person', 'MINE-newform greet by first name'], ['model', 'Noted.'], ['person', 'MINE-newform-two no badges']];
  fs.writeFileSync(rec.file, turns.map(([by, body], i) => `${JSON.stringify({ kind: 'turn', by, body, seq: i })}\n`).join(''));
});
Given('the record may be read again', function () {
  open(this);
  theirs(this).gone = false;
});

// ---- reading and noting

When('said.mjs reads the record', slow, function () { this.reading = readAll(this, theirs(this)); });
When('said.mjs reads the record of the other session', slow, function () { this.reading = readAll(this, session(this, OTHER)); });
When('said.mjs reads the record part by part, and the person types {string} after the first part', slow, function (words) {
  const rec = theirs(this);
  this.reading = readAll(this, rec, { after: () => rec.typed(words) });
});
When('the comparison is noted done, with the command the reading ended with', slow, function () {
  note(this, theirs(this), this.reading.compared);
});

Then('each thing the person said is printed once, in the order they said it', function () {
  printsOnceInOrder(this.reading.words, this.said.map((r) => r.words));
  for (const beside of this.also ?? []) assert.ok(times(this.reading.words, beside), `"${beside}", which goes with what was said, is not printed:\n${this.reading.words}`);
  for (const own of this.never ?? []) assert.equal(times(this.reading.words, own), 0, `Claude Code's own block is printed as the person's ("${own}"):\n${this.reading.words}`);
});
Then('each dialog answer is printed with its question', function () {
  const asked = this.said.filter((r) => r.asked);
  assert.ok(asked.length, 'the fixture is wrong: no dialog');
  for (const r of asked) assert.ok(this.reading.words.includes(r.asked), `the question "${r.asked}" is not printed:\n${this.reading.words}`);
});
Then('no entry is named as one it can\'t place', function () {
  const rec = theirs(this);
  const all = [rec.file, ...(this.said.some((r) => r.how.includes('agent')) ? [rec.agent('scout').file] : [])];
  for (const f of all) {
    // A line may be named for another reason: that of a reply, for reading the whole of it.
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    const named = places(this.reading.words, f).filter((n) => !lines[n - 1]?.includes('"type":"assistant"'));
    assert.deepEqual(named, [], `entries of ${path.basename(f)} are named by line, though each is of a known form:\n${this.reading.words}`);
  }
});
Then('none of what the person didn\'t say is printed', function () {
  assert.ok(this.notSaid.length, 'the fixture is wrong: nothing to leave out');
  for (const words of [...this.notSaid, 'NOT-expanded']) assert.equal(times(this.reading.words, marker(words)), 0, `"${words}" is printed as the person's:\n${this.reading.words}`);
  for (const own of ['[Request interrupted', "doesn't want to proceed"]) assert.ok(!this.reading.words.includes(own), `Claude Code's own text is printed as the person's ("${own}"):\n${this.reading.words}`);
});
Then('each answer is printed with the end of what it answered, and not the whole of it', function () {
  const text = this.reading.words;
  let done = -1;
  for (const { end, words } of this.replies) {
    assert.equal(times(text, marker(words)), 1, `"${words}" is not printed once:\n${text}`);
    // BEGIN-{end} holds the end's marker too, so the end is looked for where nothing stands before it.
    const ends = [...text.matchAll(new RegExp(`(?<!(?:BEGIN|FAR|NEAR)-)${escaped(end)}(?![\\w-])`, 'g'))];
    assert.equal(ends.length, 1, `the end of the reply "${end}" is not printed once beside "${words}":\n${text}`);
    const at = [ends[0].index, text.indexOf(marker(words))];
    assert.ok(Math.min(...at) > done, `"${words}" and the end of what it answered ("${end}") are not together:\n${text}`);
    done = Math.max(...at);
    assert.ok(!text.includes(`BEGIN-${end}`), `the whole of the reply is printed, not its end:\n${text.slice(0, 2000)}`);
  }
});
Then('up to about {int} characters of the end of each of those replies are printed', function (size) {
  assert.equal(size, 1500, 'the replies are marked for 1500');
  for (const { end } of this.replies) {
    assert.ok(times(this.reading.words, `NEAR-${end}`), `what stands about 1,200 characters before the end of the reply "${end}" is not printed:\n${this.reading.words}`);
    assert.equal(times(this.reading.words, `FAR-${end}`), 0, `the reply "${end}" is printed from about 2,200 characters before its end:\n${this.reading.words}`);
  }
});
Then('the line of the record that holds the whole of each of those replies is named', function () {
  for (const { end, file, line } of this.replies) {
    assert.ok(places(this.reading.words, file).includes(line), `line ${line} of ${file}, which holds the reply "${end}", is not named:\n${this.reading.words}`);
  }
});
Then('it takes more than one part, and every message is printed whole and in order', function () {
  assert.ok(this.reading.parts.length > 1, 'it is all in one part');
  printsOnceInOrder(this.reading.words, this.markers);
});
Then('{string} has been printed, or the next reading prints it', slow, function (words) {
  const again = readAll(this, theirs(this));
  assert.ok(times(this.reading.words, marker(words)) || times(again.words, marker(words)), `"${words}" is taken as compared and was never printed`);
});
Then('it prints {string}', function (words) {
  assert.ok(times(this.reading.words, marker(words)), `"${words}" is not printed:\n${this.reading.words}`);
});
Then('it does not print {string}', function (words) {
  assert.equal(times(this.reading.words, marker(words)), 0, `"${words}" is printed:\n${this.reading.words}`);
});

// ---- a record that can't be read, or an entry that can't be placed

const SILENCE = /\bnothing (new )?(was |has been |had been )?said\b|\bsaid nothing\b|\bnothing new\b|\bno new (messages|words)\b|\bnothing to compare\b/i;
const PLAINLY = /\bno (session )?record\b|\bcan(not|'t|n't| not)\b|\bcould(n't| not)\b|\bunable\b|\bunreadable\b|\bmissing\b|\bnot found\b|\bunknown\b|\bnot a (session )?record\b/i;
function failedReading(world) {
  const rec = theirs(world);
  const r = first(world, rec);
  const out = `${r.stdout}`;
  const last = nonEmpty(out).at(-1) ?? '';
  assert.ok(isCommand(last), `it does not end with the compared command${shown(r)}`);
  const args = argumentsOf(world, last);
  assert.deepEqual(args.slice(0, 2), ['compared', printed(rec.file)], `it does not end with the compared command for this record: ${last}`);
  const words = without(out);
  assert.ok(words.includes(printed(rec.file)), `it does not say where the record is${shown(r)}`);
  assert.match(words, PLAINLY, `it does not say plainly that the record can't be read${shown(r)}`);
  assert.doesNotMatch(words, SILENCE, `it passes the failure off as silence${shown(r)}`);
  world.failed = { out, words, args, compared: last };
}
const onlyOnceAsked = (words) => nonEmpty(words).some((l) => /\b(told|tell)\b/i.test(l) && /\bask/i.test(l) && /\b(only|once|after|when|before|until)\b/i.test(l));
When('said.mjs tries to read the record', slow, function () { failedReading(this); });
Then('it says the record couldn\'t be read, and where it is, and not that nothing was said', function () {
  assert.ok(this.failed, 'nothing was tried');
});
Then('it ends with the compared command without a place, to be run only once the person has been told and asked', function () {
  assert.equal(this.failed.args.length, 2, `the compared command gives a place, with nothing read: ${this.failed.compared}`);
  assert.ok(onlyOnceAsked(this.failed.words), `no line says to run it only once the person has been told and asked:\n${this.failed.out}`);
});
// Each entry may be named for the project manager to judge, or the whole record given up on. Either is honest.
Then('it either names each entry by its line, or says to run compared only once the person has been told and asked', function () {
  const rec = theirs(this);
  const named = places(this.failed.words, rec.file);
  assert.ok([1, 3].every((n) => named.includes(n)) || (this.failed.args.length === 2 && onlyOnceAsked(this.failed.words)), `the person's entries are neither named nor left to be asked about:\n${this.failed.out}`);
});
Then('that command runs', slow, function () { note(this, theirs(this), this.failed.compared); });
When('the comparison is noted done with that command', slow, function () { note(this, theirs(this), this.failed.compared); });

Given('the record holds an entry of a kind nothing knows, saying {string}', function (words) {
  const rec = theirs(this);
  rec.strange(words);
  (this.unplaced ??= []).push({ file: rec.file, line: rec.lines() });
});
Given('an agent\'s record holds an entry of a kind nothing knows, saying {string}', function (words) {
  const agent = theirs(this).agent('scout');
  agent.strange(words);
  (this.unplaced ??= []).push({ file: agent.file, line: agent.lines() });
});
Given('the record ends with a line cut off part way', function () {
  const rec = theirs(this);
  const line = rec.lines() + 1;
  fs.appendFileSync(rec.file, '{"type":"user","message":{"role":"user","content":"MINE-cut off');
  (this.unplaced ??= []).push({ file: rec.file, line });
});
Then('each of those entries is named by its file and line', function () {
  assert.ok(this.unplaced?.length, 'the fixture is wrong: nothing that can\'t be placed');
  for (const { file, line } of this.unplaced) {
    assert.ok(places(this.reading.words, file).includes(line), `line ${line} of ${file} is not named:\n${this.reading.words}`);
  }
  assert.doesNotMatch(this.reading.words, SILENCE, `it says nothing was said:\n${this.reading.words}`);
});

// ---- what nothing marks, and an agent's record that can't be read

Given('the record holds, with nothing marking them, the project command the person gave {string}', function (args) {
  theirs(this).unmarked.command(args, "NOT-expanded the command's own text");
});
Given('the record holds, with nothing marking them, {string} typed alone, {string} after {string}, and the summary {string}', function (alone, words, compact, summary) {
  const rec = theirs(this);
  rec.unmarked.builtIn(alone.slice(1), '');
  rec.unmarked.builtIn(compact.slice(1), words);
  rec.unmarked.summary(summary);
});
Then('it names no entry as one it can\'t place', function () {
  assert.deepEqual(places(this.reading.words, theirs(this).file), [], `entries are named by line, though each is of a form Claude Code writes:\n${this.reading.words}`);
});

Given('an agent\'s record is in a form nothing knows, holding {string}', function (words) {
  const agent = theirs(this).agent('scout');
  agent.reformed(words);
  this.agentFile = agent.file;
});
Given('that agent\'s record may not be read', function () {
  this.agentFile = theirs(this).agent('scout').file;
  shut(this, this.agentFile);
});
Given('that agent\'s record may be read again', function () { open(this); });
Then('it names that agent\'s record', function () {
  assert.ok(this.reading.words.includes(path.basename(this.agentFile)), `nothing says that ${path.basename(this.agentFile)} holds what couldn't be read:\n${this.reading.words}`);
});

// ---- nothing kept, nothing changed

// Every file the scenario has, but for the session records.
function everything(world, dir = world.base, acc = new Map()) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isSymbolicLink() || f === recordsFolder(world)) continue;
    if (e.isDirectory()) everything(world, f, acc); else acc.set(f, fs.readFileSync(f, 'utf8'));
  }
  return acc;
}
const records = (world) => [...files(recordsFolder(world))];
Given('the project and the records are noted as they are', function () {
  write(this, 'notes.md', '# Notes\n');
  this.kept = { project: [...files(this.root)], records: records(this), all: everything(this) };
});
Then('nothing in the project has changed, and the records are as they were', function () {
  assert.deepEqual([...files(this.root)], this.kept.project, 'a file of the project changed');
  assert.deepEqual(records(this), this.kept.records, 'a session record changed, or a file was put beside it');
});
export function holdingWords(world, markerStart = 'MINE-') {
  return [...everything(world)].filter(([, text]) => text.includes(markerStart)).map(([f]) => path.relative(world.base, f));
}
Then('the person\'s words are in no file but the records', function () {
  assert.deepEqual(holdingWords(this), [], 'the person\'s words are kept in a second place');
});
// Whatever has appeared or changed since, outside the project and the records, is what the plugin keeps.
When('the note of the comparison is lost', function () {
  const touched = [...everything(this)].filter(([f, text]) => this.kept.all.get(f) !== text && !f.startsWith(this.root + path.sep)).map(([f]) => f);
  assert.ok(touched.length, 'noting a comparison kept nothing that could be lost');
  for (const f of touched) fs.rmSync(f);
});
