// The trial that needs real Windows. It runs the plugin's own scripts, unchanged, and prints a short result to
// send back. From the top folder of the repository:
//
//   node plan/research/checks-on-windows/windows-probe.mjs
//
// It needs Node 18 or later and Git for Windows, and installs nothing. It writes only in a temporary folder that
// it makes itself, and removes that folder at the end. A plugin folder given as an argument is tried instead.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const windows = process.platform === 'win32';
const source = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'plugin'));
const scripts = ['skills/leading-projects/scripts/tasks.mjs', 'skills/leading-projects/scripts/setup.mjs', 'hooks/hook.mjs'];
if (!scripts.every((f) => fs.existsSync(path.join(source, f)))) {
  console.log('No plugin found. Run this from a full copy of the repository, or give the plugin folder as an argument.');
  process.exit(2);
}

const ask = (file, args, options) => spawnSync(file, args, { encoding: 'utf8', timeout: 90000, ...options });
const gitExec = ask('git', ['--exec-path']);
if (gitExec.status !== 0) {
  console.log('This probe needs Git for Windows, and "git" does not run here. Install it from https://git-scm.com/downloads/win, open a new window, and run this again.');
  process.exit(2);
}
// {Git}\mingw64\libexec\git-core
const gitTop = path.resolve(gitExec.stdout.trim(), '..', '..', '..');

// ---- the one folder this writes in, and the only one it deletes

