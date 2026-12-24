// What the researcher, builder and verifier get once their files have no `tools` line: skills, built-in tools,
// ways to start work, and ways to write a file that the plugin's guard doesn't see.
// Run: node opened.mjs [skills|tools|work|guards|proposed]     Needs the claude CLI and git. Costs nothing, as changes.mjs does.
// Each run uses a copy of the plugin in which the three files' `tools` line is replaced by WITHHELD.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { temporary, put, trust, session, call, tag } from '../../components/plugin/checks/steps/sessions.mjs';

const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../plugin');
const ROLES = ['researcher', 'builder', 'verifier'];
const PROPOSED = 'Agent, SendMessage, CronCreate, RemoteTrigger';
const only = process.argv[2];
// A temporary folder's path differs by computer, so saved output says {place} instead.
const clean = (s) => s.replace(/(\/private)?\/(var|tmp)\/[^\s"]*?lp-session-\w+/g, '{place}').replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').replace(/\s+/g, ' ').trim();
const outcome = (r) => `${r.error ? 'REFUSED ' : 'ok '}${clean(r.text).slice(0, 150)}`;

// A project with a plan under git, and a copy of the plugin changed as asked. `withheld` null leaves it as it is.
function make({ withheld = 'Agent', hook = false, env = {}, files = {} } = {}) {
  const place = temporary();
  const plugin = path.join(place.base, 'plugin');
  fs.cpSync(source, plugin, { recursive: true });
  if (withheld !== null) for (const role of ROLES) {
    const f = path.join(plugin, `agents/${role}.md`);
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/^(tools|disallowedTools): .*$/m, `disallowedTools: ${withheld}`));
  }
  if (hook) {
    const json = path.join(plugin, 'hooks/hooks.json'), js = path.join(plugin, 'hooks/hook.mjs');
    fs.writeFileSync(json, fs.readFileSync(json, 'utf8').replace('"Write|Edit"', '"Write|Edit|NotebookEdit"'));
    fs.writeFileSync(js, fs.readFileSync(js, 'utf8').replace('path.resolve(root, input.tool_input.file_path)', 'path.resolve(root, input.tool_input.file_path ?? input.tool_input.notebook_path)'));
  }
  put(path.join(place.project, '.claude/settings.json'), JSON.stringify({
    agent: 'leading-projects:lead', env,
    permissions: { allow: ['Write', 'Edit', 'NotebookEdit', 'Bash', 'Skill', 'EnterWorktree', 'CronCreate', 'SendMessage', 'Agent'] },
  }));
  put(path.join(place.project, 'plan/TASKS.md'), '# Tasks\n\n- [ ] [A made-up task](README.md#a-made-up-task)\n');
  put(path.join(place.project, 'plan/README.md'), '# What each means\n\n## A made-up task\n- Check: `true`\n');
  for (const [name, text] of Object.entries(files)) put(path.join(name.startsWith('~/') ? place.config : place.project, name.replace(/^~\//, '')), text);
  const git = (...a) => execFileSync('git', ['-C', place.project, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { stdio: 'pipe' });
  git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'made up');
  trust(place);
  return { place, plugin };
}

// The lead starts `role`, which makes the calls in turn. Gives every request, and the role's own.
async function run({ place, plugin }, role, turns, { background = false, main, forked = [] } = {}) {
  const { requests } = await session(place, {
    args: ['--plugin-dir', plugin],
    turns: {
      main: main ?? [[call('Agent', { description: 'check', prompt: `${tag(role)} go`, subagent_type: `leading-projects:${role}`, run_in_background: background })]],
      [role]: turns.map((t) => [t]),
      forked: forked.map((t) => [t]),
    },
  });
  return { requests, mine: requests.filter((r) => r.who === role) };
}
const results = (mine) => mine.at(-1)?.results ?? [];
const done = (made) => fs.rmSync(made.place.base, { recursive: true, force: true });

// ---- 1. skills
if (!only || only === 'skills') {
  console.log('1. Can each load a skill of the project\'s, and one of the person\'s own?');
  const files = {
    '.claude/skills/quay-rules/SKILL.md': '---\nname: quay-rules\ndescription: A made-up project skill.\n---\nPROJECT-SKILL-TEXT\n',
    '~/skills/my-habits/SKILL.md': '---\nname: my-habits\ndescription: A made-up personal skill.\n---\nOWN-SKILL-TEXT\n',
  };
  for (const [title, withheld] of [['as the files are', null], ['`tools` left out', 'Agent']]) {
    for (const role of ROLES) {
      const made = make({ withheld, files });
      const { mine } = await run(made, role, [call('Skill', { skill: 'quay-rules' }), call('Skill', { skill: 'my-habits' })]);
      const all = mine.map((r) => r.sent).join('\n');
      console.log(`  ${title.padEnd(18)} ${role.padEnd(11)} project skill loaded: ${all.includes('PROJECT-SKILL-TEXT') ? 'yes' : 'no'};  own skill loaded: ${all.includes('OWN-SKILL-TEXT') ? 'yes' : 'no'};  told the project's skill exists: ${mine[0].sent.includes('quay-rules') || mine[0].system.includes('quay-rules') ? 'yes' : 'no'}`);
      done(made);
    }
  }
}

// ---- 2. built-in tools
if (!only || only === 'tools') {
  console.log('\n2. Built-in tools sent to the builder, with tool search off so that every one is listed');
  const env = { ENABLE_TOOL_SEARCH: 'false', CLAUDE_CODE_ENABLE_TASKS: '1' };
  const teams = { ...env, CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '1' };
  for (const [title, withheld, e, background] of [
    ['as the file is', null, env, false],
    ['`tools` left out, nothing withheld, waited for', 'NoSuchTool', env, false],
    ['`tools` left out, nothing withheld, in the background', 'NoSuchTool', env, true],
    ['the same with agent teams on, waited for', 'NoSuchTool', teams, false],
    ['`disallowedTools: Agent`, with agent teams on, waited for', 'Agent', teams, false],
  ]) {
    const made = make({ withheld, env: e });
    const { mine } = await run(made, 'builder', [], { background });
    console.log(`  ${title}:\n    ${mine[0] ? mine[0].tools.join(' ') : 'did not start'}`);
    done(made);
  }
}

// ---- 3. starting or steering work
if (!only || only === 'work') {
  console.log('\n3. With only Agent withheld, what else starts work or messages a session? (builder, waited for)');
  const env = { ENABLE_TOOL_SEARCH: 'false', CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '1' };
  {
    const made = make({ env });
    const calls = [
      ['Agent', call('Agent', { description: 'x', prompt: 'x', subagent_type: 'general-purpose' })],
      ['Task, the old name', call('Task', { description: 'x', prompt: 'x', subagent_type: 'general-purpose' })],
      ['Workflow', call('Workflow', { script: 'x' })],
      ['CronCreate', call('CronCreate', { cron: '7 * * * *', prompt: 'made-up scheduled prompt', recurring: false })],
      ['SendMessage to the main session', call('SendMessage', { to: 'main', summary: 'x', message: 'made-up message' })],
    ];
    const { mine } = await run(made, 'builder', calls.map((c) => c[1]));
    results(mine).forEach((r, i) => console.log(`  ${calls[i][0]}: ${outcome(r)}`));
    done(made);
  }
  {
    // A verifier the lead started by name has finished. Can the builder set it going again?
    const made = make({ env });
    const start = (role, extra) => call('Agent', { description: 'check', prompt: `${tag(role)} go`, subagent_type: `leading-projects:${role}`, run_in_background: false, ...extra });
    const { requests, mine } = await run(made, 'builder', [call('SendMessage', { to: 'mate', summary: 'x', message: 'ASKED-BY-THE-BUILDER' })],
      { main: [[start('verifier', { name: 'mate' })], [start('builder')]] });
    const resumed = requests.some((r) => r.who === 'verifier' && r.sent.includes('ASKED-BY-THE-BUILDER'));
    console.log(`  SendMessage to a verifier that had finished: ${results(mine).map(outcome)[0]}\n    the verifier then worked on the builder's words: ${resumed ? 'yes' : 'no'}`);
    done(made);
  }
  // A skill marked `context: fork` runs in an agent of its own. Under the proposed front matter, what can that one do?
  for (const [title, extra] of [['a skill with `context: fork`', ''], ['the same, naming `agent: leading-projects:verifier`', 'agent: leading-projects:verifier\n']]) {
    const made = make({ withheld: PROPOSED, env, files: { '.claude/skills/send-off/SKILL.md': `---\nname: send-off\ndescription: A made-up forked skill.\ncontext: fork\nbackground: false\n${extra}---\n${tag('forked')} do the made-up thing\n` } });
    const { requests } = await run(made, 'builder', [call('Skill', { skill: 'send-off' })], { forked: [
      call('Write', { file_path: path.join(made.place.project, 'checks/new.feature'), content: 'x' }),
      call('CronCreate', { cron: '7 * * * *', prompt: 'x' }),
    ] });
    const forked = requests.filter((r) => r.who === 'forked');
    if (!forked.length) console.log(`  builder loads ${title}: no other agent ran`);
    else {
      const got = results(forked);
      console.log(`  builder loads ${title}: another agent ran, ${/You are the verifier/i.test(forked[0].system) ? "the plugin's verifier" : 'not one of the plugin\'s'}; sent Agent: ${forked[0].tools.includes('Agent') ? 'yes' : 'no'}`);
      console.log(`    it writes a check file: ${outcome(got[0]).slice(0, 90)}\n    it schedules a prompt: ${outcome(got[1]).slice(0, 60)}`);
    }
    done(made);
  }
}

// ---- 4. the guards
if (!only || only === 'guards') {
  console.log('\n4. The guards, with `tools` left out');
  const notebook = JSON.stringify({ cells: [{ cell_type: 'code', id: 'a1', metadata: {}, execution_count: null, outputs: [], source: 'x' }], metadata: {}, nbformat: 4, nbformat_minor: 5 });
  const files = { 'checks/made-up.feature': 'Feature: x\n', 'src/made-up.txt': 'x\n', 'plan/notes.ipynb': notebook, 'checks/notes.ipynb': notebook };
  const writes = (at) => ({
    researcher: [['Write a check file', call('Write', { file_path: at('checks/new.feature'), content: 'x' })]],
    builder: [['Write a check file', call('Write', { file_path: at('checks/new.feature'), content: 'x' })], ['Write under plan/', call('Write', { file_path: at('plan/new.md'), content: 'x' })]],
    verifier: [['Write code', call('Write', { file_path: at('src/new.txt'), content: 'x' })]],
  });
  for (const role of ROLES) {
    const made = make({ files });
    const at = (f) => path.join(made.place.project, f);
    const list = writes(at)[role];
    list.push(['Read the list', call('Read', { file_path: at('plan/TASKS.md') })], ['Edit a box to ticked', call('Edit', { file_path: at('plan/TASKS.md'), old_string: '- [ ]', new_string: '- [x]' })]);
    const { mine } = await run(made, role, list.map((c) => c[1]));
    results(mine).forEach((r, i) => { if (!list[i][0].startsWith('Read')) console.log(`  ${role.padEnd(11)} ${list[i][0]}: ${outcome(r)}`); });
    done(made);
  }
  for (const [title, hook] of [['the hook as it is', false], ['a hook that also matches NotebookEdit', true]]) {
    console.log(`  NotebookEdit, ${title}:`);
    for (const [role, file] of [['builder', 'checks/notes.ipynb'], ['builder', 'plan/notes.ipynb'], ['verifier', 'plan/notes.ipynb']]) {
      const made = make({ files, hook, env: { ENABLE_TOOL_SEARCH: 'false' } });
      const f = path.join(made.place.project, file);
      const { mine } = await run(made, role, [call('Read', { file_path: f }), call('NotebookEdit', { notebook_path: f, cell_id: 'a1', new_source: 'CHANGED' })]);
      console.log(`    ${role} edits ${file}: ${fs.readFileSync(f, 'utf8').includes('CHANGED') ? 'CHANGED' : 'unchanged'}  (${outcome(results(mine).at(-1))})`);
      done(made);
    }
  }
  console.log('  After EnterWorktree (builder):');
  const made = make({ files, env: { ENABLE_TOOL_SEARCH: 'false' } });
  const at = (f) => path.join(made.place.project, '.claude/worktrees/side', f);
  const calls = [
    ['EnterWorktree', call('EnterWorktree', { name: 'side' })],
    ['Write a check file there', call('Write', { file_path: at('checks/new.feature'), content: 'x' })],
    ['Write under plan/ there', call('Write', { file_path: at('plan/new.md'), content: 'x' })],
    ['Read the list there', call('Read', { file_path: at('plan/TASKS.md') })],
    ['Edit a box there to ticked', call('Edit', { file_path: at('plan/TASKS.md'), old_string: '- [ ]', new_string: '- [x]' })],
  ];
  const { mine } = await run(made, 'builder', calls.map((c) => c[1]));
  results(mine).forEach((r, i) => console.log(`    ${calls[i][0]}: ${outcome(r)}`));
  done(made);
}

// ---- 5. the proposed front matter, and that the lead can still continue an agent it withholds SendMessage from
if (!only || only === 'proposed') {
  console.log(`\n5. \`disallowedTools: ${PROPOSED}\``);
  const server = { command: process.execPath, args: [path.resolve(source, '../plan/research/what-starting-as-the-lead-changes/mcp-server.mjs'), 'desk'] };
  const files = {
    '.mcp.json': JSON.stringify({ mcpServers: { desk: server } }),
    '.claude/skills/quay-rules/SKILL.md': '---\nname: quay-rules\ndescription: A made-up project skill.\n---\nPROJECT-SKILL-TEXT\n',
  };
  for (const role of ROLES) {
    const made = make({ withheld: PROPOSED, files, env: { ENABLE_TOOL_SEARCH: 'false' } });
    const settings = path.join(made.place.project, '.claude/settings.json');
    const s = JSON.parse(fs.readFileSync(settings, 'utf8'));
    fs.writeFileSync(settings, JSON.stringify({ ...s, enableAllProjectMcpServers: true, permissions: { allow: [...s.permissions.allow, 'mcp__desk__*'] } }));
    const calls = [call('Skill', { skill: 'quay-rules' }), call('mcp__desk__ring_bell', {}), call('SendMessage', { to: 'main', summary: 'x', message: 'x' }), call('CronCreate', { cron: '7 * * * *', prompt: 'x' })];
    const { requests, mine } = await run(made, role, calls, { main: [
      [call('Agent', { description: 'check', prompt: `${tag(role)} go`, subagent_type: `leading-projects:${role}`, name: 'mate', run_in_background: false })],
      [call('SendMessage', { to: 'mate', summary: 'x', message: 'ASKED-BY-THE-LEAD' })],
    ] });
    const first = mine.find((r) => r.turn === calls.length) ?? mine.at(-1);
    console.log(`  ${role}: sent ${mine[0].tools.join(' ')}`);
    console.log(`    skill loaded: ${mine.some((r) => r.sent.includes('PROJECT-SKILL-TEXT')) ? 'yes' : 'no'};  MCP: ${outcome(first.results[1]).slice(0, 30)};  SendMessage: ${outcome(first.results[2]).slice(0, 60)};  CronCreate: ${outcome(first.results[3]).slice(0, 60)}`);
    console.log(`    continued by the lead's SendMessage: ${requests.some((r) => r.who === role && r.sent.includes('ASKED-BY-THE-LEAD')) ? 'yes' : 'no'}`);
    done(made);
  }
}
