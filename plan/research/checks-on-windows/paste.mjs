// What the "run: ..." command that tasks.mjs prints does when it is pasted into PowerShell, which Claude Code
// treats as the primary shell on Windows. `node` is a stand-in that prints what it was given.
// Run: node plan/research/checks-on-windows/paste.mjs  (needs Docker; pulls mcr.microsoft.com/dotnet/sdk, which holds PowerShell)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { copy, tasks, project, run, show } from './copy.mjs';

const image = 'mcr.microsoft.com/dotnet/sdk:9.0';
const statements = [
  '`tasks.mjs` ticks a box',
  "`setup.mjs` keeps the person's own `CLAUDE.md`",
  'A box is ticked',
];

// Puts the stand-in on PATH, then runs what arrives on stdin in PowerShell or in sh. No network.
const inside = (shell) => `printf '#!/bin/sh\\nshift\\nfor a in "$@"; do printf "  got: %%s\\\\n" "$a" | cat -vT; done\\n' > /usr/local/bin/node
chmod +x /usr/local/bin/node
cat > /tmp/line.ps1
${shell === 'pwsh' ? 'pwsh -NoProfile -File /tmp/line.ps1' : 'sh /tmp/line.ps1'} 2>&1`;
const paste = (shell, line) => {
  const r = spawnSync('docker', ['run', '--rm', '-i', '--network', 'none', image, 'sh', '-c', inside(shell)], { encoding: 'utf8', input: `${line}\n` });
  return r.status === 0 ? r.stdout.trimEnd() : `${r.stdout}  failed, exit ${r.status}: the command did not run`;
};

const root = project('paste', statements.map((say) => ({ say, check: 'node -e process.exit(1)' })));
const lines = statements.map((s) => run(root, tasks, ['check', s]).out).join('\n');
const commands = [...lines.matchAll(/then run: (.*)$/gm)].map((m) => m[1]);

commands.forEach((line, i) => {
  show(`statement: ${statements[i]}`,
    `printed: ${line.replace(/"[^"]*tasks\.mjs"/, '"tasks.mjs"')}`,
    ' pasted into sh', paste('sh', line),
    ' pasted into PowerShell 7.5', paste('pwsh', line));
});

// Option B's cost: the check the plugin's own blank form gives, read by a shell that is not sh.
const form = fs.readFileSync(path.join(copy, 'skills', 'leading-projects', 'templates', 'README.md'), 'utf8');
const check = /^- Check: `(.*)`$/m.exec(form)[1].replace(/\{[^}]*\}/, 'x.feature');
const npx = "printf '#!/bin/sh\\necho 1 scenario\\n' > /usr/local/bin/npx && chmod +x /usr/local/bin/npx\n";
const form_in = (shell) => spawnSync('docker', ['run', '--rm', '-i', '--network', 'none', image, 'sh', '-c', npx + inside(shell)], { encoding: 'utf8', input: `${check}\n` });
for (const shell of ['sh', 'pwsh']) {
  const r = form_in(shell);
  show(`the blank form's check, run by ${shell}, with a test runner that passes`, `exit ${r.status}`, r.stdout.trimEnd());
}
