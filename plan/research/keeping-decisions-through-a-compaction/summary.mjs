// Compaction in a real terminal: does the hook's text reach the summary request there too, where can the
// summary be read afterwards, and what does the person see when the hook fails. Uses no model.
// Usage: node summary.mjs
import fs from 'node:fs';
import path from 'node:path';
import { open, sleep } from './tui.mjs';
import { shape, files } from './records.mjs';

const long = Array.from({ length: 900 }, (_, i) => `line ${i + 1} of the page, padded out with words so that it takes room`).join('\n') + '\n';
const has = (text, m = 'SUMMARY-MARK') => (text.includes(m) ? 'yes' : 'no');

async function compact(spec, label, then) {
  const t = await open({ args: ['--permission-mode', 'default'], settings: { autoCompactWindow: 700000 }, files: { 'page.md': long }, spec });
  const read = (i, tokens) => ({ call: ['Read', { file_path: t.at('page.md'), offset: i * 100 + 1, limit: 100 }], ...(tokens && { tokens }) });
  const stops = () => t.fired().filter((h) => h.hook_event_name === 'Stop').length;
  try {
    await t.ready();
    t.state.turns.lead.push({ text: 'hello' }); await t.type('first message'); await t.until(() => stops() > 0);
    t.state.turns.lead.push(read(0), read(1), read(2), read(3, 680000), { text: 'carried on' });
    await t.type('read it all'); await t.until(() => stops() > 1, 40000, 'the turn after compaction'); await sleep(1500);
    console.log(`== ${label}`);
    const asked = t.state.seen.find((s) => s.summary);
    console.log('  the hook\'s text is in the summary request:', has(JSON.stringify(asked.sent.messages), 'HOOK-MARK'), ' compaction finished:', t.fired().some((h) => h.hook_event_name === 'PostCompact'));
    await then(t);
  } finally { await t.close(); }
}

await compact({ PreCompact: { stdout: 'HOOK-MARK keep the decisions.' } }, 'an automatic compaction, the hook printing', async (t) => {
  console.log('  summary on the screen as it stands:', has(t.history()));
  console.log('  the screen says:', JSON.stringify(t.history().split('\n').filter((l) => /ompact|ummar/.test(l)).slice(-3)));
  t.send('\x0f'); await sleep(2000);
  console.log('  after Ctrl+O, on the screen:', has(t.screen() + t.history()), JSON.stringify(t.screen().split('\n').filter((l) => /ompact|ummar|ctrl\+/i.test(l)).slice(0, 5)));
  t.send('\x0f'); await sleep(1500);
  await t.type(`/export ${t.at('out.txt')}`); await sleep(2500);
  console.log('  in the file /export writes:', fs.existsSync(t.at('out.txt')) ? has(fs.readFileSync(t.at('out.txt'), 'utf8')) : 'no file');
  for (const f of files(t.config)) {
    for (const line of fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.includes('SUMMARY-MARK'))) {
      const e = JSON.parse(line);
      if (e.type !== 'assistant' && e.type !== 'request') console.log(`  in ${f.includes('subagents') ? "an agent's" : 'the session'} record: ${shape(e)}`);
    }
  }
});

await compact({ PreCompact: { stderr: 'FAILED-MARK something broke', exit: 1 } }, 'the hook failing: exit 1, words on stderr only', async (t) => {
  console.log('  the person sees the words on screen:', has(t.history(), 'FAILED-MARK'), JSON.stringify(t.history().split('\n').filter((l) => /ompact|FAILED|hook/i.test(l)).slice(-4)));
  t.send('\x0f'); await sleep(2000);
  console.log('  after Ctrl+O:', has(t.screen() + t.history(), 'FAILED-MARK'));
});
