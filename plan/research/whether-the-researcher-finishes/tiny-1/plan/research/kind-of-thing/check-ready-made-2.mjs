// Tries ETmantra's group maker (a public website) with invented names in headless Chrome,
// restarting the browser between weeks. Run: node check-ready-made-2.mjs   Needs the internet.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open } from './headless-chrome.mjs';

const SITE = 'https://etmantra.com/tools/group-maker';
const dir = await mkdtemp(join(tmpdir(), 'ready2-'));
const NAMES = 'Ada Ben Cleo Dev Eli Fay Gus Hana Ivo Jo Kit Lena'.split(' ');
const wait = () => new Promise(r => setTimeout(r, 2000));   // the page has no "ready" signal to wait on

async function visit() {
  const b = await open(join(dir, 'profile'), SITE);
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
  await wait();
  b.press = async find => {                                 // a real mouse click
    const at = await b.run(`(() => { const e = ${find}; if (!e) return null; e.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (!at) return false;
    for (const type of ['mousePressed', 'mouseReleased'])
      await b.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
    await wait();
    return true;
  };
  b.button = text => b.press(`[...document.querySelectorAll('button')]
    .find(e => e.offsetParent && e.innerText.trim().startsWith(${JSON.stringify(text)}))`);
  b.state = () => b.run(`({ names: document.querySelector('textarea').value.split('\\n').filter(Boolean).length,
    perGroup: document.querySelector('input[type=number]').value,
    avoid: document.querySelector('input[type=checkbox]').checked,
    stored: Object.keys(localStorage) })`);
  return b;
}

let b = await visit();
console.log('first visit:', JSON.stringify(await b.state()));
await b.run(`(() => { const t = document.querySelector('textarea');
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${JSON.stringify(NAMES.join('\n'))});
  t.dispatchEvent(new Event('input', { bubbles: true })) })()`);
await b.run(`(() => { const n = document.querySelector('input[type=number]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(n, '2');
  n.dispatchEvent(new Event('input', { bubbles: true })) })()`);
await b.button('Save my list');
await b.button('Make groups');
console.log('after making groups:', JSON.stringify(await b.state()));
console.log('stored:', await b.run(`JSON.stringify({ ...localStorage })`));
console.log('copy buttons:', await b.run(`JSON.stringify([...document.querySelectorAll('button')]
  .filter(e => /copy/i.test(e.innerText)).map(e => e.innerText.trim()))`));
await b.close();

b = await visit();
console.log('reopened:', JSON.stringify(await b.state()));
console.log('stored:', await b.run(`JSON.stringify({ ...localStorage })`));
await b.close();
await rm(dir, { recursive: true, force: true });
