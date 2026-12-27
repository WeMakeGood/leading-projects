// What a hook is given about a Read: the input, and every field of the result but the text itself.
// Uses no model. Usage: node read.mjs
import { scratch } from './standin-usage.mjs';

const lines = (n, pad = '') => Array.from({ length: n }, (_, i) => `line ${i + 1}${pad}`).join('\n');
const files = {
  'ten.md': lines(10) + '\n',
  'ten-no-final-newline.md': lines(10),
  'empty.md': '',
  'over-the-token-limit.md': lines(3000, ' of a long page, padded out with words so that it takes room in the context') + '\n',
  'over-256kb.md': lines(6000, ' of a long page, padded out with words so that it takes room in the context') + '\n',
  'one-very-long-line.md': 'word '.repeat(60000) + '\n',
  'long-lines.md': `short\n${'x'.repeat(5000)}\nshort\n`,
};
const p = scratch({ files });
const tries = [
  ['ten.md'], ['ten.md'], ['ten.md', { offset: 3, limit: 4 }], ['ten.md', { offset: 3, limit: 4 }], ['ten.md', { offset: 8 }],
  ['ten.md', { limit: 100 }], ['ten.md', { offset: 0, limit: 2 }], ['ten.md', { offset: 50 }], ['ten-no-final-newline.md'], ['empty.md'],
  ['over-the-token-limit.md'], ['over-the-token-limit.md', { offset: 1, limit: 3000 }], ['over-the-token-limit.md', { allow_large: true }],
  ['over-256kb.md'], ['one-very-long-line.md'], ['long-lines.md'], ['missing.md'],
  ['ten.md', { limit: 10 }],
];
const agent = tries.map(([f, more = {}]) => ({ call: ['Read', { file_path: p.at(f), ...more }] }));
const r = await p.run({ session: [{ call: ['Agent', { description: 'Probe', subagent_type: 'probe', prompt: 'Read.', run_in_background: false }] }], agent: [...agent, { text: 'read' }] });

const hooks = r.fired.filter((h) => h.tool_name === 'Read');
const cut = (s) => (typeof s === 'string' && s.length > 60 ? `<${s.length} characters>` : s);
tries.forEach(([f, more = {}], i) => {
  const id = `toolu_agent_${i + 2}`; // the session's Agent call took the first number
  const pre = hooks.find((h) => h.tool_use_id === id && h.hook_event_name === 'PreToolUse');
  const after = hooks.find((h) => h.tool_use_id === id && h.hook_event_name !== 'PreToolUse');
  console.log(`${i + 1}. ${f} ${JSON.stringify(more)}`);
  if (!pre) console.log('   no PreToolUse');
  else console.log(`   PreToolUse input: ${p.short({ ...pre.tool_input, file_path: '…' })}`);
  if (!after) return console.log('   no hook after it');
  const res = after.tool_response;
  const shown = res ? JSON.stringify(res, (k, v) => (k === 'filePath' ? '…' : k === 'content' ? cut(v) : v)) : JSON.stringify(after.error).slice(0, 170);
  console.log(`   ${after.hook_event_name} input: ${p.short({ ...after.tool_input, file_path: '…' })}  ${res ? 'tool_response' : 'error'}: ${p.short(shown)}`);
});
console.log('keys of a PostToolUse input:', Object.keys(hooks.find((h) => h.hook_event_name === 'PostToolUse')).join(', '));
// What the model was given for the reads where the text is not the whole story.
for (const s of r.seen.filter((x) => x.who === 'agent').at(-1).sent.messages) for (const b of [s.content].flat()) {
  const i = +/toolu_agent_(\d+)/.exec(b?.tool_use_id ?? '')?.[1] - 2;
  const text = [b?.content].flat().map((c) => c?.text ?? c).join(' ');
  if ([1, 7, 8, 9, 10, 15].includes(i)) console.log(`the model got, for ${i + 1}: ${p.short(text.length > 500 ? `${text.slice(0, 120)} … ${text.slice(-260)}` : text)}`);
}
p.clean();
