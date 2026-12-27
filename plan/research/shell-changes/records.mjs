// How often another agent wrote a file of the project while an agent's shell command ran, counted from this
// repository's own session records on this machine. Prints counts only. Usage: node records.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url)).replace(/\/$/, '');
const records = path.join(os.homedir(), '.claude', 'projects', root.replace(/[^a-zA-Z0-9]/g, '-'));
const files = fs.readdirSync(records, { recursive: true }).filter((f) => f.endsWith('.jsonl'));
// The rules of guard-reading: whose change a path would be taken for.
const isCheck = (rel) => /(^|\/)(checks|tests?|__tests__)\/|\.feature$|\.(test|spec)\.|_test\./.test(rel);
const looks = {
  builder: (rel) => !rel.startsWith('plan/') && !isCheck(rel),
  verifier: (rel) => !rel.startsWith('plan/research/') && isCheck(rel),
  'project-manager': (rel) => rel.startsWith('plan/design/'),
};

const calls = [], seen = new Set();
for (const file of files) {
  const actor = file.replace(/\.jsonl$/, ''); // a session, or one agent of one
  const meta = path.join(records, `${actor}.meta.json`);
  const type = fs.existsSync(meta) ? JSON.parse(fs.readFileSync(meta, 'utf8')).agentType ?? '' : 'session';
  const open = new Map();
  for (const line of fs.readFileSync(path.join(records, file), 'utf8').split('\n')) {
    if (!line.includes('"tool_use')) continue;
    const entry = JSON.parse(line), at = Date.parse(entry.timestamp);
    if (entry.type !== 'assistant' && entry.type !== 'user') continue; // the other rows repeat the conversation
    for (const b of [entry.message?.content].flat()) {
      if (b?.type === 'tool_use' && !seen.has(b.id)) {
        seen.add(b.id);
        open.set(b.id, { actor, type, tool: b.name, input: b.input, from: at });
      } else if (b?.type === 'tool_result' && open.has(b.tool_use_id)) {
        calls.push({ ...open.get(b.tool_use_id), to: at, failed: !!b.is_error });
        open.delete(b.tool_use_id);
      }
    }
  }
}

const inProject = (f) => typeof f === 'string' && f.startsWith(`${root}/`) ? f.slice(root.length + 1).replace(/^\.claude\/worktrees\/[^/]+\//, '') : null;
const writes = calls.filter((c) => /^(Write|Edit)$/.test(c.tool) && !c.failed).map((c) => ({ ...c, rel: inProject(c.input?.file_path) })).filter((c) => c.rel !== null);
const shells = calls.filter((c) => c.tool === 'Bash');
const pct = (n, of) => `${n} (${of ? (100 * n / of).toFixed(1) : 0}%)`;
const at = (list, q) => (list.sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(q * list.length))] / 1000).toFixed(1);

console.log(`Records: ${files.length}. Shell commands: ${shells.length}. File-tool writes in the project: ${writes.length}.`);
const days = calls.map((c) => c.from).sort((a, b) => a - b);
console.log(`From ${new Date(days[0]).toISOString().slice(0, 10)} to ${new Date(days.at(-1)).toISOString().slice(0, 10)}.\n`);

const report = (label, mine, theirs) => {
  if (!mine.length) return console.log(`${label}: no shell commands`);
  const long = mine.map((c) => c.to - c.from);
  const during = (list, c) => list.some((o) => o.actor !== c.actor && o.from <= c.to && o.to >= c.from);
  const written = mine.filter((c) => during(theirs ? writes.filter((w) => theirs(w.rel)) : writes, c)).length;
  const beside = mine.filter((c) => during(shells, c)).length;
  console.log(`${label}: ${mine.length} commands; seconds p50 ${at([...long], 0.5)}, p90 ${at([...long], 0.9)}, p99 ${at([...long], 0.99)}`);
  console.log(`  another wrote ${theirs ? 'a file this role is looked at for' : 'a file'} meanwhile: ${pct(written, mine.length)}; another's shell command ran meanwhile: ${pct(beside, mine.length)}`);
};
report('All agents', shells.filter((c) => c.type !== 'session'), null);
for (const role of Object.keys(looks)) report(role, shells.filter((c) => c.type === `leading-projects:${role}`), looks[role]);
// The longer a command runs, the likelier that another writes meanwhile.
for (const [label, from, to] of [['under 2 s', 0, 2000], ['2 to 30 s', 2000, 30000], ['over 30 s', 30000, Infinity]]) {
  for (const role of ['builder', 'verifier']) {
    const mine = shells.filter((c) => c.type === `leading-projects:${role}` && c.to - c.from >= from && c.to - c.from < to);
    const n = mine.filter((c) => writes.some((w) => w.actor !== c.actor && looks[role](w.rel) && w.from <= c.to && w.to >= c.from)).length;
    console.log(`${role}, commands ${label}: ${mine.length}; a looked-at file written by another meanwhile: ${pct(n, mine.length)}`);
  }
}
report('The main session', shells.filter((c) => c.type === 'session'), null);
