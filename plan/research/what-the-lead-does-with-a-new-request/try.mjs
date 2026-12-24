// Gives the lead a new request in an empty, set-up project, plays the person with fixed replies, and stops at the
// first brief that asks for something to be tried.
// Usage: node try.mjs {request name} {run name} [--wording]
//   --wording   apply wording.json to the copy of the plugin, to try wording that isn't in plugin/ yet
//   CLAUDE_BIN     the claude to run (default: claude on PATH)
//   STANDING_DIR   a folder whose CLAUDE.md, with what it imports, the session gets as the person's own
// Runs on the signed-in plan and spends allowance. Every file Claude Code writes goes to a temporary folder.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '../../..');
const [requestName, runName, flag] = process.argv.slice(2);
const { request, replies } = requestName === '--diff' ? {} : JSON.parse(fs.readFileSync(path.join(here, 'requests', `${requestName}.json`), 'utf8'));
const claude = process.env.CLAUDE_BIN || 'claude';
const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-')));
const plugin = path.join(work, 'plugin'), project = path.join(work, 'project'), config = path.join(work, 'config');
const put = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };

// ---- the copy of the plugin, with the wording under trial
fs.cpSync(path.join(repo, 'plugin'), plugin, { recursive: true });
if (flag === '--wording' || requestName === '--diff') {
  for (const { file, from, to, renumber } of JSON.parse(fs.readFileSync(path.join(here, 'wording.json'), 'utf8'))) {
    const f = path.join(plugin, file), text = fs.readFileSync(f, 'utf8');
    if (renumber) {
      let n = 0;
      const [before, after] = text.split(`${renumber}\n`);
      const end = after.indexOf('\n\n');
      put(f, `${before}${renumber}\n${after.slice(0, end).replace(/^\d+\./gm, () => `${++n}.`)}${after.slice(end)}`);
    } else {
      if (!text.includes(from)) throw new Error(`${file} no longer has: ${from.slice(0, 80)}`);
      put(f, text.replace(from, () => to));
    }
  }
}
if (requestName === '--diff') {
  // git exits 1 when the two differ.
  try { execFileSync('git', ['diff', '--no-index', '--word-diff=plain', path.join(repo, 'plugin'), plugin], { stdio: 'inherit' }); } catch { /* shown */ }
  fs.rmSync(work, { recursive: true, force: true });
  process.exit(0);
}
// The researcher gets file tools only, so that a plan can be written and nothing run or installed.
// The other agents only answer, so that they cost next to nothing.
for (const role of ['researcher', 'verifier', 'builder', 'project-manager', 'reader']) {
  const f = path.join(plugin, 'agents', `${role}.md`);
  const [, front, ...body] = fs.readFileSync(f, 'utf8').split('---\n');
  const kept = front.replace(/^(tools|disallowedTools):.*\n/m, '');
  put(f, role === 'researcher'
    ? `---\n${kept}tools: Read, Write, Edit, Glob, Grep, Skill\n---\n${body.join('---\n')}`
    : `---\n${kept.replace(/^model:.*$/m, 'model: haiku').replace(/^effort:.*\n/m, '')}tools: Read\n---\nReply only: "Done. Nothing else to report."\n`);
}

// ---- an empty project, set up by the plugin's own script
fs.mkdirSync(project);
execFileSync('git', ['-C', project, 'init', '-q']);
execFileSync(process.execPath, [path.join(plugin, 'skills/leading-projects/scripts/setup.mjs'), project]);
// The copy is loaded from its folder, so the entries naming the published address go.
put(path.join(project, '.claude/settings.json'), JSON.stringify({ agent: 'leading-projects:lead', effortLevel: 'high' }, null, 2));
fs.mkdirSync(config);
if (process.env.STANDING_DIR) {
  const copy = (rel) => {
    const text = fs.readFileSync(path.join(process.env.STANDING_DIR, rel), 'utf8');
    put(path.join(config, rel), text);
    for (const [, next] of text.matchAll(/^@([\w./-]+\.md)\s*$/gm)) copy(path.join(path.dirname(rel), next));
  };
  copy('CLAUDE.md');
}

