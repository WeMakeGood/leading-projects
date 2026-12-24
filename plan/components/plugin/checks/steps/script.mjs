// What a scenario runs, and what it looks at: boxes in the files, exit codes, the checks that ran,
// and which statement a line of output is about. Exact wording is not pinned.
//   box line   a line holding "[x] {statement}" or "[ ] {statement}"
//   remark     a line that names a statement and is not a box line
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { spawn, spawnSync } from 'node:child_process';
import { runScript, ticks, ran, list, files, environment, plugin, script } from './project.mjs';
import { box, build } from './fixtures.mjs';

const slow = { timeout: 30000 };

Given('{word} is set to {string}', function (name, value) { this.env[name] = value; });
// A stand-in for the build tool's affected command: it prints each component named, as a folder, a full
// path and a package name, one to a line.
Given('LP_AFFECTED names a command that reports {string} as affected', function (names) {
  const out = list(names).map((n) => `echo "code/${n}"; echo "${path.join(this.root, 'code', n)}"; echo "${n}"`).join('\n');
  const f = path.join(this.state, 'affected.sh');
  fs.writeFileSync(f, `${out}\n`);
  this.env.LP_AFFECTED = `sh "${f}"`;
});

// One form of a line the command may print, for each component named: its Code folder, that folder's full
// path, or the name its package.json gives.
Given('LP_AFFECTED names a command that reports each of {string} by its {string}', function (names, form) {
  const line = {
    folder: (c) => `code/${c}`,
    'full path': (c) => path.join(this.root, 'code', c),
    'package name': (c) => JSON.parse(fs.readFileSync(path.join(this.root, 'code', c, 'package.json'), 'utf8')).name,
  }[form];
  const f = path.join(this.state, 'affected.sh');
  fs.writeFileSync(f, list(names).map((c) => `echo "${line(c)}"`).join('\n') + '\n');
  this.env.LP_AFFECTED = `sh "${f}"`;
});

// A PATH that holds node and git and nothing else, so that the script itself runs and `sh` can't be started.
Given('there is no shell to start', function () {
  const bin = path.join(this.base, 'bin');
  fs.mkdirSync(bin);
  fs.symlinkSync(process.execPath, path.join(bin, 'node'));
  fs.symlinkSync(spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim(), path.join(bin, 'git'));
  this.env.PATH = bin;
  assert.equal(spawnSync('sh', ['-c', ':'], { env: environment(this) }).error?.code, 'ENOENT', 'the fixture is wrong: sh still starts');
});
// The command after "run: ", which PowerShell reads as sh does when the statement holds nothing either expands.
Then('the command the output gives is {word} with the statement {string}', function (verb, statement) {
  const line = this.run.out.split('\n').find((l) => /run: .*tasks\.mjs/.test(l));
  assert.ok(line, `the output gives no command after "run: "${shown(this)}`);
  const command = line.slice(line.lastIndexOf('run: ') + 5);
  assert.ok(/^node "[^"]*tasks\.mjs" /.test(command) && command.endsWith(`tasks.mjs" ${verb} "${statement}"`), `the command is not ${verb} "${statement}": ${command}`);
});

const before = (w) => { fs.rmSync(w.log, { force: true }); w.snapshot = files(w.root); };
When('check is run on {string}', slow, function (s) { before(this); runScript(this, ['check', s]); });
When('a plain check is run', slow, function () { before(this); runScript(this, ['check']); });
When('tried is run on {string}', slow, function (s) { before(this); runScript(this, ['tried', s]); });
When('report is run', slow, function () { before(this); runScript(this, ['report']); });
When('report is run for {string}', slow, function (c) { before(this); runScript(this, ['report', c]); });

// The script is stopped dead as it writes a list, as a closed terminal or a lost machine would stop it, so what
// it holds at that moment is left behind, whatever it is. A file loaded ahead of the script does it.
Given('a run of check on {string} was killed as it was writing its list', slow, function (s) {
  const preload = path.join(this.state, 'killed-writing.mjs');
  fs.writeFileSync(preload, `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
for (const name of ['writeFileSync', 'renameSync']) {
  const real = fs[name];
  fs[name] = (...args) => (/TASKS\\.md(\\.tmp[^/]*)?$/.test(String(args[0])) ? process.kill(process.pid, 'SIGKILL') : real(...args));
}
syncBuiltinESMExports();
`);
  const beside = () => fs.readdirSync(this.root, { recursive: true }).map(String).sort();
  const had = beside();
  this.preload = preload;
  runScript(this, ['check', s]);
  delete this.preload;
  assert.equal(this.run.status, null, `the fixture is wrong: the run was not stopped as it wrote${shown(this)}`);
  assert.notDeepEqual(beside(), had, 'the fixture is wrong: the stopped run left nothing behind, so this would show nothing');
});

// Checks that wait until all have started, so they end within a few milliseconds of each other. Run one at a
// time, a check gives up after about ten seconds and fails.
Given('{int} boxes in one list, whose checks all end together', function (n) {
  this.together = Array.from({ length: n }, (_, i) => `Lamp ${i + 1} turns on`);
  build(this, this.together.map((statement, i) => ({
    box: statement,
    key: `lamp${i + 1}`,
    check: `touch "$LP_STATE/here-${i + 1}"; t=0; while [ $(ls "$LP_STATE" | grep -c ^here-) -lt ${n} ] && [ $t -lt 1000 ]; do sleep 0.01; t=$((t+1)); done; test $t -lt 1000`,
  })));
});
When('each of them is checked, all at once', slow, async function () {
  before(this);
  this.runs = await Promise.all(this.together.map((statement) => new Promise((resolve, reject) => {
    const child = spawn('node', [script, 'check', statement], { cwd: this.root, env: environment(this), timeout: 25000, killSignal: 'SIGKILL' });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('error', reject);
    child.on('close', (status) => resolve({ statement, status, out }));
  })));
  this.run = { status: Math.max(...this.runs.map((r) => r.status ?? 1)), out: this.runs.map((r) => r.out).join('') };
});
Then('every one of them is ticked', function () {
  for (const r of this.runs) assert.equal(r.status, 0, `the check of "${r.statement}" didn't exit 0\n${r.out}`);
  const got = ticks(this);
  assert.deepEqual(this.together.filter((s) => got.get(s) !== true), [], 'these checks passed, and their ticks are gone');
});

