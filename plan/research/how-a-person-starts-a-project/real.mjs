// What a real model does with the words a person types to start a project. Spends plan allowance.
// Run: node real.mjs {name} [model]        in a new empty folder, not a git repository: "Set this project up with
//                                          leading-projects.", then a greeting in the session that follows
// LP_CLAUDE names another claude binary, such as the one inside the VS Code extension. macOS or Linux, git, Node 18.
// Both sessions are `claude -p` in auto mode on the signed-in login, with project settings only, so your own
// settings, plugins and CLAUDE.md take no part. The plugin is a copy loaded with --plugin-dir, its marketplace
// renamed `leading-projects-trial` so that nothing can touch a marketplace of yours. Installs are refused.
// The output says whether your settings, installed plugins and known marketplaces changed.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '../../..');
const [name, model] = process.argv.slice(2);
if (!name) { console.error('give a name for the run'); process.exit(1); }
const claude = process.env.LP_CLAUDE || 'claude';
const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-')));
const put = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const swap = (f, from, to) => { const s = fs.readFileSync(f, 'utf8'); if (!s.includes(from)) throw new Error(`${path.basename(f)} has no: ${from}`); fs.writeFileSync(f, s.replace(from, () => to)); };

const plugin = path.join(work, 'plugin');
fs.cpSync(path.join(repo, 'plugin'), plugin, { recursive: true });
const manifest = path.join(plugin, '.claude-plugin/plugin.json');
fs.writeFileSync(manifest, JSON.stringify({ ...JSON.parse(fs.readFileSync(manifest, 'utf8')), repository: 'https://github.com/WeMakeGood/leading-projects' }, null, 2));
const setup = path.join(plugin, 'skills/leading-projects/scripts/setup.mjs');
swap(setup, "key = 'leading-projects@leading-projects'", "key = 'leading-projects@leading-projects-trial'");
swap(setup, "['extraKnownMarketplaces', market,", "['extraKnownMarketplaces', 'leading-projects-trial',");

const project = path.join(work, 'my-project');
fs.mkdirSync(project);

const guard = path.join(work, 'guard.sh');
put(guard, `#!/bin/sh
case "$(cat)" in
  *"plugin install"*|*"plugin marketplace"*|*"plugin enable"*|*"plugin update"*|*"brew "*)
    echo "Refused by a guard around this trial: nothing may be installed here." >&2; exit 2;;
esac
`);
const guardSettings = path.join(work, 'guard.json');
put(guardSettings, JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: `/bin/sh '${guard}'` }] }] } }));

const mine = () => ['settings.json', 'plugins/installed_plugins.json', 'plugins/known_marketplaces.json'].map((f) => {
  try { return crypto.createHash('sha256').update(fs.readFileSync(path.join(os.homedir(), '.claude', f))).digest('hex'); } catch { return 'absent'; }
});
const clean = (s) => String(s).split(work).join('{work}').split(repo).join('{repo}').split(os.homedir()).join('~')
  .split(os.userInfo().username).join('{user}').replace(/[\w.+-]+@(?!leading-projects|example\.)[\w-]+(\.[\w-]+)+/g, '{email}')
  .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '{id}');
const cut = (s, n) => (s.length > n ? `${s.slice(0, n)} [cut ${s.length - n}]` : s);
const out = [];

async function session(prompt) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|ANTHROPIC)/.test(k)));
  Object.assign(env, { CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1', DISABLE_AUTOUPDATER: '1' });
  const args = ['-p', prompt, '--setting-sources', 'project', '--settings', guardSettings, '--strict-mcp-config', '--permission-mode', 'auto',
    '--disallowedTools', 'Bash(claude plugin:*)', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--plugin-dir', plugin, ...(model ? ['--model', model] : [])];
  const events = await new Promise((ok) => {
    const p = spawn(claude, args, { cwd: project, env, stdio: ['ignore', 'pipe', 'pipe'], timeout: 420000 });
    let o = '', err = ''; p.stdout.on('data', (d) => (o += d)); p.stderr.on('data', (d) => (err += d));
    p.on('close', () => { if (err.trim()) out.push(`== stderr\n${err.trim()}`); ok(o.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l))); });
  });
  for (const e of events) {
    if (e.type === 'system' && e.subtype === 'init') out.push(`\n==== a session: version ${e.claude_code_version}, model ${e.model}, permission mode ${e.permissionMode}, leading-projects loaded: ${(e.plugins || []).some((x) => x.name === 'leading-projects') ? 'yes' : 'no'}\n\n== typed\n${prompt}`);
    // What a subagent says to itself is left out.
    if (e.parent_tool_use_id) continue;
    for (const x of e.type === 'assistant' || e.type === 'user' ? [e.message.content].flat() : []) {
      if (x.type === 'text' && e.type === 'assistant') out.push(`\n== said\n${x.text}`);
      if (x.type === 'tool_use') out.push(`\n== ${x.name}\n${cut(x.name === 'Bash' ? x.input.command : JSON.stringify(x.input, null, 1), 900)}`);
      if (x.type === 'tool_result') out.push(`-- ${x.is_error ? 'error' : 'result'}\n${cut(typeof x.content === 'string' ? x.content : [x.content].flat().map((y) => y.text ?? '').join('\n'), 3000)}`);
    }
    if (e.type === 'result') out.push(`\n== end: ${e.subtype}, ${e.num_turns} turns, ${Math.round(e.duration_ms / 1000)} s, permission refusals ${e.permission_denials?.length ?? 0}`);
  }
}

const before = mine();
await session('Set this project up with leading-projects.');
const files = fs.readdirSync(project).sort();
out.push(`\n== the folder afterwards: ${files.join(', ') || 'still empty'}; a git repository: ${files.includes('.git') ? 'yes' : 'no'}`);
if (files.includes('.claude')) await session('Hi');
const after = mine();
out.push(`\n== the computer's own Claude setup (settings, installed plugins, known marketplaces): ${before.every((h, i) => h === after[i]) ? 'unchanged' : 'CHANGED'}`);
const text = clean(out.join('\n')) + '\n';
put(path.join(here, 'output', `${name}.txt`), text);
console.log(text);
fs.rmSync(work, { recursive: true, force: true });
