// A hook that writes down what it is given and when. LP_SLOW="Event:ToolName" makes that one take five seconds
// first, so that what happens meanwhile can be seen. Usage, as a hook: node logging-hook.mjs <log file>
import fs from 'node:fs';
import path from 'node:path';

const input = JSON.parse(fs.readFileSync(0, 'utf8'));
const started = Date.now();
if (process.env.LP_SLOW === `${input.hook_event_name}:${input.tool_name}`) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000);
// On a send, also what Claude Code's own note on each agent of the session holds at that moment.
let notes;
if (input.tool_name === 'SendMessage') {
  const dir = path.join(input.transcript_path.replace(/\.jsonl$/, ''), 'subagents');
  notes = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.meta.json')).map((f) => ({ file: f, holds: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) })) : [];
}
fs.appendFileSync(process.argv[2], JSON.stringify({ started, ended: Date.now(), ...input, ...(notes && { notes }) }) + '\n');
