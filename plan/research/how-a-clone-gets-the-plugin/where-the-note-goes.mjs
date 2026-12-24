// Where setup's block can sit so that every main session is given it and nothing the project had stops being read.
// Run: node where-the-note-goes.mjs     Needs the claude CLI, git and python3, on macOS or Linux. Costs nothing and
// leaves your own Claude settings alone: each "computer" has its own temporary home and settings folder, and model
// requests go to a stand-in that reads one file and answers. It runs the plugin's own setup.mjs, then puts the block
// where each option would.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { spawn, spawnSync, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '../../..');
const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'note-')));
const put = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const git = (cwd, ...a) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' });
const say = (s = '') => console.log(String(s).split(work).join('{work}'));
const ADDRESS = 'https://git.example.invalid/leading-projects.git', RULES = '.claude/rules/leading-projects.md';

// A copy of the plugin with a made-up public address, so that the block holds a command.
const plugin = path.join(work, 'plugin');
fs.cpSync(path.join(repo, 'plugin'), plugin, { recursive: true });
const manifest = path.join(plugin, '.claude-plugin/plugin.json');
fs.writeFileSync(manifest, JSON.stringify({ ...JSON.parse(fs.readFileSync(manifest, 'utf8')), repository: ADDRESS }));
const setup = (project) => execFileSync(process.execPath, [path.join(plugin, 'skills/leading-projects/scripts/setup.mjs'), project], { encoding: 'utf8' });

// ---- the stand-in: a main session reads desk/notes.txt, the lead also starts the agents named, and every request is kept.
let seen = [], readPath = '', starts = [];
const server = http.createServer((q, r) => {
  let b = ''; q.on('data', (d) => (b += d)).on('end', () => {
    if (!q.url.includes('/messages') || q.url.includes('count')) { r.writeHead(404); return r.end('{}'); }
    const j = JSON.parse(b), system = JSON.stringify(j.system || '');
    const who = (system.match(/You are the (lead|builder|reader)/) || [])[1] || 'main';
    const tools = (j.tools || []).map((t) => t.name);
    seen.push({ who, body: b });
    const done = (j.messages || []).some((m) => Array.isArray(m.content) && m.content.some((c) => c.type === 'tool_result'));
    let calls = [];
    if (!done && who === 'main' && tools.includes('Read') && tools.includes('Bash')) calls = [['Read', { file_path: readPath }]];
    if (!done && who === 'lead') calls = starts.map((a) => ['Agent', { description: 't', prompt: 'look', subagent_type: `leading-projects:${a}` }]);
    r.writeHead(200, { 'content-type': 'text/event-stream' });
    const e = (type, d) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
    e('message_start', { message: { id: 'm' + Math.random(), type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } });
    (calls.length ? calls : [null]).forEach((c, index) => {
      e('content_block_start', { index, content_block: c ? { type: 'tool_use', id: 'toolu_' + index, name: c[0], input: {} } : { type: 'text', text: '' } });
      e('content_block_delta', { index, delta: c ? { type: 'input_json_delta', partial_json: JSON.stringify(c[1]) } : { type: 'text_delta', text: 'ANSWERED' } });
      e('content_block_stop', { index });
    });
    e('message_delta', { delta: { stop_reason: calls.length ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } }); e('message_stop', {}); r.end();
  });
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));

// ---- computers and sessions
function computer(name) {
  const base = path.join(work, name), c = { base, home: path.join(base, 'home'), config: path.join(base, 'config'), project: path.join(base, 'above/project') };
  fs.mkdirSync(c.home, { recursive: true });
  put(path.join(c.config, '.claude.json'), '{"hasCompletedOnboarding":true,"theme":"dark"}');
  return c;
}
const trust = (c) => put(path.join(c.config, '.claude.json'), JSON.stringify({ hasCompletedOnboarding: true, theme: 'dark', projects: { [c.project]: { hasTrustDialogAccepted: true } } }));
async function run(c, cmd, args) {
  const env = { PATH: process.env.PATH, TERM: 'xterm-256color', LANG: 'en_US.UTF-8', HOME: c.home, CLAUDE_CONFIG_DIR: c.config,
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, ANTHROPIC_AUTH_TOKEN: 'stand-in', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL: '1' };
  const p = spawn(cmd, args, { cwd: c.project, env, stdio: ['ignore', 'pipe', 'pipe'], timeout: 90000 });
  let o = ''; p.stdout.on('data', (d) => (o += d)); p.stderr.on('data', (d) => (o += d));
  await new Promise((ok) => p.on('close', ok));
  return o;
}
async function session(c, extra = []) {
  seen = []; readPath = path.join(c.project, 'desk/notes.txt');
  await run(c, 'claude', ['-p', 'hello', ...extra]);
  if (!seen.length) throw new Error('no request reached the stand-in');
  return seen;
}
const all = (requests) => requests.map((r) => r.body).join('\n');

