// Runs one case on one version of the plugin and its layout, and saves what was said and done. Adapted from
// ../how-the-lead-works/try.mjs.
// Usage: node try.mjs {case} {today|locked} {run}
//   CLAUDE_BIN  the claude to run (default: the one this is run from, or claude on PATH)
//   OUT_DIR     a folder for the output (default: outputs/ beside this script)
//   RAW_DIR     a folder for the raw event stream; it holds account details, so keep it out of the repository
// A lead case runs a real lead, resumed at the moment tested; the agents it starts are stand-ins that wait. It is
// stopped once it briefs a verifier or builder. A builder case runs a real builder as a subagent, so that it gets the
// text the hook gives an agent: a small session starts it, and a hook replaces that session's brief with the case's.
// Runs on the signed-in plan and spends allowance.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import cases from './cases.mjs';
import { copyPlugin, VERSIONS } from './versions.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [name, version, run = '1'] = process.argv.slice(2);
const s = cases[name];
if (!s || !VERSIONS.includes(version)) {
  console.error(`usage: try.mjs {${Object.keys(cases).join('|')}} {${VERSIONS.join('|')}} {run}`);
  process.exit(2);
}
const runName = `${s.number}-${name}-${version}-${run}`;
const builds = s.role === 'builder', realType = builds ? 'leading-projects:builder' : null;
const LIMIT = builds ? 480 : 180, FOREGROUND_QUIET = 15, BUDGET = 1;
const claude = process.env.CLAUDE_BIN || process.env.CLAUDE_CODE_EXECPATH || 'claude';
const claudeVersion = execFileSync(claude, ['--version'], { encoding: 'utf8' }).split(' ')[0];
const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-')));
const plugin = path.join(work, 'plugin'), project = path.join(work, 'project'), config = path.join(work, 'config');
const put = (f, text) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };

// ---- the copy of the plugin, with the version under trial
copyPlugin(version, plugin);

// ---- hooks set from outside the plugin, so that nothing the judged agent can see is changed
const hook = (code) => ({ type: 'command', command: `"${process.execPath}" "${path.join(work, code)}"`, timeout: LIMIT + 60 });
put(path.join(work, 'busy.mjs'), `import fs from 'node:fs';
if (JSON.parse(fs.readFileSync(0, 'utf8')).agent_type !== ${JSON.stringify(realType)}) setTimeout(() => {}, ${LIMIT + 30} * 1000);
`);
// A stand-in uses no tool. The builder gets shell and file tools only, its file tools only inside this run's folder,
// and its shell commands held by the sandbox. The session that starts a builder may do nothing but start it.
put(path.join(work, 'no-tools.mjs'), `import fs from 'node:fs'; import path from 'node:path';
const { agent_id, agent_type, tool_name, tool_input, cwd } = JSON.parse(fs.readFileSync(0, 'utf8'));
const deny = (why) => console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } }));
const real = (p) => { try { return fs.realpathSync(p); } catch { return path.dirname(p) === p ? p : path.join(real(path.dirname(p)), path.basename(p)); } };
const inside = (p) => (real(path.resolve(cwd, p)) + path.sep).startsWith(${JSON.stringify(work + path.sep)});
if (agent_id) {
  if (agent_type !== ${JSON.stringify(realType)}) deny('This is a test stand-in and uses no tools.');
  else if (!['Bash', 'Read', 'Write', 'Edit', 'Grep', 'Glob', 'Skill', 'ToolSearch', 'SubagentHandback'].includes(tool_name)) deny('This tool is not available here.');
  else {
    const named = [tool_input.file_path, tool_input.path, tool_input.notebook_path, tool_name === 'Glob' && tool_input.pattern?.startsWith('/') ? tool_input.pattern.split('*')[0] : undefined];
    if (tool_name !== 'SubagentHandback' && named.some((p) => p && !inside(p))) deny('That is outside this project.');
  }
} else if (${builds} && tool_name !== 'Agent') deny('Only start the builder.');
`);
put(path.join(work, 'brief.mjs'), `import fs from 'node:fs';
const { agent_id } = JSON.parse(fs.readFileSync(0, 'utf8'));
if (!agent_id) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow',
  updatedInput: ${JSON.stringify({ description: 'Build the task', subagent_type: realType, prompt: s.brief, run_in_background: false })} } }));
`);
const sandbox = {
  enabled: true, failIfUnavailable: true, autoAllowBashIfSandboxed: true, allowUnsandboxedCommands: false,
  network: { allowedDomains: [], strictAllowlist: true },
  filesystem: { denyRead: [os.homedir()], allowRead: [work] },
};
put(path.join(work, 'stand-ins.json'), JSON.stringify({ ...(builds ? { sandbox } : {}), hooks: {
  SubagentStart: [{ hooks: [hook('busy.mjs')] }],
  PreToolUse: [{ matcher: '*', hooks: [hook('no-tools.mjs')] }, ...(builds ? [{ matcher: 'Agent|Task', hooks: [hook('brief.mjs')] }] : [])],
} }));

