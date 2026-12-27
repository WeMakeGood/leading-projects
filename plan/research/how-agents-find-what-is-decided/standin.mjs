// Stands in for the model's address, so that what Claude Code sends can be read, and what its hooks do can be seen,
// at no cost. The session's first request is answered with a call that starts an agent. An agent's requests are
// answered with the tool calls in `script`, one at a time, then with a closing line. Everything else is refused.
import http from 'node:http';

export async function standIn(agentType, onRequest, script = []) {
  let asked = false, step = 0;
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += part;
    const sent = req.url.startsWith('/v1/messages') && !req.url.includes('count_tokens') && JSON.parse(body);
    const isSession = sent?.tools?.some((t) => t.name === 'Agent');
    // A session makes small requests of its own besides, with no tools.
    const who = isSession ? 'session' : sent?.tools?.some((t) => t.name === 'Read') ? 'agent' : null;
    if (who) onRequest(who, sent);
    const reply = (block, stop) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
      send('message_start', { message: { id: `msg_${Math.random().toString(36).slice(2)}`, type: 'message', role: 'assistant', model: sent.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
      send('content_block_start', { index: 0, content_block: block.type === 'text' ? { type: 'text', text: '' } : { ...block, input: {} } });
      send('content_block_delta', { index: 0, delta: block.type === 'text' ? { type: 'text_delta', text: block.text } : { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } });
      send('content_block_stop', { index: 0 });
      send('message_delta', { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 1 } });
      send('message_stop', {});
      res.end();
    };
    if (who === 'session' && !asked && agentType) {
      asked = true;
      return reply({ type: 'tool_use', id: 'toolu_start', name: 'Agent', input: { description: 'Work handed over', subagent_type: agentType, prompt: 'Report what you were given.', run_in_background: false } }, 'tool_use');
    }
    if (who === 'agent' && script.length) {
      if (step < script.length) { const [name, input] = script[step++]; return reply({ type: 'tool_use', id: `toolu_${step}`, name, input }, 'tool_use'); }
      return reply({ type: 'text', text: 'done' }, 'end_turn');
    }
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'the stand-in takes no requests' } }));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => { server.close(); server.closeAllConnections(); } };
}

// Every text of a request: its system prompt and messages alike.
export const texts = (sent) => [sent.system, ...sent.messages.map((m) => m.content)].flatMap((c) => [c].flat())
  .map((b) => (typeof b === 'string' ? b : b?.text ?? (typeof b?.content === 'string' ? b.content : ''))).filter(Boolean);
