// A project made from the templates as they are has no page status can't read.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readPages } from '../pages.mjs';

const templates = new URL('../../templates/', import.meta.url);

test('a project made straight from the templates reads without a fault', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'templates-'));
  const at = { 'architecture.md': 'docs/architecture.md', 'component.md': 'docs/components/example.md', 'task.md': 'tasks/0001-first.md',
    'iteration.md': 'tasks/iterations/first.md', 'research.md': 'docs/research/1-question/README.md', 'decision.md': 'docs/decisions/1-choice.md',
    'proposal.md': 'docs/proposals/1-idea.md', 'contract.md': 'contracts/order/1.0/README.md', 'stories.md': 'docs/stories.md', 'tools.md': 'tools/README.md',
    'CLAUDE.md': 'CLAUDE.md', 'system.json': 'system.json' };
  assert.deepStrictEqual(fs.readdirSync(templates).sort(), [...Object.keys(at), 'README.md'].sort());
  for (const [from, to] of Object.entries(at)) {
    fs.mkdirSync(path.dirname(path.join(root, to)), { recursive: true });
    fs.copyFileSync(new URL(from, templates), path.join(root, to));
  }
  const pages = readPages(root);
  assert.deepStrictEqual(pages.faults, []);
  assert.deepStrictEqual([pages.components.length, pages.tasks.length, pages.iterations.length, pages.decisions.length], [1, 1, 1, 2]);
});
