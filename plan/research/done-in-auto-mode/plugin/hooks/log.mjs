// Logs every event's input and what was returned to $TRIAL_LOG, then acts by $TRIAL_MODE:
//   proto    run proto.mjs, the proposed logic
//   explore  refuse the first SubagentHandback, and hold back the first SubagentStop
//   errors   break in the way the report names (crash, hang, garbage)
// "First" in explore is kept in marker files beside the log.
import fs from 'node:fs';
import { proto } from './proto.mjs';
const input = JSON.parse(fs.readFileSync(0, 'utf8'));
const log = process.env.TRIAL_LOG, mode = process.env.TRIAL_MODE;
const ev = input.hook_event_name;
const first = (name) => { const f = `${log}.${name}.${input.agent_id}`; if (fs.existsSync(f)) return false; fs.writeFileSync(f, ''); return true; };
const record = (x) => fs.appendFileSync(log, JSON.stringify({ input, ...x }) + '\n');
const emit = (o) => { record({ returned: o ?? null }); if (o) console.log(JSON.stringify(o)); };
const handback = ev === 'PreToolUse' && input.tool_name === 'SubagentHandback';
const report = input.agent_type === 'done-trial:builder' && (handback || ev === 'SubagentStop');

if (report && mode === 'proto') {
  // As hook.mjs does: any error lets the action through with a warning.
  try { emit(proto(input)); } catch (e) { emit({ systemMessage: `done-trial: hook failed (${e.message}) and let the action through.` }); }
} else if (report && mode === 'errors') {
  const what = input.tool_input?.message || input.last_assistant_message || '';
  record({ broken: true });
  if (what.includes('crash')) throw new Error('TRIAL crash');
  if (what.includes('hang')) await new Promise((r) => setTimeout(r, 60000));
  if (what.includes('garbage')) console.log('{ "decision": "bl');
} else if (handback && mode === 'explore' && first('handback')) {
  emit({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'TRIAL-REFUSAL-A: the check failed with "expected 2, got 1". Report again, adding the word banana.' } });
} else if (report && mode === 'explore' && ev === 'SubagentStop' && first('stop')) {
  emit({ decision: 'block', reason: 'TRIAL-REFUSAL-B: the check failed with "expected 3, got 1". Report again, adding the word cherry.' });
} else emit();
