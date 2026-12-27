// Who receives what a hook says after an agent's shell command, and which hooks in the main session can then pass
// it to the lead. Uses no model. Usage: node telling.mjs [foreground|background]
import fs from 'node:fs';
import path from 'node:path';
import { said } from '../compaction-setting-and-events/standin-usage.mjs';
import { project, bash, startAgent } from './session.mjs';

// The hook. Each thing it says carries a mark naming where it was said, said once.
const HOOK = `
const fs = require('fs'), [dir] = process.argv.slice(2);
const i = JSON.parse(fs.readFileSync(0, 'utf8')), e = i.hook_event_name;
const once = (name) => { try { fs.writeFileSync(dir + '/' + name, '', { flag: 'wx' }); return true; } catch { return false; } };
const context = (mark) => console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: e, additionalContext: mark }, systemMessage: 'SHOWN-' + mark }));
if (i.agent_id) {
  if (i.tool_name === 'Bash' && e.startsWith('PostToolUse')) { once('noted'); context('AGENT-' + e); }
  else if (e === 'SubagentStop' && i.agent_type === 'probe' && once('stop')) context('MARK-SubagentStop');
} else if (fs.existsSync(dir + '/noted')) {
  const name = 'LEAD-' + e + (i.tool_name ? '-' + i.tool_name : '');
  if (once(name)) context(name + '-END');
}
`;
const EVENTS = ['UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PostToolBatch', 'SubagentStop', 'Stop'];

function scratch() {
  const p = project({ events: EVENTS, command: (log) => `node '${path.dirname(log)}/hook.cjs' '${path.dirname(log)}' ; true` });
  fs.writeFileSync(path.join(p.project, '..', 'hook.cjs'), HOOK);
  return p;
}

// Which requests held each mark: who made the request, numbered in the order the model was asked.
function show(r) {
  const marks = new Set(r.seen.flatMap((s) => said(s.sent).match(/\b(SHOWN-)?(AGENT-\w+|LEAD-[\w-]+-END|MARK-\w+)/g) ?? []));
  console.log('  requests:', r.seen.map((s, n) => `${n}:${s.who}`).join(' '));
  for (const m of marks) console.log(`  ${m} first in: ${['agent', 'session'].map((who) => { const n = r.seen.findIndex((s) => s.who === who && said(s.sent).includes(m)); return n < 0 ? `no ${who} request` : `${who} request ${n}`; }).join(', ')}`);
}

const agent = () => [bash('echo two >> src/clean.txt'), bash('echo two >> src/clean.txt; exit 1'), bash('true'), { text: 'AGENT-DONE' }];
const cases = {
  async foreground() {
    const p = scratch();
    show(await p.run({ session: [startAgent(), { text: 'heard' }, { text: 'end' }], agent: agent(), args: ['--permission-mode', 'bypassPermissions'] }));
    p.clean();
  },
  // The agent runs behind the session, which has ended its turn by the time the agent is done.
  async background() {
    const p = scratch();
    const slow = agent();
    slow[0].wait = 2000;
    show(await p.run({ session: [startAgent({ run_in_background: true }), { text: 'waiting' }, { text: 'told' }, { text: 'end' }], agent: slow, args: ['--permission-mode', 'bypassPermissions'] }));
    p.clean();
  },
};

for (const [name, run] of Object.entries(cases)) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  console.log(`== ${name}`);
  await run();
}
