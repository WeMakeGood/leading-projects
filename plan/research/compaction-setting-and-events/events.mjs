// Which hooks fire when a subagent is compacted, resumed or sent a message, and what they are given.
// Uses no model. Usage: node events.mjs [name]
import { scratch, line, said } from './standin-usage.mjs';

const FULL = 700000, NEARLY = 680000;
const page = Array.from({ length: 10 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
const read = (file_path, more = {}, tokens) => ({ call: ['Read', { file_path, ...more }], ...(tokens && { tokens }) });
const start = (more = {}) => ({ call: ['Agent', { description: 'Probe', subagent_type: 'probe', prompt: 'Read the page.', run_in_background: false, ...more }] });
// The ID Claude Code gave the agent, as the Agent call's result states it.
const idIn = (sent) => /agentId: (\w+)/.exec(said(sent))?.[1] ?? 'unknown';
const message = { call: ['SendMessage', (sent) => ({ to: idIn(sent), summary: 'more work', message: 'SECOND-MESSAGE: read the page again.' })] };

// Several reads of one long page, part by part, the last reporting a nearly full context. A conversation of one
// exchange has nothing to summarize, so it takes a few before a compaction can happen.
const parts = (file, tokens = NEARLY) => [0, 1, 2, 3, 4].map((i) => read(file, { offset: i * 100 + 1, limit: 100 }, i === 4 ? tokens : undefined));
const long = Array.from({ length: 900 }, (_, i) => `line ${i + 1} of the page, padded out with words so that it takes room`).join('\n') + '\n';
const results = (r) => r.fired.filter((h) => h.hook_event_name === 'PostToolUse' && h.tool_name === 'Read');

const cases = {
  // The agent reads, is compacted on its own, and reads a part it had read.
  async compacted() {
    const p = scratch({ files: { 'page.md': long } });
    const r = await p.run({ session: [start()], agent: [...parts(p.at('page.md')), read(p.at('page.md'), { offset: 1, limit: 100 }), { text: 'read' }] });
    show(p, r);
    console.log('  the part read again after compaction came back as:', results(r).at(-1).tool_response.type);
    for (const h of r.fired.filter((h) => /Compact|SessionStart|SubagentStop/.test(h.hook_event_name) && h.agent_id)) console.log(' ', p.short({ ...h, session_id: '…', transcript_path: '…', prompt_id: '…', agent_transcript_path: h.agent_transcript_path && '…', background_tasks: undefined, session_crons: undefined }));
    p.clean();
  },
  // The same compaction, with hooks and agent shipped by a plugin, and the agent running in the background.
  async plugin() {
    const p = scratch({ files: { 'page.md': long }, asPlugin: true });
    const r = await p.run({ session: [start({ subagent_type: 'probing:probe', run_in_background: true }), { text: 'waiting', wait: 6000 }], agent: [...parts(p.at('page.md')), { text: 'read' }] });
    for (const h of r.fired.filter((h) => /Compact|SessionStart|SubagentStart/.test(h.hook_event_name))) console.log('  ' + line(h));
    p.clean();
  },
  // A compaction that is started and then given up: PreCompact fires, and nothing after it.
  async givenup() {
    const p = scratch({ files: { 'page.md': page } });
    const r = await p.run({ session: [start()], agent: [read(p.at('page.md'), {}, NEARLY), { text: 'read' }] });
    show(p, r);
    console.log('  ' + r.notes.filter((n) => /[Rr]eactive compact/.test(n)).join('\n  '));
    p.clean();
  },
  // Does the project's 700000 reach a subagent? The same agent, reporting 500000 tokens, with and without it.
  async reach() {
    for (const [label, more, tokens] of [['nothing set', { window: 0 }, 500000], ['project 700000', {}, 500000], ['project 700000', {}, 660000], ['project 700000', {}, 670000], ['project 700000, agent on a 200k model', { agentModel: 'claude-haiku-4-5' }, 180000]]) {
      const p = scratch({ files: { 'page.md': long }, ...more });
      const r = await p.run({ session: [start()], agent: [...parts(p.at('page.md'), tokens), { text: 'read' }] });
      const windows = [...new Set(r.notes.map((n) => /effectiveWindow=(\d+)/.exec(n)?.[1]).filter(Boolean))];
      console.log(`  ${label}; agent reports ${tokens} tokens: compacted=${r.fired.some((h) => h.hook_event_name === 'PostCompact' && h.agent_id)}; effectiveWindow=${windows.join(',')}`);
      p.clean();
    }
  },
  // The session itself is compacted, started as an agent, to set beside the subagent's.
  async session() {
    const p = scratch({ files: { 'page.md': long } });
    // With --agent probe, the session carries the probe's mark, so its turns come from the agent's list.
    show(p, await p.run({ session: [], agent: [...parts(p.at('page.md')), { text: 'read' }], args: ['--agent', 'probe'] }));
    p.clean();
  },
  // `/compact` typed by hand, in a second run that continues the first. It reaches the session only.
  async manual() {
    const p = scratch({ files: { 'page.md': long } });
    await p.run({ session: [start()], agent: [read(p.at('page.md')), { text: 'read' }] });
    show(p, await p.run({ prompt: '/compact', args: ['--continue'] }));
    p.clean();
  },
  // A finished agent is sent a message.
  async resumed() {
    const p = scratch({ files: { 'page.md': page } });
    const r = await p.run({ session: [start(), message, { text: 'sent', wait: 3000 }], agent: [read(p.at('page.md')), { text: 'read' }, read(p.at('page.md')), { text: 'read again' }] });
    show(p, r); p.clean();
  },
  // An agent still working is sent a message.
  async working() {
    const p = scratch({ files: { 'page.md': page } });
    const r = await p.run({ session: [start({ run_in_background: true }), message, { text: 'sent', wait: 6000 }], agent: [{ ...read(p.at('page.md')), wait: 3000 }, read(p.at('page.md')), { text: 'read' }] });
    show(p, r);
    console.log('  requests the agent made that held the message:', r.seen.filter((s) => s.who === 'agent').map((s) => said(s.sent).includes('SECOND-MESSAGE')).join(', '));
    p.clean();
  },
};

function show(p, r) {
  for (const h of r.fired) console.log('  ' + line(h));
  console.log('  requests:', r.seen.map((s) => s.who + (s.summary ? ' (summary)' : '')).join(', '));
}

for (const [name, run] of Object.entries(cases)) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  console.log(`== ${name}`);
  await run();
}
