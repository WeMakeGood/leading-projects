// Tries Classeem's group generator (a public website) with invented names in headless Chrome,
// restarting the browser between weeks. Run: node check-ready-made.mjs   Needs the internet.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open } from './headless-chrome.mjs';

const URL_ = 'https://classeem.com/classroom/random-group-generator';
const dir = await mkdtemp(join(tmpdir(), 'ready-'));
const NAMES = 'Ada Ben Cleo Dev Eli Fay Gus Hana Ivo Jo Kit Lena Max'.split(' ');
let history;
const wait = () => new Promise(r => setTimeout(r, 1500));   // the page has no "ready" signal to wait on

const pairs = groups => groups.flatMap(g => g.flatMap((a, i) => g.slice(i + 1).map(b => [a, b].sort().join('|'))));

async function visit() {
  const b = await open(join(dir, 'profile'), URL_);
  await wait();
  // Real mouse clicks: the page does not behave the same for clicks made by script
  b.press = async find => {
    const at = await b.run(`(() => { const e = ${find}; if (!e) return null; e.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (!at) throw new Error('not on the page: ' + find);
    for (const type of ['mousePressed', 'mouseReleased'])
      await b.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
    await wait();
  };
  b.click = text => b.press(`[...document.querySelectorAll('button')]
    .find(e => e.offsetParent && e.innerText.trim().startsWith(${JSON.stringify(text)}))`);
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
  b.paste = async names => {
    await b.run(`(() => { const t = document.getElementById('grp-names');
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${JSON.stringify(names.join('\n'))});
      t.dispatchEvent(new Event('input', { bubbles: true })) })()`);
    await wait();
  };
  b.list = async () => JSON.parse(await b.run(`localStorage.getItem('classeem:class-lists')`))?.lists[0];
  b.onScreen = () => b.run(`({ names: document.getElementById('grp-names').value.split('\\n').filter(Boolean).length,
    size: document.getElementById('grp-size')?.value ?? null,
    summary: document.body.innerText.match(/\\d+ names · \\d+ groups/)?.[0] })`);
  return b;
}

// The box "Avoid repeat partners" sits under "Grouping rules" and starts unticked
const BOX = `[...document.querySelectorAll('label')]
  .find(l => l.innerText.trim().startsWith('Avoid repeat partners'))?.querySelector('input')`;
const ticked = b => b.run(`(${BOX})?.checked ?? null`);   // null: the panel is closed
const show = h => h.map(g => g.join('&')).join(' ');

// First visit: paste, pairs, save the list, tick the box, show on the board (which records the groups)
let b = await visit();
await b.paste(NAMES.slice(0, 12));
await b.click('Pairs');
await b.click('Save as class list');
await b.click('Save');
await b.click('Grouping rules');
console.log('box ticked to begin with:', await ticked(b));
await b.press(BOX);
console.log('box ticked after clicking it:', await ticked(b));
await b.click('Shuffle groups');
await b.click('Show on board');
console.log('week 1:', show((await b.list()).history[0]));
console.log('buttons with "copy" in them:', await b.run(`JSON.stringify([...document.querySelectorAll('button')]
  .filter(e => /copy/i.test(e.innerText)).map(e => e.innerText.trim()))`));
await b.close();

// Later Mondays, a fresh browser each time, ticking the box again. The newest grouping is kept first.
let repeated = 0;
for (let week = 2; week <= 9; week++) {
  b = await visit();
  const opened = await b.onScreen();
  if (await ticked(b) === null) await b.click('Grouping rules');
  const stillTicked = await ticked(b);
  if (!stillTicked) await b.press(BOX);             // it has to be ticked again to have any effect
  const before = (await b.list()).history;
  await b.click('Pairs');
  await b.click('Shuffle groups');
  await b.click('Show on board');
  history = (await b.list()).history;
  const again = pairs(history[0]).filter(p => pairs(before[0]).includes(p)).length;
  repeated += again;
  console.log(`week ${week}: opens showing ${opened.summary}, box found ticked ${stillTicked}, repeats of week before ${again}: ${show(history[0])}`);
  await b.close();
}
console.log('repeated pairs over weeks 2-9:', repeated);

// A different list typed in without pressing save: is it there next time?
b = await visit();
await b.paste(NAMES.slice(0, 11));
await b.close();
b = await visit();
console.log('typed 11 names, reopened:', JSON.stringify(await b.onScreen()));
await b.paste(NAMES.slice(0, 11));
console.log('11 names without pressing Pairs:', JSON.stringify(await b.onScreen()));
await b.close();
await rm(dir, { recursive: true, force: true });
