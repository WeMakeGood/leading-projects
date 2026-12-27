#!/usr/bin/env node
// What the person said, read from Claude Code's own session record, for the comparison with the plan after a
// compaction. It prints their words and keeps them nowhere: its notes hold only how far a reading and a comparison
// got. The record's form is Claude Code's own and changes between versions, so an entry that can't be placed is named
// and a record that can't be read is said to be one, neither being passed over as silence.
import fs from 'node:fs';
import path from 'node:path';
import { saidCommand, comparedTo, noteFile, readNote, writeNote } from './pages.mjs';

const USAGE = 'usage: said.mjs "{record}" | said.mjs "{record}" --from {place} | said.mjs compared "{record}" [{place}]';
const ONE_READING = 28000; // Claude Code gives an agent back 30,000 bytes of a command's output
const BEFORE = 1500; // characters of what they replied to, from its end
const slashed = (p) => p.split(path.sep).join('/');
const size = (text) => Buffer.byteLength(text);

// ---- what an entry is

// The kinds of entry that are nobody's words.
const BOOKKEEPING = new Set(`assistant system progress summary queue-operation last-prompt custom-title ai-title task-summary
  tag relocated agent-name agent-color agent-setting mode permission-mode repl-mode isolation-latch session-owner dev-mods
  memory-mode atis-latch tools-used data-flow-records data-flow-incomplete derived-from worktree-state ended-by-model
  artifact-comment-monitor artifact-autoreact-ledger cost-state pr-link bridge-session history-suppression fork-context-ref
  frame-link speculation-accept file-history-snapshot file-history-delta attribution-snapshot content-replacement
  continued-in resume-head-vouch observer-ref api-request api-request-shape api-request-blob api-request-route
  declined-call call-started`.split(/\s+/));
