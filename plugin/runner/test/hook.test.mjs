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
const decides = (command, cwd = '/p/worktrees/3-x/store', task) => git(command, cwd, '/p', task)?.permissionDecision ?? 'nothing';
const each = (commands, expected, task) => { for (const c of commands) assert.strictEqual(decides(c, undefined, task), expected, JSON.stringify(c)); };

test('a push is asked about however it is written, and what only looks like one isn\'t', () => {
  each(['git push', 'git push origin main', 'cd a && git push -f', 'git -C "a b" push', 'git -c x.y=z push', 'npm test; git push'], 'ask');
  each(['git stash push', 'git commit -m "push it"', 'git status', 'npm run push', 'git log --grep push'], 'nothing');
});

test('a push that a shell is given, in backticks or split over lines, by subtree, or by gh as part of what it does, is a push too', () => {
  each(['bash -c "git push"', 'sh -c \'cd a && git push\'', 'bash -lc "git push origin main"', 'eval "git push"', 'echo `git push`', 'x=$(git push)', 'echo "$(git push)"',
    'git \\\n  push origin main', 'git -C a \\\n push', 'git push \\\n  origin main', 'env GIT_TRACE=1 git push', 'X=1 git push', 'if git push; then echo ok; fi', '(cd a && git push)', '/usr/bin/git push',
    'bash <<EOF\ngit push\nEOF', 'echo "git push" | sh', 'bash <<< "git push"',
    'git subtree push --prefix=docs origin pages', 'git subtree -P docs push origin pages', 'git subtree push -P docs origin pages', 'bash -c "git subtree push -P docs origin pages"',
    'gh pr create --fill', 'gh pr --repo a/b create', 'bash -c "gh pr create"', 'gh repo create a/b --source=. --push', 'gh repo create a/b --public --source . --push --remote origin'], 'ask');
  each(['git subtree split -P docs', 'git subtree pull -P docs origin main', 'git subtree add -P docs origin main', 'gh pr list', 'gh pr view 3', 'gh pr checkout 3',
    'gh repo create a/b --public', 'gh repo clone a/b', 'gh repo create a/b --public; npm run push'], 'nothing');
});

test('a push that is only named, in a search, an echo, a commit message or a file a command writes, is let through', () => {
  each(['grep -rn "git push" .', 'rg \'gh pr create\' docs', 'echo git push', 'echo "git push"', 'printf \'%s\\n\' "gh repo create a --push"', 'git log --grep "git push"',
    'git commit -m "Ask before a git push in bash -c"', 'git commit -qm "$(cat <<EOF\nKeep git push out\nEOF\n)"', 'git commit -m "$(cat <<\'EOF\'\nDon\'t git push (yet)\nEOF\n)"','cat > notes.md <<EOF\nrun git push later\nEOF', 'cat > n.md <<\'EOF\'\n`git push`\nEOF',
    'echo "bash -c \\"git push\\"" # git push', 'node -e "console.log(\'git push\')"', 'grep -n "git worktree add ../../../x" .'], 'nothing');
});

test('a quotation inside $( ) is read, so a command with one is neither taken for a push nor let out of the project', () => {
  each(['git commit -m "$(echo \'Refuse a push in a task session\')"', 'for f in $(git ls-files "*.mjs"); do grep -l push "$f"; done', 'echo "$(echo "git push")"'], 'nothing');
  each(['git worktree add /tmp/x -b "task-$(date +\'%s\')"', 'git worktree add /tmp/x -b "$(echo "y")"'], 'deny');
});

test('a push run through gh pr new, find -exec, or a command that runs the one after it, is a push too', () => {
  each(['gh pr new', 'find . -name a -exec git push \\;', 'find . -execdir git push {} +', 'watch -n 5 git push', 'stdbuf -o0 git push', 'caffeinate -i git push',
    'git --super-prefix x push', 'git --attr-source x push'], 'ask');
  each(['find . -name "git push"', 'find . -exec grep -l "git push" {} \\;'], 'nothing');
});

test('a command that can\'t be read is a push if it holds the words of one', () => {
  each(['git push "origin', 'echo \'a\' && git push $(x', 'cat <<EOF\ngit push', 'git commit -m "push it'], 'ask');
  each(['echo "unfinished', 'git status "a'], 'nothing');
});

test('in a task\'s or research session, and their subagents, a push is refused at once with a way on; in the lead\'s, the person is asked', () => {
  each(['git push', 'bash -c "git push"', 'gh pr create', 'git push "origin'], 'deny', '0003-quantity');
  each(['echo "git push"', 'git status'], 'nothing', '0003-quantity');
  const said = git('git push', '/p', '/p', '0003-quantity').permissionDecisionReason;
  assert.match(said, /^This command wasn't run, because it would push\. If it did other work too, run that part by itself\. Nothing was pushed\.[\s\S]*lead/, said);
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

// Claude Code cuts what a hook hands over at 10,000 characters.
const limit = 10000;

test('a task\'s page that would take its text over the limit is listed first to read instead, for its session and its subagents', () => {
  const s = system();
  s.run('start', '3');
  const file = path.join(s.root, 'tasks/0003-quantity.md');
  const page = fs.readFileSync(file, 'utf8');
  const told = (event) => runHook(s, 'place', { hook_event_name: event }, { LEADING_TASK: '0003-quantity' }).additionalContext;
  const room = limit - told('SessionStart').length;
  for (const [pad, whole] of [[room, true], [room + 1, false]]) {
    fs.writeFileSync(file, page + 'x'.repeat(pad));
    for (const event of ['SessionStart', 'SubagentStart']) {
      const text = told(event);
      const said = `${event}, page padded by ${pad}: ${text.length} characters, beginning ${JSON.stringify(text.slice(0, 400))}`;
      assert.ok(text.length <= limit, said);
      if (whole) assert.ok(text.endsWith(page + 'x'.repeat(pad)), said);
      else {
        assert.doesNotMatch(text, /# Orders say how many|xxx/, said);
        assert.match(text, /Read before working: tasks\/0003-quantity\.md, docs\/architecture\.md, /, said);
        assert.match(text, /too long/, said);
      }
    }
  }
});

test('the lead\'s text keeps what comes before the status, and points to the overview for the rest, when the status would take it over the limit', () => {
  const s = system();
  const told = () => runHook(s, 'place', { hook_event_name: 'SessionStart' }).additionalContext;
  const before = told();
  const head = before.slice(0, before.indexOf('Status at'));
  assert.match(head, /sets no lead[\s\S]*templates/);
  s.edit('tasks/0005-price.md', '# Core says what an order costs', `# Core says what an order costs ${'y'.repeat(limit)}`);
  const text = told();
  const said = `${text.length} characters, beginning ${JSON.stringify(text.slice(0, 600))}`;
  assert.ok(text.length <= limit, said);
  assert.ok(text.startsWith(head), said);
  assert.doesNotMatch(text, /Tasks by state|yyy/, said);
  assert.match(text, /tasks\/OVERVIEW\.md/, said);
});

test('the hook refuses a push in a task\'s session and asks in the lead\'s, by LEADING_TASK', () => {
  const s = system();
  const input = { hook_event_name: 'PreToolUse', cwd: s.root, tool_input: { command: 'cd components/store && git push' } };
  assert.strictEqual(runHook(s, 'git', input).permissionDecision, 'ask');
  assert.strictEqual(runHook(s, 'git', input, { LEADING_TASK: '0003-quantity' }).permissionDecision, 'deny');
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
