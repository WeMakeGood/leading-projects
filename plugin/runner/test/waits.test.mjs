// A session that waits at a prompt is seen: its own hook writes down what it asks, a watch in the lead's
// session wakes the lead, and status puts it first. The hooks are run as hooks.json has them.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { system, git } from './task-system.mjs';
import { leadOf } from '../waits.mjs';

const plugin = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const hooksJson = JSON.parse(fs.readFileSync(path.join(plugin, 'hooks/hooks.json'), 'utf8')).hooks;
// Each command hooks.json sets for an event, with the plugin's folder put in, as Claude Code does.
const entries = (event) => hooksJson[event].flatMap((g) => g.hooks)
  .map((h) => ({ ...h, argv: [h.command, ...(h.args || [])].map((a) => a.replaceAll('${CLAUDE_PLUGIN_ROOT}', plugin)) }));
const entry = (event, mode) => {
  const found = (hooksJson[event] ? entries(event) : []).find((h) => h.argv.at(-1) === mode);
  assert.ok(found, `hooks.json sets no ${mode} hook at ${event}: ${JSON.stringify(hooksJson[event] ?? null)}`);
  return found;
};

const task = '0003-quantity';
const taskSid = 'task-0003-session';
const minute = 60000;

// A made system with task 3 running, and a stand-in for Claude Code that lists the sessions it is given.
function project() {
  const s = system();
  const page = path.join(s.root, `tasks/${task}.md`);
  fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace(/^status: .*$/m, 'status: running'));
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-list-'));
  const file = path.join(bin, 'claude');
  fs.writeFileSync(file, `#!/bin/sh\ncat "${bin}/sessions.json"\n`, { mode: 0o755 });
  const env = { ...s.env, RUNNER_CLAUDE: file, CLAUDE_PROJECT_DIR: s.root, LEADING_WATCH_EVERY: '100' };
  const runner = path.join(git(s.root, 'rev-parse', '--path-format=absolute', '--git-common-dir'), 'runner');
  const p = {
    ...s, env, runner,
    list: (sessions) => fs.writeFileSync(path.join(bin, 'sessions.json'), JSON.stringify(sessions)),
    // A line of a session's conversation, where Claude Code writes it, at a time `ago` ms back.
    said: (sid, ago, type = 'assistant') => {
      const dir = path.join(env.CLAUDE_CONFIG_DIR, 'projects', s.root.replace(/[^a-zA-Z0-9]/g, '-'));
      fs.mkdirSync(dir, { recursive: true });
      fs.appendFileSync(path.join(dir, `${sid}.jsonl`), JSON.stringify({ type, timestamp: new Date(Date.now() - ago).toISOString(), message: {} }) + '\n');
    },
    asks: (sid = taskSid) => JSON.parse(fs.readFileSync(path.join(runner, 'asks', `${sid}.json`), 'utf8')),
    // Moves what the session asked back in time, the newest by `ago` ms, so that it has stood that long.
    backdate: (ago, sid = taskSid) => {
      const f = path.join(runner, 'asks', `${sid}.json`);
      const asks = p.asks(sid);
      const by = Date.now() - ago - asks.at(-1).at;
      fs.writeFileSync(f, JSON.stringify(asks.map((a) => ({ ...a, at: a.at + by }))));
    },
    // The task's session asks, through its PermissionRequest hook, as hooks.json has it.
    ask: (command, description) => {
      const h = entry('PermissionRequest', 'asked');
      const r = spawnSync(h.argv[0], h.argv.slice(1), { cwd: s.root, encoding: 'utf8', env: { ...env, LEADING_TASK: task },
        input: JSON.stringify({ hook_event_name: 'PermissionRequest', session_id: taskSid, cwd: s.root, tool_name: 'Bash', tool_input: { command, description } }) });
      assert.strictEqual(r.status, 0, `the PermissionRequest hook ended with ${r.status}: ${r.stderr}`);
      assert.strictEqual(r.stdout, '', 'it answers nothing, so that the prompt stays');
    },
    lead: (sessionId) => {
      fs.mkdirSync(path.join(runner, 'leads'), { recursive: true });
      fs.writeFileSync(path.join(runner, 'leads', `${task}.json`), JSON.stringify({ sessionId, address: null, name: null }));
    },
  };
  return p;
}

