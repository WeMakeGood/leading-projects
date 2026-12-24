// Rehearses the publishing steps under "Before publishing" in plan/components/plugin/README.md, taking the commands
// from that page, against stand-ins on this computer: bare repositories for the archive and the public one, and a
// stand-in for GitHub's API that `gh` is pointed at through a unix socket. Nothing is sent to GitHub. `npm ci`
// fetches from the npm registry.
//   node plan/research/publishing-steps/rehearse.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../components/plugin/checks/steps/serve.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const PUBLIC = 'https://github.com/WeMakeGood/leading-projects.git';
const ARCHIVE = 'https://github.com/WeMakeGood/leading-projects-archive-2026-12.git';
const VERSION = '9.9.9';
const TAG = `leading-projects--v${VERSION}`;
const PUBLIC_BOX = 'The public repository `WeMakeGood/leading-projects` starts at one commit of this tree, and Claude Code installs the plugin from it';

// The page's command blocks, in order.
const COMPONENT = 'plan/components/plugin';
const page = fs.readFileSync(path.join(repo, COMPONENT, 'README.md'), 'utf8');
const section = page.slice(page.indexOf('\nBefore publishing:'));
const blocks = [...section.matchAll(/^ *```\n([\s\S]*?)^ *```$/gm)].map((m) => m[1].split('\n').map((l) => l.trim()).filter(Boolean));
if (blocks.length !== 6) throw new Error(`expected 6 command blocks on the page, found ${blocks.length}: bring this script in line with it`);
const [where, checks, tagging, publishing, cloning, recording] = blocks;

const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-publishing-')));
const at = (...p) => path.join(work, ...p);
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
write(at('home', '.gitconfig'), `[user]\n\tname = rehearsal\n\temail = rehearsal@example.invalid
[url "${at('public.git')}"]\n\tinsteadOf = ${PUBLIC}
[url "${at('archive.git')}"]\n\tinsteadOf = ${ARCHIVE}\n`);
write(at('plain.gitconfig'), '');
write(at('gh', 'config.yml'), 'version: "1"\nhttp_unix_socket: ../g.sock\n');
const env = {
  PATH: process.env.PATH, HOME: at('home'), CLAUDE_CONFIG_DIR: at('config'), GIT_CONFIG_NOSYSTEM: '1',
  // Should a rewrite above be missed, git still can't reach anything but this computer's files.
  GIT_ALLOW_PROTOCOL: 'file', GIT_SSH_COMMAND: 'false', GIT_TERMINAL_PROMPT: '0',
  npm_config_cache: at('npm'), GH_CONFIG_DIR: at('gh'), GH_TOKEN: 'stand-in', NO_COLOR: '1',
  DISABLE_AUTOUPDATER: '1', DISABLE_TELEMETRY: '1', GH_TELEMETRY: 'false',
};

const scrub = (s) => s.replaceAll(work, '{work}').replaceAll(repo, '{repo}');
let cwd = work;
// Runs one command as typed. `fails` says a failure is what's expected.
async function run(command, { fails = false, more = {}, quiet = false } = {}) {
  const child = spawn('sh', ['-c', command], { cwd, env: { ...env, ...more }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  const status = await new Promise((ok) => child.on('close', ok));
  const shown = scrub(out.trimEnd()).split('\n');
  console.log(`$ ${scrub(command)}`);
  if (out.trim() && !quiet) console.log((shown.length > 14 ? [...shown.slice(0, 4), '...', ...shown.slice(-9)] : shown).map((l) => `    ${l}`).join('\n'));
  if (status) console.log(`    (exit ${status})`);
  if (Boolean(status) !== fails) throw new Error(`${command}: exit ${status}, which was not expected\n${out}`);
  return out.trim();
}
const fill = (line, blanks) => Object.entries(blanks).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, v), line);
const all = async (lines, blanks = {}, options) => {
  const out = [];
  for (const l of lines) out.push(await run(fill(l, { version: VERSION, ...blanks }), options));
  return out;
};
const say = (s) => console.log(`\n== ${s}`);
const expect = (ok, what) => { if (!ok) throw new Error(`not as the page says: ${what}`); console.log(`  -> ${what}`); };
const lists = 'node plugin/skills/leading-projects/scripts/tasks.mjs';
const bare = (s) => s.replaceAll('`', '');
const words = { why: 'A made-up reason.', 'what installs get, and why': 'A made-up release.', 'what it is': 'made-up' };

