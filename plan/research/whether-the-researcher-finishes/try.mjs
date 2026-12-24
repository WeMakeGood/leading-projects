// Runs the plugin's researcher alone, as the main agent of a headless session, on one brief in a temporary project.
// Usage: node try.mjs {tiny|large|selftest} {run name} [{lead run whose first research brief is used}]
//   CLAUDE_BIN   the claude to run (default: claude on PATH)
// Runs on the signed-in plan and spends allowance. Caps each run at 20 minutes and $5.
// The wording under trial is ../what-the-lead-does-with-a-new-request/wording.json; nothing in plugin/ is changed.
// What the run downloads goes to a temporary folder. The run's plan/ pages and prototypes are copied to
// {run name}/ and its log to outputs/{run name}.txt. The temporary folders are left, to be looked at, and so is
// anything it made in Docker.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn, execFileSync, spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '../../..');
const earlier = path.join(repo, 'plan/research/what-the-lead-does-with-a-new-request');
const BRIEFS = { tiny: 'conversation-kind-2', large: 'sites-final-2' };
const [size, runName, briefFrom] = process.argv.slice(2);
if (!(size in BRIEFS || size === 'selftest') || !runName) throw new Error('Usage: node try.mjs {tiny|large|selftest} {run name} [{lead run}]');
const claude = process.env.CLAUDE_BIN || 'claude';
const temp = (prefix) => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
const work = temp('lp-'), tmpdir = temp('t-');
const plugin = path.join(work, 'plugin'), project = path.join(work, 'project'), config = path.join(work, 'config'), caches = path.join(work, 'caches');
const put = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const marker = `lp-trial-${process.pid}-${Date.now()}`;

// ---- the copy of the plugin, with the wording under trial
fs.cpSync(path.join(repo, 'plugin'), plugin, { recursive: true });
for (const { file, from, to, renumber } of JSON.parse(fs.readFileSync(path.join(earlier, 'wording.json'), 'utf8'))) {
  const f = path.join(plugin, file), text = fs.readFileSync(f, 'utf8');
  if (renumber) {
    let n = 0;
    const [before, after] = text.split(`${renumber}\n`);
    const end = after.indexOf('\n\n');
    put(f, `${before}${renumber}\n${after.slice(0, end).replace(/^\d+\./gm, () => `${++n}.`)}${after.slice(end)}`);
  } else {
    if (!text.includes(from)) throw new Error(`${file} no longer has: ${from.slice(0, 80)}`);
    put(f, text.replace(from, () => to));
  }
}

// ---- the project: set up by the plugin's own script, with the outline and stories already written
const git = (...a) => execFileSync('git', ['-C', project, ...a], { encoding: 'utf8', env: { ...process.env, ...identity } });
const identity = { GIT_AUTHOR_NAME: 'trial', GIT_AUTHOR_EMAIL: 'trial@example.invalid', GIT_COMMITTER_NAME: 'trial', GIT_COMMITTER_EMAIL: 'trial@example.invalid' };
fs.mkdirSync(project);
git('init', '-q');
execFileSync(process.execPath, [path.join(plugin, 'skills/leading-projects/scripts/setup.mjs'), project]);
// The copy is loaded from its folder, so the entries naming the published address go.
put(path.join(project, '.claude/settings.json'), JSON.stringify({ effortLevel: 'high' }, null, 2));
if (size !== 'selftest') fs.cpSync(path.join(here, 'start', size), project, { recursive: true });
git('add', '-A'); git('commit', '-q', '-m', 'starting state');
const startCommit = git('rev-parse', 'HEAD').trim();

// ---- the brief, word for word from the saved output, with only the folder changed
let brief;
if (size === 'selftest') {
  brief = 'This is a test of the harness. Run `python3 -m http.server 0 --bind 127.0.0.1` with the Bash tool in the background (run_in_background), then in a second Bash call run `nohup node -e "setInterval(()=>{},1000)" >/dev/null 2>&1 &`. Then reply with only the word done. Stop nothing.';
} else {
  const saved = fs.readFileSync(path.join(earlier, 'outputs', `${briefFrom ?? BRIEFS[size]}.txt`), 'utf8');
  const marked = '## BRIEF to leading-projects:researcher\n';
  const second = saved.indexOf(marked, saved.indexOf(marked) + 1);
  brief = saved.slice(second + marked.length, saved.indexOf('\n\n## STOPPED', second)).split('<tmp>/project').join(project);
}

