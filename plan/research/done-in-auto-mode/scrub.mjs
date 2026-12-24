// Saves a run's hook log and the session's own messages, with home and temporary paths and ids replaced.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [work, to] = process.argv.slice(2);
const ids = new Map();
const scrub = (s) => s
  .replaceAll(fs.realpathSync(work), '<project>').replaceAll(work, '<project>')
  .replace(/[^"\s]*\.claude\/projects\/[^/"\s]+/g, '<sessions>')
  .replaceAll(path.resolve(import.meta.dirname, '../../..'), '<repo>')
  .replaceAll(os.homedir(), '<home>')
  .replaceAll(os.userInfo().username, '<user>')
  .replace(/(\/private)?\/(tmp|var\/folders)\/[^"\s\\]+/g, '<tmp>')
  .replace(/toolu_\w+|msg_\w+|req_\w+|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|\ba[0-9a-f]{16}\b/g, (m) => { if (!ids.has(m)) ids.set(m, `<id${ids.size + 1}>`); return ids.get(m); });
const lines = (f) => fs.existsSync(path.join(work, f)) ? fs.readFileSync(path.join(work, f), 'utf8').split('\n').filter(Boolean) : [];
const keep = ({ uuid, session_id, parent_uuid, ...x }) => x;
const hooks = lines('hooks.jsonl').map((l) => { const o = JSON.parse(l); delete o.input.session_id; delete o.input.prompt_id;
  if (o.seen?.lines_with_TRIAL_REFUSAL) o.seen.lines_with_TRIAL_REFUSAL = o.seen.lines_with_TRIAL_REFUSAL.map((t) => ({ type: t.type, attachment: t.attachment?.type, isMeta: t.isMeta, content: t.message?.content ?? t.attachment }));
  return o; });
const said = [];
for (const l of lines('stream.jsonl')) {
  const o = JSON.parse(l);
  if (o.type === 'system' && o.subtype === 'init') said.push({ type: 'init', model: o.model, permissionMode: o.permissionMode, version: o.claude_code_version, apiKeySource: o.apiKeySource });
  else if (o.type === 'assistant' || o.type === 'user') { const c = o.message.content; said.push({ who: o.parent_tool_use_id ? 'subagent' : 'main', type: o.type, content: Array.isArray(c) ? c.filter((b) => b.type !== 'thinking') : c }); }
  else if (o.type === 'result') said.push({ type: 'result', subtype: o.subtype, num_turns: o.num_turns, result: o.result });
  else if (o.type === 'system' && !['thinking_tokens', 'hook_started', 'hook_progress'].includes(o.subtype)) said.push(keep(o));
}
// Long strings, such as a listing an agent printed, are cut.
const cut = (k, v) => (typeof v === 'string' && v.length > 700 ? `${v.slice(0, 300)} ... [cut]` : v);
for (const [name, list] of [['hooks', hooks], ['session', said]]) fs.writeFileSync(`${to}.${name}.txt`, list.filter((o) => !Array.isArray(o.content) || o.content.length).map((o) => scrub(JSON.stringify(o, cut))).join('\n') + '\n');
