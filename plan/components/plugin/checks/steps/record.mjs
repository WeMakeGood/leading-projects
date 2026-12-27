// A session record as Claude Code writes one, holding invented words only. Nothing is taken from a real record.
// The forms of the entries are Claude Code's own: plan/research/keeping-decisions-through-a-compaction/ lists what
// marks each kind, and the fields it doesn't give were seen on 2.1.325 and 2.1.358 (the agent's files and the
// comments on an agent's permissions on 2.1.358 only) in sessions against a stand-in for the model. Among those,
// and not in the research: a comment on an agent's permission is only in that agent's file, with no sender marked;
// an agent's file holds copies of what the person told the lead (`unclassified`) and the lead's messages to it
// (`coordinator`). A note on a dialog answer is one an app sent with the answer, over stream-json.
import fs from 'node:fs';
import path from 'node:path';
import { configFolder } from './hooks.mjs';

// The folder of records has spaces and quotes in its name, so that a command naming a record has to quote it.
export const odd = process.platform === 'win32' ? "Pat O'Brien front desk" : 'Pat O\'Brien "front" desk';
export const recordsFolder = (world) => path.join(configFolder(world), 'projects', odd);
// A path as the plugin prints it: with forward slashes, on Windows too.
export const printed = (p) => p.split(path.sep).join('/');

// Kinds of entry that are nobody's words. The later ones are in real records and not in the research; they are
// taken from the list of them that the plugin's build made from sessions it ran. Of `call-started`, a tool call of
// the model's, only the name is known.
const KINDS = `mode permission-mode agent-setting ai-title file-history-snapshot tools-used
  progress summary custom-title task-summary tag relocated agent-name agent-color repl-mode isolation-latch
  session-owner dev-mods memory-mode atis-latch data-flow-records data-flow-incomplete derived-from worktree-state
  ended-by-model artifact-comment-monitor artifact-autoreact-ledger cost-state pr-link bridge-session
  history-suppression fork-context-ref frame-link speculation-accept file-history-delta attribution-snapshot
  content-replacement continued-in resume-head-vouch observer-ref api-request api-request-shape api-request-blob
  api-request-route declined-call call-started`.split(/\s+/);

const REJECTED = "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file).";

