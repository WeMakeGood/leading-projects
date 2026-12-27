// Where a plugin's own data folder is, and whether the session and an agent can open a file there, or the
// session record, without a permission prompt. In `claude -p` in the default permission mode, a call that
// would have prompted is refused. Uses no model. Usage: node data.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scratch, said } from '../compaction-setting-and-events/standin-usage.mjs';

// The hook keeps a line in the plugin's data folder, as a plugin that copied a message would.
const command = (log) => `{ cat; echo; } >> '${log}'; mkdir -p "$CLAUDE_PLUGIN_DATA" && echo KEPT-WORDS >> "$CLAUDE_PLUGIN_DATA/words.txt"; printf '{"data":"%s"}\\n' "$CLAUDE_PLUGIN_DATA" >> '${log}'`;
const p = scratch({ asPlugin: true, window: 0, events: ['UserPromptSubmit'], command, files: { 'page.md': 'x\n' } });
const work = path.dirname(p.project);
const data = path.join(work, 'config', 'plugins', 'data', 'probing-inline');
const far = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-far-'));
fs.writeFileSync(path.join(far, 'words.txt'), 'KEPT-WORDS\n');
// The agent the earlier scratch project makes has Read only; this one has what the lead has.
fs.writeFileSync(path.join(work, 'plugin', 'agents', 'probe.md'), '---\nname: probe\ndescription: Looks.\ntools: Read, Grep, Glob\n---\nPROBE-AGENT. Do as told.\n');

// The session record's path isn't known until the run has started, so it is looked up when the call is made.
const projects = path.join(work, 'config', 'projects');
const key = (dir) => dir.replace(/[^a-zA-Z0-9]/g, '-');
// Another session of this project, and one of another project: stand-ins for older records.
const older = path.join(projects, key(p.project), '00000000-0000-4000-8000-000000000000.jsonl');
const foreign = path.join(projects, '-some-other-project', '00000000-0000-4000-8000-000000000001.jsonl');
for (const f of [older, foreign]) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, '{"note":"KEPT"}\n'); }
const record = () => fs.readdirSync(path.join(projects, key(p.project))).filter((f) => f.endsWith('.jsonl') && !f.startsWith('00000000')).map((f) => path.join(projects, key(p.project), f))[0] ?? 'no-record-yet';
const calls = (marks) => [
  { call: ['Read', { file_path: path.join(data, 'words.txt') }] },
  { call: ['Grep', { pattern: 'KEPT', path: data, output_mode: 'content' }] },
  { call: ['Glob', { pattern: '*.txt', path: data }] },
  { call: ['Read', () => ({ file_path: record() })] },
  { call: ['Grep', () => ({ pattern: marks, path: record(), output_mode: 'count' })] },
  { call: ['Read', { file_path: older }] },
  { call: ['Read', { file_path: foreign }] },
  { call: ['Read', { file_path: path.join(far, 'words.txt') }] },
  { text: 'done' },
];
const names = ['Read the copy', 'Grep the copy', 'Glob its folder', 'Read the session record', 'Grep the session record', 'Read an older session record', "Read another project's record", 'control: Read a file elsewhere'];

function results(seen, who) {
  const last = seen.filter((s) => s.who === who && !s.summary).at(-1);
  const all = last.sent.messages.flatMap((m) => [m.content].flat()).filter((b) => b.type === 'tool_result');
  return all.filter((b) => !/agentId:/.test(said({ messages: [{ content: [b] }] }))).map((b) => ({ error: !!b.is_error, text: said({ messages: [{ content: [b] }] }).replace(/\s+/g, ' ').slice(0, 110) }));
}

async function look(who, label) {
  // The main session runs as the probe agent, as the lead does, so it has the lead's tools.
  const as = who === 'session' ? ['--agent', 'probing:probe'] : [];
  const main = [{ call: ['Agent', { description: 'Look', subagent_type: 'probing:probe', prompt: 'Look.', run_in_background: false }] }, { text: 'done' }];
  const r = await p.run({ session: who === 'agent' ? main : [], agent: calls('KEPT'), prompt: `KEPT start ${who}`, args: ['--permission-mode', 'default', '--allowedTools', 'Agent', ...as] });
  const where = r.fired.find((l) => l.data)?.data;
  console.log(`== ${label}`);
  console.log(`  CLAUDE_PLUGIN_DATA is <config>/${path.relative(path.join(work, 'config'), where)}; same path as the calls use: ${where === data}`);
  results(r.seen, 'agent').forEach((x, i) => console.log(`  ${names[i].padEnd(32)} ${x.error ? 'REFUSED/FAILED' : 'ok'}  ${x.text.split(work).join('<work>').split(far).join('<elsewhere>')}`));
}
await look('session', 'from the main session, started as an agent');
await look('agent', 'from a subagent');
// The same, with a plugin hook that allows file reads under its own data folder and nothing else.
const allow = path.join(work, 'plugin', 'hooks', 'allow.mjs');
fs.writeFileSync(allow, `import fs from 'node:fs'; import path from 'node:path';
const i = JSON.parse(fs.readFileSync(0, 'utf8')); const f = i.tool_input.file_path ?? i.tool_input.path;
if (f && !path.relative(process.env.CLAUDE_PLUGIN_DATA, path.resolve(f)).startsWith('..')) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow' } }));`);
const hooksFile = path.join(work, 'plugin', 'hooks', 'hooks.json');
const shipped = JSON.parse(fs.readFileSync(hooksFile, 'utf8'));
shipped.hooks.PreToolUse = [{ matcher: 'Read|Grep|Glob', hooks: [{ type: 'command', command: `node '${allow}'` }] }];
fs.writeFileSync(hooksFile, JSON.stringify(shipped));
await look('agent', 'from a subagent, with a plugin hook that allows its own data folder');
console.log('== after every process has ended, the copy holds:', fs.readFileSync(path.join(data, 'words.txt'), 'utf8').trim().split('\n').length, 'lines, one per start');
p.clean();
fs.rmSync(far, { recursive: true, force: true });
