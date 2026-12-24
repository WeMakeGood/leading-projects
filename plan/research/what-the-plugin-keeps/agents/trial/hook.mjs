#!/usr/bin/env node
// Stand-in hooks for the trial: the start context and the write rules as the question page describes them.
// Unlike the plugin's, the guard also acts on a main session started as one of the roles, so one agent can be tried alone.
import fs from 'node:fs'; import path from 'node:path';
const i = JSON.parse(fs.readFileSync(0, 'utf8')), root = fs.realpathSync(process.env.CLAUDE_PROJECT_DIR || i.cwd);
const out = (o) => console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: i.hook_event_name, ...o } }));
const role = String(i.agent_type || '').replace(/^leading-projects:/, '');

if (process.argv[2] === 'context' && role !== 'reader') {
  const why = /^##\s*1\..*\n([\s\S]*?)(?=^##\s|$(?![\s\S]))/m.exec(fs.readFileSync(path.join(root, 'plan/outline.md'), 'utf8'));
  out({ additionalContext: `This project is for:\n${why[1].trim()}\n\nWhat is done and open: node ${process.env.CLAUDE_PLUGIN_ROOT}/skills/leading-projects/scripts/tasks.mjs report [component]` });
}
if (process.argv[2] === 'guard') {
  const rel = path.relative(root, i.tool_input.file_path), check = /(^|\/)(checks?|tests?)\//.test(rel) || /\.feature$|\.(test|spec)\./.test(rel);
  const deny = (r) => out({ permissionDecision: 'deny', permissionDecisionReason: r });
  if (['builder', 'researcher'].includes(role) && check) deny(`${rel} is a check file, and a verifier writes those. Report what the check should cover, so the lead can give it to a verifier.`);
  else if (role === 'verifier' && !check) deny(`${rel} isn't a check file. Report what should change there, so the lead can give it to the role that writes it.`);
}