const taskSession = (state = 'blocked') => ({ id: 't0000003', pid: 4242, sessionId: taskSid, name: task, kind: 'background', state,
  status: state === 'blocked' ? 'waiting' : 'busy', ...(state === 'blocked' && { waitingFor: 'permission prompt' }) });
const leadSession = (sessionId, name) => ({ pid: 4343, sessionId, name, kind: 'interactive', status: 'idle' });

// Runs a watch as hooks.json has it, as the session `me`, and gives how it ended within `within` ms:
// { code, err }, with code 'running' when it hadn't ended, and was then stopped.
function runWatch(p, me, { event = 'Stop', within = 3000, env = {}, agent = 'leading-projects:lead', parent = null } = {}) {
  const h = entry(event, 'watch');
  const input = JSON.stringify({ hook_event_name: event, session_id: me, cwd: p.root, agent_type: agent });
  const argv = parent ? [...parent, ...h.argv] : h.argv;
  const child = spawn(argv[0], argv.slice(1), { cwd: p.root, env: { ...p.env, ...env } });
  let err = '';
  child.stderr.on('data', (d) => { err += d; });
  child.stdin.end(input);
  return new Promise((resolve) => {
    const timer = setTimeout(() => { child.kill(); resolve({ code: 'running', err }); }, within);
    child.on('exit', (code) => { clearTimeout(timer); resolve({ code, err }); });
  });
}
const said = (r) => `the watch ended with ${r.code}, and wrote: ${JSON.stringify(r.err)}`;