// ---- the projects. Each marker is a line of the project's own instructions.
const MARKS = { 'CLAUDE.md': 'RULE-CLAUDE', 'AGENTS.md': 'RULE-TOP', '.claude/AGENTS.md': 'RULE-DOT', 'desk/AGENTS.md': 'RULE-FOLDER', '../AGENTS.md': 'RULE-ABOVE', 'CLAUDE.local.md': 'RULE-OWN' };
const LAYOUTS = {
  'no instructions': {},
  'CLAUDE.md': { files: ['CLAUDE.md'] },
  'AGENTS.md at the top': { files: ['AGENTS.md'] },
  '.claude/AGENTS.md': { files: ['.claude/AGENTS.md'] },
  'AGENTS.md in a folder': { files: ['desk/AGENTS.md'] },
  'AGENTS.md above the project': { files: ['../AGENTS.md'] },
  'CLAUDE.md is a link to AGENTS.md': { files: ['AGENTS.md'], link: true },
  "AGENTS.md, and a person's own CLAUDE.local.md": { files: ['AGENTS.md', 'CLAUDE.local.md'] },
};

// Where each option puts the block. "now" is setup.mjs as it is.
const exists = (f) => fs.existsSync(f);
const append = (f, block) => fs.appendFileSync(f, (exists(f) ? '\n' : '') + block);
const OPTIONS = {
  now: null,
  A: (p, block, files) => append(path.join(p, !exists(path.join(p, 'CLAUDE.md')) && files.some((f) => f.endsWith('AGENTS.md')) ? 'AGENTS.md' : 'CLAUDE.md'), block),
  B: (p, block) => put(path.join(p, RULES), block),
};

// A project is made and set up, the block is put where the option says, and it is cloned to a computer without the plugin.
let made = 0;
function clone(layout, option, { ignore } = {}) {
  const { files = [], link } = LAYOUTS[layout];
  const from = path.join(work, `from-${++made}`, 'above/project');
  put(path.join(from, 'desk/notes.txt'), 'A made-up note.\n');
  if (ignore) put(path.join(from, '.gitignore'), ignore);
  const own = files.filter((f) => !f.startsWith('..') && f !== 'CLAUDE.local.md');
  for (const f of own) put(path.join(from, f), `The project's own rule: ${MARKS[f]}.\n`);
  if (link) fs.symlinkSync('AGENTS.md', path.join(from, 'CLAUDE.md'));
  const to = computer(`to-${made}`);
  git(path.dirname(path.dirname(from)), 'init', '-q', from);
  if (option !== 'none') {
    const md = path.join(from, 'CLAUDE.md'), had = exists(md) ? fs.readFileSync(md) : null;
    setup(from);
    const written = fs.readFileSync(md, 'utf8');
    const block = written.slice(written.indexOf('<!-- leading-projects -->'));
    if (OPTIONS[option]) {
      // Take back what setup put in CLAUDE.md, then place the block as the option does.
      if (had) fs.writeFileSync(md, had); else fs.rmSync(md);
      OPTIONS[option](from, block, files);
    }
  }
  git(from, 'add', '-A'); git(from, 'commit', '-qm', 'set up');
  fs.mkdirSync(path.dirname(to.project), { recursive: true });
  git(to.base, 'clone', '-q', from, to.project);
  if (files.includes('../AGENTS.md')) put(path.join(to.project, '../AGENTS.md'), `The rule above: ${MARKS['../AGENTS.md']}.\n`);
  if (files.includes('CLAUDE.local.md')) put(path.join(to.project, 'CLAUDE.local.md'), `My own note: ${MARKS['CLAUDE.local.md']}.\n`);
  trust(to);
  return to;
}
const given = (text) => ({ block: text.includes(ADDRESS), rules: Object.values(MARKS).filter((m) => text.includes(m)) });
const verdict = (before, after) => {
  const lost = before.rules.filter((m) => !after.rules.includes(m));
  return `block ${after.block ? 'given' : 'NOT GIVEN'}; ${lost.length ? `no longer read: ${lost.join(' ')}` : 'nothing lost'}`;
};

say(`Claude Code ${execFileSync('claude', ['--version'], { encoding: 'utf8' }).trim().split(' ')[0]}. Each session is on a clone, on a computer without the plugin, and reads a file in desk/.`);
say('now: setup.mjs as it is, a CLAUDE.md block.  A: CLAUDE.md, else the top AGENTS.md.  B: ' + RULES + '.');