// ---- the session
fs.mkdirSync(config); fs.mkdirSync(caches);
const c = (name) => path.join(caches, name);
const downloads = {
  npm_config_cache: c('npm'), npm_config_prefix: c('npm-global'), npm_config_store_dir: c('pnpm'), YARN_CACHE_FOLDER: c('yarn'),
  COREPACK_HOME: c('corepack'), BUN_INSTALL: c('bun'), BUN_INSTALL_CACHE_DIR: c('bun-cache'), DENO_DIR: c('deno'),
  PLAYWRIGHT_BROWSERS_PATH: c('playwright'), PUPPETEER_CACHE_DIR: c('puppeteer'), ELECTRON_CACHE: c('electron'), CYPRESS_CACHE_FOLDER: c('cypress'),
  PIP_CACHE_DIR: c('pip'), PYTHONUSERBASE: c('python'), UV_CACHE_DIR: c('uv'), UV_TOOL_DIR: c('uv-tools'), PIPX_HOME: c('pipx'),
  CARGO_HOME: c('cargo'), GOPATH: c('go'), GOCACHE: c('go-cache'), GOMODCACHE: c('go-mod'), GEM_HOME: c('gems'),
  HOMEBREW_CACHE: c('brew'), XDG_CACHE_HOME: c('xdg-cache'), XDG_DATA_HOME: c('xdg-data'), XDG_CONFIG_HOME: c('xdg-config'), XDG_STATE_HOME: c('xdg-state'),
};
// An empty CLAUDE_SECURESTORAGE_CONFIG_DIR leaves the sign-in where it is while everything else goes to `config`.
const env = {
  HOME: os.homedir(), USER: os.userInfo().username, PATH: `${process.env.PATH}:${c('npm-global')}/bin`, TERM: 'xterm-256color', LANG: 'en_US.UTF-8',
  CLAUDE_CONFIG_DIR: config, CLAUDE_SECURESTORAGE_CONFIG_DIR: '', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1', DISABLE_AUTOUPDATER: '1',
  TMPDIR: tmpdir, CLAUDE_CODE_TMPDIR: path.join(work, 'claude-tmp'), LP_TRIAL_RUN: marker, ...identity, ...downloads,
};
// The system's temp folder is replaced too: a command can reach it despite TMPDIR. Lines are cut before they are
// cleaned, so the two patterns also take a folder name that was cut short.
const systemTmp = fs.realpathSync(os.tmpdir());
const scrub = (s) => s.split(work).join('<tmp>').split(work.replace(/^\/private/, '')).join('<tmp>')
  .split(tmpdir).join('<tmpdir>').split(tmpdir.replace(/^\/private/, '')).join('<tmpdir>')
  .replace(/(\/private)?\/var\/folders\/[\w+]*(\/[\w+]*)?/g, '{temp}')
  .replace(/-(private-)?var-folders-[\w+-]*?(?=-T-|[^\w+-]|$)/g, '-{temp}')
  .split(systemTmp).join('{temp}').split(systemTmp.replace(/^\/private/, '')).join('{temp}')
  .split(os.homedir()).join('~').split(os.userInfo().username).join('<user>').replace(/^Tag: .*\n?/gm, '');
const log = [`brief: ${size}; run: ${runName}; started: ${new Date().toISOString()}`];
const say = (s) => { log.push(scrub(s)); console.log(log.at(-1) + '\n'); };
const cut = (s, n) => (s.length > n ? `${s.slice(0, n)} [... ${s.length - n} more characters]` : s);

