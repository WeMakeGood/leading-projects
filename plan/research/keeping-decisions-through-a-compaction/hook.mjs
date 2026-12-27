// A hook for the tests: writes down what it is given, then does what LP_SPEC says for this event.
// LP_SPEC is JSON: { "EventName": { "stdout": "...", "stderr": "...", "exit": 0 } }.
// Usage, as a hook: node hook.mjs <log file>
import fs from 'node:fs';

const input = JSON.parse(fs.readFileSync(0, 'utf8'));
fs.appendFileSync(process.argv[2], JSON.stringify({ at: Date.now(), ...input }) + '\n');
const spec = JSON.parse(process.env.LP_SPEC || '{}')[input.hook_event_name];
if (spec) {
  if (spec.stdout) process.stdout.write(spec.stdout);
  if (spec.stderr) process.stderr.write(spec.stderr);
  process.exitCode = spec.exit ?? 0;
}
