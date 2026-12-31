// What start refuses, saying why and what to do, and making nothing.
// Against a throwaway system with real git, and a stand-in that records what Claude Code was asked.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { system, assertStarted, git, runner } from './task-system.mjs';

// Each refusal: what is changed in a made system, the task, and what the refusal says.
const refusals = [
  ['a proposed task', () => {}, '5', /proposed, not approved/],
  ['a task out of time', (s) => s.edit('tasks/iterations/1-greet-and-count.md', '2099-12-31T23:59Z', '2026-01-02T00:00Z', 'End it'), '2', /out of time[\s\S]*more time/],
  ['a task that isn\'t there', () => {}, '9', /no task "9"[\s\S]*0002-greeting/],
];
for (const [what, change, task, says] of refusals) {
  test(`start refuses ${what}, says why and what to do, and makes nothing`, () => {
    const s = system();
    change(s);
    const before = git(s.root, 'rev-parse', 'HEAD');
    const r = s.run('start', task);
    assert.strictEqual(r.code, 1, r.out);
    assert.match(r.err, says);
    assert.match(r.err, /What to do: \S/);
    assert.ok(!fs.existsSync(path.join(s.root, 'worktrees')) || fs.readdirSync(path.join(s.root, 'worktrees')).length === 0);
    assert.deepStrictEqual(s.opened(), []);
    assert.strictEqual(git(s.root, 'rev-parse', 'HEAD'), before);
  });
}

// What start says and goes on with: the lead weighs it.
const notes = [
  ['a task resting on one not merged', (s) => s.edit('tasks/0001-plan-in-orders.md', 'status: done', 'status: running', 'Reopen 1'), '2', /rests on task 0001-plan-in-orders, which is running/],
  ['a component whose page isn\'t approved', (s) => s.edit('docs/components/store.md', 'status: approved', 'status: proposed', 'Unapprove'), '3', /store's design page is proposed/],
  ['a capability an open question affects', (s) => s.edit('docs/research/1-how-a-price-is-found/README.md', 'affects: [core/price]', 'affects: [core/price, core/greet]', 'Widen'), '2', /core\/greet is affected by [^\n]*1-how-a-price-is-found/],
  ['existing code nobody has run', (s) => s.edit('docs/components/core.md', 'existing-code: none', 'existing-code: not-run', 'Old code'), '2', /core has existing code that nobody has run/],
  ['a capability to come with no answer for what it needs now', (s) => s.edit('docs/components/core.md', 'unanswered: []', 'unanswered: [price]', 'Unanswered'), '2', /what they need now: price/],
  ['an iteration whose end can\'t be read', (s) => s.edit('tasks/iterations/1-greet-and-count.md', '2099-12-31T23:59Z', '2099-12-31', 'No time zone'), '2', /no end that can be read/],
];
for (const [what, change, task, says] of notes) {
  test(`start says ${what}, and starts the task`, () => {
    const s = system();
    change(s);
    const r = s.run('start', task);
    assert.strictEqual(r.code, 0, r.err);
    assert.match(r.out, says);
    assert.strictEqual(s.opened().length, 1);
  });
}

test('a page changed after it was approved starts, with the change in the commit that marks it running', () => {
  const s = system();
  s.edit('tasks/0002-greeting.md', '"Thank you: "', '"Thanks: "');
  const r = s.run('start', '2');
  assert.strictEqual(r.code, 0, r.err);
  assert.strictEqual(git(s.root, 'status', '--porcelain'), '');
  assert.match(git(s.root, 'show', 'HEAD'), /\+- Core puts "Thanks: "/);
});

test('two repositories with the same last folder are refused before anything is made', () => {
  const s = system();
  fs.mkdirSync(path.join(s.root, 'other'));
  fs.renameSync(path.join(s.root, 'components/store'), path.join(s.root, 'other/core'));
  s.edit('system.json', '"repository": "components/store"', '"repository": "other/core"', 'Move store');
  const r = s.run('start', '3');
  assert.strictEqual(r.code, 1);
  assert.match(r.err, /would share the branch folder worktrees\/0003-quantity\/core[\s\S]*What to do:/);
  assert.ok(!fs.existsSync(path.join(s.root, 'worktrees')));
});
