// Ways a hook could tell which files a command changed: each takes a look before and after, and compares.
// A look is a Map of path (from the top folder) to a signature. Prototypes to measure, not the feature.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const git = (top, args, env) => execFileSync('git', ['-C', top, ...args], { encoding: 'utf8', maxBuffer: 1e9, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'ignore'] });

// Size, times and file number. ctime can't be set back by a program, as mtime can.
export const sig = (s) => `${s.size}.${s.mtimeMs}.${s.ctimeMs}.${s.ino}`;

export function walk(top, rel, into, skip = new Set(['.git', 'node_modules'])) {
  const full = path.join(top, rel);
  let s;
  try { s = fs.lstatSync(full); } catch { return into; }
  if (!s.isDirectory()) return into.set(rel, sig(s));
  for (const e of fs.readdirSync(full, { withFileTypes: true })) {
    if (!skip.has(e.name)) walk(top, rel ? `${rel}/${e.name}` : e.name, into, skip);
  }
  return into;
}

const statusLines = (top) => {
  const out = new Map(), parts = git(top, ['status', '--porcelain', '-z', '--no-renames', '--untracked-files=all']).split('\0');
  for (const p of parts) if (p) out.set(p.slice(3), p.slice(0, 2));
  return out;
};
const head = (top) => git(top, ['rev-parse', 'HEAD']).trim();

export const ways = {
  // git's own status, before and after.
  status: { look: (top) => statusLines(top), changed: diff },
  // status, plus the size and times of every file it lists, plus what differs between the two commits.
  'status+stat': {
    look: (top) => {
      const lines = statusLines(top), at = head(top);
      for (const [f, state] of lines) { try { lines.set(f, `${state} ${sig(fs.lstatSync(path.join(top, f)))}`); } catch { /* deleted */ } }
      return { lines, at };
    },
    changed: (a, b, top) => [...new Set([...diff(a.lines, b.lines), ...(a.at === b.at ? [] : git(top, ['diff', '--name-only', '-z', '--no-renames', a.at, b.at]).split('\0').filter(Boolean))])],
  },
  // A tree of the working files, written through a copy of the index, so that the real one isn't touched.
  tree: {
    look: (top) => {
      const own = git(top, ['rev-parse', '--git-path', 'index']).trim();
      const index = path.join(os.tmpdir(), `lp-index-${process.pid}-${Math.random().toString(36).slice(2)}`);
      fs.copyFileSync(path.resolve(top, own), index);
      try {
        git(top, ['add', '-A'], { GIT_INDEX_FILE: index });
        return git(top, ['write-tree'], { GIT_INDEX_FILE: index }).trim();
      } finally { fs.rmSync(index, { force: true }); }
    },
    changed: (a, b, top) => git(top, ['diff-tree', '-r', '--name-only', '--no-renames', '-z', a, b]).split('\0').filter(Boolean),
  },
  // The size and times of every file in the folder, git or no git. .git and node_modules are passed over.
  'stat all': { look: (top) => walk(top, '', new Map()), changed: diff },
  // The same, of only the files the lock covers: `covered` is a list of files and folders.
  'stat covered': { look: (top, covered) => covered.reduce((into, rel) => walk(top, rel, into), new Map()), changed: diff },
  // As 'stat covered', but a file whose size or times changed counts only if its content did too.
  'covered+hash': {
    look: (top, covered) => {
      const out = covered.reduce((into, rel) => walk(top, rel, into), new Map());
      for (const [f] of out) out.set(f, createHash('sha256').update(fs.readFileSync(path.join(top, f))).digest('hex'));
      return out;
    },
    changed: diff,
  },
};

// Every path that one look has and the other hasn't, or has differently.
export function diff(a, b) {
  return [...new Set([...a.keys(), ...b.keys()])].filter((f) => a.get(f) !== b.get(f));
}
