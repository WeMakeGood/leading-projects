// What the sender of a `SendMessage` lets a hook see, and when, set against what happens in the agent it goes to.
// A hook is on every event but the two that would take over making and removing worktrees. Uses no model.
// Usage: node sending.mjs [name]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scratch, said } from './standin-usage.mjs';

const EVENTS = ['SessionStart', 'Setup', 'InstructionsLoaded', 'UserPromptSubmit', 'UserPromptExpansion', 'PreSkillShellCommand', 'MessageDisplay', 'PreToolUse', 'PermissionRequest', 'PostToolUse', 'PostToolUseFailure', 'PostToolBatch', 'PermissionDenied', 'Notification', 'SubagentStart', 'SubagentStop', 'TaskCreated', 'TaskCompleted', 'Stop', 'StopFailure', 'Interrupt', 'TeammateIdle', 'ConfigChange', 'CwdChanged', 'DirectoryAdded', 'FileChanged', 'PreCompact', 'PostCompact', 'PreModelSwitch', 'PostModelSwitch', 'SessionEnd', 'Elicitation', 'ElicitationResult'];
const hook = path.join(path.dirname(fileURLToPath(import.meta.url)), 'logging-hook.mjs');
const TEAMS = { CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '1' };
const page = 'one\ntwo\n';

const idIn = (sent) => /agentId: ([\w@.-]+)/.exec(said(sent))?.[1] ?? 'no-id-in-the-result';
const start = (more = {}) => ({ call: ['Agent', { description: 'Probe', subagent_type: 'probe', prompt: 'Read the page.', ...more }] });
const send = (to) => ({ call: ['SendMessage', (sent) => ({ to: to ?? idIn(sent), summary: 'new brief', message: 'SECOND-BRIEF: read again.' })] });

// `how`: 'working' sends while the agent is busy; 'finished' sends after it has ended.
async function once({ how, name, to, env = {}, slow = '' }) {
  const p = scratch({ files: { 'page.md': page }, events: EVENTS, command: (log) => `node '${hook}' '${log}'` });
  const read = (wait) => ({ call: ['Read', { file_path: p.at('page.md') }], ...(wait && { wait }) });
  const named = name ? { name } : {};
  const session = how === 'working'
    ? [start({ run_in_background: true, ...named }), send(to), { text: 'sent', wait: 14000 }]
    : [start({ run_in_background: false, ...named }), send(to), { text: 'sent', wait: 9000 }];
  const agent = how === 'working' ? [...Array(8)].map(() => read(1200)).concat({ text: 'read' }) : [read(), { text: 'read' }, read(), { text: 'read again' }];
  const r = await p.run({ session, agent, env: { ...env, LP_SLOW: slow } });
  r.fired.sort((a, b) => a.started - b.started);
  return { p, r };
}

const who = (h) => (h.agent_id ? `agent ${h.agent_id}` : 'session');
const zero = (r) => r.fired[0].started;

// What the hooks are given: the fields of the `Agent` and `SendMessage` calls, and the receiver's own events.
async function fields(label, options) {
  const { p, r } = await once(options);
  console.log(`-- ${label}`);
  for (const h of r.fired) {
    if (h.tool_name === 'Agent' && h.hook_event_name === 'PostToolUse') console.log(`  PostToolUse Agent  tool_response: ${p.short({ ...h.tool_response, prompt: h.tool_response?.prompt && '…', content: h.tool_response?.content && '…', usage: undefined, toolStats: undefined, outputFile: h.tool_response?.outputFile && '…' })}`);
    if (h.tool_name === 'Agent' && h.hook_event_name === 'PostToolUse') console.log(`      its tool_input: ${p.short({ ...h.tool_input, prompt: '…' })}`);
    if (h.tool_name === 'SendMessage' && h.hook_event_name === 'PreToolUse') console.log(`  the session's agent-*.meta.json files at that moment: ${p.short(h.notes)}`);
    if (h.tool_name === 'SendMessage') console.log(`  ${h.hook_event_name} SendMessage (${who(h)})  tool_input: ${p.short(h.tool_input)}${h.tool_response ? `\n      tool_response: ${p.short(h.tool_response)}` : ''}${h.error ? `\n      error: ${p.short(h.error)}` : ''}`);
    if (h.hook_event_name === 'SubagentStart') console.log(`  SubagentStart  agent_id=${h.agent_id}  agent_type=${h.agent_type}  keys: ${Object.keys(h).filter((k) => !['started', 'ended'].includes(k)).join(',')}`);
  }
  const theirs = r.fired.filter((h) => h.agent_id && h.agent_type);
  const names = theirs.map((h) => h.hook_event_name + (h.tool_name ? `:${h.tool_name}` : ''));
  console.log(`  events in the receiving agent: ${[...new Set(names)].map((n) => `${n} x${names.filter((m) => m === n).length}`).join(', ')}`);
  console.log(`  the message reached an agent's request: ${r.seen.some((s) => s.who === 'agent' && said(s.sent).includes('SECOND-BRIEF'))}`);
  p.clean();
}

// The order of things, with one hook held for five seconds.
async function order(label, options) {
  const { p, r } = await once(options);
  console.log(`-- ${label}; slow hook: ${options.slow || 'none'}  (milliseconds from the first hook)`);
  const t0 = zero(r);
  const rows = r.fired.filter((h) => h.tool_name === 'SendMessage' || (h.agent_id && /SubagentStart|SubagentStop|PreToolUse/.test(h.hook_event_name)))
    .map((h) => ({ t: h.started, text: `${h.hook_event_name}${h.tool_name ? ` ${h.tool_name}` : ''} (${h.agent_id ? 'agent' : 'session'})${h.ended - h.started > 4000 ? `, held until ${h.ended - t0}` : ''}` }));
  let had = false;
  for (const s of r.seen.filter((s) => s.who === 'agent')) {
    const has = said(s.sent).includes('SECOND-BRIEF');
    rows.push({ t: s.at, text: `  agent asks the model${has && !had ? ', and the message is in the request for the first time' : ''}` });
    had ||= has;
  }
  for (const row of rows.sort((a, b) => a.t - b.t)) console.log(`  ${String(row.t - t0).padStart(6)}  ${row.text}`);
  p.clean();
}

const cases = {
  async byId() {
    await fields('working, sent to the id', { how: 'working' });
    await fields('finished, sent to the id', { how: 'finished' });
  },
  async byName() {
    await fields('agent teams off, a name passed anyway, working, sent to the name', { how: 'working', name: 'scout', to: 'scout' });
    await fields('agent teams on, named, working, sent to the name', { how: 'working', name: 'scout', to: 'scout', env: TEAMS });
    await fields('agent teams on, named, finished, sent to the name', { how: 'finished', name: 'scout', to: 'scout', env: TEAMS });
    await fields('agent teams on, not named, working, sent to the id', { how: 'working', env: TEAMS });
  },
  async failed() {
    await fields('sent to a name no agent has', { how: 'finished', to: 'nobody' });
  },
  async order() {
    for (const slow of ['PreToolUse:SendMessage', 'PostToolUse:SendMessage']) await order('working agent', { how: 'working', slow });
    for (const slow of ['', 'PreToolUse:SendMessage', 'PostToolUse:SendMessage']) await order('finished agent', { how: 'finished', slow });
  },
};

for (const [name, run] of Object.entries(cases)) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  console.log(`== ${name}`);
  await run();
}
