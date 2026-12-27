// What the lock's hooks add to a start, a read and an edit, on the locked rowing club. Uses no model.
// Usage: node lock-time.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawnSync } from 'node:child_process';
import cases from './cases.mjs';
import { copyPlugin } from './versions.mjs';

const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-time-')));
const plugin = path.join(work, 'plugin'), project = path.join(work, 'project');
copyPlugin('locked', plugin);
for (const [f, text] of Object.entries(cases.proof.files('locked'))) { fs.mkdirSync(path.dirname(path.join(project, f)), { recursive: true }); fs.writeFileSync(path.join(project, f), text); }
const who = { session_id: 's', agent_id: 'a', agent_type: 'leading-projects:builder', cwd: project };
const events = {
  'tree (each start)': ['tree', { hook_event_name: 'SubagentStart' }],
  'opened (after each Read, the lead\'s too)': ['opened', { ...who, tool_input: { file_path: path.join(project, 'plan/design/members.md') } }],
  'guard (before each edit by a builder or verifier)': ['guard', { ...who, tool_name: 'Write', tool_input: { file_path: path.join(project, 'app/screen.js') } }],
};
const median = (run) => { const ms = Array.from({ length: 21 }, () => { const t = process.hrtime.bigint(); run(); return Number(process.hrtime.bigint() - t) / 1e6; }).sort((a, b) => a - b); return Math.round(ms[10]); };
console.log(`node doing nothing: ${median(() => spawnSync(process.execPath, ['-e', '0']))} ms`);
for (const [label, [command, input]] of Object.entries(events)) {
  console.log(`${label}: ${median(() => spawnSync(process.execPath, [path.join(plugin, 'hooks/lock.mjs'), command], { input: JSON.stringify(input), env: { PATH: process.env.PATH, CLAUDE_PROJECT_DIR: project, LP_READS: path.join(work, 'opened') } }))} ms`);
}
fs.rmSync(work, { recursive: true, force: true }); // the folder this script's mkdtemp returned
