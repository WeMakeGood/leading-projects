// Which ways give a plugin agent the tools of a project's own MCP servers. Each way changes a copy of the builder's
// file, or adds to a made-up project; then the lead starts that agent, which calls two tools of the project's
// `desk` server (ring_bell, empty_till) and one of its `quay` server (count_boats).
// Run: node grants.mjs     Needs the claude CLI. Costs nothing, as changes.mjs does.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { temporary, put, trust, session, call, tag } from '../../components/plugin/checks/steps/sessions.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(here, '../../../plugin');
const server = (name) => ({ command: process.execPath, args: [path.join(here, 'mcp-server.mjs'), name] });
const MCP = ['mcp__desk__ring_bell', 'mcp__desk__empty_till', 'mcp__quay__count_boats'];
const ALLOW = ['mcp__desk__*', 'mcp__quay__*'];

async function look(title, { front = (f) => f, allow = ALLOW, deny = [], env = {}, servers = true, personal = false, own, who = 'leading-projects:builder' } = {}) {
  const place = temporary();
  const plugin = path.join(place.base, 'plugin');
  fs.cpSync(source, plugin, { recursive: true });
  const file = path.join(plugin, 'agents/builder.md');
  fs.writeFileSync(file, front(fs.readFileSync(file, 'utf8')));
  put(path.join(place.project, '.claude/settings.json'), JSON.stringify({ agent: 'leading-projects:lead', enableAllProjectMcpServers: true, permissions: { allow, deny }, env }));
  if (servers) put(path.join(place.project, '.mcp.json'), JSON.stringify({ mcpServers: { desk: server('desk'), ...(personal ? {} : { quay: server('quay') }) } }));
  if (own) put(path.join(place.project, '.claude/agents/own.md'), own);
  trust(place);
  if (personal) {
    // `quay` is the person's own server, in their own settings, not the project's.
    const theirs = path.join(place.config, '.claude.json');
    fs.writeFileSync(theirs, JSON.stringify({ ...JSON.parse(fs.readFileSync(theirs, 'utf8')), mcpServers: { quay: server('quay') } }));
  }
  const { requests } = await session(place, {
    args: ['--plugin-dir', plugin],
    turns: {
      main: [[call('Agent', { description: 'check', prompt: `${tag('worker')} use the desk`, subagent_type: who })]],
      worker: MCP.map((name) => [call(name, {})]),
    },
  });
  const mine = requests.filter((r) => r.who === 'worker');
  console.log(`\n== ${title}`);
  if (!mine.length) {
    console.log(`  the agent did not start: ${requests.at(-1).results.at(-1)?.text.slice(0, 200)}`);
  } else {
    console.log(`  tools it is sent: ${mine[0].tools.join(' ')}`);
    mine.at(-1).results.forEach((r, i) => console.log(`  ${MCP[i]}: ${r.error ? 'ERROR ' : ''}${r.text.replace(/<system-reminder>[\s\S]*/, '').replace(/\s+/g, ' ').trim().slice(0, 130)}`));
    if (own) console.log(`  given the project's own agent file: ${mine[0].system.includes('MADE-UP-AGENT') ? 'yes' : 'no'}`);
  }
  fs.rmSync(place.base, { recursive: true, force: true });
}

const add = (entries) => (f) => f.replace(/^tools: (.*)$/m, `tools: $1, ${entries}`);
const agent = (name, tools) => `---\nname: ${name}\ndescription: A made-up helper.\ntools: ${tools}\n---\nMADE-UP-AGENT.\n`;

console.log('Ways the plugin can give them, by the builder\'s own file');
await look('as it is (the project allows both servers in permissions)');
await look('`mcp__*` added to `tools`', { front: add('mcp__*') });
await look('`mcp__*__*` added to `tools`', { front: add('mcp__*__*') });
await look('`ToolSearch` added to `tools`', { front: add('ToolSearch'), env: { ENABLE_TOOL_SEARCH: 'true' } });
await look('`mcp__desk__*` added to `tools`, which names the server', { front: add('mcp__desk__*') });
const without = (f) => f.replace(/^tools: .*$/m, 'disallowedTools: Agent, WebSearch, WebFetch');
await look('`tools` left out, `disallowedTools: Agent, WebSearch, WebFetch`', { front: without });

console.log('\nWith `tools` left out: what still holds a project\'s tools back');
await look('the project allows nothing in permissions', { front: without, allow: [] });
await look('the project denies `mcp__desk__empty_till`', { front: without, deny: ['mcp__desk__empty_till'] });
await look('the project denies `mcp__quay`', { front: without, deny: ['mcp__quay'] });

await look("`quay` is the person's own server, not the project's", { front: without, personal: true });

console.log('\nWays a project can give them without editing the plugin, the plugin as it is');
await look('its own agent file named `leading-projects:builder`', { own: agent('leading-projects:builder', 'Read, mcp__desk__*') });
await look('its own agent under another name, started by the lead', { own: agent('desk-hand', 'Read, mcp__desk__*'), who: 'desk-hand' });
