// In this machine's own session records, is each compaction of a subagent followed by a `SessionStart:compact`
// hook entry? A hook that prints something leaves one, so this needs such a hook to have been set up at the time.
// Prints counts and version numbers only. Usage: node records.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

const root = path.join(os.homedir(), '.claude', 'projects');
const byVersion = new Map();
for (const entry of fs.readdirSync(root, { recursive: true })) {
  if (!entry.split(path.sep).includes('subagents') || !entry.endsWith('.jsonl')) continue;
  const marks = [];
  for (const l of fs.readFileSync(path.join(root, entry), 'utf8').split('\n')) {
    if (!l.includes('"compact_boundary"') && !l.includes('"SessionStart:compact"')) continue;
    let x; try { x = JSON.parse(l); } catch { continue; }
    if (x.subtype === 'compact_boundary') marks.push({ version: x.version });
    else if (x.attachment?.hookName === 'SessionStart:compact') marks.push({ hook: true });
  }
  marks.forEach((m, i) => {
    if (m.hook) return;
    const n = byVersion.get(m.version) ?? [0, 0];
    byVersion.set(m.version, [n[0] + (marks[i + 1]?.hook ? 1 : 0), n[1] + 1]);
  });
}
const all = [...byVersion.values()].reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
console.log(`subagent compactions followed by the hook's entry: ${all[0]} of ${all[1]}`);
for (const [v, [hit, n]] of [...byVersion].sort()) console.log(`  ${v}: ${hit} of ${n}`);