// The senders Claude Code marks that aren't the person.
const OTHERS = new Set(['task-notification', 'peer', 'coordinator', 'auto-continuation', 'observer', 'observer-activity', 'peer-send-message']);
// What Claude Code itself writes into an entry of the user's where nothing marks the sender: a ! command and what a
// command printed, its notices, and two lines of its own. A tag counts only where it is closed, since a person can
// start a message with its name.
const SHELL = /^<(bash-input|bash-stdout|bash-stderr|local-command-[a-z]+)>[\s\S]*<\/\1>/;
const PROGRAM = /^(<(task-notification|cross-session-message)\b[\s\S]*<\/\2>|\[Request interrupted by user|Another Claude session sent a message)/;
// A whole block that an editor or Claude Code writes beside the person's words.
const BLOCK = /^\s*<(ide_[a-z_]+|system-reminder|browser_instruction|post-tool-use-hook|user-prompt-submit-hook|terminal(?= name=")|browser(?= tabGroupId="))[^>]*>[\s\S]*?<\/\1>/;
const COMMAND = /^<command-(message|name)>/;

const UNPLACED = Symbol('unplaced');

function sender(e, origin, agent) {
  const kind = origin?.kind;
  if (!kind) return 'unmarked';
  if (kind === 'human') return 'person';
  if (OTHERS.has(kind) || (kind === 'plugin' && !origin.asUser)) return 'other';
  // In an agent's record this marks a copy of what the person told the lead.
  if (kind === 'unclassified' && (agent || e.forwardedIntent || e.attachment?.forwardedIntent)) return 'other';
  return 'unknown';
}

function onlyBlocks(text) {
  let rest = text;
  for (let block; (block = BLOCK.exec(rest));) rest = rest.slice(block[0].length);
  return rest !== text && !rest.trim();
}
// The text of a message, without those blocks. They come as blocks of the content of their own, beside others. What is
// the whole message, or is in one text with other words, can't be told from what the person typed, so it stays.
function textOf(content) {
  const blocks = [content ?? []].flat();
  return blocks.map((b) => (typeof b === 'string' ? b : b?.type === 'text' ? b.text ?? '' : ''))
    .filter((s) => s && !(blocks.length > 1 && onlyBlocks(s))).join('\n').trim();
}

// A message the person sent: a command goes by what was typed, and is nothing to the lead when typed alone. What was
// typed after /compact is for the summary.
function message(how, text) {
  const wrapped = /^The user sent a new message while you were working:\n([\s\S]*?)(\n\nThis is how Claude Code surfaces[\s\S]*)?$/.exec(text);
  let words = wrapped ? wrapped[1] : text;
  const command = COMMAND.test(words) && /<command-name>\/?([^<]*)<\/command-name>/.exec(words);
  if (command) {
    const args = /<command-args>([\s\S]*)<\/command-args>/.exec(words)?.[1].trim();
    words = args ? `/${command[1]} ${args}` : '';
  }
  return words && !/^\/(compact(\s[\s\S]*)?|[a-z][\w:-]*)$/.test(words) ? { how, words } : null;
}

// An answer to a question dialog, or a comment on a permission, both of which come with a tool's result.
function fromResult(e, content, calls, quoted) {
  const result = content.find((b) => b?.type === 'tool_result');
  const came = e.toolUseResult, decided = e.permissionDecision;
  const beside = decided?.decision === 'accept' && /^user/.test(decided.source) ? textOf(content) : '';
  if (came?.answers && typeof came.answers === 'object') {
    if (came.afkTimeoutMs) return null; // the dialog answered itself while the person was away
    const lines = [];
    for (const [question, answer] of Object.entries(came.answers)) {
      const added = came.annotations?.[question];
      if (added?.unanswered) continue;
      const given = [answer].flat().join(', ');
      // Where the person only added a note, Claude Code fills the answer with words of its own.
      const picked = !(added?.notes && given === '(notes only)');
      lines.push(quoted('asked', question));
      if (picked) lines.push(theirs(given));
      if (added?.notes) lines.push(picked ? 'their note on that answer:' : 'their note, with no answer picked:', theirs(added.notes));
    }
    if (came.response) lines.push('typed instead of picking:', theirs(came.response));
    if (beside) lines.push('their comment:', theirs(beside));
    return lines.length ? { how: 'answer to a question', body: lines.join('\n') } : null;
  }
  let comment = e.userFeedback;
  if (!comment && result.is_error && e.toolDenialKind === 'user-rejected') {
    comment = /the user said:\n([\s\S]*?)(\n\nNote: The user's next message[\s\S]*)?$/i.exec(textOf(result.content))?.[1];
  }
  comment ||= beside;
  if (!comment) return null;
  const call = calls.get(result.tool_use_id);
  const on = call?.input?.file_path ?? call?.input?.command ?? call?.input?.url ?? call?.input?.pattern ?? '';
  const what = call ? `${call.name} ${String(on).replace(/\s+/g, ' ').slice(0, 200)}`.trim() : 'a tool call';
  return { how: `comment on ${result.is_error ? 'refusing' : 'approving'} ${what}`, words: String(comment) };
}

// What a user entry holds of the person's: null when nothing, UNPLACED when that can't be told.
function fromUser(e, agent, firstOfAgent, calls, quoted) {
  if (e.isCompactSummary) return null;
  const content = e.message?.content;
  if (typeof content !== 'string' && !Array.isArray(content)) return UNPLACED;
  if (Array.isArray(content) && content.some((b) => b?.type === 'tool_result')) return fromResult(e, content, calls, quoted);
  const by = sender(e, e.origin, agent);
  if (by === 'other') return null;
  if (by === 'unknown') return UNPLACED;
  const text = textOf(content);
  if (by === 'unmarked') {
    if (e.isMeta || e.promptSource === 'system' || !text || SHELL.test(text) || PROGRAM.test(text)) return null;
    // An agent's first is its brief.
    if (agent && (e.brief || firstOfAgent)) return null;
    // An app marks no sender, only how the prompt came. A command the person typed comes as no prompt, marked as local
    // or, over a stream in some versions, not marked at all.
    const prompted = ['typed', 'queued', 'sdk', 'suggestion_accepted'].includes(e.promptSource);
    if (!prompted && !COMMAND.test(text)) return e.rowSource === 'local' ? null : UNPLACED;
    // What the person types to an agent is marked as theirs.
    if (agent && prompted) return UNPLACED;
  }
  return message(agent ? 'typed to' : 'typed', text);
}

// A message sent while the model worked.
function fromQueued(e, agent) {
  const { commandMode: mode, prompt, origin, isMeta } = e.attachment;
  if (mode === 'task-notification' || mode === 'bash') return null;
  if ((mode && mode !== 'prompt') || prompt === undefined) return UNPLACED;
  const by = sender(e, origin ?? e.origin, agent);
  if (by === 'other') return null;
  if (by === 'unknown') return UNPLACED;
  const text = textOf(prompt);
  if (by === 'unmarked') {
    if (isMeta || e.isMeta || SHELL.test(text) || PROGRAM.test(text)) return null;
    if (agent) return UNPLACED;
  }
  return message(agent ? 'sent while it worked to' : 'sent while the lead worked', text);
}

// Some commands are a system entry instead: what was typed, or its tags, with what was printed in another. Those the
// program won't run where the session is are among them.
function fromSystem(e, agent) {
  if (e.origin?.kind === 'voice-call') return UNPLACED;
  const text = textOf(e.content);
  if (e.subtype !== 'local_command' || e.isMeta || !(COMMAND.test(text) || text.startsWith('/'))) return null;
  return message(agent ? 'typed to' : 'typed', text);
}

// ---- reading

// What they replied to, on one line: its end, and where the whole of it is when that isn't all of it.
function quote(label, text, file, line) {
  const flat = String(text).replace(/\s+/g, ' ').trim();
  if (flat.length <= BEFORE) return `${label}: ${flat}`;
  return `${label} (the whole of it is at line ${line} of ${slashed(file)}): …${flat.slice(-BEFORE).replace(/^[\uDC00-\uDFFF]/, '')}`;
}
const theirs = (words) => String(words).split(/\r?\n/).map((l) => `| ${l}`).join('\n');

// A record can be hundreds of megabytes, so it is taken a line at a time. `whole` is false for a last line that
// nothing ends.
async function eachLine(file, take) {
  let pieces = [];
  for await (const chunk of fs.createReadStream(file, { encoding: 'utf8' })) {
    let start = 0;
    for (let at; (at = chunk.indexOf('\n', start)) >= 0; start = at + 1) {
      pieces.push(chunk.slice(start, at));
      take(pieces.join(''), true);
      pieces = [];
    }
    if (start < chunk.length) pieces.push(chunk.slice(start));
  }
  if (pieces.length) take(pieces.join(''), false);
}

// What one record holds that is the person's or can't be placed, and how far it was read. `agentName` is given for
// an agent's record.
async function readRecord(file, order, agentName) {
  const inAgent = agentName !== undefined;
  const found = [], calls = new Map();
  let n = 0, lines = 0, time = 0, known = 0, before = null, seenUser = false;
  await eachLine(file, (line, whole) => {
    n++;
    if (!line.trim()) { lines = n; return; }
    let e = null;
    try { e = JSON.parse(line); } catch { /* cut off, or no record */ }
    // The time orders what is printed, and nothing more: how far a file was read goes by its lines.
    time = Date.parse(e?.timestamp) || time;
    // A line cut off part way may be whole the next time, so it is never counted as read.
    const complete = whole || Boolean(e);
    if (complete) lines = n;
    const add = (what) => found.push({ order, line: n, time: complete ? time : Infinity, cut: !complete, ...what });
    const unplaced = () => add({ text: `== an entry this script can't place, which may be the person's: read line ${n} of ${slashed(file)} and judge it with the others` });
    if (!e || typeof e !== 'object') return unplaced();

    const agent = inAgent || e.isSidechain;
    let got = null;
    if (e.type === 'user') {
      got = fromUser(e, agent, !seenUser, calls, (label, text) => quote(label, text, file, n));
      seenUser = true;
    } else if (e.type === 'attachment') {
      if (e.attachment?.type === 'queued_command') got = fromQueued(e, agent);
    } else if (!BOOKKEEPING.has(e.type)) {
      return unplaced();
    } else if (e.type === 'system') {
      got = fromSystem(e, agent);
    }
    known++;

    if (e.type === 'assistant' && Array.isArray(e.message?.content)) {
      for (const b of e.message.content) if (b?.type === 'tool_use') calls.set(b.id, b);
      const text = e.isApiErrorMessage ? '' : textOf(e.message.content);
      if (text) before = { text, line: n };
    }
    if (got === UNPLACED) return unplaced();
    if (!got) return;
    const how = got.how.endsWith(' to') ? `${got.how} the agent ${agentName ?? ''}`.trim() : got.how;
    // A dialog's answer shows its question instead.
    const reply = got.body === undefined && before ? [quote('after', before.text, file, before.line)] : [];
    add({ uuid: e.uuid, text: [`== ${how}`, ...reply, got.body ?? theirs(got.words)].join('\n') });
  });
  return { found, lines, known, count: n };
}

// What each agent of the session was told, from the files beside the session's record.
async function readAgents(record) {
  const folder = path.join(record.replace(/\.jsonl$/, ''), 'subagents');
  const read = [], failed = [];
  let names = [];
  try { names = fs.readdirSync(folder).filter((f) => /^agent-.*\.jsonl$/.test(f)).sort(); } catch (e) {
    if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') failed.push({ file: folder, why: e.message });
  }
  for (const [i, name] of names.entries()) {
    const file = path.join(folder, name);
    let called = name.slice(6, -6);
    try {
      const meta = JSON.parse(fs.readFileSync(file.replace(/\.jsonl$/, '.meta.json'), 'utf8'));
      called = meta.name || (meta.description && `"${meta.description}"`) || called;
    } catch { /* its id will do */ }
    try { read.push({ name, ...await readRecord(file, i + 1, called) }); } catch (e) { failed.push({ file, why: e.message }); }
  }
  return { read, failed };
}

// A cut-off line is shown though it isn't counted, so that it isn't passed over.
const between = (found, after, upTo) => found.filter((x) => x.line > after && (x.cut || x.line <= upTo));

// Everything the person said after `since`, oldest first, and how far that reaches; or why it can't be told. `bound`
// is how far the first part of this reading took each record, so that its later parts hold the same entries.
async function said(record, since, bound) {
  let main;
  try { main = await readRecord(record, 0); } catch (e) {
    return { why: e.code === 'ENOENT' ? 'there is no such file' : e.message };
  }
  if (!main.known) return { why: main.count ? 'it holds nothing this script knows as a session record' : 'it is empty' };
  // A record shorter than what was compared isn't the one that was: it is read from the start.
  const from = since.lines > main.lines ? { lines: 0, agents: {} } : since;
  const lines = bound?.lines ?? main.lines;
  const { read, failed } = await readAgents(record);
  // A fork's record starts with a copy of the lead's.
  const seen = new Set(main.found.map((x) => x.uuid).filter(Boolean));
  const items = between(main.found, from.lines, lines);
  // Each agent's record has its own place, a count of its lines. A time won't do: an entry can reach its file long
  // after the time written in it, and after later ones have reached other files. A record that couldn't be read keeps
  // the place it had.
  const agents = { ...from.agents };
  for (const r of read) {
    const after = agents[r.name] > r.lines ? 0 : agents[r.name] ?? 0;
    agents[r.name] = bound?.agents ? bound.agents[r.name] ?? after : r.lines;
    items.push(...between(r.found, after, agents[r.name]).filter((x) => !seen.has(x.uuid)));
  }
  items.sort((a, b) => a.time - b.time || a.order - b.order || a.line - b.line);
  for (const { file, why } of failed) {
    items.push({ text: `== what was typed to an agent is unknown: ${slashed(file)} couldn't be read (${why}). Report it, so that the person is asked.` });
  }
  return { items, since: from, lines, agents };
}

// What a reading leaves for its later parts and for `compared`: where it started, and how far it took each agent's
// record. Numbers and file names only.
function readingOf(record, id) {
  try {
    const n = JSON.parse(readNote(record, 'reading'));
    if (n?.id === id && n.from?.agents && n.agents) return n;
  } catch { /* garbled */ }
  return null;
}

// ---- printing

// One reading's worth of the items from `index`, `offset` characters into it, and where the next one starts.
function part(items, index, offset, room) {
  const body = [];
  let used = 0, i = index, at = offset;
  while (i < items.length) {
    const head = at ? '(more of the entry above)\n| ' : '';
    const rest = head + items[i].text.slice(at);
    if (used + size(rest) + 2 <= room) {
      body.push(rest);
      used += size(rest) + 2;
      i++;
      at = 0;
      continue;
    }
    if (body.length) break;
    // Longer than a reading by itself: cut at a space or the end of a line, and never through a character.
    const most = fitting(rest, room);
    let cut = Math.max(most.lastIndexOf(' '), most.lastIndexOf('\n'));
    if (cut < most.length / 2) cut = most.length;
    body.push(rest.slice(0, cut));
    at += cut - head.length;
    break;
  }
  return { body, next: i < items.length ? [i, at] : null };
}

// The longest start of a text that is at most `room` bytes and ends between two characters.
function fitting(text, room) {
  const bytes = Buffer.from(text);
  let end = Math.min(room, bytes.length);
  while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--;
  return bytes.toString('utf8', 0, end);
}

async function print(record, place) {
  // A later part goes by what the first took: how far into the record, which reading, and the last compaction before
  // it was read, so that one during the reading isn't counted as compared.
  const [upTo, id, mark, count, index, offset] = place ?? [undefined, Date.now(), Number(readNote(record, 'compacted')) || 0, 0, 0, 0];
  const reading = place ? readingOf(record, id) : null;
  const since = reading?.from ?? comparedTo(record) ?? { lines: 0 };
  const all = await said(record, { lines: since.lines, agents: since.agents ?? {} }, place && { lines: upTo, agents: reading?.agents });
  if (all.why) {
    console.log([
      'leading-projects: the session record couldn\'t be read, so what the person said since the last comparison is unknown. Don\'t take this for silence.',
      `Why: ${all.why}`,
      `Record: ${slashed(record)}`,
      'Report that their words couldn\'t be read back, so that they are asked whether anything they decided is missing from the plan, and stop.',
      'Run the command below only once the person has been told and asked:',
      saidCommand(record, { compared: true }),
    ].join('\n'));
    return;
  }
  if (!place || reading) {
    // Where this can't be written, the words are printed all the same, and what was typed to an agent is printed
    // again the next time.
    try { writeNote(record, 'reading', JSON.stringify({ id, from: all.since, agents: all.agents })); } catch { /* */ }
  }
  // Without that note the agents' records may have grown between two parts, and an entry put among those already
  // printed would push another past where this part starts. So where the number of entries changed, start over.
  const at = count === all.items.length ? [index, offset] : [0, 0];
  const header = !all.items.length ? 'leading-projects: the record holds nothing from the person since the last comparison.'
    : `leading-projects: what the person said since ${all.since.lines ? 'the last comparison' : 'the session began'}, oldest first${at[0] || at[1] ? ', continued' : ''}. Their words are the lines starting "| ". "after" is the end of what they were replying to; where it names a line, Read that file with that line as the offset and a limit of 1 for the whole.`;
  const to = [all.lines, id, mark];
  const more = (next) => ['There is more. Read it all before you note anything as compared:', saidCommand(record, { rest: ['--from', [...to, all.items.length, ...next].join('-')] })];
  const done = ['That is all of it. Once it is compared with the plan and nothing waits for the person, note it done:',
    saidCommand(record, { compared: true, rest: [to.join('-')] })];
  const frame = size([header, ...more([all.items.length, ONE_READING]), ...done].join('\n'));
  const { body, next } = part(all.items, ...at, ONE_READING - frame);
  console.log([header, ...body, (next ? more(next) : done).join('\n')].join('\n\n'));
}

function note(record, place) {
  const mark = Number(readNote(record, 'compacted')) || 0;
  const last = comparedTo(record);
  const reading = place && readingOf(record, place[1]);
  // Without a place nothing was read: the last one noted stays, and the reminder ends.
  const to = place
    ? { lines: place[0], time: place[1], mark: place[2], agents: reading?.agents ?? last?.agents ?? {} }
    : { lines: 0, time: 0, ...last, mark };
  try { writeNote(record, 'compared', JSON.stringify(to)); } catch (e) {
    console.log(`leading-projects: not noted, so the comparison stays due: couldn't write ${slashed(noteFile(record, 'compared'))} (${e.message}). Way through: allow that write, or where a sandbox stops it, run the same command outside the sandbox.`);
    process.exitCode = 1;
    return;
  }
  if (to.mark !== mark) {
    console.log(['leading-projects: noted as far as it was read. The session was compacted after that reading, so the comparison is still due. Read what was said since:', saidCommand(record)].join('\n'));
  } else console.log(`leading-projects: noted. ${!place ? 'A record that can be read again is read from the last place noted.' : reading ? 'What was printed counts as compared.' : 'What was printed counts as compared, but for what was typed to an agent, which will be printed again.'}`);
}

// A place as this script printed it: so many numbers joined by hyphens.
const placed = (text, numbers) => (new RegExp(`^\\d+(-\\d+){${numbers - 1}}$`).test(text) ? text.split('-').map(Number) : null);
function badPlace(text) {
  console.log(`leading-projects: "${text}" isn't a place this script gave, so nothing was done. Way through: run the command exactly as it was printed.`);
  process.exitCode = 1;
}

const args = process.argv.slice(2);
const compared = args[0] === 'compared';
const [record, ...rest] = compared ? args.slice(1) : args;
const usable = record && !record.startsWith('-') && (compared ? rest.length <= 1 : !rest.length || (rest.length === 2 && rest[0] === '--from'));
if (!usable) {
  console.log(USAGE);
  process.exitCode = 2;
} else if (compared) {
  const place = rest.length ? placed(rest[0], 3) : undefined;
  if (place === null) badPlace(rest[0]); else note(record, place);
} else {
  const place = rest.length ? placed(rest[1], 6) : undefined;
  if (place === null) badPlace(rest[1]); else await print(record, place);
}
