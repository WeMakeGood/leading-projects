// Runs as a hook, or under the Claude Code binary. Records that it ran and under what.
import fs from 'node:fs';
const how = process.argv[2] || 'unknown';
const runtime = typeof Bun === 'undefined' ? `node ${process.version}` : `bun ${Bun.version}`;
fs.writeFileSync(`/tmp/hook-${how}.txt`, `${how}: ran under ${runtime}\n`);