test('the hooks, as hooks.json has them: a task\'s session stopped at a prompt wakes the lead that started it with its name, the command and claude attach', async () => {
  for (const event of ['SessionStart', 'Stop']) {
    const w = entry(event, 'watch');
    assert.strictEqual(w.asyncRewake, true, `${event}'s watch is set with asyncRewake, which wakes the session when it ends with 2`);
    assert.ok(w.timeout >= 86400, `${event}'s watch has a timeout of a day at least, since Claude Code stops it then: ${w.timeout}`);
  }
  // Started from the lead's session, with a stand-in for Claude Code whose sessions stop at a permission prompt.
  const s = system();
  Object.assign(s.env, { STANDIN_BEGIN: 'prompt', CLAUDE_CODE_SESSION_ID: 'lead-a', CLAUDE_PROJECT_DIR: s.root, LEADING_WATCH_EVERY: '100' });
  const started = s.run('start', '3');
  assert.strictEqual(started.code, 0, `start, with its session at a prompt within its 15 seconds: ${started.err}`);
  assert.match(started.out, /Opened task 0003-quantity's session, \S+, and saw it take up its task/, started.out);
  assert.match(s.page(`tasks/${task}.md`), /^status: running$/m, 'the task is marked running');
  const [opened] = s.sessions();
  assert.strictEqual(opened.state, 'blocked', JSON.stringify(opened));
  const runner = path.join(git(s.root, 'rev-parse', '--path-format=absolute', '--git-common-dir'), 'runner');
  // The task's session asks, through its own PermissionRequest hook.
  const h = entry('PermissionRequest', 'asked');
  const asked = spawnSync(h.argv[0], h.argv.slice(1), { cwd: s.root, encoding: 'utf8', env: { ...s.env, LEADING_TASK: task },
    input: JSON.stringify({ hook_event_name: 'PermissionRequest', session_id: opened.sessionId, cwd: s.root, tool_name: 'Bash',
      tool_input: { command: 'npm publish --tag `cat next-tag`', description: 'Publish the package' } }) });
  assert.strictEqual(asked.status, 0, `the PermissionRequest hook ended with ${asked.status}: ${asked.stderr}`);
  assert.strictEqual(asked.stdout, '', 'it answers nothing, so that the prompt stays');
  // It has stood 40 seconds, and the session's conversation came before it.
  const conversation = path.join(s.env.CLAUDE_CONFIG_DIR, 'projects', s.root.replace(/[^a-zA-Z0-9]/g, '-'), `${opened.sessionId}.jsonl`);
  fs.writeFileSync(conversation, fs.readFileSync(conversation, 'utf8').trim().split('\n')
    .map((l) => JSON.stringify({ ...JSON.parse(l), timestamp: new Date(Date.now() - minute).toISOString() })).join('\n') + '\n');
  const file = path.join(runner, 'asks', `${opened.sessionId}.json`);
  fs.writeFileSync(file, JSON.stringify(JSON.parse(fs.readFileSync(file, 'utf8')).map((a) => ({ ...a, at: Date.now() - 40000 }))));
  const r = await runWatch({ root: s.root, env: s.env }, 'lead-a', { event: 'SessionStart' });
  assert.strictEqual(r.code, 2, said(r));
  assert.match(r.err, /0003-quantity/, said(r));
  assert.ok(r.err.includes('`` npm publish --tag `cat next-tag` ``'), `the command, whole: ${said(r)}`);
  assert.match(r.err, /Publish the package/, said(r));
  assert.ok(r.err.includes(`\`claude attach ${opened.id}\``), `by its id: ${said(r)}`);
  assert.match(r.err, /Nothing you send that session gets past the prompt, so tell the person first/, said(r));
});

test('a prompt is told once, a second one is told too, even when it came while nothing watched, and a long command is cut short', async () => {
  const p = project();
  p.said(taskSid, 3 * minute);
  p.ask('git tag v1', '');
  p.backdate(2 * minute);
  p.lead('lead-a');
  p.list([taskSession(), leadSession('lead-a', 'Lead A')]);
  assert.strictEqual((await runWatch(p, 'lead-a')).code, 2);
  const again = await runWatch(p, 'lead-a', { within: 1500 });
  assert.strictEqual(again.code, 'running', `the same prompt, looked at again by the next watch: ${said(again)}`);
  // The person answered it, and then the session asked again, with no watch running.
  p.said(taskSid, 90000, 'user');
  p.ask(`rm -rf build && ${'x'.repeat(5000)}`, 'Clear the build');
  p.backdate(60000);
  const second = await runWatch(p, 'lead-a');
  assert.strictEqual(second.code, 2, said(second));
  assert.match(second.err, /`rm -rf build && x+…`/, said(second));
  assert.doesNotMatch(second.err, /git tag v1/, `the first was answered: ${said(second)}`);
  assert.ok(second.err.length < 1500, `the command is cut short: ${second.err.length} characters`);
});

test('a prompt that was answered, or that the person is answering just then, isn\'t told', async () => {
  const p = project();
  p.lead('lead-a');
  p.said(taskSid, 3 * minute);
  p.ask('make deploy', '');
  p.backdate(2 * minute);
  p.said(taskSid, minute, 'user');
  p.list([taskSession('working'), leadSession('lead-a', 'Lead A')]);
  const answered = await runWatch(p, 'lead-a', { within: 1500 });
  assert.strictEqual(answered.code, 'running', `answered, and the session went on: ${said(answered)}`);
  p.ask('make deploy-again', '');
  p.list([taskSession(), leadSession('lead-a', 'Lead A')]);
  const justNow = await runWatch(p, 'lead-a', { within: 1500 });
  assert.strictEqual(justNow.code, 'running', `asked a moment ago: ${said(justNow)}`);
});

test('a wait whose question wasn\'t written down is told in Claude Code\'s own word for it, once it has stood half a minute', async () => {
  const p = project();
  p.lead('lead-a');
  p.list([{ ...taskSession(), waitingFor: 'sandbox request' }, leadSession('lead-a', 'Lead A')]);
  // The watch first sees it now; a watch that saw it 40 seconds ago left that in what it keeps.
  fs.mkdirSync(path.join(p.runner, 'told'), { recursive: true });
  fs.writeFileSync(path.join(p.runner, 'told', 'lead-a.json'), JSON.stringify({ told: [], blockedSince: { [taskSid]: Date.now() - 40000 } }));
  const r = await runWatch(p, 'lead-a');
  assert.strictEqual(r.code, 2, said(r));
  assert.match(r.err, /sandbox request/, said(r));
  assert.match(r.err, /`claude attach t0000003`/, said(r));
});

test('only the lead that started the task is told while it runs; once it is gone, each lead open in the project is, and no other session', async () => {
  const p = project();
  p.said(taskSid, 3 * minute);
  p.ask('npm publish', '');
  p.backdate(minute);
  p.lead('lead-a');
  p.list([taskSession(), leadSession('lead-a', 'Lead A'), leadSession('lead-b', 'Lead B')]);
  const whileA = await runWatch(p, 'lead-b', { within: 1500 });
  assert.strictEqual(whileA.code, 'running', `lead B, while lead A runs: ${said(whileA)}`);
  p.list([taskSession(), { ...leadSession('lead-a', 'Lead A'), pid: undefined, status: undefined, state: 'stopped' }, leadSession('lead-b', 'Lead B'), leadSession('other', 'Other')]);
  const other = await runWatch(p, 'other', { within: 1500, agent: 'some-helper' });
  assert.strictEqual(other.code, 'running', `a session that isn't a lead: ${said(other)}`);
  const onceGone = await runWatch(p, 'lead-b');
  assert.strictEqual(onceGone.code, 2, `lead B, once lead A is gone: ${said(onceGone)}`);
  // Started from a plain terminal, no lead is known, and each lead is told.
  const q = project();
  q.said(taskSid, 3 * minute);
  q.ask('npm publish', '');
  q.backdate(minute);
  q.lead(null);
  q.list([taskSession(), leadSession('lead-b', 'Lead B')]);
  assert.strictEqual((await runWatch(q, 'lead-b')).code, 2, 'no lead known');
});

test('start writes down which session it was run from, or that none is known', () => {
  const s = system();
  s.env.CLAUDE_CODE_SESSION_ID = 'lead-a';
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 0, r.err);
  assert.strictEqual(leadOf(s.root, task)?.sessionId, 'lead-a', JSON.stringify(leadOf(s.root, task)));
  const t = system();
  assert.strictEqual(t.run('start', '3').code, 0);
  assert.deepStrictEqual(leadOf(t.root, task) && { sessionId: leadOf(t.root, task).sessionId }, { sessionId: null });
});