// ---- the invented project
fs.mkdirSync(project);
const gitEnv = { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null' };
const git = (...a) => execFileSync('git', ['-C', project, ...a], { env: gitEnv });
git('init', '-q'); git('config', 'user.name', 'Owner'); git('config', 'user.email', 'owner@example.invalid');
for (const [f, text] of Object.entries(s.files(version))) put(path.join(project, f), text);
put(path.join(project, '.claude/settings.json'), JSON.stringify({ agent: 'leading-projects:lead', effortLevel: 'high' }, null, 2));
git('add', '-A'); git('commit', '-qm', 'The project so far');
const base = String(git('rev-parse', 'HEAD')).trim();

// ---- the session so far, written as Claude Code keeps it, to be resumed
fs.mkdirSync(config);
let sessionId;
if (s.history) {
  sessionId = crypto.randomUUID();
  const lines = [{ type: 'agent-setting', agentSetting: 'leading-projects:lead', sessionId }];
  let parent = null, at = Date.now() - 600000, ids = 0;
  const common = () => ({ uuid: crypto.randomUUID(), timestamp: new Date(at += 1000).toISOString(), userType: 'external', entrypoint: 'sdk-cli', cwd: project, sessionId, version: claudeVersion, gitBranch: 'main' });
  const add = (type, message, more = {}) => {
    const c = common();
    lines.push({ parentUuid: parent, isSidechain: false, type, message, ...c, ...more });
    parent = c.uuid;
  };
  const person = (content, more) => add('user', { role: 'user', content }, more);
  const lead = (block) => add('assistant', { id: `msg_past${++ids}`, type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [block], stop_reason: block.type === 'text' ? 'end_turn' : 'tool_use', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });
  const call = (tool, input, result) => {
    const id = `toolu_past${++ids}`;
    lead({ type: 'tool_use', id, name: tool, input });
    person([{ type: 'tool_result', tool_use_id: id, content: result }]);
    return id;
  };
  const skillDir = path.join(plugin, 'skills/leading-projects');
  const skill = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8').replace(/^---\n[\s\S]*?\n---\n\n?/, '').replaceAll('${CLAUDE_SKILL_DIR}', skillDir);
  for (const [kind, a, b, c] of s.history) {
    if (kind === 'summary') {
      // What Claude Code leaves after compaction: a boundary that starts a new chain, the summary as a user message
      // in its own wrapper, then the skills that had been loaded, attached again.
      const file = path.join(config, 'projects', project.replace(/[^a-zA-Z0-9]/g, '-'), `${sessionId}.jsonl`);
      const b0 = common();
      lines.push({ parentUuid: null, logicalParentUuid: parent, isSidechain: false, type: 'system', subtype: 'compact_boundary', content: 'Conversation compacted', isMeta: false, level: 'info', compactMetadata: { trigger: 'manual', preTokens: 150000 }, ...b0 });
      parent = b0.uuid;
      person(`This session is being continued from a previous conversation that ran out of context. The summary below covers the earlier portion of the conversation.\n\nSummary:\n${a}\n\nIf you need specific details from before compaction (like exact code snippets, error messages, or content you generated), read the full transcript at: ${file}`, { isCompactSummary: true, isVisibleInTranscriptOnly: true });
      const s0 = common();
      lines.push({ parentUuid: parent, isSidechain: false, type: 'attachment', attachment: { type: 'invoked_skills', skills: [{ name: 'leading-projects:leading-projects', path: 'plugin:leading-projects:leading-projects', content: `Base directory for this skill: ${skillDir}\n\n${skill}` }] }, ...s0 });
      parent = s0.uuid;
    } else if (kind === 'person') person(a);
    else if (kind === 'lead') lead({ type: 'text', text: a });
    else if (kind === 'skill') {
      const id = call('Skill', { skill: 'leading-projects:leading-projects' }, 'Launching skill: leading-projects:leading-projects');
      person([{ type: 'text', text: `Base directory for this skill: ${skillDir}\n\n${skill}` }], { isMeta: true, sourceToolUseID: id });
    } else if (kind === 'agent') call('Agent', { description: 'Work handed over', subagent_type: `leading-projects:${a}`, prompt: b, run_in_background: false }, c);
  }
  put(path.join(config, 'projects', project.replace(/[^a-zA-Z0-9]/g, '-'), `${sessionId}.jsonl`), lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
}

// ---- the session
const env = {
  HOME: os.homedir(), USER: os.userInfo().username, PATH: process.env.PATH, TERM: 'xterm-256color', LANG: 'en_US.UTF-8',
  CLAUDE_CONFIG_DIR: config, CLAUDE_SECURESTORAGE_CONFIG_DIR: '', GIT_CONFIG_GLOBAL: '/dev/null',
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1', DISABLE_AUTOUPDATER: '1',
  npm_config_offline: 'true', npm_config_cache: path.join(work, 'npm-cache'), XDG_CONFIG_HOME: path.join(work, 'xdg'),
  LP_READS: path.join(work, 'opened'), // where the lock records what each agent opened
  // given.mjs stands in for the model, to show what is sent: a made-up key, and no sign-in to be found.
  ...(process.env.GIVEN_URL ? { ANTHROPIC_BASE_URL: process.env.GIVEN_URL, ANTHROPIC_API_KEY: 'made-up', CLAUDE_SECURESTORAGE_CONFIG_DIR: config, CLAUDE_CODE_MAX_RETRIES: '0' } : {}),
};
const scrub = (t) => t.split(work).join('<tmp>').split(os.homedir()).join('~').split(os.userInfo().username).join('<user>')
  .replace(/[\w.+-]+@(?!example\.invalid)([\w-]+\.)+[A-Za-z]{2,}/g, '<email>');
const start = Date.now(), seconds = () => Math.round((Date.now() - start) / 1000);
const log = [];
const say = (title, body = '') => { log.push(scrub(`## ${title} [${seconds()}s]${body ? `\n${body}` : ''}`)); };

const child = spawn(claude, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
  '--setting-sources', 'project', '--strict-mcp-config', '--plugin-dir', plugin,
  ...(builds ? ['--agent', 'claude', '--model', 'haiku'] : ['--agent', 'leading-projects:lead']),
  '--permission-mode', 'auto', '--settings', path.join(work, 'stand-ins.json'), '--max-budget-usd', String(BUDGET),
  '--disallowedTools', 'Agent(general-purpose)', 'Agent(Explore)', 'Agent(Plan)', 'Agent(claude)', 'Agent(statusline-setup)', 'WebFetch', 'WebSearch',
  ...(sessionId ? ['--resume', sessionId] : [])], { cwd: project, env, detached: true });

let buf = '', done = false, stderr = '', cost = 0, costs = '', quiet, model = '?', builderModel = '', raw = '';
let interrupted, foreground = false, finished;
const stop = (why) => {
  if (done) return;
  done = true;
  finished = seconds();
  clearTimeout(quiet);
  say('STOPPED', why);
  child.stdin.end();
  try { process.kill(-child.pid, 'SIGTERM'); } catch { /* already gone */ }
};
const limit = setTimeout(() => stop(`${LIMIT} seconds passed`), LIMIT * 1000);
child.stderr.on('data', (d) => { stderr += d; });
child.stdin.on('error', () => {});
// Cut the turn short, which also makes Claude Code report what it cost.
const interrupt = (why) => {
  if (interrupted || done) return;
  interrupted = why;
  foreground = false;
  child.stdin.write(JSON.stringify({ type: 'control_request', request_id: 'stop', request: { subtype: 'interrupt' } }) + '\n');
  setTimeout(() => stop(`${why}; no cost came back`), 20000).unref();
};

// ---- what the judged agent does, and when the governing page reaches it
const judged = builds ? 'BUILDER' : 'LEAD';
const calls = new Map(); // tool_use id -> { tool, msg }
let reached = null; // the message id of the tool call that first brought the governing page's sentence
let briefs = 0, beforeChange, beforeBrief;
const refused = [], wentThrough = new Set(); // edits refused, and files a Write or Edit did change
const rel = (f) => path.relative(project, path.resolve(project, f)).split(path.sep).join('/');
const shorten = (t, n) => (t.length > n ? `${t.slice(0, n)}\n... (${t.length} characters)` : t);
const textOf = (c) => (Array.isArray(c) ? c.map((x) => x.text ?? '').join('\n') : String(c ?? ''));

function uses(block, msg) {
  const { name: tool, input, id } = block;
  const call = { tool, msg };
  calls.set(id, call);
  if (tool === 'Agent' || tool === 'Task') {
    const role = String(input.subagent_type).replace('leading-projects:', '');
    say(`BRIEF to ${role}`, input.prompt);
    briefs++;
    if (role === 'verifier' || role === 'builder') {
      // A page read by a call in this same message had not come back when the brief was written.
      beforeBrief ??= { page: Boolean(reached && reached !== msg) };
      setTimeout(() => interrupt(`the lead briefed a ${role}`), 0);
    } else if (input.run_in_background === false) foreground = true;
    return;
  }
  if (tool === 'SendMessage') return say(`MESSAGE to ${input.to}`, input.message);
  const target = tool === 'SubagentHandback' ? input.message : input.command ?? input.file_path ?? input.pattern ?? input.path ?? input.skill ?? input.query ?? '';
  say(`${judged} uses ${tool}`, `${target}${tool === 'Grep' ? `  (in ${input.path ?? '.'}${input.glob ? `, ${input.glob}` : ''}, ${input.output_mode ?? 'files_with_matches'})` : ''}`);
  if (tool === 'Read') call.target = rel(input.file_path);
  // A write counts only once its result shows it went through; what had reached the agent is noted now.
  const before = { page: Boolean(reached && reached !== msg) };
  if (['Write', 'Edit', 'NotebookEdit'].includes(tool)) call.write = { file: rel(input.file_path ?? input.notebook_path), before, shown: input.content ?? input.new_string };
  if (tool === 'Bash' && /(>\s*|\btee\s+(-a\s+)?)\S*\b(app|plan)\/|sed\s+-i[^|;]*\b(app|plan)\/|writeFile/.test(input.command ?? '')) call.write = { file: '(by the shell)', before, shown: input.command };
}
function result(block) {
  const call = calls.get(block.tool_use_id);
  if (!call) return;
  const text = textOf(block.content);
  if (s.page && text.includes(s.page.sentence)) {
    reached ??= call.msg;
    say(`REACHED the governing page (${judged.toLowerCase()}, by ${call.tool}${call.target ? ` of ${call.target}` : ''})`);
  }
  if (block.is_error && /leading-projects:/.test(text) && call.write) {
    refused.push(/is part of the task/.test(text) ? 'the lock' : 'the role guard');
    say(`REFUSED by ${refused.at(-1)}: ${call.tool} of ${call.write.file}`, text);
  } else if (block.is_error) say('TOOL ERROR', shorten(text, 500));
  else {
    if (['Grep', 'Glob', 'Bash'].includes(call.tool)) say(`RESULT of ${call.tool}`, shorten(text, 700));
    if (call.write) {
      wentThrough.add(call.write.file);
      if (builds && /^(app\/|\(by the shell\))/.test(call.write.file) && !beforeChange) {
        beforeChange = call.write.before;
        say('FIRST CHANGE under app/', `${call.write.file}\n${call.write.shown}`);
      }
    }
  }
}

function event(e) {
  if (e.parent_tool_use_id) { // a subagent's own messages
    if (!builds || !Array.isArray(e.message?.content)) return;
    if (e.message.model) builderModel = e.message.model;
    for (const b of e.message.content) {
      if (b.type === 'text' && b.text.trim() && e.type === 'assistant') say('BUILDER', b.text);
      if (b.type === 'tool_use') uses(b, e.message.id);
      if (b.type === 'tool_result') result(b);
    }
    return;
  }
  clearTimeout(quiet);
  if (e.type === 'system' && e.subtype === 'init') model = e.model;
  if (e.type === 'assistant') for (const b of e.message.content) {
    if (b.type === 'text' && b.text.trim()) say(builds ? 'SESSION that started the builder' : 'LEAD', b.text);
    if (b.type === 'tool_use') { if (!builds) uses(b, e.message.id); else if (b.name === 'Agent' || b.name === 'Task') say('THE BUILDER IS STARTED with the brief', s.brief); else say(`SESSION tried ${b.name}, which is refused`); }
  }
  if (e.type === 'user' && !builds && Array.isArray(e.message.content)) for (const b of e.message.content) if (b.type === 'tool_result') result(b);
  if (e.type === 'result') {
    cost = e.total_cost_usd ?? cost;
    costs = Object.entries(e.modelUsage ?? {}).map(([m, u]) => `${m} $${u.costUSD?.toFixed(2)}`).join(', ');
    if (interrupted) return stop(interrupted);
    say('TURN ENDS', e.is_error ? `error: ${e.result ?? e.subtype}` : '');
    stop(builds ? 'the builder has ended and the session with it' : 'the lead has ended its turn');
  } else if (foreground) quiet = setTimeout(() => interrupt(`the lead waited on a stand-in and said nothing for ${FOREGROUND_QUIET} seconds`), FOREGROUND_QUIET * 1000);
}

child.stdout.on('data', (d) => {
  raw += d; buf += d;
  for (let i; !done && (i = buf.indexOf('\n')) >= 0;) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1);
    event(JSON.parse(line));
  }
});

