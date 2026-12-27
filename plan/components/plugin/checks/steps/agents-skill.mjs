// Reads the skill and the agent files for what they name, and looks for each thing named.
// LP_PLUGIN_UNDER_TEST names another plugin folder, so a broken copy can be tried.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { plugin, script, environment, write } from './project.mjs';
import { SESSION_MS, temporary, session, call } from './sessions.mjs';

const skillDir = path.join(plugin, 'skills', 'leading-projects');
const AGENTS = ['builder', 'lead', 'project-manager', 'reader', 'researcher', 'verifier'];

// ---- loading the skill

When('the lead loads the skill {string}', { timeout: SESSION_MS + 10000 }, async function (name) {
  const place = temporary();
  try {
    this.ran = await session(place, {
      turns: { main: [[call('Skill', { skill: name })]] },
      // No permission is given: the lead loads its skill without the person being asked, and a session
      // with no one to ask is refused a skill that would need asking.
      args: ['--plugin-dir', plugin, '--agent', 'leading-projects:lead'],
    });
  } finally { fs.rmSync(place.base, { recursive: true, force: true }); }
});
Then('it is given what SKILL.md holds', function () {
  const main = this.ran.requests.filter((r) => r.who === 'main');
  assert.ok(main[0].tools.includes('Skill'), `the lead has no Skill tool; its tools are ${main[0].tools.join(' ')}`);
  const after = main.find((r) => r.turn === 1);
  assert.ok(after, 'the lead got no answer from the Skill tool');
  const file = path.join(skillDir, 'SKILL.md');
  assert.ok(fs.existsSync(file), 'there is no SKILL.md');
  // Lines with a $ are left out, as Claude Code fills those in.
  const lines = fs.readFileSync(file, 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').split('\n').map((l) => l.trim()).filter((l) => l && !l.includes('$'));
  assert.ok(lines.length, 'SKILL.md holds nothing');
  const missing = lines.filter((l) => !after.sent.includes(l));
  assert.deepEqual(missing.slice(0, 3), [], `the skill was not loaded; the lead was answered: ${after.results.at(-1)?.text.slice(0, 300)}`);
});

// ---- what a page names

// Inline code spans, and each line of a fenced block.
function code(text) {
  const spans = [];
  let fenced = false;
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    else if (fenced) spans.push(line.trim());
    else spans.push(...[...line.matchAll(/`([^`]+)`/g)].map((m) => m[1].trim()));
  }
  return spans.filter(Boolean);
}
const argsOf = (s) => [...s.matchAll(/"[^"]*"|'[^']*'|\S+/g)].map((m) => m[0].replace(/^["']|["']$/g, ''));
// The commands a page gives the two scripts, each as the script and the words after its name.
function commands(text, others) {
  return code(text).flatMap((span) => {
    const run = /(tasks|said)\.mjs["']?(?=\s|$)(.*)$/.exec(span);
    if (run) {
      const args = argsOf(run[2]);
      return args.length || /(^|\s)node\s/.test(span) ? [{ to: run[1], args }] : [];
    }
    const short = /^(?:tasks\s+([a-z][a-z-]*)|([a-z][a-z-]*))((?:\s+(?:[A-Z]\w*|"[^"]*"|\{[^}]*\}|\[[^\]]*\]))*)$/.exec(span);
    if (!short) return [];
    const word = short[1] ?? short[2];
    // An agent's or the skill's name in code marks is not a command either.
    if (!short[1] && [...others, ...AGENTS, 'leading-projects'].includes(word)) return [];
    // `compared` alone is said.mjs's command.
    return [{ to: !short[1] && word === 'compared' ? 'said' : 'tasks', args: [word, ...argsOf(short[3])] }];
  });
}
const commandsTo = (to, page, others) => commands(page.text, others).filter((c) => c.to === to).map((c) => c.args);
// The forms said.mjs's definition gives. It takes any first word for a record, so its status can't show a
// wrong command word. A record or a place is written as anything but an option or a plain lower-case word.
const value = (a) => a !== undefined && !/^(-|[a-z][a-z-]*$)/.test(a);
function saidForm([a, b, c, ...more]) {
  if (more.length) return false;
  if (a === 'compared') return (b === undefined || value(b)) && (c === undefined || value(c));
  return value(a) && (b === undefined || (b === '--from' && value(c)));
}
function accepted(world, file, args) {
  // said.mjs keeps a note outside the project: nothing of this machine's is its to read or write here.
  const env = environment(world, { HOME: world.state, USERPROFILE: world.state, CLAUDE_CONFIG_DIR: world.state });
  const run = (a) => spawnSync(process.execPath, [file, ...a], { cwd: world.root, encoding: 'utf8', env, timeout: 20000 }).status;
  // Status 2 is the usage line: the script does not know the command. A bare word may be one that takes a statement.
  return run(args) !== 2 || (args.length === 1 && run([...args, '{statement}']) !== 2);
}
const named = (text) => [...text.matchAll(/\bleading-projects:([a-z][a-z-]*)/g)].map((m) => m[1]);
const paths = (text) => [...text.matchAll(/(?<![\w./-])(?:\$\{CLAUDE_(?:SKILL_DIR|PLUGIN_ROOT)\}\/)?(?:plan\/[\w{}./*-]*|(?:\.claude\/(?:[\w-]+\/)*|\{[\w-]+\}\/|(?:[\w-]+\/)*)[\w{}*.-]*\.(?:md|mjs|json|txt|feature|yml|yaml)\b)/g)]
  .map((m) => m[0].replace(/\.+$/, '')).filter((p) => !p.includes('*'));

const walk = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name)) : []);
function there(world, name, folder) {
  if (name.startsWith('${CLAUDE_SKILL_DIR}/')) return fs.existsSync(path.join(skillDir, name.slice(20)));
  if (name.startsWith('${CLAUDE_PLUGIN_ROOT}/')) return fs.existsSync(path.join(plugin, name.slice(22)));
  if (name.endsWith('.mjs')) return walk(plugin).some((f) => path.basename(f) === path.basename(name));
  if (name.startsWith('plan/templates/') && name !== 'plan/templates/') return fs.existsSync(path.join(skillDir, 'templates', name.slice(15)));
  const oneName = (part) => part.split(/\{[\w-]+\}/).map((s) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&')).join('[^/]+');
  const inLayout = world.layout.some((p) => {
    if (p.endsWith('/') && /\.\w+$/.test(name)) return false;
    const re = p.split('**/').map(oneName).join('(?:[^/]+/)*');
    return new RegExp(`^${re.replace(/\/$/, '/?')}$`).test(name);
  });
  return inLayout || (!name.startsWith('plan/') && [folder, skillDir, path.join(skillDir, 'templates'), plugin].some((d) => fs.existsSync(path.join(d, name))));
}

Given('a project\'s files are laid out so:', function (table) { this.layout = table.raw().flat(); });
Given('these words in code marks are not commands of the script: {string}', function (words) { this.others = words.split(', '); });

When('the skill and the six agent files are read', function () {
  this.pages = [path.join(skillDir, 'SKILL.md'), ...AGENTS.map((a) => path.join(plugin, 'agents', `${a}.md`))].map((file) => {
    assert.ok(fs.existsSync(file), `${path.relative(plugin, file)} is missing`);
    return { name: path.relative(plugin, file), folder: path.dirname(file), text: fs.readFileSync(file, 'utf8') };
  });
});
// A reading that finds nothing would pass each look below at it.
Then('agents, files and commands were each found named in them', function () {
  const found = { agents: (p) => named(p.text), files: (p) => paths(p.text), commands: (p) => commandsTo('tasks', p, this.others) };
  assert.deepEqual(Object.keys(found).filter((kind) => !this.pages.some((p) => found[kind](p).length)), [], 'the reading found no name of these kinds');
});

// Each thing named that is not there, as [page, thing].
const find = {
  agents: (w, p) => named(p.text).filter((n) => n !== 'leading-projects' && !AGENTS.includes(n)).map((n) => `leading-projects:${n}`),
  files: (w, p) => paths(p.text).filter((n) => !there(w, n, p.folder)),
  commands: (w, p) => {
    write(w, 'plan/TASKS.md', '# Tasks\n');
    return commandsTo('tasks', p, w.others).filter((args) => !accepted(w, script, args)).map((args) => args[0] ?? 'bare run');
  },
  said: (w, p) => {
    const said = path.join(path.dirname(script), 'said.mjs');
    return commandsTo('said', p, w.others)
      .filter((args) => !(fs.existsSync(said) && saidForm(args) && accepted(w, said, args)))
      .map((args) => args.join(' ') || 'bare run');
  },
};
const wanting = (w, kind) => w.pages.flatMap((p) => [...new Set(find[kind](w, p))].map((n) => [p.name, n]));
const none = (w, kind, what) => assert.deepEqual(wanting(w, kind).map(([p, n]) => `${p}: ${n}`), [], what);

Then('each agent or skill they name by the plugin\'s name exists', function () {
  // The agents have to be there, and the skill they name.
  for (const a of AGENTS) assert.ok(fs.existsSync(path.join(plugin, 'agents', `${a}.md`)), `there is no agents/${a}.md`);
  assert.ok(fs.existsSync(path.join(skillDir, 'SKILL.md')), 'there is no SKILL.md');
  none(this, 'agents', 'agents are named that the plugin does not have');
});
Then('each file they name is one of the plugin\'s, or has a place in a project\'s layout', function () { none(this, 'files', 'files are named that are not there'); });
Then('tasks.mjs accepts each command they give it', function () { none(this, 'commands', 'commands are given that tasks.mjs does not accept'); });
Then('said.mjs accepts each command they give it', function () { none(this, 'said', 'commands are given that said.mjs does not accept'); });
