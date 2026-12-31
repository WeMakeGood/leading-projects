// What the commands share: finding the system, and reading its pages.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findRoot } from '../runner.mjs';
import { readPages, findTask } from '../pages.mjs';
import { makeSystem } from './helpers.mjs';

test('the throwaway system reads with no faults, every task by its number and its name', () => {
  const pages = readPages(makeSystem());
  assert.deepStrictEqual(pages.faults, []);
  assert.deepStrictEqual(pages.tasks.map((t) => [t.fields.id, t.fields.status]),
    [[1, 'done'], [2, 'approved'], [3, 'approved'], [4, 'approved'], [5, 'proposed']]);
  for (const ref of [2, '0002', '0002-greeting', 'greeting']) assert.strictEqual(findTask(pages, ref)?.file, 'tasks/0002-greeting.md');
});

test('a fault is named by page and line, and the rest of the page is still read', () => {
  const root = makeSystem();
  const file = path.join(root, 'tasks/0003-quantity.md');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8')
    .replace('status: approved', 'status: aproved').replace('rests-on: [1]', 'rests-on: [9]'));
  const pages = readPages(root);
  assert.deepStrictEqual(pages.faults.map((f) => [f.file, f.line]), [['tasks/0003-quantity.md', 4], ['tasks/0003-quantity.md', 8]]);
  assert.match(pages.faults[0].message, /status is "aproved"/);
  assert.match(pages.faults[1].message, /rests on 9/);
  const task = findTask(pages, 3);
  assert.strictEqual(task.fields.status, undefined);
  assert.deepStrictEqual(task.fields.components, ['store', 'core']);
});

test('the system is found from below its top folder, and a task\'s copy of it belongs to the one above', () => {
  const root = makeSystem();
  assert.strictEqual(findRoot(path.join(root, 'components/core')), root);
  const copy = path.join(root, 'worktrees/0002-greeting/system');
  fs.mkdirSync(copy, { recursive: true });
  fs.copyFileSync(path.join(root, 'system.json'), path.join(copy, 'system.json'));
  assert.strictEqual(findRoot(copy), root);
  assert.strictEqual(findRoot(os.tmpdir()), null);
});

test('a component in system.json with no page yet, a README.md among the pages, and what the runner writes in tasks/, aren\'t faults', () => {
  const root = makeSystem();
  const system = JSON.parse(fs.readFileSync(path.join(root, 'system.json'), 'utf8'));
  system.components.billing = { repository: 'components/billing', folder: null };
  fs.writeFileSync(path.join(root, 'system.json'), JSON.stringify(system, null, 2));
  const task = path.join(root, 'tasks/0005-price.md');
  fs.writeFileSync(task, fs.readFileSync(task, 'utf8').replace('components: [core]', 'components: [core, billing]')
    .replace('delivers: [core/price]', 'delivers: [core/price, billing/invoice]'));
  for (const dir of ['tasks', 'tasks/iterations', 'docs/components', 'docs/decisions']) {
    fs.writeFileSync(path.join(root, dir, 'README.md'), '# For people\n');
  }
  for (const f of ['OVERVIEW.md', 'LOG.md']) fs.writeFileSync(path.join(root, 'tasks', f), '# Written by the runner\n');
  const pages = readPages(root);
  assert.deepStrictEqual(pages.faults, []);
  assert.ok(!pages.tasks.some((t) => t.name === 'README'));
});
