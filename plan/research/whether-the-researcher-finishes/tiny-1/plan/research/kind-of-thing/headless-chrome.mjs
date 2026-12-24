// Just enough to drive a headless Chrome (macOS path) with its own throwaway profile. Node 22+.
import { spawn } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { setTimeout as pause } from 'node:timers/promises';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export async function open(profile, url) {
  await rm(`${profile}/DevToolsActivePort`, { force: true });
  const child = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  const exited = new Promise(done => child.on('exit', done));
  let port;
  while (!port) {
    await pause(100);                       // Chrome writes this file once it is listening
    port = (await readFile(`${profile}/DevToolsActivePort`, 'utf8').catch(() => '')).split('\n')[0];
  }
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(done => ws.onopen = done);
  let id = 0;
  const waiting = new Map(), events = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) waiting.get(m.id)?.(m);
    else events.get(m.method)?.(m.params);
  };
  const send = (method, params = {}) => new Promise((done, fail) => {
    waiting.set(++id, m => m.error ? fail(new Error(m.error.message)) : done(m.result));
    ws.send(JSON.stringify({ id, method, params }));
  });
  const run = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const goto = async to => {
    const loaded = new Promise(done => events.set('Page.loadEventFired', done));
    await send('Page.navigate', { url: to });
    await loaded;
  };
  await send('Page.enable');
  await goto(url);
  const close = async () => { send('Browser.close').catch(() => {}); await exited; };
  return { run, send, goto, close };
}