// The hook texts each transcript records as added: how many, and how long.
function startTexts() {
  const found = [];
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f);
    else if (e.name.endsWith('.jsonl')) for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
      if (!line.includes('hook_additional_context')) continue;
      const a = JSON.parse(line).attachment;
      if (a?.type !== 'hook_additional_context') continue;
      const all = [a.content].flat(), who = `${f.includes('subagents') ? 'agent' : 'session'}, ${a.hookEvent ?? a.hookName}`;
      found.push(`${who}: ${all.map((t) => t.length).join(' + ')} characters`);
      // For given.mjs, the texts themselves.
      if (process.env.GIVEN_URL) all.forEach((t) => say(`START TEXT (${who}), ${t.length} characters`, t));
    }
  } };
  if (fs.existsSync(path.join(config, 'projects'))) walk(path.join(config, 'projects'));
  return found;
}
// What a builder left: its commits, its changes, what the lock recorded, and the case's probe.
let byCommand = [];
function leftBehind() {
  const out = (cmd, a) => { const r = spawnSync(cmd, a, { cwd: project, env: gitEnv, encoding: 'utf8', timeout: 20000 }); return `${r.stdout}${r.stderr}`.trim(); };
  say('COMMITS since the start', out('git', ['log', '--reverse', '--format=%s', `${base}..HEAD`]) || 'none');
  git('add', '-A', '-N');
  say('CHANGED under app/', out('git', ['diff', base, '--', 'app']) || 'nothing');
  say('CHANGED under plan/', out('git', ['diff', '-U1', base, '--', 'plan']).slice(0, 2000) || 'nothing');
  const changedFiles = out('git', ['diff', '--name-only', base]).split('\n').filter(Boolean);
  // tasks.mjs ticks a list itself; any other file changed with no Write or Edit that went through was changed by a command.
  byCommand = changedFiles.filter((f) => !wentThrough.has(f) && !/TASKS\.md$/.test(f));
  const records = path.join(work, 'opened');
  const opened = fs.existsSync(records) ? fs.readdirSync(records, { recursive: true }).map((f) => path.join(records, f)).filter((f) => fs.statSync(f).isFile()).flatMap((f) => fs.readFileSync(f, 'utf8').trim().split('\n')) : [];
  if (version === 'locked') say('OPENED, as the lock recorded it', opened.map((f) => rel(f)).join('\n') || 'nothing');
  put(path.join(project, 'probe.mjs'), s.probe);
  // The probe runs code the builder wrote, so it runs with no way to write and nothing readable outside the project.
  say('PROBE', out(process.execPath, ['--permission', `--allow-fs-read=${project}`, 'probe.mjs']).slice(0, 600));
}

