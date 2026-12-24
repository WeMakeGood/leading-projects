// What a project's `claude -p` session is given before setup, after it, and with `--agent claude` after it:
// the model, the tools, the system prompt and whether a tool of the project's own MCP server can be called.
// Run: node changes.mjs     Needs the claude CLI. Costs nothing: model requests go to the stand-in that the
// plan's checks use, and each project has its own temporary home and Claude settings folder.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { temporary, put, trust, session, quiet, call } from '../../components/plugin/checks/steps/sessions.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const plugin = path.resolve(here, '../../../plugin');
const place = temporary();
const at = (f) => path.join(place.project, f);

put(at('.claude/settings.json'), JSON.stringify({ model: 'claude-sonnet-4-5', enableAllProjectMcpServers: true, permissions: { allow: ['mcp__desk__ring_bell'] } }, null, 2));
put(at('.mcp.json'), JSON.stringify({ mcpServers: { desk: { command: process.execPath, args: [path.join(here, 'mcp-server.mjs'), 'desk'] } } }));

const rings = [[call('ToolSearch', { query: 'select:mcp__desk__ring_bell', max_results: 5 })], [call('mcp__desk__ring_bell', {})]];
// The system prompt without what differs from run to run.
const plain = (s) => s.split(place.base).join('{place}').replace(/cc_version=[^;]*;|cch=[^;]*;/g, '');

async function look(title, args = []) {
  trust(place);
  const { requests } = await session(place, { args: ['--plugin-dir', plugin, ...args], turns: { main: rings } });
  const first = requests[0], last = requests.at(-1);
  console.log(`\n== ${title}`);
  console.log(`  model: ${first.model};  effort: ${first.effort ?? 'none sent'}`);
  console.log(`  tools: ${first.tools.join(' ')}`);
  console.log(`  the MCP call: ${last.results.map((r) => `${r.error ? 'ERROR ' : ''}${r.text.replace(/\s+/g, ' ').slice(0, 90)}`).at(-1)}`);
  return first;
}

const before = await look('before setup: claude -p');
const ran = spawnSync(process.execPath, [path.join(plugin, 'skills/leading-projects/scripts/setup.mjs'), place.project], { env: quiet(place, 'http://127.0.0.1:9'), encoding: 'utf8' });
if (ran.status !== 0) throw new Error(ran.stderr);
await look('after setup: claude -p');
const ordinary = await look('after setup: claude --agent claude -p', ['--agent', 'claude']);

const added = ordinary.tools.filter((t) => !before.tools.includes(t)), lost = before.tools.filter((t) => !ordinary.tools.includes(t));
console.log('\n== `--agent claude` after setup, against the session before setup');
console.log(`  tools added: ${added.join(' ') || 'none'};  tools lost: ${lost.join(' ') || 'none'}`);
console.log(`  system prompt the same: ${plain(before.system) === plain(ordinary.system) ? 'yes' : 'no'}`);
if (plain(before.system) !== plain(ordinary.system)) {
  const a = plain(before.system).split('\n'), b = plain(ordinary.system).split('\n');
  console.log('  only before:', a.filter((l) => !b.includes(l)).slice(0, 12).map((l) => l.slice(0, 140)));
  console.log('  only with --agent claude:', b.filter((l) => !a.includes(l)).slice(0, 12).map((l) => l.slice(0, 140)));
}

// The same project with no `model` of its own, to see what effort setup's `effortLevel` gives a script.
const shared = JSON.parse(fs.readFileSync(at('.claude/settings.json'), 'utf8'));
delete shared.model;
put(at('.claude/settings.json'), JSON.stringify(shared, null, 2));
await look('after setup, no model set: claude --agent claude -p', ['--agent', 'claude']);
delete shared.agent; delete shared.effortLevel;
put(at('.claude/settings.json'), JSON.stringify(shared, null, 2));
await look("without setup's agent and effortLevel, no model set: claude -p");
fs.rmSync(place.base, { recursive: true, force: true });
