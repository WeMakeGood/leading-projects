// save: commits docs/, contracts/, tasks/ and tools/ and nothing else, and says what moved,
// was split or went away, which links broke, and what git ignores.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeSystem, git } from './helpers.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const runner = path.join(here, '..', 'runner.mjs');

// Git as someone working in the system has it, cut off from this computer's own config and hooks, for save itself.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_') && k !== 'NODE_TEST_CONTEXT'));
Object.assign(env, { GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Tester', GIT_AUTHOR_EMAIL: 'tester@example.com', GIT_COMMITTER_NAME: 'Tester', GIT_COMMITTER_EMAIL: 'tester@example.com' });
const save = (root, ...args) => {
  const r = spawnSync(process.execPath, [runner, 'save', ...args], { cwd: root, env, encoding: 'utf8' });
  return { ...r, out: r.stdout + r.stderr };
};
const write = (root, file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
const read = (root, file) => fs.readFileSync(path.join(root, file), 'utf8');
// The line of .gitignore that holds a rule, as git names it.
const ruleLine = (root, rule) => read(root, '.gitignore').split('\n').indexOf(rule) + 1;
const section = (out, title) => (out.split(`\n${title}\n`)[1] || '').split('\n\n')[0].split('\n').map((l) => l.trim()).filter(Boolean);

// Catches: a move, a removal or a rename with changes named wrongly or not at all; a change outside
// the four folders committed, unstaged or not mentioned; a link to a moved page not named.
test('a page moved, one removed and one renamed with changes are each named; a change elsewhere is left alone and mentioned; a broken link is named', () => {
  const root = makeSystem();
  fs.renameSync(path.join(root, 'tasks/0002-greeting.md'), path.join(root, 'tasks/0002-greet.md'));
  fs.rmSync(path.join(root, 'docs/proposals/1-gift-orders.md'));
  write(root, 'docs/components/handler.md', read(root, 'docs/components/core.md').replace('# Core', '# Handler') + '\nOne more line.\n');
  fs.rmSync(path.join(root, 'docs/components/core.md'));
  write(root, 'CLAUDE.md', read(root, 'CLAUDE.md') + '\nA note, not saved.\n');
  write(root, 'staged.txt', 'staged, not saved\n');
  git(root, 'add', 'staged.txt');

  const r = save(root, 'Rename core and the greeting task');
  assert.strictEqual(r.status, 0, r.out);
  assert.deepStrictEqual(section(r.out, 'Moved:'), [
    'docs/components/core.md → docs/components/handler.md, with changes',
    'tasks/0002-greeting.md → tasks/0002-greet.md']);
  assert.deepStrictEqual(section(r.out, 'Went away:'), ['docs/proposals/1-gift-orders.md']);
  assert.deepStrictEqual(section(r.out, 'Links the change broke:'), [
    'docs/architecture.md:10 links to components/core.md, which doesn\'t work now: docs/components/core.md moved to docs/components/handler.md; from here it is components/handler.md']);
  assert.match(r.out, /outside docs\/, contracts\/, tasks\/ and tools\/:\n {2}CLAUDE\.md, changed\n {2}staged\.txt, new, staged/);
  assert.match(r.out, /Saved as \w+: Rename core and the greeting task\n$/);

  // Only the four folders are in the commit; what was outside is as it was, staged or not.
  assert.deepStrictEqual(git(root, 'show', '--no-renames', '--name-only', '--format=', 'HEAD').trim().split('\n').sort(), [
    'docs/components/core.md', 'docs/components/handler.md', 'docs/proposals/1-gift-orders.md',
    'tasks/0002-greet.md', 'tasks/0002-greeting.md']);
  assert.strictEqual(git(root, 'log', '-1', '--format=%B').trim(), 'Rename core and the greeting task');
  assert.strictEqual(git(root, 'status', '--porcelain'), ' M CLAUDE.md\nA  staged.txt\n');
});

// Catches: a split taken for a move, or the part left behind not counted; a page moved
// whose own relative links no longer reach, not named.
test('a page split in two, or with part kept, is named as split; a moved page\'s own links are checked from its new place', () => {
  const root = makeSystem();
  const research = read(root, 'docs/research/1-how-a-price-is-found/README.md');
  const [head, options] = research.split('## Spikes');
  write(root, 'docs/research/1-how-a-price-is-found/README.md', head);
  write(root, 'docs/research/1-how-a-price-is-found/spikes.md', `# Spikes and options\n\n## Spikes${options}`);
  const arch = read(root, 'docs/architecture.md');
  const [goal, rest] = arch.split('## Components');
  fs.rmSync(path.join(root, 'docs/architecture.md'));
  write(root, 'docs/goal.md', goal);
  write(root, 'docs/notes/components.md', `## Components${rest}`);

  const r = save(root, 'Split the architecture and the research question');
  assert.strictEqual(r.status, 0, r.out);
  assert.deepStrictEqual(section(r.out, 'Split:'), [
    'docs/architecture.md → docs/goal.md, with changes, docs/notes/components.md, with changes',
    'docs/research/1-how-a-price-is-found/README.md → docs/research/1-how-a-price-is-found/README.md (what stayed), docs/research/1-how-a-price-is-found/spikes.md, with changes']);
  assert.deepStrictEqual(section(r.out, 'Moved:'), []);
  assert.deepStrictEqual(section(r.out, 'Went away:'), []);
  // The part moved a folder down, so its links to the component pages and the contract are one level off.
  const broken = section(r.out, 'Links the change broke:');
  assert.deepStrictEqual(broken.map((b) => b.split(' which')[0]), [
    'docs/notes/components.md:5 links to components/store.md,',
    'docs/notes/components.md:6 links to components/core.md,',
    'docs/notes/components.md:10 links to ../contracts/order/1.0.0/order.schema.json,']);
  assert.match(broken[0], /from here it is \.\.\/components\/store\.md$/);
});

// Catches: a page git ignores left out without a word, or committed anyway.
test('a page in the four folders that git ignores is named with its rule, and isn\'t committed', () => {
  const root = makeSystem();
  write(root, '.gitignore', `${read(root, '.gitignore')}private/\n*.log\n`);
  git(root, 'commit', '-qam', 'Ignore private folders and logs');
  write(root, 'docs/private/notes.md', '# Private\n');
  write(root, 'tools/run.log', 'a log\n');
  write(root, 'docs/stories.md', `${read(root, 'docs/stories.md')}3. A story more.\n`);

  const r = save(root, 'Add a story');
  assert.strictEqual(r.status, 0, r.out);
  assert.deepStrictEqual(section(r.out, 'Left out, because git ignores them (each with the rule that does):'), [
    `docs/private/: .gitignore line ${ruleLine(root, 'private/')}, private/`, `tools/run.log: .gitignore line ${ruleLine(root, '*.log')}, *.log`]);
  assert.deepStrictEqual(git(root, 'show', '--no-renames', '--name-only', '--format=', 'HEAD').trim().split('\n'), ['docs/stories.md']);
});

// Catches: the report given only after the commit, so that a failed or interrupted commit loses it;
// a failed commit not said plainly.
test('when the commit fails, it says nothing was saved, and saving again names the same moves', () => {
  const root = makeSystem();
  fs.renameSync(path.join(root, 'tasks/0005-price.md'), path.join(root, 'tasks/0005-pricing.md'));
  const hook = path.join(root, '.git/hooks/pre-commit');
  fs.writeFileSync(hook, '#!/bin/sh\necho "the hook refuses" >&2\nexit 1\n', { mode: 0o755 });
  const head = git(root, 'rev-parse', 'HEAD');

  const failed = save(root, 'Rename the price task');
  assert.notStrictEqual(failed.status, 0);
  assert.match(failed.out, /tasks\/0005-price\.md → tasks\/0005-pricing\.md/);
  assert.match(failed.out, /nothing was saved[\s\S]*the hook refuses/);
  assert.strictEqual(git(root, 'rev-parse', 'HEAD'), head);

  fs.rmSync(hook);
  const again = save(root, 'Rename the price task');
  assert.strictEqual(again.status, 0, again.out);
  assert.deepStrictEqual(section(again.out, 'Moved:'), ['tasks/0005-price.md → tasks/0005-pricing.md']);
  assert.notStrictEqual(git(root, 'rev-parse', 'HEAD'), head);
});

// Catches: a commit made with no message, or a link already broken blamed on this change, or
// a save with nothing in it.
test('it refuses without a message, names only links this change broke, and says when there is nothing to save', () => {
  const root = makeSystem();
  write(root, 'docs/stories.md', `${read(root, 'docs/stories.md')}\nSee [the old list](old-list.md).\n`);
  git(root, 'commit', '-qam', 'A link that was broken already');
  write(root, 'docs/stories.md', `${read(root, 'docs/stories.md')}\nAnd [a new one](new-list.md), and [the goal](architecture.md#goal).\n`);

  const refused = save(root);
  assert.strictEqual(refused.status, 2);
  assert.match(refused.out, /no message was given/);
  assert.match(git(root, 'status', '--porcelain'), /M docs\/stories\.md/);

  const r = save(root, 'Link the goal');
  assert.strictEqual(r.status, 0, r.out);
  assert.deepStrictEqual(section(r.out, 'Links the change broke:').map((b) => b.split(', which')[0]), [
    'docs/stories.md:10 links to new-list.md', 'docs/stories.md:10 links to architecture.md#goal']);

  const none = save(root, 'Again');
  assert.strictEqual(none.status, 0, none.out);
  assert.match(none.out, /^Nothing to save/);
  assert.strictEqual(git(root, 'log', '-1', '--format=%s').trim(), 'Link the goal');
});

// Catches: a page that went into one already there, or out of the four folders, called gone; a page
// written from the same form taken for a move; a footnote taken for a link; a renamed heading given
// back as its own fix; a staged move into the four folders listed as not saved.
test('a page can go into one that was there, or out of the four folders; one written from the same form, a footnote and a renamed heading are told apart', () => {
  const root = makeSystem();
  write(root, 'docs/components/store.md', read(root, 'docs/components/store.md') + read(root, 'docs/proposals/1-gift-orders.md') +
    '\nSee [what is always true](core.md#always-true).\n');
  fs.rmSync(path.join(root, 'docs/proposals/1-gift-orders.md'));
  fs.mkdirSync(path.join(root, 'archive'));
  fs.renameSync(path.join(root, 'docs/stories.md'), path.join(root, 'archive/stories.md'));
  write(root, 'docs/components/core.md', read(root, 'docs/components/core.md').replace('## Always true', '## Always so') +
    '\nA note.[^1]\n\n[^1]: See the notes on plans.\n');
  write(root, 'draft.md', 'A draft\n');
  git(root, 'add', 'draft.md');
  git(root, 'commit', '-qm', 'A draft');
  git(root, 'mv', 'draft.md', 'docs/draft.md');

  const r = save(root, 'Fold the proposal in, and archive the stories');
  assert.strictEqual(r.status, 0, r.out);
  assert.deepStrictEqual(section(r.out, 'Moved:'), [
    'docs/proposals/1-gift-orders.md → docs/components/store.md, which was there already',
    'docs/stories.md → archive/stories.md, which save doesn\'t keep: it is outside docs/, contracts/, tasks/ and tools/']);
  assert.deepStrictEqual(section(r.out, 'Links the change broke:'), [
    `docs/components/store.md:${read(root, 'docs/components/store.md').trimEnd().split('\n').length} links to core.md#always-true, which doesn't work now: docs/components/core.md has no heading that makes #always-true`]);
  assert.deepStrictEqual(section(r.out, 'Not saved, and left as they are, because they are outside docs/, contracts/, tasks/ and tools/:'), [
    'draft.md, removed, staged as moved to docs/draft.md', 'archive/, new']);
  assert.match(git(root, 'show', '--no-renames', '--name-status', '--format=', 'HEAD'), /A\tdocs\/draft\.md/);

  // A research question taken away, and a new one written from the same form, are not a move.
  git(root, 'rm', '-rq', 'docs/research/1-how-a-price-is-found');
  write(root, 'docs/research/2-gift-wrap/README.md', '---\nstatus: open\naffects: [store/order]\n---\n# How is a gift wrapped?\n\n' +
    '## Parameters\n\nApproved.\n\n| | What must be true | How it is measured | If it isn\'t |\n| --- | --- | --- | --- |\n| 1 | A wrap is chosen | By hand | None |\n\n## Spikes\n\n## Options\n\n1. Paper.\n');
  const again = save(root, 'Drop the price question, and ask about wrapping');
  assert.deepStrictEqual(section(again.out, 'Moved:'), []);
  assert.deepStrictEqual(section(again.out, 'Went away:'), [
    'docs/research/1-how-a-price-is-found/README.md', 'docs/research/1-how-a-price-is-found/spikes/prices-in-code.js']);
});

// Catches: a merge's conflicts marked resolved by saving, or a repository inside the four folders
// committed as a pointer without its files.
test('it refuses, touching nothing, in the middle of a merge, or with a repository of its own inside the folders', () => {
  const root = makeSystem();
  git(root, 'checkout', '-qb', 'other');
  write(root, 'docs/stories.md', read(root, 'docs/stories.md') + 'one\n');
  git(root, 'commit', '-qam', 'one');
  git(root, 'checkout', '-q', 'main');
  write(root, 'docs/stories.md', read(root, 'docs/stories.md') + 'two\n');
  git(root, 'commit', '-qam', 'two');
  spawnSync('git', ['merge', '-q', 'other'], { cwd: root, env });
  const merging = save(root, 'Save during a merge');
  assert.strictEqual(merging.status, 1);
  assert.match(merging.out, /in the middle of a merge, with docs\/stories\.md still in conflict[\s\S]*git merge --abort[\s\S]*Nothing was saved/);
  assert.strictEqual(git(root, 'status', '--porcelain'), 'UU docs/stories.md\n');
  git(root, 'merge', '--abort');

  const head = git(root, 'rev-parse', 'HEAD');
  fs.mkdirSync(path.join(root, 'tools/demo'));
  git(path.join(root, 'tools/demo'), 'init', '-q');
  write(root, 'tools/demo/a.js', '// a tool\n');
  git(path.join(root, 'tools/demo'), 'add', 'a.js');
  git(path.join(root, 'tools/demo'), 'commit', '-qm', 'a');
  const nested = save(root, 'Save a repository inside tools');
  assert.strictEqual(nested.status, 1);
  assert.match(nested.out, /tools\/demo is a git repository of its own[\s\S]*Nothing was saved/);
  assert.strictEqual(git(root, 'rev-parse', 'HEAD'), head);
});

// Catches: the overview committed, or named among what git ignores on every save.
test('tasks/OVERVIEW.md is never saved or named, whether the project ignores it or not', () => {
  for (const ignoresIt of [true, false]) {
    const root = makeSystem();
    if (ignoresIt) {
      write(root, '.gitignore', `${read(root, '.gitignore')}/tasks/OVERVIEW.md\n`);
      git(root, 'commit', '-qam', 'Ignore the overview');
    }
    write(root, 'tasks/OVERVIEW.md', '# Overview\n\nWritten by status.\n');
    write(root, 'docs/stories.md', `${read(root, 'docs/stories.md')}3. A story more.\n`);
    const r = save(root, 'Add a story');
    assert.strictEqual(r.status, 0, r.out);
    assert.doesNotMatch(r.out, /OVERVIEW/);
    assert.deepStrictEqual(git(root, 'show', '--no-renames', '--name-only', '--format=', 'HEAD').trim().split('\n'), ['docs/stories.md']);
    assert.strictEqual(git(root, 'ls-files', 'tasks/OVERVIEW.md'), '');
  }
});

// Catches: a line moved between two pages that both stay called a split; a hidden page that git
// ignores left unnamed along with a file browser's hidden files.
test('a line moved between pages that both stay is no split, and a hidden page git ignores is named but a hidden file isn\'t', () => {
  const root = makeSystem();
  write(root, '.gitignore', `${read(root, '.gitignore')}.*\n`);
  git(root, 'commit', '-qam', 'Ignore hidden files');
  const line = '- Core still takes an order of 1.0.0, which has no quantity.\n';
  write(root, 'tasks/0003-quantity.md', read(root, 'tasks/0003-quantity.md').replace(line, ''));
  write(root, 'tasks/0005-price.md', read(root, 'tasks/0005-price.md') + `\n${line}`);
  write(root, 'docs/.draft.md', '# A draft\n');
  write(root, 'docs/.DS_Store', 'x');
  const r = save(root, 'Move a line');
  assert.strictEqual(r.status, 0, r.out);
  assert.deepStrictEqual(section(r.out, 'Split:'), []);
  assert.deepStrictEqual(section(r.out, 'Left out, because git ignores them (each with the rule that does):'), [`docs/.draft.md: .gitignore line ${ruleLine(root, '.*')}, .*`]);
});
