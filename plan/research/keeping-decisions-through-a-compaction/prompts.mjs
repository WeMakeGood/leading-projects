// Which things a person does in a real terminal reach a hook, and in what form. Uses no model.
// Usage: node prompts.mjs [typed|queued|asked|permission|agents|background|sessions|scheduled|editor]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { open, sleep, flat } from './tui.mjs';

const UP = '\x1b[A', DOWN = '\x1b[B', ESC = '\x1b', ENTER = '\r', TAB = '\t';
const short = (s) => JSON.stringify(s).replace(/\/(private\/)?var\/folders\/[^" ]*\/lp-tui-\w+/g, '<work>').slice(0, 420);
const COMMON = new Set(['at', 'session_id', 'transcript_path', 'cwd', 'hook_event_name']);
const extra = (h) => Object.keys(h).filter((k) => !COMMON.has(k)).join(',');

let shown = 0;
// What the hooks were given since the last call, for the events that could carry a person's words.
function since(t, label, events = ['UserPromptSubmit', 'UserPromptExpansion', 'PreCompact']) {
  const all = t.fired();
  const got = all.slice(shown).filter((h) => events.includes(h.hook_event_name));
  shown = all.length;
  console.log(`-- ${label}: ${got.length ? '' : 'no ' + events.join('/')}`);
  for (const h of got) {
    const what = h.prompt ?? h.custom_instructions ?? (h.tool_name && { tool: h.tool_name, response: h.tool_response ?? h.tool_input }) ?? h.tool_calls ?? h.message ?? null;
    console.log(`   ${h.hook_event_name} ${short(what)}\n      fields: ${extra(h)}`);
  }
}
const idle = (t) => sleep(1500);
const waitFired = (t, n, ev = 'Stop') => t.until(() => t.fired().filter((h) => h.hook_event_name === ev).length >= n, 25000, `${ev} ${n}`);
const read = (file_path, wait) => ({ call: ['Read', { file_path }], ...(wait && { wait }) });

const cases = {
  async typed() {
    const t = await open({ args: ['STARTARG-MARK from the command line'], files: { 'page.md': 'one\ntwo\n', '.claude/commands/deploy.md': '---\ndescription: test command\n---\nEXPANDED-BODY deploy $ARGUMENTS\n' } });
    try {
      await t.ready(); await waitFired(t, 1); since(t, 'a prompt given on the command line');
      await t.type('TYPED-MARK plain typed message'); await idle(t); since(t, 'typed while idle');
      await t.type('/deploy ARGS-MARK'); await idle(t); since(t, 'a slash command of the project');
      await t.type('/probing:nothing'); await idle(t); since(t, 'a slash command that does not exist');
      await t.type('/context'); await idle(t); since(t, 'built-in /context'); await t.type(ESC, '');
      await t.type('/btw BTW-MARK side question'); await sleep(2500); since(t, 'built-in /btw with a question'); t.send(ESC); await idle(t);
      await t.type('! echo BANG-MARK'); await sleep(2500); since(t, 'a ! shell command');
      await t.type('look at @page.md MENTION-MARK'); await idle(t); since(t, 'a message with an @file mention');
      await t.paste('PASTE-SHORT one line'); await t.type(''); await idle(t); since(t, 'a short paste, then Enter');
      t.send('before '); await sleep(300);
      await t.paste(Array.from({ length: 30 }, (_, i) => `PASTE-LINE-${i + 1}`).join('\r')); await sleep(300);
      console.log('   on screen before Enter:', short(t.screen().split('\n').find((l) => /before/.test(l))));
      await t.type(' after'); await idle(t); since(t, 'a long paste between typed words');
      const h = t.fired().filter((x) => x.hook_event_name === 'UserPromptSubmit').at(-1);
      console.log(`   the long paste in the hook: ${h.prompt.split('\n').length} lines, all 30 present=${Array.from({ length: 30 }, (_, i) => h.prompt.includes(`PASTE-LINE-${i + 1}`)).every(Boolean)}`);
      await t.type('MULTI-FIRST line\\\rMULTI-SECOND line'); await idle(t); since(t, 'a two-line message');
    } finally { await t.close(); }
  },

  async queued() {
    const t = await open({ files: { 'page.md': 'one\ntwo\n', '.claude/commands/deploy.md': 'EXPANDED-BODY deploy $ARGUMENTS\n' } });
    try {
      await t.ready();
      // Queued while a tool runs: the reply that follows the tool is slow, and the message goes in mid-turn.
      t.state.turns.lead.push(read(t.at('page.md'), 4000), { text: 'after the tool', wait: 1000 });
      await t.type('FIRST-MARK start work'); await sleep(800);
      await t.type('QUEUEDTOOL-MARK typed while working'); since(t, 'just after typing it, the lead still busy');
      await waitFired(t, 1); await idle(t); since(t, 'typed while a tool call was coming; after the turn');
      // Queued while the lead only writes: it goes when the turn ends.
      t.state.turns.lead.push({ text: 'slow reply', wait: 4000 });
      await t.type('SECOND-MARK talk'); await sleep(800);
      await t.type('QUEUEDTEXT-ONE'); await t.type('QUEUEDTEXT-TWO'); await t.type('/deploy QUEUEDCMD-MARK');
      since(t, 'two messages and a command queued during a reply, before it ends');
      await sleep(9000); since(t, 'the same, after the turn ends');
      // Interrupted, then typed.
      t.state.turns.lead.push({ text: 'never seen', wait: 8000 });
      await t.type('THIRD-MARK long work'); await sleep(800); t.send(ESC); await sleep(1200);
      since(t, 'a prompt then interrupted with Esc');
      await t.type(''); await sleep(1500); since(t, 'Enter again on what returned to the input, if anything');
      await t.type(' AFTERESC-MARK'); await sleep(1500); since(t, 'typed after the interrupt');
      const last = t.state.seen.filter((s) => !s.side).at(-1);
      console.log('   the model was sent QUEUEDTOOL, QUEUEDTEXT-ONE, -TWO, QUEUEDCMD body:', ['QUEUEDTOOL-MARK', 'QUEUEDTEXT-ONE', 'QUEUEDTEXT-TWO', 'QUEUEDCMD-MARK'].map((m) => JSON.stringify(last.sent.messages).includes(m)).join(' '));
      console.log('   prompt_id of each:', t.fired().filter((h) => h.hook_event_name === 'UserPromptSubmit').map((h) => `${h.prompt.split(' ')[0]}=${h.prompt_id.slice(0, 4)}`).join(' '));
      // Queued, then taken back with Up and thrown away: was the hook already given it?
      t.state.turns.lead.push({ text: 'slow again', wait: 4000 });
      await t.type('FOURTH-MARK talk'); await sleep(800);
      await t.type('TAKENBACK-MARK never meant to send'); t.send(UP); await sleep(500);
      t.send('\x15'); await sleep(200); t.send(ESC); await sleep(200); t.send(ESC); await sleep(500);
      console.log('   the input after taking it back and clearing:', short(t.screen().split('\n').filter((l) => /^❯/.test(l)).at(-1)));
      await sleep(5000); since(t, 'queued, taken back with Up, cleared');
      t.state.turns.lead.push({ text: 'fine' });
      await t.type('FIFTH-MARK next'); await sleep(2000);
      console.log('   the model was ever sent the taken-back text:', t.state.seen.some((s) => !s.side && JSON.stringify(s.sent.messages).includes('TAKENBACK-MARK')));
    } finally { await t.close(); }
  },

  async asked() {
    const ask = (q) => ({ call: ['AskUserQuestion', { questions: [{ question: q, header: 'Choice', multiSelect: false, options: [{ label: 'OPTION-A', description: 'first' }, { label: 'OPTION-B', description: 'second' }] }] }] });
    const t = await open();
    const EV = ['UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PermissionRequest', 'PostToolBatch'];
    try {
      await t.ready();
      t.state.turns.lead.push(ask('Which first?'), { text: 'ok' });
      await t.type('ASK-MARK ask me'); await t.saw(/OPTION-A/, 15000); since(t, 'before answering', ['UserPromptSubmit']);
      await t.type(ENTER, ''); await waitFired(t, 1); await idle(t); since(t, 'picked an offered option', EV);
      t.state.turns.lead.push(ask('Which second?'), { text: 'ok' });
      await t.type('ASK-MARK again'); await t.saw(/Which second/, 15000);
      t.send(DOWN); await sleep(200); t.send(DOWN); await sleep(300); await t.type('OWNWORDS-MARK neither, do C'); await waitFired(t, 2); await idle(t); since(t, 'typed an answer of my own', EV);
      t.state.turns.lead.push(ask('Which third?'), { text: 'ok' });
      await t.type('ASK-MARK third'); await t.saw(/Which third/, 15000);
      console.log(t.screen().split('\n').slice(-16).join('\n'));
      await t.type(ESC, ''); await sleep(2000); since(t, 'dismissed the question with Esc', EV);
    } finally { await t.close(); }
  },

  async permission() {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-outside-'));
    fs.writeFileSync(path.join(outside, 'far.md'), 'far\n');
    const t = await open({ args: ['--permission-mode', 'default'] });
    const EV = ['UserPromptSubmit', 'PostToolUse', 'PostToolUseFailure', 'PermissionDenied', 'PostToolBatch'];
    try {
      await t.ready();
      for (const [label, keys, mark] of [['approved with a comment', [TAB], 'YESNOTE-MARK'], ['refused with a comment', [DOWN, DOWN, TAB], 'NONOTE-MARK']]) {
        t.state.turns.lead.push(read(path.join(outside, 'far.md')), { text: 'ok' });
        const n = t.fired().filter((h) => h.hook_event_name === 'Stop').length;
        await t.type('PERM-MARK read it'); await t.saw(/Do you want|Yes/, 15000);
        if (label.startsWith('approved')) console.log(t.screen().split('\n').slice(-12).join('\n'));
        for (const k of keys) { t.send(k); await sleep(300); }
        await t.type(mark); await waitFired(t, n + 1); await idle(t);
        since(t, label, EV);
        const sent = JSON.stringify(t.state.seen.filter((s) => !s.side).at(-1).sent.messages);
        console.log(`   the model was sent ${mark}: ${sent.includes(mark)}; any hook was given it: ${t.fired().some((h) => JSON.stringify(h).includes(mark))}`);
      }
    } finally { await t.close(); fs.rmSync(outside, { recursive: true, force: true }); }
  },

  // An agent: what is typed into its own transcript, what its report and a background command send back.
  async agents() {
    const t = await open({ args: ['--permission-mode', 'default'], settings: { permissions: { allow: ['Agent'] } }, files: { 'page.md': 'one\n', '.claude/commands/deploy.md': 'EXPANDED-BODY deploy $ARGUMENTS\n' } });
    const EV = ['UserPromptSubmit', 'UserPromptExpansion', 'SubagentStart', 'SubagentStop', 'PreToolUse'];
    const launch = { call: ['Agent', { description: 'Probe work', subagent_type: 'probing:probe', prompt: 'BRIEF-MARK read', run_in_background: true }] };
    try {
      await t.ready();
      t.state.turns.lead.push(launch, { text: 'agent started' });
      t.state.turns.agent.push({ text: 'AGENTFIRST-MARK', wait: 8000 }, { text: 'AGENTSECOND-MARK', wait: 2000 });
      await t.type('LAUNCH-MARK go'); await t.saw(/to manage/, 15000);
      since(t, 'the lead starts a background agent', ['UserPromptSubmit']);
      t.send(DOWN); await sleep(500); t.send(DOWN); await sleep(500); t.send(ENTER); await t.saw(/Message @probing:probe/, 8000);
      await t.type('INAGENT-MARK typed into the agent'); await sleep(1500);
      since(t, 'typed into the working agent\'s transcript', EV);
      await t.type('/deploy INAGENTCMD-MARK'); await sleep(1500);
      since(t, 'a command of the project typed there', EV);
      await sleep(15000);
      const agentGot = t.state.seen.some((s) => s.who === 'agent' && JSON.stringify(s.sent.messages).includes('INAGENT-MARK'));
      const leadGot = t.state.seen.some((s) => s.who === 'lead' && JSON.stringify(s.sent.messages).includes('INAGENT-MARK'));
      console.log(`   the agent was sent it: ${agentGot}; the lead was sent it: ${leadGot}`);
      since(t, 'then the agent finishes and reports', EV);
      const sub = fs.readdirSync(t.config, { recursive: true }).filter((f) => /subagents\/agent-.*\.jsonl$/.test(f));
      console.log('   where the typed words are saved:', fs.readdirSync(t.config, { recursive: true }).filter((f) => f.endsWith('.jsonl') && fs.readFileSync(path.join(t.config, f), 'utf8').includes('INAGENT-MARK')).map((f) => (f.includes('subagents') ? 'the agent\'s own record' : f === 'history.jsonl' ? 'history.jsonl' : 'the session record')).join(', '));
      // A command of the project, typed into an agent's transcript.
      await t.type(ESC, '');
    } finally { await t.close(); }
  },

  async background() {
    const t = await open({ args: ['--permission-mode', 'default'], settings: { permissions: { allow: ['Agent', 'Bash'] } } });
    try {
      await t.ready();
      t.state.turns.lead.push({ call: ['Agent', { description: 'Quick', subagent_type: 'probing:probe', prompt: 'BRIEF-MARK', run_in_background: true }] }, { text: 'started' }, { text: 'noted the report' });
      t.state.turns.agent.push({ text: 'REPORT-MARK finished', wait: 3000 });
      await t.type('LAUNCH-MARK go'); await sleep(8000);
      since(t, 'an agent\'s report coming back');
      t.state.turns.lead.push({ call: ['Bash', { command: 'sleep 2; echo BGOUT-MARK', run_in_background: true }] }, { text: 'started' }, { text: 'noted' });
      await t.type('BASH-MARK go'); await sleep(8000);
      since(t, 'a background command ending');
    } finally { await t.close(); }
  },

  // Another session of the same person sends this one a message.
  async sessions() {
    const settings = { permissions: { allow: ['SendMessage', 'ListAgents'] } };
    const a = await open({ args: ['--permission-mode', 'default', '--name', 'receiver'], settings });
    let b;
    try {
      await a.ready();
      a.state.turns.lead.push({ text: 'ready' }, { text: 'got it' });
      await a.type('RECEIVER-MARK wait'); await sleep(1500);
      b = await open({ beside: a, args: ['--permission-mode', 'default', '--name', 'sender'] });
      await sleep(4000);
      b.state.turns.lead.push({ call: ['SendMessage', { to: 'receiver', summary: 'from the other session', message: 'PEER-MARK decide to use B.' }] }, { text: 'sent' });
      shown = a.fired().length;
      await b.type('SEND-MARK send it'); await sleep(8000);
      // Both sessions' hooks write to the one log.
      const got = a.fired().slice(shown);
      for (const h of got.filter((h) => h.hook_event_name === 'UserPromptSubmit' || (h.tool_name === 'SendMessage' && h.hook_event_name === 'PostToolUse'))) console.log(`   ${h.hook_event_name} session=${h.session_id.slice(0, 4)} ${short(h.prompt ?? h.tool_response)}\n      fields: ${extra(h)}`);
      console.log('   the receiver was sent it:', a.state.seen.some((s) => JSON.stringify(s.sent.messages).includes('PEER-MARK')));
    } finally { if (b) await b.close(); await a.close(); }
  },

  // A prompt the model schedules for later. It takes up to about a minute to fire.
  async scheduled() {
    const t = await open({ args: ['--permission-mode', 'default'], settings: { permissions: { allow: ['CronCreate'] } } });
    try {
      await t.ready();
      t.state.turns.lead.push({ call: ['CronCreate', { cron: '* * * * *', prompt: 'CRON-MARK the model wrote this', recurring: false }] }, { text: 'scheduled' }, { text: 'ran' });
      await t.type('SCHEDULE-MARK do it');
      await t.until(() => t.fired().some((h) => h.hook_event_name === 'UserPromptSubmit' && h.prompt.includes('CRON-MARK')), 100000, 'the scheduled prompt');
      since(t, 'a scheduled prompt firing');
    } finally { await t.close(); }
  },


  // As an editor extension or app sends them: over a stream, the second while a tool call is coming.
  async editor() {
    const t = await open({ stream: true, args: ['--permission-mode', 'default'], files: { 'page.md': 'one\n' } });
    try {
      t.state.turns.lead.push(read(t.at('page.md'), 4000), { text: 'after the tool' });
      t.say('STREAMFIRST-MARK start'); await sleep(2000);
      const sentAt = Date.now();
      t.say('STREAMQUEUED-MARK sent while working'); await sleep(1000);
      await waitFired(t, 1); await sleep(1500);
      since(t, 'two messages over the stream, the second while a tool call was coming');
      const late = t.fired().find((h) => h.prompt?.startsWith('STREAMQUEUED'));
      console.log(`   the second one's hook fired ${late ? `${((late.at - sentAt) / 1000).toFixed(1)}s after it was sent; the reply holding the tool call took about 2s more from then` : 'never'}`);
      console.log('   the model was sent the second:', t.state.seen.some((s) => !s.side && JSON.stringify(s.sent.messages).includes('STREAMQUEUED-MARK')));
      // Sent while the lead only writes, so that it has to wait for the turn to end.
      t.state.turns.lead.push({ text: 'slow reply', wait: 4000 }, { text: 'next' });
      t.say('STREAMTHIRD-MARK talk'); await sleep(1500);
      t.say('STREAMWAITED-MARK sent during a reply'); await waitFired(t, 3); await sleep(1500);
      since(t, 'two messages, the second while the lead was only writing');
      console.log('   the model was sent the second:', t.state.seen.some((s) => !s.side && JSON.stringify(s.sent.messages).includes('STREAMWAITED-MARK')));
    } finally { await t.close(); }
  },
};

for (const [name, fn] of Object.entries(cases)) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  console.log(`== ${name}`);
  shown = 0;
  await fn();
}
