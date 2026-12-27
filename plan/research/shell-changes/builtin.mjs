// What Claude Code itself tells a hook about the files a shell command changed (`tool_response.bashEditDiff`):
// when it is there at all, and what it lists. Usage: node builtin.mjs [when|what|others]
import fs from 'node:fs';
import path from 'node:path';
import { project, bash, startAgent, diffOf, git } from './session.mjs';

const change = 'echo two >> src/clean.txt';
const post = (r) => r.fired.filter((h) => /^PostToolUse/.test(h.hook_event_name) && h.tool_name === 'Bash');

const cases = {
  // In which permission modes and with which settings is the list there?
  async when() {
    const on = { bashEditDiffEnabled: true };
    const ways = [
      ['default mode, nothing set', {}],
      ['bypassPermissions, nothing set', { args: ['--permission-mode', 'bypassPermissions'] }],
      ['acceptEdits, nothing set', { args: ['--permission-mode', 'acceptEdits'] }],
      ['default, CLAUDE_CODE_BASH_EDIT_DIFF=1 in the shell', { env: { CLAUDE_CODE_BASH_EDIT_DIFF: '1' } }],
      ['default, env var in project settings.json', { settings: { env: { CLAUDE_CODE_BASH_EDIT_DIFF: '1' } } }],
      ['default, bashEditDiffEnabled in project settings.json', { settings: on }],
      ['default, bashEditDiffEnabled in user settings', { user: on, args: ['--setting-sources', 'user,project'] }],
    ];
    for (const [label, { args = [], env = {}, settings, user }] of ways) {
      const p = project();
      const file = p.at('.claude/settings.json');
      if (settings) fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), ...settings }));
      if (user) fs.writeFileSync(path.join(p.project, '..', 'config', 'settings.json'), JSON.stringify(user));
      const r = await p.run({ session: [startAgent()], agent: [bash(change), { text: 'ran' }], env, args: ['--allowedTools', 'Bash', ...args] });
      const h = post(r)[0];
      console.log(`  ${label}: ${h ? diffOf(p, h) : `no hook; ${r.out.slice(0, 200)}`}${h && !h.agent_id ? ' (no agent_id)' : ''}`);
      p.clean();
    }
  },
  // With the list turned on: what does it hold after each kind of command, in a subagent?
  async what() {
    const commands = [
      ['a clean file changed', change],
      ['a file that already had changes, changed again', 'echo three >> src/dirty.txt'],
      ['a new file', 'echo new > src/new.txt'],
      ['a file deleted', 'rm src/gone.txt'],
      ['a file moved', 'mv src/moved.txt src/moved-to.txt'],
      ['changed and put back', 'cp src/back.txt ../kept && echo x >> src/back.txt && cp ../kept src/back.txt'],
      ['rewritten with the same text (formatter)', 'touch src/back.txt && printf "one\\n" > src/back.txt'],
      ['changed and committed in one command', 'echo two >> src/commit.txt && git -c user.name=t -c user.email=t@example.invalid commit -qm c src/commit.txt'],
      ['a file git ignores', 'echo two >> out/ignored.txt'],
      ['git merge that brings in another branch', 'git -c user.name=t -c user.email=t@example.invalid merge -q --no-edit other'],
      ['git checkout of another branch', 'git checkout -q third'],
      ['changed, then the command fails', 'echo four >> src/clean.txt; exit 1'],
      ['run in the background', 'sleep 1; echo five >> src/clean.txt', { run_in_background: true }],
      ['a change in a worktree, made from the main folder', 'echo two >> ../worktree/src/clean.txt'],
    ];
    const p = project();
    // Two branches from the start, each with one file of its own, to merge one and check out the other.
    for (const name of ['other', 'third']) {
      git(p.project, 'checkout', '-qb', name);
      fs.writeFileSync(p.at(`src/${name}.txt`), `${name}\n`);
      git(p.project, 'add', `src/${name}.txt`);
      git(p.project, 'commit', '-qm', name);
      git(p.project, 'checkout', '-q', '-');
    }
    git(p.project, 'worktree', 'add', '-q', path.join(p.project, '..', 'worktree'));
    fs.appendFileSync(p.at('src/dirty.txt'), 'two\n');
    const r = await p.run({ session: [startAgent()], agent: [...commands.map(([, c, more]) => bash(c, more)), { text: 'ran', wait: 2500 }], env: { CLAUDE_CODE_BASH_EDIT_DIFF: '1' }, args: ['--permission-mode', 'bypassPermissions'] });
    const fired = post(r);
    for (const [label, command] of commands) {
      const h = fired.find((x) => x.tool_input.command === command);
      console.log(`  ${label}: ${h ? `${h.hook_event_name === 'PostToolUse' ? '' : `[${h.hook_event_name}] `}${diffOf(p, h)}` : 'no hook'}`);
    }
    console.log('  tool_response of a success:', Object.keys(fired[0].tool_response).join(', '));
    console.log('  fields of a failure:', Object.keys(fired.find((h) => h.hook_event_name === 'PostToolUseFailure')).join(', '));
    p.clean();
  },
  // While an agent's command runs, the session's own command and a program outside Claude Code change other files.
  async others() {
    const p = project();
    const started = path.join(p.project, '..', 'started');
    const person = setInterval(() => {
      if (!fs.existsSync(started)) return;
      clearInterval(person);
      fs.appendFileSync(p.at('src/dirty.txt'), 'by a person\n');
    }, 50);
    const theirs = 'echo session >> src/back.txt';
    const r = await p.run({ session: [startAgent({ run_in_background: true }), { ...bash(theirs), wait: 1500 }, { text: 'waiting', wait: 6000 }], agent: [bash('touch ../started; sleep 4; echo mine >> src/clean.txt'), { text: 'ran' }], env: { CLAUDE_CODE_BASH_EDIT_DIFF: '1' }, args: ['--permission-mode', 'bypassPermissions'] });
    clearInterval(person);
    for (const h of post(r)) console.log(`  the ${h.agent_id ? "agent's command" : "session's command"}: ${diffOf(p, h)}`);
    p.clean();
  },
};

for (const [name, run] of Object.entries(cases)) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  console.log(`== ${name}`);
  await run();
}
