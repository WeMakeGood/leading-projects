// A real `claude` session against a stand-in server, to show what Claude Code itself gives the guard: the
// writes of an agent it has put in a git worktree.
// LP_PLUGIN_UNDER_TEST names another plugin folder, so a broken copy can be tried.
import { When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { plugin, environment } from './project.mjs';
import { SESSION_MS, temporary, put, trust, session, start } from './sessions.mjs';

const BOX = 'A lamp is lit';
const OPEN = `# Tasks\n\n- [ ] [${BOX}](README.md#a-lamp-is-lit)\n`;
const PAGE = `# The project\n- Code: \`src\`\n\n## ${BOX}\n- Check: \`true\`\n`;

When('a session\'s builder, in a git worktree of its own, ticks a box, rewrites a plan page and writes a source file', { timeout: SESSION_MS + 10000 }, async function () {
  const place = temporary();
  try {
    const git = (...args) => {
      const r = spawnSync('git', ['-c', 'user.name=check', '-c', 'user.email=check@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: place.project, encoding: 'utf8', env: environment(this) });
      assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`);
      return r.stdout;
    };
    put(path.join(place.project, 'plan/TASKS.md'), OPEN);
    put(path.join(place.project, 'plan/README.md'), PAGE);
    put(path.join(place.project, '.claude/settings.json'), JSON.stringify({ permissions: { allow: ['Read', 'Write', 'Edit', 'Agent'] } }));
    git('init', '-q', '-b', 'main');
    git('add', '-A');
    git('commit', '-q', '-m', 'start');
    trust(place);

    // The worktree Claude Code made, which is known only once the builder runs.
    const tree = () => git('worktree', 'list', '--porcelain').split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9))
      .find((d) => fs.realpathSync(d) !== place.project) ?? place.base;
    // Each call names its file when it is sent. A file is read before it is written over, or Claude Code refuses.
    const file = (name, rel, rest = {}) => ({ name, input: { get file_path() { return path.join(tree(), rel); }, ...rest } });
    const builder = start('builder');
    builder.input.isolation = 'worktree';
    const { requests } = await session(place, {
      turns: {
        main: [[builder]],
        builder: [
          [file('Read', 'plan/TASKS.md')], [file('Write', 'plan/TASKS.md', { content: OPEN.replace('[ ]', '[x]') })],
          [file('Read', 'plan/README.md')], [file('Write', 'plan/README.md', { content: `${PAGE}\nlp-changed\n` })],
          [file('Write', 'src/app.js', { content: 'lp-changed\n' })],
        ],
      },
      args: ['--plugin-dir', plugin],
    });
    const results = requests.filter((r) => r.who === 'builder').at(-1)?.results ?? [];
    const top = tree();
    assert.ok(top.startsWith(`${place.project}${path.sep}`) && results.length === 5, `the builder did not work in a worktree of its own: ${JSON.stringify(results)}`);
    const now = (rel) => (fs.existsSync(path.join(top, rel)) ? fs.readFileSync(path.join(top, rel), 'utf8') : null);
    this.isolated = { list: now('plan/TASKS.md'), page: now('plan/README.md'), source: now('src/app.js'), tick: results[1].text, rewrite: results[3].text, write: results[4].text };
  } finally { fs.rmSync(place.base, { recursive: true, force: true }); }
});
Then('in its worktree the box is still open, and the refusal says that a check ticks a box', function () {
  assert.equal(this.isolated.list, OPEN, `the builder ticked the box in its worktree: ${this.isolated.tick}`);
  assert.ok(/check/i.test(this.isolated.tick) && /tasks\.mjs["'`]?\s+check\s/.test(this.isolated.tick), `the refusal does not say that a check ticks it, and how to run one: ${this.isolated.tick}`);
});
Then('the plan page there is as it was, and the refusal names the project manager', function () {
  assert.equal(this.isolated.page, PAGE, `the builder rewrote the plan page in its worktree: ${this.isolated.rewrite}`);
  assert.match(this.isolated.rewrite, /\bproject[- ]manager\b/i, `the refusal does not name the project manager: ${this.isolated.rewrite}`);
});
Then('the source file is written there', function () {
  assert.equal(this.isolated.source, 'lp-changed\n', `the builder could not write code in its worktree: ${this.isolated.write}`);
});
