// Prints a run as text: what each agent said, which tools it used on what, and what was refused.
// Paths of the machine it ran on are replaced. Usage: node show.mjs {raw.jsonl} {work folder}
import fs from 'node:fs'; import os from 'node:os';
const [raw, work] = process.argv.slice(2);
const user = os.userInfo().username, real = fs.realpathSync(work);
const clean = (s) => String(s).split(real).join('{copy}').split(work).join('{copy}').split(os.homedir()).join('{home}').split(user).join('{user}');
const cut = (s, n) => (s.length > n ? s.slice(0, n) + ' [...]' : s);
const names = {};
for (const line of fs.readFileSync(raw, 'utf8').split('\n')) {
  let j; try { j = JSON.parse(line); } catch { continue; }
  const who = j.parent_tool_use_id ? names[j.parent_tool_use_id] || 'subagent' : 'main';
  for (const c of (Array.isArray(j.message?.content) ? j.message.content : [])) {
    if (j.type === 'assistant' && c.type === 'text' && c.text.trim()) console.log(clean(`\n[${who}] ${c.text}`));
    if (j.type === 'assistant' && c.type === 'tool_use') {
      if (['Agent', 'Task'].includes(c.name)) names[c.id] = c.input.subagent_type;
      const t = c.input.command || c.input.file_path || c.input.query || c.input.url || c.input.pattern || c.input.prompt || c.input.message || c.input.skill || '';
      const long = ['Agent', 'Task', 'SendMessage', 'SubagentHandback'].includes(c.name);
      console.log(clean(`  (${who}) ${c.name}${c.input.subagent_type ? ' ' + c.input.subagent_type : ''}: ${cut(clean(t), long ? 3000 : 160)}`));
    }
    if (c.type === 'tool_result' && c.is_error) console.log(clean(`  (${who}) REFUSED OR FAILED: ${cut(typeof c.content === 'string' ? c.content : JSON.stringify(c.content), 300)}`));
  }
  if (j.type === 'result') console.log(`\n== ${j.num_turns} turns, $${(j.total_cost_usd || 0).toFixed(2)}, models: ${Object.keys(j.modelUsage || {}).join(', ')}`);
}