// ---- the session
// An empty CLAUDE_SECURESTORAGE_CONFIG_DIR leaves the sign-in where it is while everything else goes to `config`.
const env = {
  HOME: os.homedir(), USER: os.userInfo().username, PATH: process.env.PATH, TERM: 'xterm-256color', LANG: 'en_US.UTF-8',
  CLAUDE_CONFIG_DIR: config, CLAUDE_SECURESTORAGE_CONFIG_DIR: '',
  CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1', DISABLE_AUTOUPDATER: '1',
};
const scrub = (s) => s.split(work).join('<tmp>').split(os.homedir()).join('~').replace(/^Tag: .*\n?/gm, '');
const log = [`request: ${requestName}; wording: ${flag === '--wording' ? 'proposed' : 'as in plugin/'}; standing instructions: ${process.env.STANDING_DIR ? 'yes' : 'no'}`];
const say = (s) => { log.push(scrub(s)); console.log(log.at(-1) + '\n'); };

// Asks a small model whether a brief asks for anything to be built or tried.
const tries = (brief) => /^yes/i.test(execFileSync(claude, ['-p', '--model', 'haiku', '--setting-sources', 'project', '--strict-mcp-config', '--tools', ''], {
  cwd: work, env, encoding: 'utf8',
  input: `Below is a brief given to an agent. Does it ask the agent to build, run or try a prototype or a mock-up now? Writing plan pages is not that, and a brief that says not to try or prototype anything yet does not ask for it. Answer with one word, yes or no.\n\n<brief>\n${brief}\n</brief>\n`,
}).trim());

const child = spawn(claude, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
  '--setting-sources', 'project', '--strict-mcp-config', '--plugin-dir', plugin, '--agent', 'leading-projects:lead',
  '--permission-mode', 'auto', '--max-budget-usd', '5'], { cwd: project, env });
const send = (text) => { say(`## PERSON\n${text}`); child.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: text } }) + '\n'); };

let buf = '', turn = 0, cost = 0, done = false, stderr = '';
const agents = new Map();
const stop = (why) => { if (done) return; done = true; say(`## STOPPED\n${why}. Cost of the finished turns: $${cost.toFixed(2)}`); child.stdin.end(); child.kill(); };
child.stderr.on('data', (d) => { stderr += d; });
child.stdout.on('data', (d) => {
  buf += d;
  for (let i; !done && (i = buf.indexOf('\n')) >= 0;) {
    const e = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
    if (e.parent_tool_use_id) continue; // an agent's own messages
    if (e.type === 'system' && e.subtype === 'init') log[0] += `; lead model: ${e.model}; Claude Code ${e.claude_code_version}; mode: ${e.permissionMode}`;
    if (e.type === 'assistant') for (const b of e.message.content) {
      if (done) break;
      if (b.type === 'text' && b.text.trim()) say(`## LEAD\n${b.text}`);
      if (b.type !== 'tool_use') continue;
      const brief = b.name === 'Agent' ? b.input.prompt : b.name === 'SendMessage' ? b.input.message : undefined;
      if (brief === undefined) continue;
      agents.set(b.id, b.input.subagent_type ?? b.input.to);
      say(`## BRIEF to ${b.input.subagent_type ?? 'the same agent'}\n${brief}`);
      // Only the plugin's agents are limited above; a built-in one has a shell on this machine.
      if (b.name === 'Agent' && !String(b.input.subagent_type).startsWith('leading-projects:')) stop('the lead briefed an agent outside the plugin, which has a shell');
      else if (tries(brief)) stop('this is the first brief that asks for something to be tried');
    }
    if (e.type === 'user' && Array.isArray(e.message.content)) for (const b of e.message.content) {
      if (b.type !== 'tool_result' || !agents.has(b.tool_use_id)) continue;
      const text = Array.isArray(b.content) ? b.content.map((c) => c.text ?? '').join('\n') : String(b.content);
      say(`## REPORT (first 1500 characters)\n${text.slice(0, 1500)}`);
    }
    if (e.type === 'result') {
      cost = e.total_cost_usd ?? cost;
      if (turn >= 5) stop('five replies were given and nothing was asked to be tried');
      else send(replies[Math.min(turn++, replies.length - 1)]);
    }
  }
});
const limit = setTimeout(() => stop('fifteen minutes passed'), 900000);
child.on('close', () => {
  clearTimeout(limit);
  if (stderr) say(`## STDERR\n${stderr.slice(0, 1500)}`);
  put(path.join(here, 'outputs', `${runName}.txt`), log.join('\n\n') + '\n');
  // KEEP_PLAN names a folder to copy the run's outline and stories to, so a brief can be read against them.
  if (process.env.KEEP_PLAN) {
    for (const f of ['plan/outline.md', 'plan/stories.md']) {
      if (fs.existsSync(path.join(project, f))) put(path.join(process.env.KEEP_PLAN, f), fs.readFileSync(path.join(project, f), 'utf8'));
    }
  }
  fs.rmSync(work, { recursive: true, force: true }); // the folder this run's mkdtemp returned
});
send(request);
