// A made-up MCP server over stdio, standing for a design file, a database or an issue tracker.
// Usage: node mcp-server.mjs {name}. It has one tool that reads and one that writes.
const name = process.argv[2] || 'desk';
const tools = name === 'desk' ? ['ring_bell', 'empty_till'] : ['count_boats'];
let buf = '';
process.stdin.on('data', (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1);
    if (!line.trim()) continue;
    const m = JSON.parse(line);
    if (m.id === undefined) continue;
    const result = m.method === 'initialize' ? { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name, version: '1' } }
      : m.method === 'tools/list' ? { tools: tools.map((t) => ({ name: t, description: `A made-up tool: ${t}.`, inputSchema: { type: 'object', properties: {} } })) }
      : m.method === 'tools/call' ? { content: [{ type: 'text', text: `RAN ${m.params.name}` }] } : {};
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }) + '\n');
  }
});
