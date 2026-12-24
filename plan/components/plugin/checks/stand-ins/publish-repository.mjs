// Tries publish-repository.feature before there is a public repository, on stand-ins served by this computer: one that
// is right, and ones wrong in each way that matters. Publishing can't be taken back, so this shows the check can pass,
// and can fail, before it is relied on.
//   node plan/components/plugin/checks/stand-ins/publish-repository.mjs
// The right stand-in is made as publishing makes the public repository, from what is committed here: one commit with no
// parent, an annotated tag, and both pushed together. Where the package isn't committed yet, its README and the
// marketplace file at the top are made up. Once it is, this rehearses publishing it, README and all.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../steps/serve.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..');
const PUBLIC = 'https://github.com/WeMakeGood/leading-projects';
const README = `# A made-up README

## Install

\`\`\`sh
claude plugin install leading-projects --marketplace ${PUBLIC}
\`\`\`
`;

const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lp-standins-')));
const who = { NAME: 'stand-in', EMAIL: 'stand-in@example.invalid' };
const env = {
  PATH: process.env.PATH, HOME: work, GIT_CONFIG_NOSYSTEM: '1',
  ...Object.fromEntries(['AUTHOR', 'COMMITTER'].flatMap((w) => Object.entries(who).map(([k, v]) => [`GIT_${w}_${k}`, v]))),
};
const tree = path.join(work, 'tree');
function git(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed:\n${r.stderr}`);
  return r.stdout.trim();
}
const file = (rel) => path.join(tree, rel);
const write = (rel, text) => { fs.mkdirSync(path.dirname(file(rel)), { recursive: true }); fs.writeFileSync(file(rel), text); };
const read = (rel) => fs.readFileSync(file(rel), 'utf8');
const snapshot = () => { git(tree, 'add', '-A'); return git(tree, 'write-tree'); };
// The tree as it is but for one file, which is put back.
function but(rel, change) {
  const was = read(rel);
  write(rel, change(was));
  const t = snapshot();
  write(rel, was);
  snapshot();
  return t;
}

const servers = [];
try {
  git(work, 'clone', '-q', '--no-hardlinks', repo, tree);
  if (!fs.existsSync(file('README.md'))) write('README.md', README);
  if (!fs.existsSync(file('.claude-plugin/marketplace.json'))) {
    fs.rmSync(file('plugin/.claude-plugin/marketplace.json'), { force: true });
    write('.claude-plugin/marketplace.json', JSON.stringify({ name: 'leading-projects', owner: { name: 'made-up' }, plugins: [{ name: 'leading-projects', source: './plugin' }] }));
  }
  const { version } = JSON.parse(read('plugin/.claude-plugin/plugin.json'));
  const tag = `leading-projects--v${version}`;
  const right = snapshot();
  const first = (t, message = 'A made-up first release.') => git(tree, 'commit-tree', t, '-m', message);

  // A bare repository holding `main`, the tag if one is asked for, any other ref named, and the tag's release as
  // serve() gives it, made from the tag's message unless `release` says otherwise (null: there is none).
  function made(name, main, { tagged = 'annotated', says = 'A made-up release.', release = says, also = [] } = {}) {
    const bare = path.join(work, `${name}.git`);
    git(work, 'init', '-q', '--bare', '-b', 'main', bare);
    const refs = [`${main}:refs/heads/main`, ...also];
    if (tagged !== 'no') {
      git(tree, 'tag', '-f', ...(tagged === 'annotated' ? ['-a', '-m', says] : []), tag, main);
      refs.push(`refs/tags/${tag}`);
    }
    git(tree, 'push', '-q', '--atomic', bare, ...refs);
    if (release !== null) {
      const at = path.join(bare, 'releases', 'tags');
      fs.mkdirSync(at, { recursive: true });
      fs.writeFileSync(path.join(at, `${tag}.json`), JSON.stringify({ tag_name: tag, body: release }));
    }
  }
  made('right', first(right));
  made('history-behind', git(tree, 'commit-tree', right, '-p', 'HEAD', '-m', 'A made-up first release.'));
  made('untagged', first(right), { tagged: 'no' });
  made('lightweight-tag', first(right), { tagged: 'lightweight' });
  made('history-on-a-branch', first(right), { also: ['HEAD:refs/heads/earlier'] });
  // What `git push --mirror` sends beside branches and tags.
  made('history-on-another-ref', first(right), { also: ['HEAD:refs/remotes/origin/earlier'] });
  made('blank-left-in-the-commit', first(right, '{why}'));
  made('blank-left-in-the-tag', first(right), { says: '{what installs get, and why}' });
  made('no-release', first(right), { release: null });
  made('empty-release', first(right), { release: '' });
  made('readme-names-another-address', first(but('README.md', (s) => s.replaceAll(PUBLIC, 'https://github.com/made-up/elsewhere'))));
  made('setup-makes-no-lead', first(but('plugin/skills/leading-projects/scripts/setup.mjs', () => '// Does nothing.\n')));

  const open = await serve(work);
  // A private repository answers a request with no sign-in by asking for one.
  const shut = http.createServer((q, r) => { r.writeHead(401, { 'www-authenticate': 'Basic realm="made-up"' }); r.end(); });
  await new Promise((ok) => shut.listen(0, '127.0.0.1', ok));
  servers.push(open.server, shut);

  const unread = 'there is no public repository to read at';
  const cases = [
    ['right', null],
    ['missing', unread],
    ['private', unread, `http://127.0.0.1:${shut.address().port}/right.git`],
    ['history-behind', 'carries no release tag'],
    ['untagged', 'carries no release tag'],
    ['lightweight-tag', 'is a lightweight tag'],
    ['history-on-a-branch', 'holds history that does not start at the first release'],
    ['history-on-another-ref', 'holds history that does not start at the first release'],
    ['blank-left-in-the-commit', 'a blank is left unfilled'],
    ['blank-left-in-the-tag', 'a blank is left unfilled'],
    ['no-release', 'there is no GitHub release for'],
    ['empty-release', "doesn't hold the tag's message"],
    ['readme-names-another-address', 'this failed on a made-up computer'],
    ['setup-makes-no-lead', "the session is not sent the lead's file"],
  ];
  const results = await Promise.all(cases.map(async ([name, says, url = `${open.origin}/${name}.git`]) => {
    const child = spawn('npx', ['cucumber-js', '--strict', 'plan/components/plugin/checks/publish-repository.feature', '--world-parameters', JSON.stringify({ standIn: url })], { cwd: repo, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const status = await new Promise((ok, fail) => { child.on('error', fail); child.on('close', ok); });
    const summary = /^\d+ scenarios? \(.*\)$/m.exec(out)?.[0] ?? 'no scenario ran';
    const asExpected = says === null ? status === 0 && summary === '2 scenarios (2 passed)' : status !== 0 && out.includes(says);
    return { name, says, summary, asExpected, out };
  }));
  for (const r of results) {
    console.log(`${r.asExpected ? 'as expected' : 'NOT AS EXPECTED'}  ${r.name}: ${r.summary}${r.says ? `, saying "${r.says}"` : ''}`);
    if (!r.asExpected) console.log(r.out);
  }
  process.exitCode = results.every((r) => r.asExpected) ? 0 : 1;
} finally {
  for (const s of servers) { s.closeAllConnections(); s.close(); }
  fs.rmSync(work, { recursive: true, force: true });
}
