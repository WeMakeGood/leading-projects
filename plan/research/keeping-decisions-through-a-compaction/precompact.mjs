// What a PreCompact hook's output becomes in the request that asks for the summary.
// Uses no model. Usage: node precompact.mjs [name]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scratch } from '../compaction-setting-and-events/standin-usage.mjs';

const HOOK = path.join(import.meta.dirname, 'hook.mjs');
const EVENTS = ['SessionStart', 'SubagentStart', 'SubagentStop', 'PreCompact', 'PostCompact'];
const long = Array.from({ length: 900 }, (_, i) => `line ${i + 1} of the page, padded out with words so that it takes room`).join('\n') + '\n';
const make = () => scratch({ files: { 'page.md': long }, events: EVENTS, command: (log) => `node '${HOOK}' '${log}'` });
const read = (p, i, tokens) => ({ call: ['Read', { file_path: p.at('page.md'), offset: i * 100 + 1, limit: 100 }], ...(tokens && { tokens }) });
const parts = (p) => [0, 1, 2, 3, 4].map((i) => read(p, i, i === 4 ? 680000 : undefined));
const start = { call: ['Agent', { description: 'Probe', subagent_type: 'probe', prompt: 'Read the page.', run_in_background: false }] };

const blocks = (m) => [m.content].flat().map((b) => (typeof b === 'string' ? b : b.text ?? `<${b.type}>`));
// The request that asks for a summary, and its last message, where the instructions are.
const asked = (r) => r.seen.filter((s) => s.summary);
const instructions = (s) => blocks(s.sent.messages.at(-1)).join('\n----- next block -----\n');

async function run(how, spec) {
  const p = make();
  const env = { LP_SPEC: JSON.stringify(spec) };
  let r;
  if (how === 'auto') r = await p.run({ session: [...parts(p), { text: 'read' }], env });
  if (how === 'agent') r = await p.run({ session: [start], agent: [...parts(p), { text: 'read' }], env });
  if (how === 'manual') {
    await p.run({ session: [read(p, 0), read(p, 1), { text: 'read' }] });
    r = await p.run({ prompt: '/compact TYPED-FOCUS keep the colour names', args: ['--continue'], env });
  }
  const debug = fs.readFileSync(path.join(path.dirname(p.project), 'debug.log'), 'utf8')
    .split('\n').filter((l) => /PreCompact|[Hh]ook output|precompact/i.test(l)).map((l) => l.replace(/^\S+ /, '').slice(0, 260));
  p.clean();
  return { ...r, debug };
}

const out = path.join(os.tmpdir(), 'lp-precompact');
fs.mkdirSync(out, { recursive: true });
const keep = (name, text) => { fs.writeFileSync(path.join(out, name), text); return path.join(out, name); };

function report(name, r, marks) {
  const s = asked(r)[0];
  if (!s) return console.log(`  ${name}: no summary request. events: ${r.fired.map((h) => h.hook_event_name).join(', ')}`);
  const text = instructions(s), whole = JSON.stringify(s.sent);
  const last = s.sent.messages.at(-1);
  console.log(`  ${name}: ${asked(r).length} summary request(s), ${s.sent.messages.length} messages, last is ${last.role} with ${[last.content].flat().length} block(s), ${text.length} characters`);
  for (const m of marks) {
    const i = text.indexOf(m);
    console.log(`    ${m}: ${i < 0 ? (whole.includes(m) ? 'elsewhere in the request' : 'not in the request') : `in the last message at ${i}, ${text.length - i - m.length} characters before its end`}`);
  }
  console.log(`    saved: ${keep(`${name}.txt`, text)}`);
}

const say = (stdout, more = {}) => ({ PreCompact: { stdout, ...more } });
// The text the plugin's hook prints when it fails.
const WARNING = JSON.stringify({ systemMessage: 'leading-projects: hook "compact" failed (WARNING-MARK) and let the action through.' });

