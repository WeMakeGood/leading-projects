// The hooks: a push is asked about, a branch folder outside the project is refused, and a session is given its place.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { git } from '../../hooks/hook.mjs';
import { system } from './task-system.mjs';

const hook = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../hooks/hook.mjs');
const decides = (command, cwd = '/p/worktrees/3-x/store') => git(command, cwd, '/p')?.permissionDecision ?? 'nothing';

test('a push is asked about however it is written, and what only looks like one isn\'t', () => {
  for (const c of ['git push', 'git push origin main', 'cd a && git push -f', 'git -C "a b" push', 'git -c x.y=z push', 'npm test; git push']) assert.strictEqual(decides(c), 'ask', c);
  for (const c of ['git stash push', 'git commit -m "push it"', 'git status', 'npm run push', 'git log --grep push']) assert.strictEqual(decides(c), 'nothing', c);
});

test('a branch folder is refused outside the project, and let be inside it or where it can\'t be told', () => {
  for (const c of ['git worktree add ../../../../p-fix', 'git worktree add -b fix /elsewhere/fix main', 'cd /p && git worktree add ../fix', 'git -C /p/components/store worktree add ../../../fix']) assert.strictEqual(decides(c), 'deny', c);
  for (const c of ['git worktree add /p/worktrees/4-y/store', 'git -C /p/components/store worktree add ../../worktrees/4-y/store', 'git worktree add "$WHERE"', 'git worktree list']) assert.strictEqual(decides(c), 'nothing', c);
});

const spawnHook = (s, mode, input, env = {}) => spawnSync(process.execPath, [hook, mode],
  { input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8', cwd: s.root, env: { ...s.env, CLAUDE_PROJECT_DIR: s.root, ...env } });
function runHook(s, mode, input, env = {}) {
  const r = spawnHook(s, mode, input, env);
  assert.strictEqual(r.status, 0, r.stderr);
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : null;
}

test('a task\'s session and its subagents are given the task and what to read; the lead, where things stand', () => {
  const s = system();
  s.run('start', '3');
  for (const event of ['SessionStart', 'SubagentStart']) {
    const told = runHook(s, 'place', { hook_event_name: event }, { LEADING_TASK: '0003-quantity' });
    assert.strictEqual(told.hookEventName, event);
    assert.match(told.additionalContext, /docs\/components\/store\.md[^\n]*worktrees\/0003-quantity\/core\/CLAUDE\.md[\s\S]*# Orders say how many/);
  }
  assert.match(runHook(s, 'place', { hook_event_name: 'SessionStart' }).additionalContext, /docs\/architecture\.md[\s\S]*templates[\s\S]*Tasks by state/);
  assert.strictEqual(runHook(s, 'place', { hook_event_name: 'SubagentStart' }), null);
});

test('a session of a project that sets no lead is told so first, and one that sets it isn\'t', () => {
  const s = system();
  const noLead = /^This project sets no lead: its `\.claude\/settings\.json` names no `agent`[\s\S]*"agent": "leading-projects:lead"[\s\S]*Tasks by state/;
  const told = () => runHook(s, 'place', { hook_event_name: 'SessionStart' }).additionalContext;
  assert.match(told(), noLead, 'settings.json with no agent');
  for (const f of ['settings.json', 'settings.local.json']) {
    const file = path.join(s.root, '.claude', f);
    const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    fs.writeFileSync(file, JSON.stringify({ agent: 'leading-projects:lead' }));
    const text = told();
    assert.doesNotMatch(text, /sets no lead/, `an agent in ${f}, yet it said: ${text.slice(0, 200)}`);
    assert.match(text, /Tasks by state/);
    if (before === null) fs.rmSync(file); else fs.writeFileSync(file, before);
  }
  assert.strictEqual(runHook(s, 'place', { hook_event_name: 'SessionStart' }, { LEADING_TASK: '0003-quantity' }).additionalContext.includes('sets no lead'), false, 'a task\'s session isn\'t told');
});

test('a hook that fails in a project says so, prints nothing for Claude Code to act on, and ends with 1, which Claude Code shows and lets through', () => {
  const s = system();
  for (const mode of ['git', 'place']) {
    const r = spawnHook(s, mode, 'not json');
    assert.strictEqual(r.status, 1, `${mode} hook given "not json": ended with ${r.status}, stderr ${JSON.stringify(r.stderr)}`);
    assert.strictEqual(r.stdout, '', `${mode} hook printed on stdout`);
    assert.match(r.stderr, new RegExp(`^leading-projects: the ${mode} hook failed, and let this through: \\S`), mode);
  }
});

test('outside a project, even on what it can\'t read, a hook does nothing and ends with 0', () => {
  const elsewhere = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'no-project-'));
  const at = (input) => spawnSync(process.execPath, [hook, 'git'], { input, encoding: 'utf8', cwd: elsewhere, env: { ...process.env, CLAUDE_PROJECT_DIR: elsewhere } });
  for (const input of [JSON.stringify({ hook_event_name: 'PreToolUse', cwd: elsewhere, tool_input: { command: 'git push' } }), 'not json']) {
    const r = at(input);
    assert.strictEqual(r.status, 0);
    assert.strictEqual(r.stdout, '');
  }
});