const made = fs.mkdtempSync(path.join(os.tmpdir(), 'lp probe '));
const temp = fs.realpathSync.native(made); // the same folder, under its long name
process.on('exit', () => {
  try {
    // Anything the slow check left running ends when it sees this.
    for (const d of fs.readdirSync(made)) if (fs.existsSync(path.join(made, d, 'beat.js'))) fs.writeFileSync(path.join(made, d, 'stop'), '');
    fs.rmSync(made, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch { console.log(`A folder named "${path.basename(made)}" could not be removed from your temporary folder. It is safe to delete.`); }
});
process.on('SIGINT', () => process.exit(130));

const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const read = (file) => fs.readFileSync(file, 'utf8');
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// The plugin as an install has it: a copy, in a folder with a space in its name.
const plugin = path.join(temp, 'installed plugin');
// File by file: fs.cpSync has failed on some Windows paths that are not ASCII.
(function copy(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    if (e.isDirectory()) copy(path.join(from, e.name), path.join(to, e.name));
    else fs.copyFileSync(path.join(from, e.name), path.join(to, e.name));
  }
})(source, plugin);
const [tasks, setup, hook] = scripts.map((f) => path.join(plugin, f));

// ---- what the scripts are given

const searched = (process.env.PATH || '').split(path.delimiter).map((d) => d.replace(/^"|"$/g, '')).filter(Boolean);
const SH = windows ? ['sh.exe'] : ['sh'];
const GIT = windows ? ['git.exe', 'git.cmd', 'git.bat'] : ['git'];
const holds = (dir, names) => names.some((n) => fs.existsSync(path.join(dir, n)));
const emptyConfig = path.join(temp, 'gitconfig');
write(emptyConfig, '');

// The person's own environment, less PATH and anything that would steer the scripts.
function environment(dirs, more) {
  const kept = Object.entries(process.env).filter(([k]) => {
    const name = k.toUpperCase();
    return name !== 'PATH' && !name.startsWith('LP_') && (!name.startsWith('CLAUDE') || name === 'CLAUDE_CODE_GIT_BASH_PATH');
  });
  return { ...Object.fromEntries(kept), PATH: dirs.join(path.delimiter), GIT_CONFIG_GLOBAL: emptyConfig, ...more };
}

// On Windows the trials run as after a default Git install: git on PATH and sh off it, however it is here.
const usual = windows ? searched.filter((d) => !holds(d, SH)) : [...searched];
usual.unshift(path.dirname(process.execPath)); // so that `node` in a check and in a pasted command is this one
if (windows && ask('git', ['--version'], { env: environment(usual) }).status !== 0) usual.push(path.join(gitTop, 'cmd'));
const bare = searched.filter((d) => !holds(d, SH) && !holds(d, GIT));
const normal = (more) => environment(usual, more);
const noGit = () => { const env = environment(bare); delete env.CLAUDE_CODE_GIT_BASH_PATH; return env; };

// A script of the plugin's, run by this Node. Output goes to a file: a pipe would be held open by a process
// that a check left running, and the wait for it would hide that.
let runs = 0;
function run(cwd, script, args, { env = normal(), input, node = [] } = {}) {
  const out = path.join(temp, `out-${++runs}.txt`);
  const fd = fs.openSync(out, 'w');
  const start = Date.now();
  const r = ask(process.execPath, [...node, script, ...args], { cwd, env, input, stdio: [input === undefined ? 'ignore' : 'pipe', fd, fd] });
  fs.closeSync(fd);
  return { status: r.status, out: read(out).trim(), secs: (Date.now() - start) / 1000 };
}

// A project with one list. `boxes` are { say, check, ticked }.
function project(name, boxes, code) {
  const root = path.join(temp, name);
  const anchor = (s) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').trim().replace(/ /g, '-');
  const list = () => write(path.join(root, 'plan', 'TASKS.md'), `# Tasks\n\n${boxes.map((b) => `- [${b.ticked ? 'x' : ' '}] [${b.say}](README.md#${anchor(b.say)})`).join('\n')}\n`);
  list();
  write(path.join(root, 'plan', 'README.md'), `# Meanings\n${code ? `\n- Code: \`${code}\`\n` : ''}${boxes.map((b) => `\n## ${b.say}\n- Check: \`${b.check}\`\n`).join('')}`);
  const tasksFile = () => read(path.join(root, 'plan', 'TASKS.md'));
  const ticked = (say) => tasksFile().split('\n').some((l) => l.includes(`[x] [${say}](`));
  return { root, list, tasksFile, ticked };
}

// ---- the trials

const results = [];
// A trial gives nothing when it passed, the lines that show what went wrong, or { skip: why }.
function trial(name, body) {
  let got;
  try { got = body(); } catch (e) { got = `the probe itself failed: ${e.message}`; }
  results.push({ name, skip: got && got.skip, wrong: typeof got === 'string' ? got : null });
}
console.log('Running. This can take a minute or two. It writes only in a temporary folder of its own, which it removes.');

// Notes which shell tasks.mjs starts for a check, from outside it.
const spy = path.join(temp, 'spy.cjs');
const spied = path.join(temp, 'shells.txt');
write(spy, `const cp = require('child_process'), real = cp.spawn;
cp.spawn = function (file, ...rest) { require('fs').appendFileSync(process.env.PROBE_SHELLS, file + '\\n'); return real.call(this, file, ...rest); };
require('module').syncBuiltinESMExports();
`);

trial('setup makes a new folder ready', () => {
  const root = path.join(temp, 'new project');
  fs.mkdirSync(root);
  const r = run(root, setup, ['.']);
  const missing = ['plan/outline.md', 'plan/stories.md', '.claude/settings.json'].filter((f) => !fs.existsSync(path.join(root, f)));
  if (r.status !== 0 || missing.length) return `exit ${r.status}, missing: ${missing.join(', ') || 'nothing'}\n${r.out}`;
  if (/no shell to run checks in/.test(r.out)) return 'setup found no shell, though Git is here';
});

const GREP = 'A grep check passes', FAILS = 'A grep check fails', NPX = 'A check starts npx';
const main = project('my project', [
  { say: GREP, check: "out=$(echo '2 scenarios'); printf '%s\\n' \"$out\" | grep -q '^[1-9][0-9]* scenario'" },
  { say: FAILS, check: '[ "$(echo none | grep -c scenario)" = 1 ]', ticked: true },
  { say: NPX, check: 'npx --version' },
]);
trial('check ticks a box whose check uses grep and $(...)', () => {
  const r = run(main.root, tasks, ['check', GREP], { env: normal({ PROBE_SHELLS: spied }), node: ['-r', spy] });
  if (r.status !== 0 || !main.ticked(GREP)) return r.out;
});
trial('check clears a ticked box whose check fails, and keeps the one that passes', () => {
  const r = run(main.root, tasks, ['check']);
  if (main.ticked(FAILS) || !main.ticked(GREP) || !r.out.includes(`failed: "${FAILS}"`)) return r.out;
});
trial('a check can start npx', () => {
  const r = run(main.root, tasks, ['check', NPX]);
  if (!main.ticked(NPX)) return r.out;
});

trial('a check over the time limit is stopped, with everything it started', () => {
  const say = 'A slow check';
  const slow = project('slow', [{ say, check: "node beat.js background & (node beat.js subshell; true) & sh -c 'node beat.js nested; true' & node beat.js direct; true" }]);
  write(path.join(slow.root, 'beat.js'), `const fs = require('fs'), name = process.argv[2];
setInterval(() => { if (fs.existsSync('stop')) process.exit(); fs.appendFileSync(name + '.beat', '.'); }, 100);
setTimeout(() => process.exit(), 60000);
`);
  const r = run(slow.root, tasks, ['check', say], { env: normal({ LP_CHECK_SECONDS: '8' }) });
  const names = ['direct', 'background', 'subshell', 'nested'];
  const size = (n) => { try { return fs.statSync(path.join(slow.root, `${n}.beat`)).size; } catch { return 0; } };
  const before = names.map(size);
  pause(1000);
  const alive = names.filter((n, i) => size(n) > before[i]);
  const never = names.filter((n, i) => !before[i]);
  write(path.join(slow.root, 'stop'), '');
  if (alive.length) return `still running after the stop: ${alive.join(', ')}`;
  if (never.length) return `never started, so their stop wasn't tried: ${never.join(', ')}\n${r.out}`;
  if (!r.out.includes('stopped:') || slow.ticked(say)) return r.out;
  if (r.secs > 20) return `tasks.mjs took ${r.secs.toFixed(0)} s to return, for a limit of 8 s`;
});

// The command printed after a failed check, pasted into each shell a person may have.
const PASTE = "`grep` finds the maker's mark";
const paste = project('paste', [{ say: PASTE, check: 'grep -q mark mark.txt' }]);
const failed = run(paste.root, tasks, ['check', PASTE]);
const command = (/then run: (.*)$/m.exec(failed.out) || [])[1];
write(path.join(paste.root, 'mark.txt'), 'mark\n');
const version = (exe) => {
  const r = ask(exe, ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.ToString()']);
  return r.status === 0 ? r.stdout.trim().split('.').slice(0, 2).join('.') : null;
};
function pasted(exe, args, input) {
  if (!command) return `no command was printed\n${failed.out}`;
  paste.list(); // the box open again
  const r = ask(exe, args, { cwd: paste.root, env: normal(), input });
  if (!paste.ticked(PASTE)) return `the box stayed open, exit ${r.status}\n${r.stdout || ''}${r.stderr || ''}${r.error ? r.error.message : ''}`;
}
const five = windows ? version('powershell.exe') : null;
const seven = version('pwsh');
function powershell(exe) {
  // A script file, with the mark that has Windows PowerShell read it as UTF-8. Where company policy forbids
  // script files, the line is typed in on stdin instead.
  const file = path.join(paste.root, 'paste.ps1');
  write(file, `\uFEFF${command}\r\n`);
  const wrong = pasted(exe, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file]);
  return wrong && /running scripts is disabled|UnauthorizedAccess|execution polic/i.test(wrong) ? pasted(exe, ['-NoProfile', '-Command', '-'], `${command}\n`) : wrong;
}
trial('the printed run: command works in Windows PowerShell 5.1', () => {
  if (!windows) return { skip: 'not Windows' };
  if (!five) return 'powershell.exe did not run';
  return powershell('powershell.exe');
});
trial('the printed run: command works in PowerShell 7', () => (seven ? powershell('pwsh') : { skip: 'not installed here' }));
trial(`the printed run: command works in ${windows ? 'Git Bash' : 'bash'}`, () => {
  write(path.join(paste.root, 'paste.sh'), `${command}\n`);
  return pasted(windows ? path.join(gitTop, 'bin', 'bash.exe') : 'bash', ['paste.sh']);
});

trial(`LP_AFFECTED giving a full ${windows ? 'drive-letter ' : ''}path is read`, () => {
  const say = 'The desk works';
  const desk = project('branch', [{ say, check: 'true', ticked: true }], 'code/desk');
  const code = path.join(desk.root, 'code', 'desk', 'desk.js');
  write(code, '1\n');
  const git = (...args) => {
    const r = ask('git', ['-c', 'user.name=probe', '-c', 'user.email=probe@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: desk.root, env: normal() });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  };
  git('init', '-q');
  git('symbolic-ref', 'HEAD', 'refs/heads/main');
  git('add', '-A');
  git('commit', '-qm', 'start');
  git('checkout', '-qb', 'change');
  write(code, '2\n');
  git('commit', '-qam', 'change');
  const full = path.join(desk.root, 'code', 'desk');
  const affected = (printed) => {
    write(path.join(desk.root, '.git', 'affected.txt'), `${printed}\n`);
    return run(desk.root, tasks, ['check'], { env: normal({ LP_AFFECTED: 'cat .git/affected.txt' }) }).out;
  };
  const wrong = [];
  for (const [how, printed] of windows ? [['backslashes', full], ['forward slashes', full.replaceAll('\\', '/')]] : [['this machine\'s path', full]]) {
    const out = affected(printed);
    if (!out.includes('code it is built from changed')) wrong.push(`with ${how}: ${out}`);
  }
  const other = affected(path.join(desk.root, 'code', 'other'));
  if (!other.includes('Nothing to rerun')) wrong.push(`with another folder's path, which should rerun nothing: ${other}`);
  if (wrong.length) return wrong.join('\n');
});

trial(`the hook refuses a tick by hand${windows ? ', given a drive letter and backslashes' : ''}`, () => {
  const say = 'Not yet done';
  const hand = project('by hand', [{ say, check: 'true' }]);
  const guard = (file, from, to) => run(hand.root, hook, ['guard'], {
    env: normal({ CLAUDE_PROJECT_DIR: hand.root }),
    // The researcher may write a list, so only the tick can be what is refused.
    input: JSON.stringify({ hook_event_name: 'PreToolUse', cwd: hand.root, agent_id: 'probe', agent_type: 'leading-projects:researcher', tool_name: 'Edit', tool_input: { file_path: file, old_string: from, new_string: to } }),
  }).out;
  const file = path.join(hand.root, 'plan', 'TASKS.md');
  // Windows takes a drive letter in either case.
  for (const given of windows ? [file, file[0].toLowerCase() + file.slice(1)] : [file]) {
    const out = guard(given, `- [ ] [${say}]`, `- [x] [${say}]`);
    if (!out.includes('"permissionDecision":"deny"') || !out.includes('A check ticks a box')) return `the tick was not refused: ${out || 'the hook said nothing'}`;
  }
  const out = guard(file, '# Tasks', '# The tasks');
  if (out) return `an edit that ticks nothing was not let through: ${out}`;
});

trial('with Git hidden, nothing is ticked or cleared, and it says what to do', () => {
  const open = 'Open, and would pass';
  const hidden = project('no git', [{ say: 'Ticked, and would fail', check: 'exit 1', ticked: true }, { say: open, check: 'true' }]);
  const before = hidden.tasksFile();
  const env = noGit();
  const out = [run(hidden.root, tasks, ['check'], { env }), run(hidden.root, tasks, ['check', open], { env })].map((r) => r.out);
  if (hidden.tasksFile() !== before) return `the list changed\n${out.join('\n')}`;
  if (!out.every((o) => o.includes('no box was ticked or cleared') && (!windows || o.includes('Install Git for Windows') || o.includes('install Git for Windows')))) return out.join('\n');
});
trial('with Git hidden, setup says to install it', () => {
  if (!windows) return { skip: 'only Windows is told this' };
  const root = path.join(temp, 'another new project');
  fs.mkdirSync(root);
  const r = run(root, setup, ['.'], { env: noGit() });
  if (r.status !== 0 || !r.out.includes('Install Git for Windows')) return r.out;
});

// ---- the result: no user name, folder of theirs or machine name in it

function shellUsed() {
  const file = fs.existsSync(spied) ? read(spied).split('\n')[0] : '';
  if (!file) return 'none was started';
  if (!/[\\/]/.test(file)) return `"${file}", from PATH`;
  // Only the last folders of its path, which name nobody.
  const end = (/(usr[\\/])?bin[\\/][^\\/]+$/i.exec(file) || [path.basename(file)])[0];
  const under = (dir) => Boolean(dir) && file.toLowerCase().startsWith(path.resolve(dir).toLowerCase() + path.sep);
  const place = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramW6432].some(under) ? 'under Program Files' : under(os.homedir()) ? 'under the home folder' : 'elsewhere';
  return `${end}, ${place}`;
}

const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function mask(text) {
  let out = text;
  for (const [folder, name] of [[temp, '<temp>'], [made, '<temp>'], [os.homedir(), '~']]) {
    const slashed = folder.replace(/\\/g, '/');
    // As Windows, forward slashes, JSON and Git Bash each write it.
    const forms = [folder, slashed, folder.replace(/\\/g, '\\\\'), slashed.replace(/^([A-Za-z]):/, (m, d) => `/${d.toLowerCase()}`)];
    for (const form of forms) out = out.replace(new RegExp(literal(form), 'gi'), name);
  }
  out = out.replace(/([\\/]+(?:users|home)[\\/]+)[^\\/\r\n"'<>]+/gi, '$1<user>').replace(/(?<![:\w\\])\\\\[\w.-]+(?=\\)/g, '\\\\<server>');
  let user = '';
  try { user = os.userInfo().username; } catch { /* none to hide */ }
  for (const [word, name] of [[user, '<user>'], [os.hostname(), '<machine>']]) {
    if (word.length > 2) out = out.replace(new RegExp(`\\b${literal(word)}\\b`, 'gi'), name);
  }
  return out;
}
// The last lines of what went wrong, masked.
const shown = (wrong) => mask(wrong).split('\n').map((l) => l.trim()).filter(Boolean).slice(-6).map((l) => `        ${l.length > 200 ? `${l.slice(0, 200)}...` : l}`);

const system = windows ? (Number(os.release().split('.')[2]) >= 22000 ? 'Windows 11' : 'Windows 10 or Server')
  : `NOT Windows (${process.platform === 'darwin' ? 'macOS' : process.platform}): this shows only that the probe runs`;
const gitVersion = (/\d+\.\d+/.exec(ask('git', ['--version']).stdout || '') || ['?'])[0];
const stamp = crypto.createHash('sha256').update(scripts.map((f) => read(path.join(source, f)).replace(/\r/g, '')).join('\0')).digest('hex').slice(0, 8);
const ran = results.filter((r) => !r.skip);
const passed = ran.filter((r) => !r.wrong).length;
const yes = (v) => (v ? 'yes' : 'no');

console.log([
  '',
  '----- copy from here -----',
  `leading-projects Windows probe: ${passed} of ${ran.length} passed`,
  system,
  `Node ${process.versions.node}, git ${gitVersion}, Windows PowerShell ${five || 'none'}, PowerShell ${seven || 'none'}`,
  `plugin scripts ${stamp}`,
  `run from Claude Code: ${yes(process.env.CLAUDECODE)}; in Git Bash: ${yes(process.env.MSYSTEM)}`,
  `sh on PATH where this ran: ${yes(searched.some((d) => holds(d, SH)))}${windows ? ' (the trials run with it off)' : ''}`,
  `shell tasks.mjs used for a check: ${shellUsed()}${process.env.CLAUDE_CODE_GIT_BASH_PATH ? ' (CLAUDE_CODE_GIT_BASH_PATH is set)' : ''}`,
  ...results.flatMap((r) => [
    `${r.skip ? 'skip' : r.wrong ? 'FAIL' : 'pass'}  ${r.name}${r.skip ? ` (${r.skip})` : ''}`,
    ...(r.wrong ? shown(r.wrong) : []),
  ]),
  '----- to here -----',
].join('\n'));
process.exitCode = passed === ran.length ? 0 : 1;
