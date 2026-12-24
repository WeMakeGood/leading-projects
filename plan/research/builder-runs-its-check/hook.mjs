#!/usr/bin/env node
// Stand-in hooks for the trial: what-the-plugin-keeps/agents/trial/hook.mjs, with the refusal of ticks added.
// Like it, the guard sees only Write and Edit: nothing here looks at shell commands or at plan/README.md.
import fs from 'node:fs'; import path from 'node:path';
const i = JSON.parse(fs.readFileSync(0, 'utf8')), root = fs.realpathSync(process.env.CLAUDE_PROJECT_DIR || i.cwd);
const out = (o) => console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: i.hook_event_name, ...o } }));
const role = String(i.agent_type || '').replace(/^leading-projects:/, '');

if (process.argv[2] === 'context') {
  const why = /^##\s*1\..*\n([\s\S]*?)(?=^##\s|$(?![\s\S]))/m.exec(fs.readFileSync(path.join(root, 'plan/outline.md'), 'utf8'));
  out({ additionalContext: `This project is for:\n${why[1].trim()}\n\nWhat is done and open: node ${process.env.CLAUDE_PLUGIN_ROOT}/skills/leading-projects/scripts/tasks.mjs report [component]` });
}
if (process.argv[2] === 'guard') {
  const rel = path.relative(root, i.tool_input.file_path), check = /(^|\/)(checks?|tests?)\//.test(rel) || /\.feature$|\.(test|spec)\./.test(rel);
  const deny = (r) => out({ permissionDecision: 'deny', permissionDecisionReason: r });
  if (role === 'builder' && check) deny(`${rel} is a check file, and a verifier writes those. Report what the check should cover, so the lead can give it to a verifier.`);
  else if (role === 'builder' && path.basename(rel) === 'TASKS.md') deny(`${rel} holds the ticks, and only the tasks script ticks one. Report what should change there.`);
}