// The plugin as it is installed: its folder alone, somewhere with no packages in reach.
function copyAlone(world) {
  const to = path.join(path.dirname(world.root), 'installed');
  fs.cpSync(plugin, to, { recursive: true, filter: (f) => path.basename(f) !== 'node_modules' });
  for (let d = to; d !== path.dirname(d); d = path.dirname(d)) {
    assert.ok(!fs.existsSync(path.join(d, 'node_modules')), `packages are in reach of the copy, in ${d}, so this would show nothing`);
  }
  return to;
}
// Every later step of the scenario that runs setup, a hook or the script runs this copy's.
Given('a copy of the plugin on its own, with no packages in reach', function () { this.shipped = copyAlone(this); });

When('check is run on the box keyed {string}', function (key) {
  before(this);
  runScript(this, ['check', [...this.boxes.values()].find((b) => b.key === key).box]);
});
Given('the check keyed {string} is set to fail', function (key) { fs.writeFileSync(path.join(this.state, `fail-${key}`), ''); });
Then('only the check keyed {string} ran', function (key) { assert.deepEqual(ran(this), [key], `the checks that ran differ${shown(this)}`); });
// What a person pastes: the rest of the line after "run: ", given to sh as it is.
When('the command the output says to run is run in sh from the project\'s folder', function () {
  const line = this.run.out.split('\n').find((l) => /run: .*tasks\.mjs/.test(l));
  assert.ok(line, `the output gives no command after "run: "\n${this.run.out}`);
  const command = line.slice(line.lastIndexOf('run: ') + 5);
  before(this);
  const r = spawnSync('sh', ['-c', command], { cwd: this.root, encoding: 'utf8', env: environment(this) });
  this.run = { status: r.status, out: `${r.stdout}${r.stderr}`, command };
});
Then('nothing inside the statement was run by the shell', function () {
  const made = [...files(this.root).keys()].filter((f) => f.includes('injected'));
  assert.deepEqual(made, [], `the shell ran what the statement holds: ${this.run.command}\n${this.run.out}`);
});
Then('no list line shows {string} ticked', function (s) {
  const hit = [...files(this.root)].filter(([f]) => path.basename(f) === 'TASKS.md').flatMap(([, t]) => t.split('\n')).filter((l) => l.toLowerCase().includes(`[x] [${s}]`.toLowerCase()));
  assert.deepEqual(hit, [], `"${s}" is ticked${shown(this)}`);
});
// A remark that names the box and the file to change, and says what to do there.
Then('the output says how to fix {string} in {string}', function (s, file) {
  const said = remarks(this, s).filter((l) => l.includes(file) && /\b(fix|add|write|change|rewrite|way through)\b/i.test(l));
  assert.ok(said.length, `no remark on "${s}" says how to fix it in ${file}${shown(this)}`);
});
Then('report names that line with its file', function () {
  const { rel, n } = this.odd;
  assert.match(this.run.out, new RegExp(`${rel.replace(/\./g, '\\.')}:${n}(?!\\d)`), `${rel}:${n} is not named${shown(this)}`);
});

