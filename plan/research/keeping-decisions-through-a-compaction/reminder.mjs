// Which events can put a reminder in front of the lead after a compaction, and what a hook is told when an
// agent ends well, fails or is stopped. In a real terminal, against the stand-in. Uses no model.
// Usage: node reminder.mjs [delivery|signals|stopped]
import path from 'node:path';
import { open, sleep } from './tui.mjs';

const context = (hookEventName, additionalContext) => ({ stdout: JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext } }) });
const MARKS = ['REMIND-START', 'REMIND-PROMPT', 'REMIND-TOOL'];
const count = (sent, m) => JSON.stringify(sent.messages).split(m).length - 1;
const long = Array.from({ length: 900 }, (_, i) => `line ${i + 1} of the page, padded out with words so that it takes room`).join('\n') + '\n';
const settings = { autoCompactWindow: 700000, permissions: { allow: ['Agent'] } };
const stops = (t) => t.fired().filter((h) => h.hook_event_name === 'Stop').length;
const launch = (background) => ({ call: ['Agent', { description: 'Compare', subagent_type: 'probing:probe', prompt: 'BRIEF-MARK compare', run_in_background: background }] });

const cases = {
  async delivery() {
    const t = await open({ args: ['--permission-mode', 'default'], settings, files: { 'page.md': long }, spec: { SessionStart: context('SessionStart', 'REMIND-START'), UserPromptSubmit: context('UserPromptSubmit', 'REMIND-PROMPT'), PostToolUse: context('PostToolUse', 'REMIND-TOOL') } });
    const read = (i, more) => ({ call: ['Read', { file_path: t.at('page.md'), offset: i * 100 + 1, limit: 100 }], ...more });
    const last = () => t.state.seen.filter((s) => s.who === 'lead' && !s.side && !s.summary).at(-1).sent;
    const say = (label) => console.log(`  ${label.padEnd(58)} copies in the latest request: ${MARKS.map((m) => `${m.slice(7).toLowerCase()}=${count(last(), m)}`).join(' ')}`);
    try {
      await t.ready();
      for (let i = 0; i < 3; i++) { t.state.turns.lead.push({ text: `turn ${i}` }); await t.type(`message ${i}`); await t.until(() => stops(t) > i, 20000, 'the turn to end'); }
      say('three messages, no compaction');
      t.state.turns.lead.push(read(0), read(1), read(2), read(3, { tokens: 680000 }), { text: 'carried on' });
      await t.type('read it all'); await t.until(() => stops(t) > 3, 40000, 'the turn after compaction');
      console.log(`  compacted: ${t.fired().some((h) => h.hook_event_name === 'PostCompact')}`);
      say('just after an automatic compaction in the middle of a turn');
      t.state.turns.lead.push(read(4), read(5), read(6), { text: 'three reads' });
      await t.type('three more'); await t.until(() => stops(t) > 4, 20000, 'the turn to end');
      say('one message later, after three tool calls');
      t.state.turns.lead.push({ ...read(7), wait: 4000 }, { text: 'done' });
      await t.type('long work'); await sleep(900); await t.type('queued while working'); await t.until(() => stops(t) > 5, 20000, 'the turn to end');
      say('a message queued during a turn');
      t.state.turns.lead.push(launch(true), { text: 'started' }, { text: 'noted' });
      t.state.turns.agent.push({ text: 'compared', wait: 3000 });
      await t.type('start the agent'); await t.until(() => stops(t) > 7, 30000, 'the report');
      say('after a background agent reported');
      const note = last().messages.flatMap((m) => [m.content].flat()).map((b) => b.text ?? b).filter((s) => typeof s === 'string' && s.includes('REMIND-PROMPT')).at(-1);
      console.log('  as the model sees it:', JSON.stringify(note).slice(0, 200));
    } finally { await t.close(); }
  },

  async signals() {
    const t = await open({ args: ['--permission-mode', 'default'], settings });
    let shown = 0;
    const since = (label) => {
      const all = t.fired(), got = all.slice(shown); shown = all.length;
      console.log(`-- ${label}`);
      for (const h of got.filter((h) => ['SubagentStart', 'SubagentStop', 'Interrupt'].includes(h.hook_event_name) || /^(Agent|SubagentHandback)$/.test(h.tool_name ?? '') || h.prompt?.startsWith('<task-notification'))) {
        const bits = [h.hook_event_name, h.tool_name, h.agent_type && `agent_type=${h.agent_type}`, h.tool_input?.prompt && 'has the brief', h.tool_response?.status && `status=${h.tool_response.status}`, h.tool_response?.agentId && 'has agentId',
          h.last_assistant_message !== undefined && `last_assistant_message=${JSON.stringify(h.last_assistant_message).slice(0, 80)}`, h.prompt && `status in the text=${/<status>(\w+)/.exec(h.prompt)?.[1]}`, h.error && `error=${String(h.error).slice(0, 80)}`];
        console.log('   ' + bits.filter(Boolean).join('  '));
      }
    };
    try {
      await t.ready();
      t.state.turns.lead.push(launch(false), { text: 'ok' }); t.state.turns.agent.push({ text: 'GOOD-REPORT compared' });
      await t.type('go'); await t.until(() => stops(t) > 0); await sleep(1000); since('an agent that finishes, in the foreground');
      const broken = Array(8).fill({ fail: true });
      t.state.turns.lead.push(launch(false), { text: 'ok' }, { text: 'noted' }); t.state.turns.agent = [...broken];
      await t.type('go'); await sleep(8000); since('an agent whose every model call fails');
    } finally { await t.close(); }
  },

  async stopped() {
    const t = await open({ args: ['--permission-mode', 'default'], settings });
    try {
      await t.ready();
      t.state.turns.agent.push({ text: 'never', wait: 30000 }); t.state.turns.lead.push(launch(true), { text: 'ok' }, { text: 'noted' });
      await t.type('go'); await sleep(3000); // for the agent's row to show under the prompt
      t.send('\x1b[B'); await sleep(700); t.send('\x1b[B'); await sleep(700); t.send('x'); await sleep(5000);
      console.log('-- an agent the person stops (x in the panel under the prompt)');
      console.log('   SubagentStart fired:', t.fired().some((h) => h.hook_event_name === 'SubagentStart'), ' SubagentStop fired:', t.fired().some((h) => h.hook_event_name === 'SubagentStop'));
      for (const h of t.fired().filter((h) => h.prompt?.startsWith('<task-notification'))) console.log(`   UserPromptSubmit  status=${/<status>(\w+)/.exec(h.prompt)?.[1]}  ${/<summary>([^<]*)/.exec(h.prompt)?.[1]}`);
    } finally { await t.close(); }
  },
};

for (const [name, fn] of Object.entries(cases)) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  console.log(`== ${name}`);
  await fn();
}
