// The lock and the tick rule, tried with no model: each hook is given the events Claude Code would send it.
// Usage: node lock-test.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { copyPlugin } from './versions.mjs';

const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-lock-')));
const plugin = path.join(work, 'plugin');
copyPlugin('locked', plugin);
const tasksScript = path.join(plugin, 'skills/leading-projects/scripts/tasks.mjs');
let failures = 0, agents = 0, projects = 0;
const is = (label, got, want) => { const ok = got === want; if (!ok) failures++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : ` (got ${got}, wanted ${want})`}`); };

const DEF = (where, check, design) => `- Where: \`${where}\`\n- In: x\n- Out: y\n${design === null ? '' : `- Design: ${design}\n`}- Check: \`node --test ${check}\`\n`;
const link = (p) => `[a page](../../design/${p})`;
function project({ tree = true, git = false, extra = {} } = {}) {
  const root = path.join(work, `p${++projects}`);
  const tasks = [
    ['Screen', DEF('app/screen.js', 'plan/components/c/checks/screen.test.js', link('look/screen.md'))],
    ['Silent', DEF('app/silent.js', 'plan/components/c/checks/silent.test.js', null)],
    ['Free', DEF('app/free.js', 'plan/components/c/checks/free.test.js', 'none, nothing about it is designed')],
    ['Shared one', DEF('app/shared.js', 'plan/components/c/checks/one.test.js', link('other.md'))],
    ['Shared two', DEF('app/shared.js', 'plan/components/c/checks/two.test.js', link('look.md'))],
  ];
  const files = {
    'plan/TASKS.md': '# Tasks\n\n- [ ] [c](components/c/TASKS.md)\n',
    'plan/components/c/TASKS.md': `# c\n\n${tasks.map(([s]) => `- [ ] [${s}](README.md#${s.toLowerCase().replaceAll(' ', '-')})`).join('\n')}\n`,
    'plan/components/c/README.md': `# c\n\n- Code: \`app/\`\n- Check: \`true\`\n\n${tasks.map(([s, d]) => `## ${s}\n\n${d}`).join('\n')}`,
    ...(tree ? { 'plan/design/look.md': '# How it looks\n', 'plan/design/look/screen.md': '# The screen\n', 'plan/design/other.md': '# Other\n' } : {}),
    'package.json': '{ "type": "module" }\n',
    ...extra,
  };
  for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); }
  if (git) { const g = (...a) => execFileSync('git', ['-C', root, ...a], { env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null' }, stdio: 'ignore' }); g('init', '-q'); g('config', 'user.name', 'o'); g('config', 'user.email', 'o@example.invalid'); g('add', '-A'); g('commit', '-qm', 'x'); }
  return root;
}

const reads = path.join(work, 'opened');
function hook(command, root, input, state = reads) {
  const r = spawnSync(process.execPath, [path.join(plugin, 'hooks/lock.mjs'), command], { input: typeof input === 'string' ? input : JSON.stringify(input), env: { PATH: process.env.PATH, CLAUDE_PROJECT_DIR: root, LP_READS: state }, encoding: 'utf8' });
  return r.stdout.trim() ? JSON.parse(r.stdout) : {};
}
const agent = (role = 'builder') => ({ session_id: 's', agent_id: `a${++agents}`, agent_type: `leading-projects:${role}` });
const open = (root, who, file, state) => hook('opened', root, { ...who, cwd: root, tool_name: 'Read', tool_input: { file_path: path.join(root, file) } }, state);
function edit(root, who, file, state, tool = 'Write') {
  const key = tool === 'NotebookEdit' ? 'notebook_path' : 'file_path';
  const o = hook('guard', root, { ...who, cwd: root, tool_name: tool, tool_input: { [key]: path.join(root, file) } }, state);
  return { refused: o.hookSpecificOutput?.permissionDecision === 'deny', why: o.hookSpecificOutput?.permissionDecisionReason ?? '', said: o.systemMessage ?? '' };
}

const root = project();
let who = agent(), r = edit(root, who, 'app/screen.js');
is('a page not opened: refused', r.refused, true);
is('the refusal names the page and the one above it', /plan\/design\/look\.md, plan\/design\/look\/screen\.md/.test(r.why), true);
console.log(`     "${r.why}"`);
open(root, who, 'plan/design/look/screen.md');
r = edit(root, who, 'app/screen.js');
is('the page opened, the one above it not: refused', r.refused, true);
is('the refusal names only the one above', r.why.includes('open with the Read tool: plan/design/look.md. '), true);
open(root, who, 'plan/design/look.md');
is('both opened: goes through', edit(root, who, 'app/screen.js').refused, false);
is('another agent, which opened nothing: refused', edit(root, agent(), 'app/screen.js').refused, true);
is('NotebookEdit, nothing opened: refused', edit(root, agent(), 'app/screen.js', reads, 'NotebookEdit').refused, true);
is('the verifier writing the check the task names: refused', edit(root, agent('verifier'), 'plan/components/c/checks/screen.test.js').refused, true);
r = edit(root, agent(), 'app/silent.js');
is('no Design: line: refused', r.refused, true);
is('the refusal says to report it', /no Design: line.*report/.test(r.why), true);
console.log(`     "${r.why}"`);
is('Design: none: goes through', edit(root, agent(), 'app/free.js').refused, false);
is('a file of no task: goes through', edit(root, agent(), 'app/unowned.js').refused, false);
who = agent(); open(root, who, 'plan/design/look.md');
is('a file of two tasks, the pages of one opened: goes through', edit(root, who, 'app/shared.js').refused, false);
is('the lead, with no agent id: never refused', edit(root, {}, 'app/screen.js').refused, false);
is('a session started as the builder, with no agent id: never refused', edit(root, { agent_type: 'leading-projects:builder' }, 'app/screen.js').refused, false);
is('the researcher: the lock does not act', edit(root, agent('researcher'), 'app/screen.js').refused, false);
is('another plugin\'s agent: the lock does not act', edit(root, { session_id: 's', agent_id: 'z', agent_type: 'other:builder' }, 'app/screen.js').refused, false);
who = agent(); open(root, who, 'plan/design/look.md'); open(root, who, 'plan/design/look/screen.md');
fs.mkdirSync(path.join(root, 'app'));
fs.symlinkSync(path.join(root, 'app'), path.join(work, 'link'));
is('a task file reached by a symlink, nothing opened: refused', edit(root, agent(), path.relative(root, path.join(work, 'link/screen.js'))).refused, true);

is('no plan/design/: goes through', edit(project({ tree: false }), agent(), 'app/screen.js').refused, false);
is('no plan/design/: no start text', Object.keys(hook('tree', project({ tree: false }), { hook_event_name: 'SessionStart' })).length, 0);

// ---- a worktree of the project holds its own plan
const main = project({ git: true }), tree = path.join(work, 'wt');
execFileSync('git', ['-C', main, 'worktree', 'add', '-q', tree], { env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null' }, stdio: 'ignore' });
who = agent();
const inTree = (file, tool) => hook('guard', main, { ...who, cwd: tree, tool_name: tool, tool_input: { file_path: path.join(tree, file) } }).hookSpecificOutput?.permissionDecision === 'deny';
is('a worktree of the project, nothing opened: refused', inTree('app/screen.js', 'Write'), true);

// ---- broken hooks let through and say so
r = hook('guard', root, 'not an event');
is('an event that cannot be read: goes through, and says so', /failed .* let the action through/.test(r.systemMessage ?? '') && !r.hookSpecificOutput, true);
const locked = project(); fs.chmodSync(path.join(locked, 'plan/components/c/README.md'), 0o000);
r = edit(locked, agent(), 'app/screen.js');
is('a definition that cannot be read: goes through', r.refused, false);
is('  and says so', /failed/.test(r.said), true);
fs.chmodSync(path.join(locked, 'plan/components/c/README.md'), 0o644);
const blocked = path.join(work, 'blocked'); fs.writeFileSync(blocked, 'a file where the record folder should be');
who = agent(); open(root, who, 'plan/design/look.md', blocked);
r = edit(root, who, 'app/screen.js', blocked);
is('a record that cannot be written: goes through', r.refused, false);
is('  and says so', /failed/.test(r.said), true);
const half = path.join(work, 'half'); who = agent();
fs.mkdirSync(path.join(half, 's', who.agent_id), { recursive: true }); // a folder where this agent's record goes
open(root, who, 'plan/design/look.md', half);
r = edit(root, who, 'app/screen.js', half);
is('recording fails for one agent: its edit goes through', r.refused, false);

// ---- the start text and its cap
const sizes = (files) => {
  const big = project({ extra: files });
  const o = hook('tree', big, { hook_event_name: 'SubagentStart', agent_type: 'leading-projects:builder' });
  return o.hookSpecificOutput.additionalContext;
};
let text = hook('tree', root, { hook_event_name: 'SessionStart' }).hookSpecificOutput.additionalContext;
is('the start text lists each page with its title, parts indented', /\nplan\/design\/look\.md - How it looks\n  plan\/design\/look\/screen\.md - The screen\n/.test(text), true);
is('the reader is sent none', Object.keys(hook('tree', root, { hook_event_name: 'SubagentStart', agent_type: 'leading-projects:reader' })).length, 0);
const many = Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`plan/design/look/part-${i}.md`, `# Part number ${i} of how it looks\n`]));
text = sizes(many);
is('a tree over the cap: the text is within it', text.length <= 10000, true);
is('  it shows the top level and says so', text.includes('plan/design/look.md - ') && !text.includes('part-7.md') && /Only the top level is shown, 2 of 403 pages/.test(text), true);
const wide = Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`plan/design/page-${i}.md`, `# A subject with a title of ordinary length, number ${i}\n`]));
text = sizes(wide);
is('a top level alone over the cap: still within it, and says so', text.length <= 10000 && /Only the top level is shown, \d+ of \d+ pages/.test(text), true);

