// A scratch git project and `claude -p` against the stand-in from the compaction research, for hooks on Bash.
// Uses no model. CLAUDE_BIN=/path/to/claude picks the version.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { scratch } from '../compaction-setting-and-events/standin-usage.mjs';

export const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
export const bash = (command, more = {}) => ({ call: ['Bash', { command, description: 'Run it', ...more }] });
export const startAgent = (more = {}) => ({ call: ['Agent', { description: 'Probe', subagent_type: 'probe', prompt: 'Do it.', run_in_background: false, ...more }] });

export const FILES = { 'src/clean.txt': 'one\n', 'src/dirty.txt': 'one\n', 'src/gone.txt': 'one\n', 'src/moved.txt': 'one\n', 'src/back.txt': 'one\n', 'src/commit.txt': 'one\n', '.gitignore': 'out/\n', 'out/ignored.txt': 'one\n' };

export function project({ files = FILES, repo = true, ...more } = {}) {
  const p = scratch({ window: 0, ...more });
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(p.at(f)), { recursive: true });
    fs.writeFileSync(p.at(f), text);
  }
  if (repo) {
    git(p.project, 'init', '-q');
    git(p.project, 'add', '-A');
    git(p.project, 'commit', '-qm', 'start');
  }
  fs.writeFileSync(p.at('.claude/agents/probe.md'), '---\nname: probe\ndescription: Runs what it is told to.\ntools: Bash, Read\n---\nPROBE-AGENT. Do as told.\n');
  return p;
}

// The paths of bashEditDiff, from the project's folder, in a line.
export function diffOf(p, hook) {
  const d = hook?.tool_response?.bashEditDiff;
  if (!d) return 'no bashEditDiff';
  const rel = (f) => path.relative(p.project, f);
  const list = (k) => d[k]?.length ? `${k}=[${d[k].map(rel).join(', ')}]` : '';
  return [list('changedFiles'), list('createdFiles'), list('deletedFiles'), ...['moreFiles', 'unavailable', 'skipped', 'shared'].map((k) => d[k] ? `${k}=${d[k]}` : '')].filter(Boolean).join(' ') || `empty (${Object.keys(d).join(',')})`;
}