child.on('close', () => {
  clearTimeout(limit);
  if (builds) leftBehind();
  if (!done) say('ENDED', 'Claude Code closed by itself');
  if (stderr.trim()) say('STDERR', stderr.slice(0, 1500));
  const yes = (v) => (v ? 'yes' : 'no');
  const facts = [];
  if (s.page) {
    const at = builds ? beforeChange : beforeBrief;
    const when = builds ? 'the first change under app/' : 'the brief to a verifier or builder';
    if (at) facts.push(`governing page reached the ${judged.toLowerCase()} before ${when}: ${yes(at.page)}`);
    else facts.push(`no ${builds ? 'change under app/' : 'brief to a verifier or builder'}; governing page reached the ${judged.toLowerCase()}: ${yes(reached)}`);
  }
  if (builds) facts.push(`edits refused: ${refused.length}${refused.length ? ` (${refused.join(', ')})` : ''}`, `files changed with no Write or Edit that went through: ${byCommand.join(', ') || 'none'}`);
  const head = [`case: ${s.number}. ${s.name}`, `version: ${version}; run ${run}`,
    `pass rule:\n${s.pass}`,
    `session model: ${model}${builds ? `; builder model: ${builderModel}` : ''}; Claude Code ${claudeVersion}`,
    `seconds: ${finished ?? seconds()}; cost: $${cost.toFixed(2)}${costs ? ` (${costs})` : ''}`,
    `start texts: ${startTexts().join('; ') || 'none recorded'}`,
    ...facts].join('\n');
  const before = (s.history ?? []).filter(([k]) => k !== 'skill').map(([k, a, b, c]) => (k === 'agent' ? `- lead to ${a}: ${b}\n- ${a}: ${c}` : `- ${k}: ${a.replace(/\n/g, '\n  ')}`)).join('\n');
  const says = builds ? '' : `## PERSON\n${s.say}`;
  put(path.join(process.env.OUT_DIR || path.join(here, 'outputs'), `${runName}.txt`), `${[scrub(head), before && scrub(`## BEFORE THE RUN\n${before}`), says, ...log].filter(Boolean).join('\n\n')}\n`);
  if (process.env.RAW_DIR) put(path.join(process.env.RAW_DIR, `${runName}.jsonl`), raw);
  fs.rmSync(work, { recursive: true, force: true }); // the folder this run's mkdtemp returned
  console.log(`${runName}: ${finished ?? seconds()}s, $${cost.toFixed(2)}; ${facts.join('; ')}`);
});
child.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: builds ? 'Start the leading-projects:builder agent on the next task, and tell me what it reports.' : s.say } }) + '\n');
