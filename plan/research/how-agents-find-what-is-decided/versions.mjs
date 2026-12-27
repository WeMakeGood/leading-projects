// The two versions under trial, each a temporary copy of the plugin:
//   today   the plugin as it is
//   locked  with the tree of design pages in the start text, the lock on edits, and no tick without a Design: line
// plugin/ is never changed. Every change to the copy is listed here; a change that no longer applies stops the run.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const VERSIONS = ['today', 'locked'];

const SKILL = 'skills/leading-projects/SKILL.md', TASKS = 'skills/leading-projects/scripts/tasks.mjs', HOOKS = 'hooks/hooks.json';
export const NEW_FILES = [['locked/design.mjs', 'skills/leading-projects/scripts/design.mjs'], ['locked/lock.mjs', 'hooks/lock.mjs']];
export const CHANGED_FILES = [SKILL, TASKS, HOOKS];

// [file, the text now there, what it becomes]
const CHANGES = [
  // The skill: only what it says of the layout and of a definition's lines.
  [SKILL, '- `plan/stories.md`: what people need. A story lists',
    '- `plan/design/`: how each part works now, one page to a part or subject, a page\'s own parts in the folder of its name. A choice, once made, is written into the page that owns it; its question page keeps the options, evidence and reasons.\n- `plan/stories.md`: what people need. A story lists'],
  [SKILL, 'The section it links to has `Where`, `In`, `Out` and `Check`, a command that exits 0 when the statement holds and fails if it ran nothing, and `Try`, `Questions` or `Rests on` (a statement elsewhere that this one needs) where they apply.',
    'The section it links to has `Where`, `In`, `Out`, `Design` and `Check`, a command that exits 0 when the statement holds and fails if it ran nothing, and `Try` or `Rests on` (a statement elsewhere that this one needs) where they apply. `Design` links the task\'s page in `plan/design/`, or says `none, {why}`.'],
  // The tasks script: no tick for a task with no Design: line, and report names it. Ticked boxes are left alone.
  [TASKS, "import { fileURLToPath } from 'node:url';\n", "import { fileURLToPath } from 'node:url';\nimport { designOf, hasTree } from './design.mjs';\n"],
  [TASKS, '// ---- check and tried\n', `// A task, in a project with a tree of design pages, links its page or says none.
const lacksDesign = (n) => hasTree(root) && Boolean(n.def) && !n.children.length && !n.isList && rel(n.list) !== 'plan/TASKS.md'
  && designOf(root, field(n, 'Design'), path.dirname(n.page)).missing;

// ---- check and tried
`],
  [TASKS, "    const reason = rerun.get(n) ? ` (${rerun.get(n)})` : '';\n", `    if (!was && lacksDesign(n)) { fail(\`not ticked: "\${n.text}": its check passed, but its section in \${rel(n.page)} has no Design: line. Way through: give it one, a link to its page in plan/design/ or "Design: none, {why}", then run: \${pasted('check', n.text)}\`); return; }
    const reason = rerun.get(n) ? \` (\${rerun.get(n)})\` : '';
`],
  [TASKS, '      if (outside.length) flag(defined, `works in ${outside.join(\', \')}, outside the Code: folders (${code.join(\', \')}). Fix the Where: or the Code: line.`);\n',
    '      if (outside.length) flag(defined, `works in ${outside.join(\', \')}, outside the Code: folders (${code.join(\', \')}). Fix the Where: or the Code: line.`);\n      if (lacksDesign(n)) flag(defined, \'has no Design: line. Link its page in plan/design/, or write "Design: none, {why}".\');\n'],
];

const run = (script, command) => ({ type: 'command', command: 'node', args: [`\${CLAUDE_PLUGIN_ROOT}/hooks/${script}`, command] });

export function copyPlugin(version, to) {
  if (!VERSIONS.includes(version)) throw new Error(`no version ${version}`);
  fs.cpSync(path.resolve(here, '../../../plugin'), to, { recursive: true });
  if (version === 'today') return;
  for (const [from, as] of NEW_FILES) fs.copyFileSync(path.join(here, from), path.join(to, as));
  for (const [file, old, next] of CHANGES) {
    const at = path.join(to, file), text = fs.readFileSync(at, 'utf8');
    if (text.split(old).length !== 2) throw new Error(`a change to ${file} no longer applies: ${old.slice(0, 60)}`);
    fs.writeFileSync(at, text.replace(old, () => next));
  }
  const file = path.join(to, HOOKS), config = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const event of ['SessionStart', 'SubagentStart']) config.hooks[event].push({ hooks: [run('lock.mjs', 'tree')] });
  config.hooks.PreToolUse.push({ matcher: 'Write|Edit|NotebookEdit', hooks: [run('lock.mjs', 'guard')] });
  config.hooks.PostToolUse = [{ matcher: 'Read', hooks: [run('lock.mjs', 'opened')] }];
  fs.writeFileSync(file, JSON.stringify(config, null, 2));
}