test('there is no watch in a task\'s session, in a one-off claude -p run, or outside a project', async () => {
  const p = project();
  p.list([taskSession(), leadSession('lead-a', 'Lead A')]);
  const inTask = await runWatch(p, 'lead-a', { env: { LEADING_TASK: task } });
  assert.strictEqual(inTask.code, 0, `in a task's session: ${said(inTask)}`);
  // The session's process is the hook's parent, whose command line has -p.
  const oneOff = await runWatch(p, 'lead-a', { parent: [process.execPath, '-e', 'const [c, ...a] = process.argv.slice(1).filter((x) => x !== "-p"); require("child_process").spawn(c, a, { stdio: "inherit" }).on("exit", (code) => process.exit(code ?? 1))', '--', '-p'] });
  assert.strictEqual(oneOff.code, 0, `in claude -p: ${said(oneOff)}`);
  const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'no-project-'));
  const h = entry('Stop', 'watch');
  const r = spawnSync(h.argv[0], h.argv.slice(1), { cwd: elsewhere, encoding: 'utf8', timeout: 3000,
    env: { ...p.env, CLAUDE_PROJECT_DIR: elsewhere }, input: JSON.stringify({ hook_event_name: 'Stop', session_id: 'x', cwd: elsewhere }) });
  assert.strictEqual(r.status, 0, `outside a project: ended with ${r.status}, ${r.stderr}`);
  assert.strictEqual(r.stdout + r.stderr, '');
});