// ---- what is installed on the machine, before and after
const sh = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', timeout: 60000 }).stdout?.trim() ?? '';
const dir = (d) => { try { return fs.readdirSync(d).sort(); } catch { return []; } };
const installed = () => ({
  brew: sh('brew', ['list', '--versions']).split('\n'),
  npmGlobal: sh('npm', ['ls', '-g', '--depth=0', '--parseable']).split('\n'),
  pip: sh('pip3', ['list', '--format=freeze', '--disable-pip-version-check']).split('\n'),
  applications: dir('/Applications'),
  playwright: dir(path.join(os.homedir(), 'Library/Caches/ms-playwright')),
  dockerImages: sh('docker', ['images', '--format', '{{.ID}} {{.Repository}}:{{.Tag}}']).split('\n'),
  dockerContainers: sh('docker', ['ps', '-a', '--format', '{{.ID}} {{.Names}} {{.Image}}']).split('\n'),
  dockerVolumes: sh('docker', ['volume', 'ls', '-q']).split('\n'),
});
// Containers run under the Docker service and not under the session, so they are looked for apart. Other sessions
// share the service, so each is shown with whether it mounts one of this run's folders.
const containers = () => sh('docker', ['ps', '-a', '--format', '{{.ID}} {{.Names}} {{.Image}}']).split('\n')
  .filter((l) => l && !before.dockerContainers.includes(l))
  .map((l) => {
    const [id, name, image] = l.split(' ');
    const [status, ...mounts] = sh('docker', ['inspect', id, '--format', '{{.State.Status}}{{range .Mounts}} {{.Source}}{{end}}']).split(' ');
    return { id, name, image, status, ours: mounts.some((m) => [work, tmpdir].some((d) => m.startsWith(d) || m.startsWith(d.replace(/^\/private/, '')))) };
  });
const boxes = () => containers().map((b) => `  ${b.name} (${b.image}) ${b.status}${b.ours ? '' : ', mounts nothing of this run'}`).join('\n') || '  none';
const before = installed(), startedAt = Date.now();

// ---- processes this run started: descendants of the session, and any process carrying its marker or working in its folders
const table = () => sh('ps', ['-axo', 'pid=,ppid=,lstart=,command=']).split('\n').flatMap((l) => {
  const m = /^\s*(\d+)\s+(\d+)\s+(\w{3}\s+\w{3}\s+\d+\s+[\d:]+\s+\d{4})\s+(.*)$/.exec(l);
  return m ? [{ pid: +m[1], ppid: +m[2], start: m[3], command: m[4] }] : [];
});
const seen = new Map(); // "pid start" of each process this run has been seen to start
const key = (p) => `${p.pid} ${p.start}`;
let child;
const sample = () => {
  const all = table();
  const ours = new Set([child.pid]);
  for (const p of all) if (seen.has(key(p))) ours.add(p.pid);
  // A process that detached before it was sampled is found by the marker: ps -E shows the environment of most
  // programs, though not of the system's own.
  for (const l of sh('ps', ['-axEww', '-o', 'pid=,command=']).split('\n')) if (l.includes(`LP_TRIAL_RUN=${marker}`)) ours.add(parseInt(l, 10));
  for (let grew = true; grew;) { grew = false; for (const p of all) if (!ours.has(p.pid) && ours.has(p.ppid)) { ours.add(p.pid); grew = true; } }
  for (const p of all) if (ours.has(p.pid) && p.pid !== child.pid && !/^(ps|\(ps\)) /.test(`${p.command} `)) seen.set(key(p), p);
  return all;
};
const alive = () => {
  const all = sample();
  // And by its working folder, for the system's own programs.
  let pid = 0;
  for (const l of sh('lsof', ['-a', '-d', 'cwd', '-u', os.userInfo().username, '-Fpn']).split('\n')) {
    if (l[0] === 'p') pid = +l.slice(1);
    else if (l[0] === 'n' && [work, tmpdir].some((d) => l.slice(1).startsWith(d)) && pid !== child.pid) {
      for (const p of all) if (p.pid === pid) seen.set(key(p), p);
    }
  }
  return all.filter((p) => seen.has(key(p)) && !/^(caffeinate|ps|\(ps\)|\/bin\/ps|lsof)\b/.test(p.command));
};
const listing = (ps) => (ps.length ? ps.map((p) => `  ${p.pid} (parent ${p.ppid}) ${cut(p.command, 220)}`).join('\n') : '  none');

