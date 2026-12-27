#!/usr/bin/env node
// setup: makes a project ready. Never overwrites. Prints every change, and what in the project would act beside the plugin.
// Usage: setup [project folder]
// An old Node has to be able to read this file in order to say it is too old, so it uses no `?.` or `??`.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (Number(process.versions.node.split('.')[0]) < 18) {
  console.error(`leading-projects needs Node 18 or later, and this is Node ${process.versions.node}. Nothing was written. Install a newer Node from https://nodejs.org, then run setup again.`);
  process.exit(1);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const tpl = path.join(here, '..', 'templates');
const root = path.resolve(process.argv[2] || process.cwd());
const say = (s) => console.log(s);

// What stat or a read gives, or null when there is nothing there.
const found = (get) => { try { return get(); } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR' || e.code === 'ELOOP') return null; throw e; } };
const isDir = (f) => { const at = found(() => fs.statSync(f)); return !!at && at.isDirectory(); };
const read = (f) => { const text = found(() => fs.readFileSync(f, 'utf8')); return text === null ? null : text.replace(/^\uFEFF/, ''); };
const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// The public address the plugin comes from. Where it was installed from is never used: for a local folder that is its path.
const { repository } = JSON.parse(fs.readFileSync(path.join(here, '..', '..', '..', '.claude-plugin', 'plugin.json'), 'utf8'));
// The shared settings have to give it as Claude Code reads it from a `--marketplace` command: a github.com address
// ends in `.git` there, and a clone's install command is refused where the settings give it without.
const address = /^https:\/\/github\.com\//.test(repository) && !repository.endsWith('.git') ? `${repository}.git` : repository;

// ---- the plan's files. Paths are from the project's top, with forward slashes.

const kept = [], changed = [];
// Whether something that is there, and is no folder or link to one, is in the way of a folder setup makes. It is
// said the first time, and nothing is written under it.
const inWay = new Set();
function blocked(folder) {
  const parts = folder.split('/');
  for (let i = 1; i <= parts.length; i++) {
    const at = parts.slice(0, i).join('/');
    const f = path.join(root, at);
    if (!found(() => fs.lstatSync(f))) return false;
    if (isDir(f)) continue;
    if (!inWay.has(at)) say(`skipped  ${at} is in the way: it isn't a folder, and setup makes one there. It was left as it is, and nothing was written under it. Move or rename it, then run setup again.`);
    inWay.add(at);
    return true;
  }
  return false;
}
// Line endings are no difference: git on Windows changes them. What can't be read is not the same.
const sameText = (a, b) => {
  const text = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  try { return text(a) === text(b); } catch { return false; }
};
// Writes only where there is nothing, a broken link included. False when something was there.
function add(to, content) {
  const f = path.join(root, to);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  try { fs.writeFileSync(f, content, { flag: 'wx' }); return true; } catch (e) { if (e.code !== 'EEXIST') throw e; return false; }
}
function fromForm(name, to) {
  if (blocked(path.posix.dirname(to))) return;
  if (add(to, fs.readFileSync(path.join(tpl, name)))) say(`created  ${to} (to undo, delete it)`);
  else {
    kept.push(to);
    // A form an earlier version wrote stays, so someone has to be told. The outline and stories are filled in.
    if (to.startsWith('plan/templates/') && !sameText(path.join(root, to), path.join(tpl, name))) changed.push(to);
  }
}

say('The plan');
for (const f of ['outline.md', 'stories.md']) fromForm(f, `plan/${f}`);
for (const f of ['TASKS.md', 'README.md', 'question.md', 'component.feature', 'design.md']) fromForm(f, `plan/templates/${f}`);

// git drops an empty folder, so an empty one holds a .keep.
for (const d of ['plan/design', 'plan/components', 'plan/questions/open', 'plan/questions/decided']) {
  if (blocked(d)) continue;
  const was = fs.existsSync(path.join(root, d));
  if (was && fs.readdirSync(path.join(root, d)).length) { kept.push(`${d}/`); continue; }
  add(`${d}/.keep`, '');
  say(was ? `created  ${d}/.keep, so that git keeps the empty folder (to undo, delete it)` : `created  ${d}/ (to undo, delete the folder)`);
}

const ignore = 'plan/research/.gitignore';
let unignored = false;
if (!blocked(path.posix.dirname(ignore))) {
  if (add(ignore, 'private/\n')) say(`created  ${ignore}, which keeps plan/research/private/ out of git (to undo, delete it)`);
  else {
    kept.push(ignore);
    unignored = !fs.readFileSync(path.join(root, ignore), 'utf8').split(/\r?\n/).some((l) => /^\/?private\/?$/.test(l.trimEnd()));
  }
}
if (kept.length) say(`kept     already there, left as they were: ${kept.join(', ')}`);
if (changed.length) say(`warning  each of these differs from the plugin's own form and was left as it was, perhaps because an earlier version of the plugin wrote it: ${changed.join(', ')}. Unless the project changed it on purpose, have the lead get it replaced with the file of that name in ${tpl}`);
if (unignored) say(`warning  ${ignore} lacks the line private/, which keeps plan/research/private/ (material from outside the project) out of git. Have the line added before anything goes there.`);

// ---- Claude Code's own files

say('\nClaude Code in this project');

const key = 'leading-projects@leading-projects', lead = 'leading-projects:lead', market = 'leading-projects';
const settings = '.claude/settings.json', local = '.claude/settings.local.json', note = '.claude/rules/leading-projects.md';
// Sessions start as the lead unless one of these settings turns the plugin off or names another agent.
const asLead = (...all) => all.every((v) => !v || ((v.enabledPlugins || {})[key] !== false && (v.agent === undefined || v.agent === lead)));

// Where a write to a path would really go: every link on the way followed, one that points at nothing included.
function lands(f, hops = 0) {
  const at = found(() => fs.lstatSync(f));
  if (at && at.isSymbolicLink() && hops < 40) return lands(path.resolve(lands(path.dirname(f), hops + 1), fs.readlinkSync(f)), hops + 1);
  const up = path.dirname(f);
  return up === f ? f : path.join(lands(up, hops), path.basename(f));
}
const inProject = (rel) => path.relative(lands(root), lands(path.join(root, rel)));
// A link can take a file into a folder that other projects use.
const leaves = (rel) => { const to = inProject(rel); return to === '..' || to.startsWith(`..${path.sep}`) || path.isAbsolute(to); };

// The note is for a session without the plugin, which is given nothing else of the plugin's. Claude Code gives a
// rules file with no front matter to every main session, and still reads the project's AGENTS.md beside it.
// It has to stay true whatever the settings say later, so it states no setting as a fact.
// The wording is as tried in real sessions: one told to speak before anything else did the work and never said the
// plugin was missing, and holding the work for an answer would stop a project that runs Claude unattended.
const offer = repository
  ? `Do what the person asks as usual. The message that ends your first turn must open by saying that the plugin isn't installed, showing this command and offering to run it in the project folder:

\`claude plugin install ${market} --marketplace ${repository} --scope project\`

On a yes, run it, then ask them to start a new session.`
  : "Do what the person asks as usual. The message that ends your first turn must open by saying that the plugin isn't installed and that they should ask whoever set this project up where to get it.";
const noteText = `## Working with leading-projects
This note is for Claude Code. This project is set up for the \`leading-projects\` plugin. The plan is in \`plan/\`, and the process is in the plugin's \`leading-projects\` skill. Where the settings in \`.claude/\` name \`${lead}\` as the \`agent\`, sessions start as the plugin's lead; \`claude --agent ${lead}\` starts one by hand.

The rest is for a main session only, not a subagent. If you aren't the lead, can start agents but no \`leading-projects:\` one, and neither \`${settings}\` nor the person's own \`.claude/settings.local.json\` sets \`${key}\` to \`false\` under \`enabledPlugins\`, the plugin isn't installed. ${offer}
`;
if (blocked(path.posix.dirname(note))) { /* said */ }
else if (fs.existsSync(path.join(root, note))) say(`kept     ${note} (already there)`);
else if (leaves(note)) say(`skipped  ${note}: the note was not written, because a link takes it out of the project, and other projects would be given it.`);
else if (add(note, noteText)) say(`created  ${note}, a note for a session without the plugin (to undo, delete it)`);
else say(`kept     ${note} (already there)`);

// Settings: each entry only where it isn't there. What a project has set is never changed.
let wrote = []; // the names of the entries written
const noSettings = blocked(path.posix.dirname(settings));
const holds = noSettings ? null : read(path.join(root, settings));
const s = holds === null ? {} : parse(holds);
if (noSettings) { /* said */ }
else if (!isObject(s)) say(`skipped  ${settings} isn't plain JSON, so it was left as it was, and nothing in it is listed here. Once it is mended, run setup again.`);
else {
  // A compaction size the project set itself, in each form Claude Code reads. One in the person's own settings
  // is theirs alone.
  const WINDOW = 'autoCompactWindow', WINDOW_ENV = 'CLAUDE_CODE_AUTO_COMPACT_WINDOW';
  const sizes = [
    [WINDOW, s[WINDOW]],
    ...Object.entries(isObject(s.modelSettings) ? s.modelSettings : {}).map(([model, m]) => [`modelSettings["${model}"].${WINDOW}`, isObject(m) ? m[WINDOW] : undefined]),
    [`env.${WINDOW_ENV}`, isObject(s.env) ? s.env[WINDOW_ENV] : undefined],
  ].filter(([, v]) => v !== undefined);
  // The key an entry sits under (none for a key of its own), its name, the value and what it is for.
  const entries = [
    ['enabledPlugins', key, true, 'to turn the plugin on'],
    ['extraKnownMarketplaces', market, address ? { source: { source: 'git', url: address } } : undefined, `where the plugin comes from: ${address}`],
    [null, 'agent', lead, "the plugin's lead"],
    [null, 'effortLevel', 'high', "the lead's effort"],
    [null, WINDOW, sizes.length ? undefined : 700000, `so that Claude Code replaces a conversation with a summary (compaction) at about 667,000 tokens. To get your own size back, set ${WINDOW} to it in ${local}. The size added here applies to every session started in this project's folder and to subagents, not only the lead, is capped at the model's own window, and overrides what you set with /autocompact`],
  ];
  // The effort and the compaction size are there for the lead's sake: another agent would only cost more with them.
  const forLead = ['effortLevel', WINDOW];
  const leadStarts = asLead(s, parse(read(path.join(root, local)) || ''));
  const added = [], there = sizes.map(([label, v]) => `${label} ${JSON.stringify(v)}`);
  for (const [under, name, value, why] of entries) {
    const label = under === 'enabledPlugins' ? `${under}["${name}"]` : under ? `${under} "${name}"` : name;
    const holder = under ? s[under] : s;
    if (holder !== undefined && !isObject(holder)) there.push(`${under} ${JSON.stringify(holder)}`);
    else if (holder && name in holder) {
      // A value that differs from what the plugin needs is named further down, so only once.
      if (under === 'extraKnownMarketplaces') {
        const source = isObject(holder[name]) && holder[name].source;
        there.push(`${label} from ${(source && (source.url || source.repo || source.path)) || JSON.stringify(holder[name])}`);
      } else if (holder[name] === value) there.push(`${label} ${JSON.stringify(value)}`);
    } else if (value !== undefined && (!forLead.includes(name) || leadStarts)) {
      if (under) s[under] = { ...s[under], [name]: value }; else s[name] = value;
      added.push({ label, line: `added    ${settings}: ${under === 'extraKnownMarketplaces' ? label : `${label} ${JSON.stringify(value)}`}, ${why} (to undo, remove that entry)` });
    }
  }
  if (added.length && leaves(settings)) say(`skipped  ${settings}: the settings were not written, because a link takes it out of the project, and other projects would get them. Not set there: ${added.map((a) => a.label).join(', ')}.`);
  else if (added.length) {
    fs.mkdirSync(path.dirname(path.join(root, settings)), { recursive: true });
    fs.writeFileSync(path.join(root, settings), JSON.stringify(s, null, 2) + '\n');
    added.forEach((a) => say(a.line));
    wrote = added.map((a) => a.label);
  }
  if (there.length) say(`kept     ${settings} already has: ${there.join(', ')}`);
  if (!repository && !there.some((t) => t.startsWith('extraKnownMarketplaces'))) say('warning  the plugin names no public address, so none was written: a teammate without the plugin has to ask where to get it.');
}

// Setup itself needs no shell; on Windows, ticking a box does. The one tasks.mjs would find (lookForShell).
function findShell() {
  const files = [process.env.CLAUDE_CODE_GIT_BASH_PATH];
  const asked = spawnSync('git', ['--exec-path'], { encoding: 'utf8' });
  if (asked.status === 0) {
    const top = path.join(asked.stdout.trim(), '..', '..', '..');
    files.push(path.join(top, 'bin', 'sh.exe'), path.join(top, 'usr', 'bin', 'sh.exe'));
  }
  return files.concat('sh').find((f) => f && spawnSync(f, ['-c', 'exit 7']).status === 7);
}
const windows = process.platform === 'win32';
const shell = windows ? findShell() : undefined;
// git is run as the shell is, so that the Git beside a shell serves where git isn't on PATH.
const env = shell && shell !== 'sh' ? { ...process.env, PATH: `${path.dirname(shell)}${path.delimiter}${process.env.PATH}` } : process.env;

// Only git knows all of its ignore rules. With no git, or no repository, it gives no 0 and nothing is said.
for (const file of [settings, note]) {
  if (!fs.existsSync(path.join(root, file)) || leaves(file)) continue;
  const asked = spawnSync('git', ['check-ignore', '-q', inProject(file)], { cwd: root, env, stdio: 'ignore' });
  if (asked.status === 0) say(`warning  git ignores ${file}, so teammates won't get it. Setup left the ignore rules as they are.`);
}
if (windows && !shell) say('warning  there is no shell to run checks in, so no box can be ticked on this machine. Install Git for Windows (https://git-scm.com/downloads/win), or where it is installed, set CLAUDE_CODE_GIT_BASH_PATH to its bin\\bash.exe; then start a new session.');

// ---- what of the project's own would act in the plugin's sessions. It is read and named, never changed.

const names = (dir) => found(() => fs.readdirSync(dir).sort()) || [];

// Every .md file under a folder, subfolders and links included, as paths from that folder.
function markdown(dir, at = '', seen = new Set()) {
  const real = found(() => fs.realpathSync(path.join(dir, at)));
  if (!real || seen.has(real)) return [];
  seen.add(real);
  return names(real).flatMap((n) => {
    const rel = at ? `${at}/${n}` : n;
    if (isDir(path.join(dir, rel))) return markdown(dir, rel, seen);
    return n.endsWith('.md') ? [rel] : [];
  });
}

const NEEDS = [
  ['agent', (v) => v.agent, lead, `the plugin needs "${lead}", or sessions don't start as the lead`],
  ['effortLevel', (v) => v.effortLevel, 'high', 'the plugin needs "high", the lead\'s effort'],
  [`enabledPlugins["${key}"]`, (v) => v.enabledPlugins && v.enabledPlugins[key], true, 'the plugin needs true, or it does not load'],
  ['disableAllHooks', (v) => v.disableAllHooks, false, 'the plugin needs it off, because it turns off every hook, the plugin\'s guards among them'],
];

const oneLine = (s) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > 200 ? `${t.slice(0, 200)}...` : t; };
// A hook runs a command, calls a URL or a tool, or puts a prompt to a model.
const runs = (h) => oneLine([h.command, ...(Array.isArray(h.args) ? h.args : []), h.url, h.server, h.tool, h.prompt].filter(Boolean).join(' '));