// GitHub's API, as far as `gh release create` asks of it.
const asked = [];
const api = http.createServer((q, r) => {
  let body = '';
  q.on('data', (d) => (body += d)).on('end', async () => {
    asked.push({ method: q.method, url: q.url, body });
    const send = (code, json) => { r.writeHead(code, { 'content-type': 'application/json' }); r.end(JSON.stringify(json)); };
    if (q.url.endsWith('/graphql')) {
      const { variables = {} } = JSON.parse(body);
      const ref = Object.values(variables).find((v) => String(v).startsWith('refs/tags/'));
      // It answers for whichever repository `gh` names, so that the wrong one has no such tag.
      const named = at(/archive/.test(JSON.stringify(variables)) ? 'archive.git' : 'public.git');
      const there = ref && fs.existsSync(named) && await new Promise((ok) => spawn('git', ['-C', named, 'rev-parse', '-q', '--verify', ref]).on('close', (s) => ok(s === 0)));
      return send(200, { data: { repository: { ref: there ? { id: 'made-up' } : null } } });
    }
    if (q.method === 'POST' && q.url.endsWith('/releases')) {
      const url = 'https://github.com/WeMakeGood/leading-projects/releases/tag/made-up';
      return send(201, { id: 1, url, html_url: url, upload_url: url });
    }
    send(404, { message: 'the stand-in answers nothing else' });
  });
});