const shown = (w) => `\n--- exit ${w.run.status}, output:\n${w.run.out}`;
Then('the run exits 0', function () { assert.equal(this.run.status, 0, `expected exit 0${shown(this)}`); });
Then('the run fails', function () {
  assert.ok(Number.isInteger(this.run.status) && this.run.status !== 0, `expected a non-zero exit${shown(this)}`);
});
Then('the ticked boxes are {string}', function (names) {
  const got = [...ticks(this)].filter(([, t]) => t).map(([s]) => s).sort();
  assert.deepEqual(got, list(names).sort(), `the ticked boxes differ${this.run ? shown(this) : ''}`);
});
const keys = (w, names) => list(names).map((s) => box(w, s).key);
Then('the checks that ran are exactly {string}', function (names) {
  assert.deepEqual([...ran(this)].sort(), keys(this, names).sort(), `the checks that ran differ${shown(this)}`);
});
Then('the checks ran in the order {string}', function (names) {
  assert.deepEqual(ran(this), keys(this, names), `the order of the checks differs${shown(this)}`);
});
Then('no file in the project has changed', function () {
  assert.deepEqual(Object.fromEntries(files(this.root)), Object.fromEntries(this.snapshot), `files changed${shown(this)}`);
});
Then('nothing but the boxes in the lists has changed', function () {
  const bare = (m) => Object.fromEntries([...m].map(([f, t]) => [f, path.basename(f) === 'TASKS.md' ? t.replace(/^(\s*- )\[x\]/gm, '$1[ ]') : t]));
  assert.deepEqual(bare(files(this.root)), bare(this.snapshot), `more than the boxes changed${shown(this)}`);
});

const lines = (w) => w.run.out.split('\n');
const boxLine = (l) => /\[( |x)\] /.test(l);
const remarks = (w, s) => lines(w).filter((l) => !boxLine(l) && l.includes(s));
const boxAt = (w, s) => lines(w).findIndex((l) => l.includes(`[x] ${s}`) || l.includes(`[ ] ${s}`));

Then('report shows, in this order:', function (table) {
  const want = table.hashes();
  const at = want.map((r) => boxAt(this, r.box));
  want.forEach((r, i) => {
    assert.ok(at[i] >= 0, `no box line for "${r.box}"${shown(this)}`);
    assert.ok(lines(this)[at[i]].includes(`[${r.tick === 'x' ? 'x' : ' '}] ${r.box}`), `"${r.box}" has the wrong tick${shown(this)}`);
  });
  assert.deepEqual(at, [...at].sort((a, b) => a - b), `the boxes are not in the lists' order${shown(this)}`);
});
Then('report shows no box {string}', function (s) { assert.equal(boxAt(this, s), -1, `"${s}" is shown${shown(this)}`); });
Then('there is a remark on {string}', function (s) { assert.ok(remarks(this, s).length, `no remark on "${s}"${shown(this)}`); });
Then('there is no remark on {string}', function (s) { assert.deepEqual(remarks(this, s), [], `a remark on "${s}"${shown(this)}`); });
Then('there is no remark on any box', function () {
  for (const s of this.boxes.keys()) assert.deepEqual(remarks(this, s), [], `a remark on "${s}"${shown(this)}`);
});
// The one remark of a project with nothing else wrong: it says where, and names the folder the components go in.
Then('report names the top list once, with how to put it right', function () {
  const toFix = (this.run.out.split(/^To fix in the plan:$/m)[1] ?? '').split('\n').filter((l) => l.trim());
  assert.equal(toFix.length, 1, `"To fix in the plan" should hold one line, for the top list${shown(this)}`);
  assert.match(toFix[0], /^plan\/TASKS\.md(:\d+)?\s/, `the remark does not start with where it is, plan/TASKS.md${shown(this)}`);
  assert.match(toFix[0], /components\//, `the remark does not say how to put it right, in components/${shown(this)}`);
});
Then('one remark names both {string} and {string}', function (a, b) {
  assert.ok(remarks(this, a).some((l) => l.includes(b)), `no one remark names both${shown(this)}`);
});
Then('the output shows {string}', function (s) { assert.ok(this.run.out.includes(s), `"${s}" is not in the output${shown(this)}`); });
Then('the output does not show {string}', function (s) { assert.ok(!this.run.out.includes(s), `"${s}" is in the output${shown(this)}`); });

Then('the run ended within {int} seconds', function (n) {
  assert.ok(this.run.ms < n * 1000, `it took ${(this.run.ms / 1000).toFixed(1)} s${shown(this)}`);
});
Then('{float} seconds after the run started, nothing has written {string}', slow, async function (secs, name) {
  await sleep(Math.max(this.run.started + secs * 1000 - Date.now(), 0));
  assert.ok(!fs.existsSync(path.join(this.state, name)), 'what the stopped check had started went on running');
});
// The last lines of the output that name any of the boxes: the slowest, slowest first.
Then('the output ends by naming {string}, in that order, and not {string}', function (names, not) {
  const last = lines(this).filter((l) => l.trim()).at(-1) || '';
  const at = list(names).map((s) => last.indexOf(s));
  assert.ok(at.every((i) => i >= 0), `the last line does not name each of the slowest${shown(this)}`);
  assert.deepEqual(at, [...at].sort((a, b) => a - b), `the slowest are not named slowest first${shown(this)}`);
  assert.ok(!last.includes(not), `the last line names "${not}"${shown(this)}`);
});