// A session stood in for by a process that starts a watch as hooks.json has it, and prints its pid.
const standInSession = `
const { spawn } = require('child_process');
const [cmd, ...args] = JSON.parse(process.argv[1]);
const w = spawn(cmd, args, { stdio: ['pipe', 'ignore', 'ignore'] });
w.stdin.end(process.argv[2]);
console.log(w.pid);
setInterval(() => {}, 1000);`;
// Every watch a test starts is stopped at the end, also when the test fails before it ends.
const started = new Set();
test.after(() => { for (const pid of started) { try { process.kill(pid, 'SIGKILL'); } catch { /* ended */ } } });
const alive = (pid) => { assert.ok(pid > 0, `no pid: ${pid}`); try { process.kill(pid, 0); return true; } catch { return false; } };
const waitFor = async (check, ms) => { const until = Date.now() + ms; while (Date.now() < until) { if (check()) return true; await new Promise((r) => setTimeout(r, 50)); } return check(); };
// Starts a stand-in session, directly or under a program that opened it; gives the pids of each.
function session(p, { opener = false } = {}) {
  const h = entry('Stop', 'watch');
  const input = JSON.stringify({ hook_event_name: 'Stop', session_id: 'lead-a', cwd: p.root, agent_type: 'leading-projects:lead' });
  const inner = [process.execPath, '-e', standInSession, '--', JSON.stringify(h.argv), input];
  const argv = opener ? [process.execPath, '-e', `const c = require('child_process').spawn(process.argv[1], process.argv.slice(2), { stdio: ['ignore', 'inherit', 'ignore'] }); console.log(c.pid); setInterval(() => {}, 1000);`, '--', ...inner] : inner;
  const child = spawn(argv[0], argv.slice(1), { cwd: p.root, env: p.env, stdio: ['ignore', 'pipe', 'ignore'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  const lines = () => out.split('\n').filter((l) => /^\d+$/.test(l.trim())).map(Number);
  child.stdout.on('data', () => { for (const pid of lines()) started.add(pid); });
  return { child, pids: async () => { assert.ok(await waitFor(() => lines().length >= (opener ? 2 : 1), 3000), `the stand-in session printed ${JSON.stringify(out)}`); return lines(); } };
}

test('a watch ends when its session is gone, and when the program that opened the session is gone', async () => {
  const p = project();
  p.list([taskSession('working'), leadSession('lead-a', 'Lead A')]);
  const a = session(p);
  const [watchA] = await a.pids();
  assert.ok(await waitFor(() => alive(watchA), 1000), 'the watch runs');
  await new Promise((r) => setTimeout(r, 400));
  assert.ok(alive(watchA), 'and goes on while its session runs');
  a.child.kill('SIGKILL');
  assert.ok(await waitFor(() => !alive(watchA), 3000), 'it ended with its session');
  assert.deepStrictEqual(fs.readdirSync(p.runner).filter((f) => f.startsWith('watch-')), [], 'and took its file with it');

  const b = session(p, { opener: true });
  const [sessionB, watchB] = await b.pids();
  await new Promise((r) => setTimeout(r, 400));
  assert.ok(alive(watchB), 'the watch runs');
  b.child.kill('SIGKILL');
  try {
    assert.ok(await waitFor(() => !alive(watchB), 3000), 'it ended once the program that opened its session was gone, with the session still there');
    assert.ok(alive(sessionB), 'the session itself was still there');
  } finally { try { process.kill(sessionB, 'SIGKILL'); } catch { /* gone */ } }
});

test('a watch whose session has already ended when it starts ends at once', async () => {
  const p = project();
  p.list([taskSession('working'), leadSession('lead-a', 'Lead A')]);
  const h = entry('Stop', 'watch');
  const input = JSON.stringify({ hook_event_name: 'Stop', session_id: 'lead-a', cwd: p.root, agent_type: 'leading-projects:lead' });
  // A session that starts the watch and ends at once, before the watch has looked.
  const gone = spawnSync(process.execPath, ['-e', `const [c, ...a] = JSON.parse(process.argv[1]);
const w = require('child_process').spawn(c, a, { stdio: ['pipe', 'ignore', 'ignore'], detached: true });
w.stdin.end(process.argv[2]); w.unref(); console.log(w.pid); process.exit(0);`, '--', JSON.stringify(h.argv), input], { cwd: p.root, env: p.env, encoding: 'utf8' });
  const pid = Number(gone.stdout.trim());
  started.add(pid);
  assert.ok(await waitFor(() => !alive(pid), 1500), 'the watch is still running, with no session above it');
  const left = fs.existsSync(p.runner) ? fs.readdirSync(p.runner).filter((f) => f.startsWith('watch-')) : [];
  assert.deepStrictEqual(left, [], 'and left no file');
});

test('there is one watch for each session: a newer one takes over, and the older ends', async () => {
  const p = project();
  p.list([taskSession('working'), leadSession('lead-a', 'Lead A')]);
  const h = entry('Stop', 'watch');
  const input = JSON.stringify({ hook_event_name: 'Stop', session_id: 'lead-a', cwd: p.root, agent_type: 'leading-projects:lead' });
  // One session, which starts a watch at each of two turns' ends.
  const twice = `
const { spawn } = require('child_process');
const [cmd, ...args] = JSON.parse(process.argv[1]);
const start = () => { const w = spawn(cmd, args, { stdio: ['pipe', 'ignore', 'ignore'] }); w.stdin.end(process.argv[2]); console.log(w.pid); };
start(); setTimeout(start, 600); setInterval(() => {}, 1000);`;
  const child = spawn(process.execPath, ['-e', twice, '--', JSON.stringify(h.argv), input], { cwd: p.root, env: p.env, stdio: ['ignore', 'pipe', 'ignore'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  try {
    const lines = () => out.split('\n').filter((l) => /^\d+$/.test(l.trim())).map(Number);
    assert.ok(await waitFor(() => lines().length >= 2, 3000), `both watches started: ${JSON.stringify(out)}`);
    const [older, newer] = lines();
    started.add(older); started.add(newer);
    assert.ok(older > 0 && newer > 0);
    assert.ok(await waitFor(() => !alive(older), 2000), 'the older one ended');
    await new Promise((r) => setTimeout(r, 400));
    assert.ok(alive(newer), 'the newer one goes on');
  } finally { child.kill('SIGKILL'); }
});

test('status puts a session that waits first under "Needs you", with what it asks and how to answer, a task\'s or not, and one that never began', () => {
  const p = project();
  p.said(taskSid, 3 * minute);
  p.ask('npm publish', 'Publish the package');
  p.backdate(minute);
  p.said('helper-session', minute);
  p.list([
    { ...taskSession(), cwd: p.root },
    { id: 'h0000009', sessionId: 'helper-session', name: 'Check the docs', kind: 'background', cwd: p.root, state: 'blocked', status: 'waiting', waitingFor: 'input needed' },
    { id: 'g0000002', sessionId: 'never-session', name: '0002-greeting', kind: 'background', cwd: p.root, state: 'blocked' },
    { ...leadSession('lead-a', 'Lead A'), cwd: p.root },
  ]);
  const r = spawnSync(process.execPath, [path.join(plugin, 'runner/runner.mjs'), 'status'], { cwd: p.root, env: p.env, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr);
  const needs = r.stdout.split('\n\n').find((b) => b.startsWith('Needs you')).split('\n').slice(1);
  const shown = `Needs you, as status gave it:\n${needs.join('\n')}`;
  assert.match(needs[0], /^- Task 3\. .*its session 0003-quantity waits for an answer: it asks to run `npm publish` \(it says this is to Publish the package\)\. Nothing sent to it gets past the question\. Answer it with `claude attach t0000003`$/, shown);
  assert.match(needs[1], /^- The session Check the docs, with no task page, waits for an answer: .*input needed.*`claude attach h0000009`$/, shown);
  assert.match(needs[2], /^- Task 2\. .*never began: it waits at a question Claude Code asked before it began\. Answer it with `claude attach g0000002`/, shown);
  assert.match(needs[3], /^- (Decide|Approve)/, shown);
  const sessions = r.stdout.split('\n\n').find((b) => b.startsWith('Sessions:'));
  assert.match(sessions, /- 0003-quantity: waits for an answer\n/, sessions);
  assert.doesNotMatch(sessions, /blocked, waiting/, sessions);
});
