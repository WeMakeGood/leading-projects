// Which compaction window wins? Asks the installed program, with `/autocompact` and no value, for each mix of
// settings. It is a command the program answers itself: no model is called, and the model's address is a dead one.
// Usage: node precedence.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawnSync } from 'node:child_process';

const claude = process.env.CLAUDE_BIN || process.env.CLAUDE_CODE_EXECPATH || 'claude';
const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-window-')));
const model = 'claude-sonnet-5-6';
const own = (n) => ({ modelSettings: { [model]: { autoCompactWindow: n } } }); // the form `/autocompact` writes
const every = (n) => ({ autoCompactWindow: n });
const variable = (n) => ({ env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: String(n) } });

let n = 0;
function run(label, { user, project, local, shell = {}, args = [], command = '/autocompact', use = model, sub = '', git = false }) {
  const root = path.join(work, String(++n)), config = path.join(root, 'config'), dir = path.join(root, 'project');
  fs.mkdirSync(config, { recursive: true }); fs.mkdirSync(path.join(dir, '.claude'), { recursive: true }); fs.mkdirSync(path.join(dir, sub), { recursive: true });
  if (git) spawnSync('git', ['init', '-q'], { cwd: dir });
  const put = (file, value) => value && fs.writeFileSync(file, JSON.stringify(value));
  put(path.join(config, 'settings.json'), user);
  put(path.join(dir, '.claude', 'settings.json'), project);
  put(path.join(dir, '.claude', 'settings.local.json'), local);
  const r = spawnSync(claude, ['-p', command, '--model', use, '--setting-sources', 'user,project,local', '--strict-mcp-config', ...args], {
    cwd: path.join(dir, sub), encoding: 'utf8', timeout: 60000,
    env: { HOME: os.homedir(), USER: os.userInfo().username, PATH: process.env.PATH, CLAUDE_CONFIG_DIR: config, CLAUDE_SECURESTORAGE_CONFIG_DIR: config, DISABLE_AUTOUPDATER: '1', ANTHROPIC_BASE_URL: 'http://127.0.0.1:9', ANTHROPIC_API_KEY: 'made-up', CLAUDE_CODE_MAX_RETRIES: '0', ...shell } });
  const said = `${r.stdout}${r.stderr}`.trim().split('\n').filter((l) => !/^(Auto-compact summarizes|The auto setting)/.test(l) && l.trim()).join(' | ');
  console.log(`${n}. ${label}\n   ${said}`);
  if (command !== '/autocompact') console.log(`   user settings afterwards: ${fs.existsSync(path.join(config, 'settings.json')) ? fs.readFileSync(path.join(config, 'settings.json'), 'utf8').replace(/\s+/g, '') : 'none'}`);
}

console.log(spawnSync(claude, ['--version'], { encoding: 'utf8' }).stdout.trim());
run('nothing set', {});
run('own /autocompact 500k (user), nothing in the project', { user: own(500000) });
run('project 700000 top-level, nothing of one\'s own', { project: every(700000) });
run('project 700000 top-level, own /autocompact 500k (user)', { project: every(700000), user: own(500000) });
run('project 700000 top-level, own /autocompact auto (user)', { project: every(700000), user: own('auto') });
run('project 700000 top-level, own top-level 500000 (user)', { project: every(700000), user: every(500000) });
run('project 700000 top-level, own 500000 in settings.local.json, per model', { project: every(700000), local: own(500000) });
run('project 700000 top-level, own 500000 in settings.local.json, top-level', { project: every(700000), local: every(500000) });
run('project 700000 top-level, "auto" in settings.local.json, per model', { project: every(700000), local: own('auto') });
run('project 700000 per model, own top-level 500000 (user)', { project: own(700000), user: every(500000) });
run('project 700000 per model, own /autocompact 500k (user)', { project: own(700000), user: own(500000) });
run('project 700000 per model, own top-level 500000 in settings.local.json', { project: own(700000), local: every(500000) });
run('project env variable 700000, own /autocompact 500k (user)', { project: variable(700000), user: own(500000) });
run('project env variable 700000, own 500000 in settings.local.json', { project: variable(700000), local: every(500000) });
run('project env variable 700000, a shell export of 500000', { project: variable(700000), shell: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '500000' } });
run('project 700000 top-level, a shell export of 500000', { project: every(700000), shell: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '500000' } });
run('project 700000 top-level, started with --autocompact 500k', { project: every(700000), args: ['--autocompact', '500k'] });
run('project 700000 top-level, then the person runs /autocompact 500k', { project: every(700000), command: '/autocompact 500k' });
run('project 700000 top-level, a model with a 200k window', { project: every(700000), use: 'claude-haiku-4-5' });
run('project 700000 top-level, session started in a subfolder', { project: every(700000), sub: 'a/b' });
run('the same subfolder, in a git repository', { project: every(700000), sub: 'a/b', git: true });
run('project 700000 top-level, session started as another agent (--agent claude)', { project: every(700000), args: ['--agent', 'claude'] });
fs.rmSync(work, { recursive: true, force: true }); // the folder this script's mkdtemp returned