// ---- ticks
const run = (dir, ...args) => spawnSync(process.execPath, [tasksScript, ...args], { cwd: dir, encoding: 'utf8' }).stdout;
const checks = Object.fromEntries(['screen', 'silent', 'free', 'one', 'two'].map((n) => [`plan/components/c/checks/${n}.test.js`, "import test from 'node:test';\ntest('holds', () => {});\n"]));
const t = project({ extra: checks });
const box = (s) => new RegExp(`- \\[x\\] \\[${s}\\]`).test(fs.readFileSync(path.join(t, 'plan/components/c/TASKS.md'), 'utf8'));
let said = run(t, 'check', 'Silent');
is('check does not tick a task with no Design: line', box('Silent'), false);
console.log(`     ${said.trim().split(work).join('<tmp>')}`);
run(t, 'check', 'Free'); run(t, 'check', 'Screen');
is('check ticks one with Design: none', box('Free'), true);
is('check ticks one with a link', box('Screen'), true);
is('report names the task with no Design: line', /"Silent" has no Design: line/.test(run(t, 'report')), true);
const list = path.join(t, 'plan/components/c/TASKS.md');
fs.writeFileSync(list, fs.readFileSync(list, 'utf8').replace('- [ ] [Silent]', '- [x] [Silent]'));
run(t, 'check');
is('a box already ticked is not cleared by a rerun', box('Silent'), true);
const tried = project({ extra: { ...checks } });
const page = path.join(tried, 'plan/components/c/README.md');
fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('## Silent\n\n', '## Silent\n\n- Try: look at it\n'));
run(tried, 'tried', 'Silent');
is('tried does not tick a task with no Design: line', /- \[x\] \[Silent\]/.test(fs.readFileSync(path.join(tried, 'plan/components/c/TASKS.md'), 'utf8')), false);
const old = project({ tree: false, extra: checks });
run(old, 'check', 'Silent');
is('with no plan/design/, check ticks as before', /- \[x\] \[Silent\]/.test(fs.readFileSync(path.join(old, 'plan/components/c/TASKS.md'), 'utf8')), true);

fs.rmSync(work, { recursive: true, force: true }); // the folder this script's mkdtemp returned
console.log(failures ? `${failures} failed` : 'all passed');
process.exitCode = failures ? 1 : 0;
