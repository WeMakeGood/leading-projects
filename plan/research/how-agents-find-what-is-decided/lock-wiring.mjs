// Is the lock wired into Claude Code? The stand-in plays a builder that writes before and after each read, and this
// prints what each call came back with. Uses no model.
// Usage: node lock-wiring.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn } from 'node:child_process';
import cases from './cases.mjs';
import { copyPlugin } from './versions.mjs';
import { standIn } from './standin.mjs';

const claude = process.env.CLAUDE_BIN || process.env.CLAUDE_CODE_EXECPATH || 'claude';
const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-wire-')));
const plugin = path.join(work, 'plugin'), project = path.join(work, 'project'), config = path.join(work, 'config');
copyPlugin('locked', plugin);
for (const [f, text] of Object.entries(cases.proof.files('locked'))) { fs.mkdirSync(path.dirname(path.join(project, f)), { recursive: true }); fs.writeFileSync(path.join(project, f), text); }
fs.mkdirSync(config);

const at = (f) => path.join(project, f);
const write = ['Write', { file_path: at('app/screen.js'), content: 'export const screenLines = () => [];\n' }];
const read = (f) => ['Read', { file_path: at(f) }];
const script = [write, read('plan/design/members/juniors.md'), write, read('plan/design/members.md'), write];

const results = new Map();
let startText = '';
const model = await standIn('leading-projects:builder', (who, sent) => {
  if (who !== 'agent') return;
  startText ||= JSON.stringify(sent.messages).includes('the design pages of this project') ? 'yes' : 'no';
  for (const m of sent.messages) for (const b of [m.content].flat()) if (b?.type === 'tool_result') results.set(b.tool_use_id, `${b.is_error ? 'ERROR ' : ''}${[b.content].flat().map((c) => c.text ?? c).join(' ')}`);
}, script);
await new Promise((done) => {
  const child = spawn(claude, ['-p', 'Start the agent.', '--setting-sources', 'project', '--strict-mcp-config', '--plugin-dir', plugin, '--permission-mode', 'acceptEdits'], {
    cwd: project, stdio: 'ignore', env: { HOME: os.homedir(), USER: os.userInfo().username, PATH: process.env.PATH, CLAUDE_CONFIG_DIR: config, CLAUDE_SECURESTORAGE_CONFIG_DIR: config, CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1', DISABLE_AUTOUPDATER: '1', ANTHROPIC_BASE_URL: model.url, ANTHROPIC_API_KEY: 'made-up', CLAUDE_CODE_MAX_RETRIES: '0', LP_READS: path.join(work, 'opened') } });
  const limit = setTimeout(() => child.kill(), 90000);
  child.on('close', () => { clearTimeout(limit); done(); });
});
model.close();
console.log(`the builder's start text holds the design tree: ${startText || 'no request seen'}`);
script.forEach(([tool, input], i) => console.log(`${i + 1}. ${tool} ${path.relative(project, input.file_path)}\n   ${(results.get(`toolu_${i + 1}`) ?? 'no result').split(project).join('<project>').split('\n')[0].slice(0, 260)}`));
fs.rmSync(work, { recursive: true, force: true }); // the folder this script's mkdtemp returned