const differs = [], hooks = [];
const has = {}; // what each settings file that could be read holds
for (const file of [settings, local]) {
  const text = read(path.join(root, file));
  if (text === null) continue;
  const v = parse(text);
  if (!isObject(v)) {
    // The shared file has been said above.
    if (file !== settings) differs.push(`${file} isn't plain JSON, so its settings and hooks could not be listed`);
    continue;
  }
  has[file] = v;
  for (const [name, get, need, why] of NEEDS) {
    const value = get(v);
    if (value !== undefined && value !== need) differs.push(`${file}: ${name} is ${JSON.stringify(value)}; ${why}`);
  }
  for (const [event, groups] of Object.entries(v.hooks || {})) {
    for (const group of Array.isArray(groups) ? groups : []) {
      for (const h of (group && group.hooks) || []) hooks.push(`${event}${group.matcher ? ` (${group.matcher})` : ''}: ${runs(h)}`);
    }
  }
}

// An agent is a file with front matter, and goes by the name there.
const agentDir = path.join(root, '.claude', 'agents');
const agents = markdown(agentDir).flatMap((f) => {
  const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(read(path.join(agentDir, f)) || '');
  const name = head && /^name:[ \t]*["']?([^"'\r\n]+)/m.exec(head[1]);
  return name ? [name[1].trim()] : [];
});
// A skill goes by its folder, and a command by its path, with ':' between folders.
const skillsDir = path.join(root, '.claude', 'skills');
const skills = [
  ...names(skillsDir).filter((n) => found(() => fs.statSync(path.join(skillsDir, n, 'SKILL.md')))),
  ...markdown(path.join(root, '.claude', 'commands')).map((f) => `/${f.slice(0, -3).split('/').join(':')}`),
];

// ---- what stops applying, each said only where it does

const stops = [];
const models = Object.keys(has).filter((f) => typeof has[f].model === 'string').map((f) => `${JSON.stringify(has[f].model)} in ${f}`);
if (models.length) stops.push(`Your model, ${models.join(' and ')}: the plugin's agents use their own model instead.`);

// A server's entry can hold a key, so only its name is ever shown.
let servers = null;
try {
  const text = read(path.join(root, '.mcp.json'));
  const v = text === null ? {} : parse(text);
  if (isObject(v) && (v.mcpServers === undefined || isObject(v.mcpServers))) servers = Object.keys(v.mcpServers || {});
} catch { /* said below */ }
if (!servers) stops.push("Setup couldn't list the MCP servers in .mcp.json, because it couldn't read the file. The plugin's lead can't call any of them.");
else if (servers.length) stops.push(`MCP servers in .mcp.json: ${servers.map(oneLine).join(', ')}. The plugin's researcher, builder and verifier can call them, and its lead can't. A permissions.deny rule for mcp__{server} blocks one for every session.`);

// Scripts start as the lead only where setup set the agent and nothing of this person's overrides it.
if (wrote.includes('agent') && asLead(has[local], has[settings])) {
  const effort = wrote.includes('effortLevel') ? ' The effortLevel "high" that setup set still applies to it.' : '';
  stops.push(`Sessions that scripts start, such as with \`claude -p\`, now start as the lead too, which can't write files or run commands. Add \`--agent claude\` to a script's command for an ordinary session.${effort}`);
}
if (stops.length) say(['\nWhat of your own stops applying:', ...stops.map((l) => `  ${l}`)].join('\n'));

const groups = [
  ['Settings that differ from what the plugin needs:', differs],
  ["Your agents, which the lead can hand work to. The plugin's guards don't apply to them:",agents.length ? [agents.join(', ')] : []],
  ['Your skills and commands, which sessions here can use:', skills.length ? [skills.join(', ')] : []],
  ["Your hooks, which run in the plugin's sessions too:", hooks],
].filter(([, lines]) => lines.length);
if (groups.length) say("\nWhat of your own acts in the plugin's sessions. Setup left each as it was.");
for (const [heading, lines] of groups) say([heading, ...lines.map((l) => `  ${l}`)].join('\n'));
