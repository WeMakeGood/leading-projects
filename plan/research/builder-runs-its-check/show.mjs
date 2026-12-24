// The session as text: what the builder ran, what came back and what it said, with paths and ids taken out.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const work = process.argv[2];
const clean = (s) => String(s).split(work).join('{work}').split(os.homedir()).join('~')
  .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '{id}')
  .split(os.userInfo().username).join('{user}');
const cut = (s, n) => (s.length > n ? `${s.slice(0, n)} [cut ${s.length - n}]` : s);
const out = [];
for (const l of fs.readFileSync(path.join(work, 'raw.jsonl'), 'utf8').split('\n').filter(Boolean)) {
  const e = JSON.parse(l);
  if (e.type === 'system' && e.subtype === 'init') out.push(`== session: model ${e.model}, permission mode ${e.permissionMode}, version ${e.claude_code_version}, agents ${e.agents?.filter((a) => a.startsWith('leading')).join(' ')}`);
  for (const c of e.type === 'assistant' || e.type === 'user' ? [e.message.content].flat() : []) {
    if (c.type === 'text' && e.type === 'assistant') out.push(`\n== said\n${c.text}`);
    if (c.type === 'tool_use') out.push(`\n== ${c.name}\n${cut(c.name === 'Bash' ? c.input.command : JSON.stringify(c.input, null, 1), 4000)}`);
    if (c.type === 'tool_result') out.push(`-- ${c.is_error ? 'error' : 'result'}\n${cut(typeof c.content === 'string' ? c.content : c.content.map((x) => x.text).join('\n'), 1500)}`);
  }
  if (e.type === 'result') out.push(`\n== end: ${e.subtype}, ${e.num_turns} turns, ${Math.round(e.duration_ms / 1000)} s, permission refusals ${e.permission_denials?.length ?? 0}`);
}
const err = fs.readFileSync(path.join(work, 'err.txt'), 'utf8').trim();
if (err) out.push(`\n== stderr\n${err}`);
console.log(clean(out.join('\n')));
