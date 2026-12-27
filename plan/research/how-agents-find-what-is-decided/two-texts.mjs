// Do two hook texts, each near the 10,000-character cap, both arrive whole in a session and in an agent, and what
// arrives when one is over it? A throwaway plugin whose two hooks print texts of chosen lengths, each with its own
// marker at the start and at the end.
// Usage: node two-texts.mjs         against the stand-in for the model's address; free
//        node two-texts.mjs real    one session and agent on the signed-in plan (haiku), at the first two sizes
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { standIn, texts } from './standin.mjs';

const real = process.argv[2] === 'real';
const claude = process.env.CLAUDE_BIN || process.env.CLAUDE_CODE_EXECPATH || 'claude';
const SIZES = real ? [[9999, 9999], [10001, 9999]] : [[9999, 9999], [10000, 10000], [10001, 9999], [10001, 10001]];
const put = (f, text) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };

// The hook's script: a text of exactly `size` characters.
const PRINT = `const [label, size] = [process.argv[2], Number(process.argv[3])];
let fs = require('node:fs'); const event = JSON.parse(fs.readFileSync(0, 'utf8')).hook_event_name;
const start = 'START-OF-' + label + '\\n', end = '\\nEND-OF-' + label;
let body = ''; for (let i = 1; body.length < size; i++) body += label + ' line ' + i + ' of filler text\\n';
console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: start + body.slice(0, size - start.length - end.length) + end } }));
`;

// What a text holds of each hook's: both markers, and any notice that it was saved to a file instead.
function seen(all) {
  return ['FIRST', 'SECOND'].map((label) => {
    const own = all.join('\n');
    const s = own.includes(`START-OF-${label}`), e = own.includes(`END-OF-${label}`);
    const lines = [...own.matchAll(new RegExp(`${label} line (\\d+) `, 'g'))].map((m) => Number(m[1]));
    return `${label}: start ${s ? 'yes' : 'NO'}, end ${e ? 'yes' : 'NO'}, last filler line ${lines.length ? Math.max(...lines) : 'none'}`;
  }).join('; ');
}
const notices = (all) => [...all.join('\n').matchAll(/(Output too large \([^)]*\))[^\n]*\n+(Preview[^\n]*)/g)].map((m) => `${m[1]}, "${m[2]}"`);

console.log(`Claude Code ${execFileSync(claude, ['--version'], { encoding: 'utf8' }).split(' ')[0]}, ${real ? 'the real model (haiku)' : 'the stand-in'}`);
for (const [first, second] of SIZES) {
  const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-two-')));
  const plugin = path.join(work, 'plugin'), project = path.join(work, 'project'), config = path.join(work, 'config');
  put(path.join(plugin, '.claude-plugin/plugin.json'), '{ "name": "twotexts", "version": "0.0.1" }');
  put(path.join(plugin, 'agents/probe.md'), '---\nname: probe\ndescription: Reports what it was given.\ntools: Read\nmodel: haiku\n---\nReply with the single word: done.\n');
  put(path.join(plugin, 'print.cjs'), PRINT);
  const hooks = [['FIRST', first], ['SECOND', second]].map(([label, size]) => ({ hooks: [{ type: 'command', command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/print.cjs', label, String(size)] }] }));
  put(path.join(plugin, 'hooks/hooks.json'), JSON.stringify({ hooks: { SessionStart: hooks, SubagentStart: hooks } }));
  fs.mkdirSync(project); fs.mkdirSync(config);
  const got = {};
  const model = real ? null : await standIn('twotexts:probe', (who, sent) => { got[who] ??= texts(sent); });
  const env = {
    HOME: os.homedir(), USER: os.userInfo().username, PATH: process.env.PATH, CLAUDE_CONFIG_DIR: config, CLAUDE_SECURESTORAGE_CONFIG_DIR: real ? '' : config,
    CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1', DISABLE_AUTOUPDATER: '1',
    ...(real ? {} : { ANTHROPIC_BASE_URL: model.url, ANTHROPIC_API_KEY: 'made-up', CLAUDE_CODE_MAX_RETRIES: '0' }),
  };
  let cost = '';
  await new Promise((done) => {
    const child = spawn(claude, ['-p', real ? 'Start the twotexts:probe agent, wait for it, then reply with the single word: done.' : 'Start the agent.',
      '--output-format', 'json', '--setting-sources', 'project', '--strict-mcp-config', '--plugin-dir', plugin, ...(real ? ['--model', 'haiku', '--max-budget-usd', '0.3'] : [])],
    { cwd: project, env, stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    const limit = setTimeout(() => child.kill(), 120000);
    child.on('close', () => { clearTimeout(limit); try { cost = `, $${JSON.parse(out).total_cost_usd.toFixed(3)}`; } catch { /* no result */ } done(); });
  });
  model?.close();
  console.log(`\nfirst ${first}, second ${second} characters${real ? cost : ''}`);
  // What was sent (stand-in) and what each transcript records as added.
  for (const who of ['session', 'agent']) if (got[who]) console.log(`  sent to the ${who}: ${seen(got[who])}${notices(got[who]).map((n) => `\n    ${n}`).join('')}`);
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f);
    else if (e.name.endsWith('.jsonl')) for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
      if (!line.includes('hook_additional_context')) continue;
      const a = JSON.parse(line).attachment;
      if (a?.type !== 'hook_additional_context') continue;
      const all = [a.content].flat();
      console.log(`  recorded for the ${f.includes('subagents') ? 'agent' : 'session'}: ${all.map((t) => `${t.length} characters`).join(' + ')}; ${seen(all)}${notices(all).map((n) => `\n    ${n}`).join('')}`);
    }
  } };
  if (fs.existsSync(path.join(config, 'projects'))) walk(path.join(config, 'projects'));
  fs.rmSync(work, { recursive: true, force: true }); // the folder this pass's mkdtemp returned
}