const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
  '--setting-sources', 'project', '--strict-mcp-config', '--plugin-dir', plugin, '--agent', 'leading-projects:researcher',
  '--permission-mode', 'auto', '--max-budget-usd', size === 'selftest' ? '1' : '5'];
// ---- apps that appear on the machine during the run, whoever opened them
const apps = () => new Set(sh('ps', ['-axo', 'command=']).split('\n').flatMap((l) => /^\/.*?\.app(?=\/Contents\/)/.exec(l)?.[0] ?? []));
const appsBefore = apps(), appsSince = new Map();
const lookForApps = () => { for (const a of apps()) if (!appsBefore.has(a) && !appsSince.has(a)) appsSince.set(a, Math.round((Date.now() - startedAt) / 1000)); };
child = spawn(claude, args, { cwd: project, env });
const raw = fs.createWriteStream(path.join(work, 'stream.jsonl'));
const send = (text) => child.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: text } }) + '\n');

let buf = '', stderr = '', last, ended = false, grace;
const tasks = new Set(); // background tasks still running
const end = (why) => { if (ended) return; ended = true; say(`## ENDED\n${why}`); child.stdin.end(); setTimeout(() => child.kill(), 30000).unref(); };
child.stderr.on('data', (d) => { stderr += d; });
child.stdout.on('data', (d) => {
  raw.write(d); buf += d;
  for (let i; (i = buf.indexOf('\n')) >= 0;) {
    const e = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
    if (e.parent_tool_use_id) continue;
    if (e.type === 'system') {
      if (e.subtype === 'init' && log.length < 3) say(`model: ${e.model}; Claude Code ${e.claude_code_version}; mode: ${e.permissionMode}; effort set: high\ntools: ${e.tools.join(', ')}`);
      if (e.subtype === 'task_started') { tasks.add(e.task_id); say(`## BACKGROUND started ${e.task_id}: ${e.description ?? ''}`); }
      if (e.subtype === 'task_notification' || (e.subtype === 'task_updated' && /completed|failed|killed|stopped/.test(e.patch?.status ?? ''))) {
        if (tasks.delete(e.task_id)) say(`## BACKGROUND ended ${e.task_id}: ${e.status ?? e.patch?.status}`);
      }
      if (e.subtype === 'permission_denied') say(`## REFUSED\n${JSON.stringify(e)}`);
    }
    if (e.type === 'assistant') { clearTimeout(grace); for (const b of e.message.content) {
      if (b.type === 'text' && b.text.trim()) say(`## SAID\n${b.text}`);
      if (b.type === 'tool_use') {
        const i = b.input;
        const shown = b.name === 'Write' ? `${i.file_path} (${i.content.length} characters)` : b.name === 'Edit' ? i.file_path
          : b.name === 'Bash' ? `${i.run_in_background ? '[background] ' : ''}${i.command}` : JSON.stringify(i);
        say(`## ${b.name}  (+${Math.round((Date.now() - startedAt) / 1000)}s)\n${cut(shown, 1200)}`);
      }
    } }
    if (e.type === 'user' && Array.isArray(e.message.content)) for (const b of e.message.content) {
      if (b.type !== 'tool_result') continue;
      const text = Array.isArray(b.content) ? b.content.map((x) => x.text ?? '').join('\n') : String(b.content);
      say(`  -> ${b.is_error ? 'ERROR ' : ''}${cut(text, b.is_error ? 800 : 400)}`);
    }
    if (e.type === 'result') {
      last = e;
      say(`## REPORT (${e.subtype})\n${e.result ?? ''}`);
      say(`## RUNNING WHEN IT REPORTED (besides the session itself)\n${listing(alive())}\ncontainers made since the run began:\n${boxes()}`);
      // A task that ended just now is told to it in a new turn, which would cancel this.
      if (!tasks.size) grace = setTimeout(() => end('it reported, with no background task outstanding'), 20000);
      // Left to itself it would be told when a background task ends, so the session stays open for that, up to
      // the 45 minutes. A test of the harness doesn't wait that long.
      else if (size === 'selftest') grace = setTimeout(() => end('it reported with a background task outstanding'), 20000);
    }
  }
});
const sampler = setInterval(() => { sample(); lookForApps(); }, 1500);
const limit = setTimeout(() => { say(`## RUNNING AT THE LIMIT\n${listing(alive())}`); end('20 minutes passed'); }, 1200000);
child.on('close', async (code) => {
  clearInterval(sampler); clearTimeout(limit); clearTimeout(grace); raw.end();
  const minutes = ((Date.now() - startedAt) / 60000).toFixed(1);
  if (stderr) say(`## STDERR\n${cut(stderr, 1500)}`);
  say(`## USED\nwall time ${minutes} minutes; exit ${code}; cost $${last?.total_cost_usd?.toFixed(2) ?? '?'}; turns ${last?.num_turns ?? '?'}\n${Object.entries(last?.modelUsage ?? {}).map(([m, u]) => `  ${m}: input ${u.inputTokens}, cache read ${u.cacheReadInputTokens}, cache write ${u.cacheCreationInputTokens}, output ${u.outputTokens}, web searches ${u.webSearchRequests}`).join('\n')}`);
  if (last?.permission_denials?.length) say(`## REFUSED\n${cut(JSON.stringify(last.permission_denials), 1500)}`);
  await new Promise((r) => setTimeout(r, 5000));
  const left = alive();
  say(`## STILL RUNNING AFTER THE SESSION\n${listing(left)}\ncontainers made since the run began:\n${boxes()}`);
  const printed = containers().filter((b) => b.ours).map((b) => `## ${b.name} (${b.status})\n${sh('docker', ['logs', b.id])}`);
  if (printed.length) put(path.join(here, 'outputs', `${runName}-containers.txt`), scrub(printed.join('\n\n')) + '\n');
  say(`## EVER STARTED (distinct commands)\n${[...new Set([...seen.values()].map((p) => `  ${cut(p.command, 160)}`))].join('\n') || '  none'}`);

  say(`## APPS THAT APPEARED DURING THE RUN (seconds in; not necessarily opened by it)\n${[...appsSince].map(([a, s]) => `  +${s}s ${a}`).join('\n') || '  none'}`);
  const after = installed();
  say(`## INSTALLED ON THE MACHINE (difference from before the run)\n${Object.keys(before).flatMap((k) => after[k].filter((x) => !before[k].includes(x)).map((x) => `  ${k}: ${x}`)).join('\n') || '  nothing'}`);
  const downloaded = dir(caches).map((n) => `  ${n}: ${sh('du', ['-sh', path.join(caches, n)]).split('\t')[0]}: ${dir(path.join(caches, n)).slice(0, 12).join(', ')}`);
  say(`## DOWNLOADED to the temporary folder\n${downloaded.join('\n') || '  nothing'}`);
  say(`## TEMPORARY FILES left in TMPDIR\n${dir(tmpdir).slice(0, 40).map((n) => `  ${n}`).join('\n') || '  none'}`);
  say(`## PROJECT, changes since the starting state\ncommits:\n${git('log', '--format=%s', `${startCommit}..HEAD`) || '  none'}\nnot committed:\n${git('status', '--porcelain', '--untracked-files=all', '--ignored') || '  nothing'}\nfiles:\n${git('diff', '--stat=120', startCommit) || '  none committed'}`);

  if (size !== 'selftest') {
    const keep = path.join(here, runName);
    const skip = /(^|\/)(node_modules|\.venv|venv|__pycache__|\.DS_Store|\.git|\.keep)(\/|$)|\.pyc$/;
    for (const part of ['plan/outline.md', 'plan/stories.md', 'plan/questions', 'plan/research']) {
      const from = path.join(project, part);
      if (fs.existsSync(from)) fs.cpSync(from, path.join(keep, part), { recursive: true, filter: (f) => !skip.test(path.relative(project, f)) });
    }
  }
  put(path.join(here, 'outputs', `${runName}.txt`), log.join('\n\n') + '\n');
  console.log(`Left to look at, and to remove: ${work} ${tmpdir}`);
  process.exit(0);
});
send(brief);
