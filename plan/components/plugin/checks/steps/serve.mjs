// The git repositories under `work`, served by git's own HTTP backend, on this machine only. Apart from the step files
// so that stand-ins/ can use it without Cucumber running.
// A repository's release for a tag, as GitHub's API gives it, is the file releases/tags/{tag}.json in its folder.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

export async function serve(work) {
  const server = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x');
    if (/^\/[\w.-]+\.git\/releases\/tags\/[\w.-]+$/.test(u.pathname)) {
      const file = path.join(work, `${u.pathname}.json`);
      const there = fs.existsSync(file);
      r.writeHead(there ? 200 : 404, { 'content-type': 'application/json' });
      return r.end(there ? fs.readFileSync(file) : '{"message":"Not Found"}');
    }
    const p = spawn('git', ['http-backend'], { env: {
      PATH: process.env.PATH, HOME: work, GIT_PROJECT_ROOT: work, GIT_HTTP_EXPORT_ALL: '1', PATH_INFO: u.pathname, QUERY_STRING: u.search.slice(1),
      REQUEST_METHOD: q.method, CONTENT_TYPE: q.headers['content-type'] ?? '', HTTP_CONTENT_ENCODING: q.headers['content-encoding'] ?? '', GIT_PROTOCOL: q.headers['git-protocol'] ?? '',
    } });
    q.pipe(p.stdin);
    const chunks = [];
    p.stdout.on('data', (d) => chunks.push(d));
    p.on('close', () => {
      const all = Buffer.concat(chunks), at = all.indexOf('\r\n\r\n');
      const head = Object.fromEntries(all.subarray(0, at).toString().split('\r\n').map((l) => l.split(': ')));
      const status = parseInt(head.Status ?? '200', 10);
      delete head.Status;
      r.writeHead(status, head);
      r.end(all.subarray(at + 4));
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}