const cases = {
  // Where the output goes, on each kind of compaction, set beside a run whose hook prints nothing.
  async where() {
    for (const how of ['auto', 'manual', 'agent']) {
      report(`${how}-silent`, await run(how, {}), ['TYPED-FOCUS']);
      report(`${how}-printing`, await run(how, say('HOOK-MARK keep what the person decided.')), ['HOOK-MARK', 'TYPED-FOCUS']);
    }
  },
  async long() {
    const text = `BEGIN-MARK\n${'x'.repeat(9950)}\nNEAR-MARK\n${'y'.repeat(2000)}\nEND-MARK`;
    const r = await run('auto', say(text));
    report('long', r, ['BEGIN-MARK', 'NEAR-MARK', 'END-MARK']);
    const t = instructions(asked(r)[0]);
    const from = t.indexOf('BEGIN-MARK'), to = t.lastIndexOf('y') > 0 ? t.lastIndexOf('y') : t.lastIndexOf('x');
    console.log(`    printed ${text.length} characters; what follows the cut: ${JSON.stringify(t.slice(from + 9990, from + 10150))}`);
  },
  // What a failing hook can print, and what it becomes.
  async failing() {
    for (const [name, spec, marks] of [
      ['warning-json', say(WARNING), ['WARNING-MARK', 'systemMessage']],
      ['warning-json-exit1', say(WARNING, { exit: 1 }), ['WARNING-MARK']],
      ['text-exit1', say('EXIT1-OUT', { stderr: 'EXIT1-ERR', exit: 1 }), ['EXIT1-OUT', 'EXIT1-ERR']],
      ['stderr-exit1', say('', { stderr: 'ERR-ONLY', exit: 1 }), ['ERR-ONLY']],
      ['stderr-exit0', say('KEPT-OUT', { stderr: 'ERR-ZERO' }), ['KEPT-OUT', 'ERR-ZERO']],
      ['context-json', say(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreCompact', additionalContext: 'CONTEXT-MARK' } })), ['CONTEXT-MARK']],
      ['empty-object', say('{}'), ['{}']],
    ]) {
      const r = await run('auto', spec);
      report(name, r, marks);
      console.log(`    debug log: ${r.debug.filter((l) => /WARNING-MARK|EXIT1|ERR-|schema|validation|PreCompact/.test(l)).slice(0, 4).join(' | ')}`);
      console.log(`    shown to the person (-p output): ${JSON.stringify(r.out.slice(0, 200))}`);
    }
  },
  // Exit 2 blocks: what a failing hook must never do.
  async blocking() {
    const r = await run('auto', say('', { stderr: 'BLOCKED', exit: 2 }));
    console.log(`  exit 2: summary requests=${asked(r).length}; PostCompact fired=${r.fired.some((h) => h.hook_event_name === 'PostCompact')}; output: ${JSON.stringify(r.out.slice(0, 200))}`);
  },
  // What PostCompact is given.
  async after() {
    const r = await run('auto', say('HOOK-MARK'));
    const h = r.fired.find((x) => x.hook_event_name === 'PostCompact');
    console.log('  PostCompact keys:', Object.keys(h).join(', '));
    console.log('  compact_summary:', JSON.stringify(h.compact_summary));
    console.log('  PreCompact input:', JSON.stringify({ ...r.fired.find((x) => x.hook_event_name === 'PreCompact'), session_id: '…', transcript_path: '…', cwd: '…', prompt_id: '…', at: '…', scratchpad_dir: '…' }));
    const after = r.seen.slice(r.seen.findIndex((s) => s.summary) + 1)[0];
    console.log('  the hook\'s words in the next request after the summary:', after ? JSON.stringify(after.sent).includes('HOOK-MARK') : 'no request');
  },
};

for (const [name, fn] of Object.entries(cases)) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  console.log(`== ${name}`);
  await fn();
}
