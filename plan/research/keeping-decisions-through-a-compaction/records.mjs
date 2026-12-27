// The shape of entries in Claude Code's session records: field names and the values the program sets,
// never anything anyone typed. Usage: node records.mjs         (counts of shapes in your own ~/.claude/projects)
//        node records.mjs sizes   (how big compacted sessions' records are, numbers only)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

// Tags the program itself wraps a message in. Any other opening is counted as text, unnamed.
const TAGS = ['task-notification', 'cross-session-message', 'command-name', 'command-message', 'local-command-stdout', 'local-command-caveat', 'bash-input', 'bash-stdout', 'system-reminder', 'pasted_content', 'ide_opened_file', 'ide_selection'];
const word = (v) => (typeof v === 'string' && /^[\w-]{1,30}$/.test(v) ? v : v === undefined ? undefined : typeof v);

export function shape(e) {
  const c = e.message?.content ?? e.content ?? e.attachment?.prompt;
  const first = typeof c === 'string' ? c : Array.isArray(c) ? c.find((b) => b.type === 'text')?.text : undefined;
  const tag = TAGS.find((t) => first?.trimStart().startsWith(`<${t}`));
  return [
    e.type + (e.subtype ? `/${word(e.subtype)}` : ''),
    e.attachment && `attachment=${word(e.attachment.type)}`,
    e.operation && `operation=${word(e.operation)}`,
    e.attachment?.commandMode && `commandMode=${word(e.attachment.commandMode)}`,
    (e.origin ?? e.attachment?.origin) && `origin=${word((e.origin ?? e.attachment.origin).kind)}`,
    e.promptSource && `promptSource=${word(e.promptSource)}`,
    e.isMeta && 'isMeta',
    e.isSidechain && 'isSidechain',
    e.isCompactSummary && 'isCompactSummary',
    e.toolUseResult?.answers && 'toolUseResult.answers',
    e.type === 'user' && (typeof c === 'string' ? 'text' : `[${[...new Set((c ?? []).map((b) => word(b.type)))]}]`),
    tag && `<${tag}>`,
  ].filter(Boolean).join(' ');
}

export function files(root) {
  return fs.existsSync(root) ? fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(root, f)) : [];
}

const root = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');

// For each session that was compacted: the record's size, and the length of what is marked as the person's.
function sizes() {
  const rows = [];
  for (const file of files(root).filter((f) => !f.includes('subagents'))) {
    const text = fs.readFileSync(file, 'utf8');
    if (!text.includes('"isCompactSummary":true')) continue;
    let typed = 0, messages = 0;
    for (const line of text.split('\n')) {
      let e;
      try { e = JSON.parse(line); } catch { continue; }
      if ((e.origin ?? e.attachment?.origin)?.kind !== 'human') continue;
      const c = e.message?.content ?? e.attachment?.prompt;
      typed += (typeof c === 'string' ? c : (c ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('')).length;
      messages++;
    }
    if (messages) rows.push([fs.statSync(file).size, typed, messages]);
  }
  console.log('compacted session records with messages marked as the person\'s:', rows.length);
  ['record bytes', 'characters from the person', 'messages'].forEach((name, i) => {
    const v = rows.map((r) => r[i]).sort((a, b) => a - b), at = (f) => v[Math.floor((v.length - 1) * f)];
    console.log(`  ${name}: median ${at(0.5)}, largest ${at(1)}`);
  });
}

if (import.meta.filename === process.argv[1] && process.argv[2] === 'sizes') sizes();
else if (import.meta.filename === process.argv[1]) {
  const counts = new Map(), versions = new Map();
  for (const file of files(root)) {
    for await (const line of readline.createInterface({ input: fs.createReadStream(file) })) {
      let e;
      try { e = JSON.parse(line); } catch { continue; }
      const mine = e.type === 'user' || e.type === 'queue-operation' || e.attachment?.type === 'queued_command';
      if (!mine) continue;
      const key = shape(e);
      counts.set(key, (counts.get(key) ?? 0) + 1);
      if (e.version) { const v = versions.get(key) ?? new Set(); v.add(e.version); versions.set(key, v); }
    }
  }
  const order = (a, b) => a.localeCompare(b, 'en', { numeric: true });
  for (const [key, n] of [...counts].sort((a, b) => b[1] - a[1])) {
    if (n < 5) continue;
    const v = [...(versions.get(key) ?? [])].sort(order);
    console.log(`${String(n).padStart(7)}  ${key}${v.length ? `   (${v[0]} to ${v.at(-1)})` : ''}`);
  }
}
