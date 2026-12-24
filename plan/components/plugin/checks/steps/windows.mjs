// THERE IS NO WINDOWS MACHINE. These steps make this one look like Windows from outside the plugin, so that the
// plugin needs no switch for tests: a file loaded ahead of the script with `node --import` says it is Windows, and
// `git`, `sh` and `bash` are stand-ins.
// What passes here shows that the script does what we think Windows needs, not that it works there. The probe in
// plan/research/checks-on-windows/ is for that. Paths stay as this machine writes them.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { plugin, environment, ran, list } from './project.mjs';
import { own, ran as runCommand } from './setup.mjs';
import { pathToFileURL } from 'node:url';

const slow = { timeout: 40000 };

function asWindows(world) {
  world.preload = path.join(world.state, 'as-windows.mjs');
  fs.writeFileSync(world.preload, "Object.defineProperty(process, 'platform', { value: 'win32' });\n");
}

// ---- a stand-in machine: nothing is on its PATH but node and what the scenario names

const quoted = (s) => `'${s.replaceAll("'", "'\\''")}'`;
function program(file, ...lines) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `#!/bin/sh\n${lines.join('\n')}\n`, { mode: 0o755 });
}
// A stand-in shell is this machine's sh, telling what it runs which one it is. `tools` is a folder it puts on
// its own PATH, as Git's bin\sh.exe does and its usr\bin\sh.exe doesn't.
const shell = (file, name, tools) => program(file, `export STAND_IN_SHELL=${quoted(name)}`,
  ...(tools ? [`export PATH=${quoted(tools)}:"$PATH"`] : []), 'exec /bin/sh "$@"');

function standInMachine(world, parts) {
  asWindows(world);
  const top = path.join(world.base, 'machine');
  const at = (...p) => path.join(top, ...p);
  const onPath = [at('node')];
  fs.mkdirSync(at('node'), { recursive: true });
  fs.symlinkSync(process.execPath, at('node', 'node'));
  const realGit = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  assert.ok(realGit, 'the fixture is wrong: there is no git on this machine');
  const tools = at('Git', 'usr', 'bin');
  // git on PATH and sh off it, as a default install leaves them.
  const git = () => {
    onPath.push(at('Git', 'cmd'));
    fs.mkdirSync(at('Git', 'mingw64', 'libexec', 'git-core'), { recursive: true });
    for (const name of ['git', 'git.exe']) {
      program(at('Git', 'cmd', name), `[ "$1" = --exec-path ] && echo ${quoted(at('Git', 'mingw64', 'libexec', 'git-core'))} && exit 0`, `exec ${quoted(realGit)} "$@"`);
    }
  };
  // Git's own shell in usr\bin, and lp-grep, which stands for grep and the other tools found only there.
  const usr = () => {
    shell(path.join(tools, 'sh.exe'), 'Git');
    shell(path.join(tools, 'bash.exe'), 'Git');
    program(path.join(tools, 'lp-grep'), 'exit 0');
  };
  const make = {
    Git: () => { git(); usr(); shell(at('Git', 'bin', 'sh.exe'), 'Git', tools); shell(at('Git', 'bin', 'bash.exe'), 'Git', tools); },
    'sh on PATH': () => { onPath.push(at('other')); shell(at('other', 'sh'), 'PATH'); shell(at('other', 'sh.exe'), 'PATH'); },
    'bash on PATH': () => { onPath.push(at('wsl')); shell(at('wsl', 'bash'), 'bash'); shell(at('wsl', 'bash.exe'), 'bash'); },
    'the shell setting': () => { world.env.CLAUDE_CODE_GIT_BASH_PATH = at('setting', 'bash.exe'); shell(at('setting', 'bash.exe'), 'the setting'); },
    // Exits 0 whatever it is given, so nothing it is asked to run is run.
    'the shell setting naming a program that runs nothing': () => { world.env.CLAUDE_CODE_GIT_BASH_PATH = at('wrong', 'nothing.exe'); program(at('wrong', 'nothing.exe'), 'exit 0'); },
  };
  for (const part of parts) {
    assert.ok(make[part], `the stand-in machine has no part "${part}"`);
    make[part]();
  }
  world.env.PATH = onPath.join(path.delimiter);
}
Given('a stand-in Windows machine with {string}', function (parts) { standInMachine(this, list(parts)); });

// What the box's check wrote: the stand-in shell it ran in.
Then('the checks ran in the shell {string}', function (name) {
  assert.deepEqual(ran(this), [name], `the check didn't run once, in that shell, with its tools\n--- exit ${this.run.status}, output:\n${this.run.out}`);
});
Then('no check ran', function () {
  assert.deepEqual(ran(this), [], `a check ran, in the shell named here\n--- exit ${this.run.status}, output:\n${this.run.out}`);
});

Then('the output says to install Git for Windows', function () {
  assert.ok(/install/i.test(this.run.out) && this.run.out.includes('Git for Windows'), `it does not say to install Git for Windows\n--- exit ${this.run.status}, output:\n${this.run.out}`);
  assert.ok(this.run.out.includes('CLAUDE_CODE_GIT_BASH_PATH'), `it does not name CLAUDE_CODE_GIT_BASH_PATH, the way through for a Git that isn't on PATH\n--- exit ${this.run.status}, output:\n${this.run.out}`);
});

When('setup is run on that machine', slow, function () {
  const setup = path.join(plugin, 'skills', 'leading-projects', 'scripts', 'setup.mjs');
  runCommand(this, 'node', ['--import', pathToFileURL(this.preload).href, setup, '.'], environment(this, own(this)));
});
// The last things setup writes, so a setup that stopped at the shell would lack them.
Then('setup has done the rest of its work', function () {
  for (const f of ['plan/outline.md', '.claude/rules/leading-projects.md', '.claude/settings.json']) {
    assert.ok(fs.existsSync(path.join(this.root, f)), `there is no ${f}\n${this.run.out}`);
  }
  assert.equal(JSON.parse(fs.readFileSync(path.join(this.root, '.claude', 'settings.json'), 'utf8')).agent, 'leading-projects:lead', this.run.out);
});
