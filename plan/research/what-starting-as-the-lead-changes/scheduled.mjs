// Does a prompt that the builder schedules with CronCreate reach the lead as a turn of its own?
// Run: node scheduled.mjs     Needs the claude CLI. Costs nothing: its own stand-in answers for the model.
// The session is kept open, as an interactive one is, until the prompt arrives or two and a half minutes pass.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { temporary, put, trust, quiet } from '../../components/plugin/checks/steps/sessions.mjs';

const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../plugin');
const WORDS = 'SCHEDULED-BY-THE-BUILDER';
const place = temporary();
const plugin = path.join(place.base, 'plugin');
fs.cpSync(source, plugin, { recursive: true });
const file = path.join(plugin, 'agents/builder.md');
fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/^tools: .*$/m, 'disallowedTools: Agent'));
put(path.join(place.project, '.claude/settings.json'), JSON.stringify({ agent: 'leading-projects:lead', permissions: { allow: ['Agent', 'CronCreate'] } }));
trust(place);

const textOf = (c) => (typeof c === 'string' ? c : (c ?? []).map((x) => x.text ?? textOf(x.content)).join('\n'));
let arrived;
const seen = new Promise((ok) => (arrived = ok));
const server = http.createServer((q, r) => {
  let body = '';
  q.on('data', (d) => (body += d)).on('end', () => {
    if (!q.url.includes('/messages') || q.url.includes('count_tokens')) { r.writeHead(404); return r.end('{}'); }
    const j = JSON.parse(body), messages = j.messages ?? [];
    const builder = textOf(messages[0]?.content).includes('lp-call:builder');
    const turn = messages.filter((m) => m.role === 'assistant').length;
    const last = messages.at(-1);
    // The words as a turn put to the main session: not the result of one of its own calls.
    const put_to_lead = !builder && last.role === 'user' && [].concat(last.content).some((c) => c.type !== 'tool_result' && (c.text ?? c).includes?.(WORDS));
    if (put_to_lead) arrived(textOf(last.content));
    let call = null;
    if (turn === 0 && builder) call = ['CronCreate', { cron: '* * * * *', prompt: WORDS, recurring: false }];
    if (turn === 0 && !builder && textOf(messages[0].content).includes('lp-main')) call = ['Agent', { description: 'check', prompt: 'lp-call:builder go', subagent_type: 'leading-projects:builder', run_in_background: false }];
    r.writeHead(200, { 'content-type': 'text/event-stream' });
    const e = (type, d) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
    e('message_start', { message: { id: `msg_${Math.random()}`, type: 'message', role: 'assistant', model: j.model, content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } });
    e('content_block_start', { index: 0, content_block: call ? { type: 'tool_use', id: `toolu_${builder ? 'b' : 'm'}${turn}`, name: call[0], input: {} } : { type: 'text', text: '' } });
    e('content_block_delta', { index: 0, delta: call ? { type: 'input_json_delta', partial_json: JSON.stringify(call[1]) } : { type: 'text_delta', text: 'done' } });
    e('content_block_stop', { index: 0 });
    e('message_delta', { delta: { stop_reason: call ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } });
    e('message_stop', {});
    r.end();
  });
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const child = spawn('claude', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--plugin-dir', plugin],
  { cwd: place.project, env: quiet(place, `http://127.0.0.1:${server.address().port}`), stdio: ['pipe', 'ignore', 'inherit'] });
child.stdin.write(`${JSON.stringify({ type: 'user', message: { role: 'user', content: 'lp-main' } })}\n`);
const limit = setTimeout(() => arrived(null), 150000);
const got = await seen;
clearTimeout(limit);
console.log(got === null ? 'The scheduled prompt did not reach the lead in two and a half minutes.'
  : `The scheduled prompt reached the lead as a turn of its own:\n  ${got.replace(/\s+/g, ' ').slice(0, 300)}`);
child.kill();
server.closeAllConnections();
server.close();
fs.rmSync(place.base, { recursive: true, force: true });