export function record(world, id) {
  const file = path.join(recordsFolder(world), `${id}.jsonl`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '');
  const session = {};
  let n = 0;
  const uuid = () => `00000000-0000-4000-8000-${String(world.entries = (world.entries ?? 0) + 1).padStart(12, '0')}`;
  // The time of writing, as a real record has, and never twice the same across the files of a scenario's sessions,
  // so that they interleave. A hook may set it beside its own clock.
  const now = () => new Date(world.clock = Math.max(Date.now(), (world.clock ?? 0) + 1)).toISOString();
  const common = () => ({ uuid: uuid(), timestamp: now(), userType: 'external', entrypoint: 'cli', cwd: world.root, sessionId: id, version: '2.1.358', gitBranch: 'main' });

  // What one file of the session is given: the session's own, or an agent's.
  function writer(to, extra) {
    let parent = null;
    // A session that keeps no record is given nothing to write to.
    const line = (text) => { if (!session.gone) fs.appendFileSync(to, `${text}\n`); };
    const add = (entry) => {
      const e = { parentUuid: parent, ...extra, ...common(), ...entry };
      parent = e.uuid;
      line(JSON.stringify(e));
    };
    const user = (content, marks = {}) => add({ type: 'user', message: { role: 'user', content }, ...marks });
    const attach = (attachment) => add({ type: 'attachment', attachment: { ...attachment, timestamp: now() } });
    const queue = (operation, content, more = {}) => line(JSON.stringify({ type: 'queue-operation', operation, timestamp: now(), sessionId: id, content, ...more }));
    const says = (content) => add({ type: 'assistant', requestId: `req_${++n}`, message: { id: `msg_${n}`, type: 'message', role: 'assistant', model: 'claude-opus-4-8', content, stop_reason: 'end_turn' } });
    const call = (name, input) => {
      const use = `toolu_${++n}`;
      says([{ type: 'tool_use', id: use, name, input }]);
      return use;
    };
    const result = (use, content, marks = {}, beside = [], error = false) =>
      user([{ type: 'tool_result', tool_use_id: use, content, ...(error && { is_error: true }) }, ...beside], marks);
    const human = (source) => ({ origin: { kind: 'human' }, promptSource: source, turnOrigin: 'human', permissionMode: 'default' });
    // An app's prompt is marked local, as what Claude Code runs itself is.
    const bare = { promptSource: 'sdk', turnOrigin: 'sdk', permissionMode: 'default', rowSource: 'local' };
    const interrupted = () => user([{ type: 'text', text: '[Request interrupted by user for tool use]' }], { rowSource: 'harness' });
    const waiting = (content, attachment) => {
      queue('enqueue', content);
      queue('remove', content, { reason: 'absorbed_mid_turn' });
      attach({ type: 'queued_command', prompt: content, ...attachment });
    };
    const notice = (words) => `<task-notification>\n<task-id>a0b1c2d3</task-id>\n<status>completed</status>\n<summary>Agent "A piece of work" finished</summary>\n<result>${words}</result>\n</task-notification>`;

    return {
      file: to,
      raw: line,
      // How many lines the file has, which is the number of the next one less one.
      lines: () => fs.readFileSync(to, 'utf8').split('\n').length - 1,
      says: (text) => says([{ type: 'text', text }]),

      // ---- what the person did

      typed: (words) => {
        user(words, human('typed'));
        line(JSON.stringify({ type: 'last-prompt', lastPrompt: words, sessionId: id }));
      },
      // As an app or an extension sends it: nothing marks who sent it.
      sent: (words) => user(words, bare),
      midTurn: (words, { marked = true } = {}) => waiting(words, { commandMode: 'prompt', ...(marked && { origin: { kind: 'human' }, humanTurn: true }) }),
      pasted: (words) => user(`\n\n<pasted_content id="faa7">\n${words}\n</pasted_content id="faa7">\n\n`, human('typed')),
      withImage: (words, { marked = true } = {}) => {
        user([{ type: 'text', text: words }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } }], marked ? human('typed') : bare);
        user([{ type: 'text', text: '[Image: source: /nowhere/images/1.png]' }], { isMeta: true, turnCompanion: true, rowSource: 'local' });
      },
      command: (args, expanded) => {
        user(`<command-message>deploy</command-message>\n<command-name>/deploy</command-name>\n<command-args>${args}</command-args>`, { origin: { kind: 'human' }, turnOrigin: 'human' });
        user([{ type: 'text', text: expanded }], { isMeta: true, turnCompanion: true, rowSource: 'local' });
      },
      // A question dialog and what was answered, `answers` being question -> the option picked or their own words,
      // and `notes` question -> what they added to the answer.
      answered: (answers, notes = {}) => {
        const questions = Object.keys(answers).map((question) => ({ question, header: 'Choice', multiSelect: false, options: [{ label: 'Yes', description: 'go ahead' }, { label: 'No', description: 'leave it' }] }));
        const use = call('AskUserQuestion', { questions });
        const pairs = Object.entries(answers).map(([q, a]) => `"${q}"="${a}"${notes[q] ? ` notes: ${notes[q]}` : ''}`).join(', ');
        const annotations = Object.fromEntries(Object.entries(notes).map(([q, n]) => [q, { notes: n }]));
        result(use, `The user answered: ${pairs}. Read the answers carefully and follow what they actually say.`, { toolUseResult: { questions, answers, annotations } });
      },
      approved: (comment) => {
        const use = call('Read', { file_path: `${world.root}/README.md` });
        result(use, '1\tone', { toolUseResult: { type: 'text', file: { filePath: `${world.root}/README.md`, content: 'one', numLines: 1, startLine: 1, totalLines: 1 } }, permissionDecision: { decision: 'accept', source: 'user_temporary', grantScope: 'once' } }, [{ type: 'text', text: comment }]);
      },
      // An agent's is worded otherwise, and both are kept in the file of whoever asked.
      refused: (comment) => {
        const use = call('Write', { file_path: `${world.root}/notes.md`, content: 'x' });
        const why = extra.agentId ? `Permission for this tool use was denied. The tool use was rejected. The user said:\n${comment}` : `${REJECTED} To tell you how to proceed, the user said:\n${comment}`;
        result(use, why, { toolUseResult: `Error: ${why}`, toolDenialKind: 'user-rejected', userFeedback: comment, feedbackTyped: true, holdsPersonsWords: true, permissionDecision: { decision: 'reject', source: 'user_reject' } }, [], true);
      },

      // ---- what the person didn't say

      // A dialog dismissed, or a permission refused with no comment: every word in the entries is Claude Code's.
      dismissed: (question) => {
        const use = call('AskUserQuestion', { questions: [{ question, header: 'Choice', multiSelect: false, options: [{ label: 'Yes', description: 'go ahead' }] }] });
        result(use, `${REJECTED} STOP what you are doing and wait for the user to tell you how to proceed.`, { toolUseResult: 'User rejected tool use', toolDenialKind: 'user-rejected' }, [], true);
        interrupted();
      },
      toolOutput: (words) => {
        const use = call('Read', { file_path: `${world.root}/page.md` });
        result(use, `1\t${words}`, { toolUseResult: { type: 'text', file: { filePath: `${world.root}/page.md`, content: words, numLines: 1, startLine: 1, totalLines: 1 } } });
      },
      takenBack: (words) => { queue('enqueue', words); queue('popAll', words); },
      report: (words) => user(notice(words), { origin: { kind: 'task-notification' }, promptSource: 'system', turnOrigin: 'task_notification' }),
      reportMidTurn: (words) => waiting(notice(words), { commandMode: 'task-notification', origin: { kind: 'task-notification' } }),
      peer: (words) => user(`Another Claude session sent a message:\n<cross-session-message from="uds:/tmp/other.sock">\n${words}\n</cross-session-message>`, { isMeta: true, origin: { kind: 'peer', name: 'sender', body: words }, promptSource: 'system', turnOrigin: 'peer' }),
      scheduled: (words) => user(words, { isMeta: true, promptSource: 'system', turnOrigin: 'scheduled', wakeupSource: 'schedule_wakeup', scheduledTaskId: 'a1b2c3d4' }),
      // Typed by the person, and not said to the lead: a ! command, and the words after /compact.
      bang: (words) => user(`<bash-input> ${words}</bash-input>`, { rowSource: 'local' }),
      // A command Claude Code runs itself, typed alone or with words after it.
      builtIn: (name, args) => {
        user('<local-command-caveat>The command below was run directly in Claude Code, not sent to you as a request.</local-command-caveat>', { isMeta: true, rowSource: 'harness' });
        user(`<command-name>/${name}</command-name>\n            <command-message>${name}</command-message>\n            <command-args>${args}</command-args>`, { rowSource: 'local' });
        user('<local-command-stdout>Done</local-command-stdout>', { rowSource: 'local' });
      },
      // Other commands Claude Code writes down as entries of its own: the same tags, or, where the command isn't
      // available, as over stream-json, what was typed as it stands. What it answered follows.
      systemCommand: (name, args, { plain = false } = {}) => {
        const entry = (content) => add({ type: 'system', subtype: 'local_command', content, level: 'info', isMeta: false });
        entry(plain ? `/${name} ${args}` : `<command-name>/${name}</command-name>\n            <command-message>${name}</command-message>\n            <command-args>${args}</command-args>`);
        entry('<local-command-stdout>NOT-answered Done</local-command-stdout>');
      },
      compactedByHand(words) {
        this.compaction('The work so far.', 'manual');
        this.builtIn('compact', words);
      },
      // The editor extension puts a block of Claude Code's own words in front of the person's message.
      inBrowser: (words) => user([{ type: 'text', text: '<browser_instruction>NOT-browser open the tab tools first</browser_instruction>' }, { type: 'text', text: words }], bare),
      shellOutput: (words) => user(`<bash-stdout>${words}</bash-stdout><bash-stderr></bash-stderr>`, { rowSource: 'local', turnOrigin: 'human' }),
      // What a compaction leaves behind. The summary is the model's account, whatever it quotes.
      compaction: (summary = 'The work so far.', trigger = 'auto') => {
        add({ type: 'system', subtype: 'compact_boundary', content: 'Conversation compacted', level: 'info', compactMetadata: { trigger, preTokens: 667000 } });
        user(`This session is being continued from a previous conversation that ran out of context. The summary below covers the earlier portion of the conversation.\n\nSummary:\n${summary}\n\nIf you need specific details from before compaction, read the full transcript at: ${file}`, { isCompactSummary: true, isVisibleInTranscriptOnly: true, rowSource: 'local' });
      },
      // Entries that are nobody's words, of which a real record is full.
      bookkeeping: () => {
        for (const type of KINDS) line(JSON.stringify({ type, sessionId: id }));
        attach({ type: 'environment' });
        attach({ type: 'date' });
        add({ type: 'system', subtype: 'turn_duration', durationMs: 120, isMeta: false });
      },

      // ---- an agent's own file

      brief: (words) => user(words, { brief: 'asked', rowSource: 'recorded' }),
      toldByPerson: (words) => user(`The user sent a new message while you were working:\n${words}\n\nThis is how Claude Code surfaces messages the user sends mid-turn, within the running turn. Address the message above as you continue this turn.`, { isMeta: true, origin: { kind: 'human' } }),
      toldByLead: (words) => user(`The coordinator sent a message while you were working:\n${words}\n\nAddress this before completing your current task.`, { isMeta: true, origin: { kind: 'coordinator' } }),
      // Claude Code copies what the person tells the lead into an agent's file, marked like this.
      copied: (words) => attach({ type: 'queued_command', prompt: words, origin: { kind: 'unclassified' }, isMeta: true, forwardedIntent: { source: 'unattributed' } }),

      // ---- as 2.1.325 writes them over a stream, which is how an app connects

      // Nothing marks who sent a command or how it came: no origin, no prompt source and no row source. A summary
      // has its own marks alone. Seen in sessions against a stand-in for the model.
      unmarked: {
        command: (args, expanded) => {
          user(`<command-message>deploy</command-message>\n<command-name>/deploy</command-name>\n<command-args>${args}</command-args>`);
          user([{ type: 'text', text: expanded }], { isMeta: true });
        },
        builtIn: (name, args) => {
          user('<local-command-caveat>The command below was run directly in Claude Code, not sent to you as a request.</local-command-caveat>', { isMeta: true });
          user(`<command-name>/${name}</command-name>\n            <command-message>${name}</command-message>\n            <command-args>${args}</command-args>`);
          user('<local-command-stdout>Done</local-command-stdout>');
        },
        summary: (words) => user(`This session is being continued from a previous conversation that ran out of context.\n\nSummary:\n${words}`, { isCompactSummary: true, isVisibleInTranscriptOnly: true }),
      },

      // ---- a form nothing above has

      strange: (words) => user(words, { origin: { kind: 'relayed' } }),
      // Every entry of the file in a form nothing knows, with no time of writing where the script would look.
      reformed: (words) => fs.writeFileSync(to, `${JSON.stringify({ kind: 'turn', by: 'person', body: words, seq: 1 })}\n`),
    };
  }

  const agents = new Map();
  Object.assign(session, writer(file, { isSidechain: false }), {
    id,
    // The file of one agent of this session, made the first time it is asked for.
    agent(name) {
      if (!agents.has(name)) {
        const agentId = `a${String(agents.size + 1).padStart(16, '0')}`;
        const folder = path.join(file.replace(/\.jsonl$/, ''), 'subagents');
        fs.mkdirSync(folder, { recursive: true });
        const to = path.join(folder, `agent-${agentId}.jsonl`);
        fs.writeFileSync(to, '');
        fs.writeFileSync(path.join(folder, `agent-${agentId}.meta.json`), JSON.stringify({ agentType: 'leading-projects:builder', name, description: 'A piece of work', toolUseId: `toolu_${agentId}`, spawnDepth: 1 }));
        agents.set(name, writer(to, { isSidechain: true, agentId }));
      }
      return agents.get(name);
    },
  });
  return session;
}