// The public repository's check reaches the real GitHub. This tells it of the stand-in in the folder looked at, as
// its own stand-in run does, so that it asks this computer instead.
let web, askedStandIn = 0;
async function nameStandIn() {
  if (!web) {
    web = await serve(work);
    web.server.on('request', () => askedStandIn++);
  }
  const file = path.join(cwd, 'cucumber.json');
  const config = JSON.parse(fs.readFileSync(file, 'utf8'));
  config.default.worldParameters = { standIn: `${web.origin}/public.git` };
  write(file, JSON.stringify(config));
}
const from = process.cwd();
try {
  process.chdir(work); // a socket's full path here is longer than the system allows
  await new Promise((ok) => api.listen('g.sock', ok));

  say('Set up: this folder as a clone, its origin the archive, its old main, and the person\'s tries recorded');
  await run(`git clone -q --no-hardlinks "${repo}" here`);
  await run(`git init -q --bare -b main archive.git`);
  cwd = at('here');
  const branch = await run('git branch --show-current');
  await run(`git branch -q main origin/main && git remote set-url origin ${ARCHIVE}`);
  await run('npm ci', { quiet: true });
  const tasks = () => fs.readFileSync(path.join(cwd, COMPONENT, 'TASKS.md'), 'utf8');
  const open = [...tasks().matchAll(/- \[ \] \[(.*)\]\(README\.md#/g)].map((m) => m[1]).filter((s) => s !== PUBLIC_BOX);
  const hasTry = (s) => page.split(/^## /m).some((x) => x.startsWith(`${s}\n`) && /^- Try:/m.test(x));
  for (const s of open.filter(hasTry)) await run(`${lists} tried "${bare(s)}"`);
  if (await run('git status --porcelain')) await run(`git commit -q -m "Made-up tries." plan/TASKS.md ${COMPONENT}/TASKS.md`);

  say('A wrong branch: main');
  await run('git checkout -q main');
  expect((await all(where))[1] !== branch, 'step 1 shows the wrong branch');
  await run(fill(checks[0], {}), { fails: true });
  const wrong = await all(tagging, words);
  expect(wrong[1] === '' && wrong[2].split('\n')[0] === wrong[2].split('\n')[1] && wrong[3] === '1', 'step 3\'s comparisons all pass on the wrong branch, so only steps 1 and 2 catch it');
  await run(`git tag -d ${TAG}`);
  await run(`git checkout -q ${branch}`);

  say('Step 1');
  await all(where);
  say('Step 2');
  const manifest = path.join(cwd, 'plugin', '.claude-plugin', 'plugin.json');
  write(manifest, fs.readFileSync(manifest, 'utf8').replace(/"version": "[^"]*"/, `"version": "${VERSION}"`));
  if (!checks.at(-1).endsWith(' report')) throw new Error('step 2 no longer ends with `report`: bring this script in line with it');
  await all(checks.slice(0, -1), words);
  // `report` runs the check of the public repository's open box, so it alone is told of the stand-in. The file is put
  // back at once, or step 3 would find the folder changed.
  await nameStandIn();
  const [report] = await all(checks.slice(-1), words);
  await run('git checkout -q cucumber.json');
  expect(askedStandIn > 0, 'the public repository\'s check asked the stand-in, not GitHub');
  const stillOpen = report.split('\n').filter((l) => /^\s*\[ \]/.test(l));
  expect(stillOpen.length === 2 && stillOpen[0].startsWith('[ ] plugin: ') && stillOpen[1].includes(PUBLIC_BOX), `report shows open the public repository's box and the component's line above it (${stillOpen.length} open)`);

  say('Step 3');
  const first = await all(tagging, words);
  expect(first[1] === '' && first[2].split('\n')[0] === first[2].split('\n')[1] && first[3] === '1', 'nothing, one hash twice, 1');

  say('A fix committed after tagging, and step 3 run again as it stands');
  fs.appendFileSync(path.join(cwd, 'README.md'), '\nA made-up fix.\n');
  await run('git commit -q -m "A made-up fix." README.md');
  await run(fill(tagging[0], { version: VERSION, ...words }), { fails: true });
  const [left, right] = (await run(fill(tagging[2], { version: VERSION }))).split('\n');
  expect(left !== right, 'the hashes differ: pushing now would publish the tree without the fix');
  await run(`git tag -d ${TAG}`);
  const again = await all(tagging, words);
  expect(again[2].split('\n')[0] === again[2].split('\n')[1] && again[3] === '1', 'after clearing the tag, step 3 passes');

  say('A tag made on HEAD by mistake');
  await run('git tag -a made-up-mistake -m x');
  expect(Number(await run('git rev-list --count made-up-mistake')) > 1, 'a count above 1');
  await run('git tag -d made-up-mistake');

  say('Step 4, with the first push refused. `gh repo create` is stood in for by a bare repository');
  if (publishing.filter((l) => l.startsWith('gh repo create ')).length !== 1) throw new Error('step 4 has no `gh repo create` line to stand in for');
  await run(`git init -q --bare -b main "${at('public.git')}"`);
  write(at('public.git', 'hooks', 'pre-receive'), '#!/bin/sh\nexit 1\n');
  fs.chmodSync(at('public.git', 'hooks', 'pre-receive'), 0o755);
  const push = fill(publishing.find((l) => l.startsWith('git push ')), { version: VERSION });
  await run(push, { fails: true });
  expect(await run(`git -C "${at('public.git')}" for-each-ref`) === '', 'nothing landed');
  fs.rmSync(at('public.git', 'hooks', 'pre-receive'));
  await run(push);
  await run(`git -C "${at('public.git')}" for-each-ref --format="%(objecttype) %(refname)"`);

  say('Step 5: clone and release. For `gh`, the clone\'s origin reads as the public address');
  cwd = work;
  const folders = { 'a folder outside this one': at('clone'), 'that folder': at('clone') };
  await run(fill(cloning[0], folders));
  cwd = at('clone');
  await run(fill(cloning[2], folders), { quiet: true });
  const release = fill(cloning.find((l) => l.startsWith('gh release create ')), { version: VERSION });
  const gh = { more: { GIT_CONFIG_GLOBAL: at('plain.gitconfig') } };
  await run(release, gh);
  const made = JSON.parse(asked.find((a) => a.url.endsWith('/releases')).body);
  console.log(`  -> gh asked GitHub to create: ${JSON.stringify(made)}`);
  // Served where the public repository's check reads it, when that check is told of the stand-in.
  write(at('public.git', 'releases', 'tags', `${TAG}.json`), JSON.stringify(made));
  await run(release.replace(TAG, `${TAG}-not-there`), { ...gh, fails: true });
  say('The same release command run in this folder, whose origin is the archive');
  cwd = at('here');
  await run(release, { ...gh, fails: true });

  say('Step 5: the tries recorded again');
  cwd = at('clone');
  const [check, commitOpen, tried, commitTried, pushTried] = recording;
  const cleared = [...(await run(check)).matchAll(/^passed: "(.+)", but git shows no commit/gm)].map((m) => m[1]);
  expect(cleared.length > 0, `check opened ${cleared.length} boxes with a Try: ${cleared.join(' | ')}`);
  await run(commitOpen);
  await nameStandIn();
  for (const s of [...cleared, PUBLIC_BOX]) await run(fill(tried, { statement: bare(s) }));
  await run(commitTried);
  await run(pushTried);
  const after = await run(`${lists} report`);
  expect(!/^\s*\[ \]/m.test(after), 'report shows no box open');

  say('A later clone: the tries stand');
  cwd = work;
  await run(`git clone -q ${PUBLIC} later`);
  cwd = at('later');
  await run('npm ci', { quiet: true });
  const later = await run(`${lists} check "${bare(cleared[0])}"`);
  expect(!later.includes('git shows no commit'), 'the recorded try is kept');

  say('Step 6');
  cwd = at('here');
  await run('git push -q origin --all');
  await run('git push -q origin --tags');
  console.log('\nThe steps ran as the page gives them.');
} finally {
  process.chdir(from);
  api.closeAllConnections(); api.close();
  if (web) { web.server.closeAllConnections(); web.server.close(); }
  if (process.argv.includes('--keep')) console.log(`kept: ${work}`);
  else fs.rmSync(work, { recursive: true, force: true });
}
