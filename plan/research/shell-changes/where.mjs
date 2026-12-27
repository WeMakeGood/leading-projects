// Which folder a hook is told a command ran in: a subagent in the main folder and one in its own worktree. And
// which hooks, if any, say that a background command has finished. Uses no model. Usage: node where.mjs
import fs from 'node:fs';
import path from 'node:path';
import { project, bash, startAgent, diffOf } from './session.mjs';

const EVENTS = ['UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PostToolBatch', 'SubagentStart', 'SubagentStop', 'Notification', 'Stop'];
const setup = () => project({ events: EVENTS, command: (log) => `{ cat | sed "s/^{/{\\"project_dir\\":\\"$(echo $CLAUDE_PROJECT_DIR | sed 's#/#\\\\/#g')\\",/"; echo; } >> '${log}'` });
const env = { CLAUDE_CODE_BASH_EDIT_DIFF: '1' }, args = ['--permission-mode', 'bypassPermissions'];
const rel = (p, f) => path.relative(p.project, f) || '.';

for (const [label, more] of [['subagent', {}], ['subagent with isolation: worktree', { isolation: 'worktree' }]]) {
  console.log(`== ${label}`);
  const p = setup();
  const commands = ['echo two >> src/clean.txt', 'cd src', 'pwd', `cd '${p.project}' && echo three >> src/dirty.txt`];
  const r = await p.run({ session: [startAgent(more)], agent: [...commands.map((c) => bash(c)), { text: 'ran' }], env, args });
  for (const h of r.fired.filter((h) => h.hook_event_name === 'PostToolUse' && h.tool_name === 'Bash')) {
    console.log(`  ${h.tool_input.command.replace(p.project, '<project>')}\n    cwd=${rel(p, h.cwd)}  CLAUDE_PROJECT_DIR=${rel(p, h.project_dir)}  ${h.tool_response.bashEditDiff ? diffOf(p, h) : 'no bashEditDiff'}`);
  }
  p.clean();
}

console.log('== a background command that finishes while its agent is still at work');
const p = setup();
const r = await p.run({ session: [startAgent()], agent: [bash('sleep 1; echo late >> src/clean.txt', { run_in_background: true }), { ...bash('sleep 3'), wait: 500 }, { text: 'ran', wait: 1000 }, { text: 'end' }], env, args });
for (const h of r.fired) console.log(`  ${h.hook_event_name}${h.tool_name ? ` ${h.tool_name}` : ''}${h.tool_input?.command ? ` "${h.tool_input.command}"` : ''}${h.background_tasks?.length ? ` background_tasks=${h.background_tasks.map((t) => `${t.type}:${t.status}`)}` : ''}${h.prompt ? ` prompt starts "${h.prompt.slice(0, 20)}"` : ''}`);
p.clean();
