// Shows what a situation's session is sent, without using the model: it stands in for the model's address, prints the
// messages of the first request and refuses it. Costs nothing.
// Usage: node given.mjs {situation} {today|at:{commit}}
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-given-'));
let shown = false;
const server = http.createServer(async (req, res) => {
  let body = '';
  for await (const part of req) body += part;
  const sent = req.url.startsWith('/v1/messages') && !req.url.includes('count_tokens') && JSON.parse(body);
  // Only the lead's own request: a session makes small ones of its own besides.
  if (sent?.tools?.some((t) => t.name === 'Agent') && !shown) {
    shown = true;
    for (const m of sent.messages) for (const b of [m.content].flat()) console.log(`--- ${m.role}\n${typeof b === 'string' ? b : b.text ?? JSON.stringify(b)}`);
  }
  res.writeHead(400, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'given.mjs takes no requests' } }));
});
server.listen(0, '127.0.0.1', () => {
  const run = spawn(process.execPath, [path.join(here, 'try.mjs'), ...process.argv.slice(2), 'given'], {
    env: { ...process.env, GIVEN_URL: `http://127.0.0.1:${server.address().port}`, OUT_DIR: out }, stdio: ['ignore', 'ignore', 'inherit'] });
  run.on('close', () => {
    if (!shown) console.log('The lead sent no request.');
    server.close(); server.closeAllConnections();
    fs.rmSync(out, { recursive: true, force: true }); // the folder this script's mkdtemp returned
  });
});