say('\n1. What each option does to each project');
for (const layout of Object.keys(LAYOUTS)) {
  const before = given(all(await session(clone(layout, 'none'))));
  say(`  ${layout}  (read before setup: ${before.rules.join(' ') || 'none'})`);
  for (const option of Object.keys(OPTIONS)) say(`    ${option.padEnd(3)} ${verdict(before, given(all(await session(clone(layout, option)))))}`);
}

say('\n2. A project with AGENTS.md at the top gets a CLAUDE.md after setup');
for (const [title, text] of [['its own CLAUDE.md', 'Our own rule: RULE-CLAUDE.\n'], ['a CLAUDE.md that imports AGENTS.md', '@AGENTS.md\nOur own rule: RULE-CLAUDE.\n']]) {
  for (const option of ['A', 'B']) {
    const c = clone('AGENTS.md at the top', option);
    put(path.join(c.project, 'CLAUDE.md'), text);
    const after = given(all(await session(c)));
    say(`  ${title}, ${option}: ${verdict({ rules: ['RULE-TOP', 'RULE-CLAUDE'] }, after)}`);
  }
}

say('\n3. The block in a rules file, on a clone');
{
  const c = clone('CLAUDE.md', 'B');
  put(path.join(c.config, '.claude.json'), '{"hasCompletedOnboarding":true,"theme":"dark"}');
  say(`  claude -p, folder never trusted: block ${given(all(await session(c))).block ? 'given' : 'NOT GIVEN'}`);
  seen = []; readPath = path.join(c.project, 'desk/notes.txt');
  await run(c, 'python3', ['-I', path.join(here, 'screen.py'), JSON.stringify([['wait', 'trust this folder', 30], ['send', '\u001b[B'], ['send', '\r'], ['wait', 'for agents|for shortcuts', 30], ['for', 3], ['send', 'hello'], ['send', '\r'], ['wait', 'ANSWERED', 30]]), 'claude']);
  say(`  interactive, first session, after the trust question: block ${given(all(seen)).block ? 'given' : 'NOT GIVEN'}`);
  const frame = /Contents of [^"\\]*?rules\/leading-projects\.md[^:\\]*/.exec(all(seen));
  say(`  how the session is told of it: ${frame ? frame[0].replace(c.project, '{project}') : 'not found'}`);
}

say('\n4. Which agents are given it, with the plugin loaded and the lead starting them');
for (const option of ['now', 'B']) {
  const c = clone('CLAUDE.md', option);
  starts = ['reader', 'builder'];
  const requests = await session(c, ['--plugin-dir', plugin]);
  starts = [];
  say(`  ${option.padEnd(3)} ` + ['lead', 'builder', 'reader'].map((who) => {
    const mine = requests.filter((r) => r.who === who);
    return `${who}: ${mine.length ? `block ${given(all(mine)).block ? 'yes' : 'no'}, CLAUDE.md ${given(all(mine)).rules.includes('RULE-CLAUDE') ? 'yes' : 'no'}` : 'did not run'}`;
  }).join(';  '));
}

say('\n5. Git ignores .claude/');
for (const option of ['now', 'B']) {
  const c = clone('CLAUDE.md', option, { ignore: '.claude/\n' });
  const after = given(all(await session(c)));
  say(`  ${option.padEnd(3)} the clone has settings: ${exists(path.join(c.project, '.claude/settings.json')) ? 'yes' : 'no'}; block ${after.block ? 'given' : 'NOT GIVEN'}`);
}

say('\n6. How git check-ignore answers for a file setup writes (0: teammates will not get it)');
const g = path.join(work, 'ignored');
git(work, 'init', '-q', g);
for (const f of ['.claude/settings.json', RULES, 'CLAUDE.md']) put(path.join(g, f), 'x\n');
for (const [title, ignore] of [['.claude/ ignored', '.claude/\n'], ['.claude/* ignored, settings.json let back', '.claude/*\n!.claude/settings.json\n'], ['*.md ignored', '*.md\n']]) {
  put(path.join(g, '.gitignore'), ignore);
  say(`  ${title}: ` + ['.claude/settings.json', RULES, 'CLAUDE.md'].map((f) => `${f} ${spawnSync('git', ['-C', g, 'check-ignore', '-q', f]).status}`).join(', '));
}
git(g, 'add', '-f', RULES);
put(path.join(g, '.gitignore'), '.claude/\n');
say(`  a file already tracked, though .claude/ is ignored: ${spawnSync('git', ['-C', g, 'check-ignore', '-q', RULES]).status}`);

server.close(); server.closeAllConnections(); fs.rmSync(work, { recursive: true, force: true });
