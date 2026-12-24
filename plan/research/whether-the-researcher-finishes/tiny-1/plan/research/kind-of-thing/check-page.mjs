// Drives coffee-pairs-page.html in headless Chrome with invented names. Run: node check-page.mjs
import assert from 'node:assert/strict';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { open } from './headless-chrome.mjs';

const page = pathToFileURL(fileURLToPath(new URL('coffee-pairs-page.html', import.meta.url))).href;
const dir = await mkdtemp(join(tmpdir(), 'pairs-'));
const NAMES = 'Ada Ben Cleo Dev Eli Fay Gus Hana Ivo Jo Kit Lena Max'.split(' ');

const pairs = text => text.split('\n').flatMap(line => {
  const g = line.split(' & ');
  return g.flatMap((a, i) => g.slice(i + 1).map(b => [a, b].sort().join('|')));
});

async function monday(browser, names) {
  await browser.run(`document.getElementById('names').value = ${JSON.stringify(names.join('\n'))};
    document.getElementById('make').click()`);
  const out = await browser.run(`document.getElementById('out').textContent`);
  const warn = await browser.run(`document.getElementById('warn').textContent`);
  const done = await browser.run(`document.getElementById('copy').click(),
    new Promise(r => setTimeout(r, 200)).then(() => document.getElementById('done').textContent)`);
  assert.deepEqual(out.split('\n').flatMap(l => l.split(' & ')).sort(), [...names].sort());
  return { out, warn, done };
}

let last = '';
const sizes = [12, 12, 11, 11, 13, 4, 4, 3, 3];
for (const [week, size] of sizes.entries()) {
  const browser = await open(join(dir, 'profile'), page);       // a fresh start of the browser each week
  const remembered = await browser.run(`document.getElementById('last').value`);
  assert.equal(remembered, last, 'memory after restarting the browser');
  const { out, warn, done } = await monday(browser, NAMES.slice(0, size));
  await browser.close();
  const repeats = pairs(out).filter(p => last && pairs(last).includes(p));
  if (size > 3) assert.deepEqual(repeats, []);
  else if (repeats.length) assert.match(warn, /Could not avoid repeating/);
  console.log(`week ${week + 1}, ${size} names: ${out.replaceAll('\n', ', ')}  ${warn}  [${done}]`);
  last = out;
}

// A real mouse click on the button, then paste into an empty box: what lands on the clipboard?
{
  const b = await open(join(dir, 'profile'), page);
  const { out } = await monday(b, NAMES.slice(0, 12));
  const at = await b.run(`(() => { const e = document.getElementById('copy'); e.scrollIntoView();
    const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  for (const type of ['mousePressed', 'mouseReleased'])
    await b.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
  await b.run(`new Promise(r => setTimeout(r, 200))`);
  const said = await b.run(`document.getElementById('done').textContent`);
  await b.run(`const t = document.createElement('textarea'); t.id = 'pasted'; document.body.append(t); t.focus()`);
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'v', code: 'KeyV', modifiers: 4, commands: ['paste'] });
  const pasted = await b.run(`document.getElementById('pasted').value`);
  console.log('real click says:', said, '| pasted text equals the groups:', pasted === out);
  assert.equal(pasted, out);
  last = out;
  await b.close();
}

// The same file, moved or copied elsewhere: does it still remember?
const moved = join(dir, 'moved.html');
await copyFile(fileURLToPath(page), moved);
const browser = await open(join(dir, 'profile'), pathToFileURL(moved).href);
console.log('copy of the page in another folder remembers:',
  JSON.stringify(await browser.run(`document.getElementById('last').value`)));
await browser.close();
await rm(dir, { recursive: true, force: true });
console.log('all weeks passed');
