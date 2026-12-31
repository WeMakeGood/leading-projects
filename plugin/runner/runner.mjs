#!/usr/bin/env node
// The runner: runs the command it is given from commands/{command}.mjs, in the system
// whose top folder holds the current folder.
//
// Usage: project {command} [args...], from bin/, or node runner.mjs {command} [args...]
//
// A command module's default export is called as `(args, { root })`, where args are the
// words after the command and root is the system's top folder. It writes what it has to say
// to stdout and stderr itself, and returns its exit code (nothing means 0). A refusal is
// printed by the command, in the form task-work.mjs makes, and returns a code other than 0; a
// thrown error is a fault in the runner, and is printed as one: its stack first, then what it is,
// what may have changed, and what to do, as the last thing on the screen.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { faultChanged, refusalText } from './task-work.mjs';

const commandsFolder = path.join(path.dirname(fileURLToPath(import.meta.url)), 'commands');

// The system's top folder: the nearest folder at or above `from` that holds system.json.
// A task's copy of the system repository, worktrees/{task}/system/, holds one too, and
// belongs to the system above it, so that is passed over. Null when there is none.
export function findRoot(from = process.cwd()) {
  for (let dir = path.resolve(from); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'system.json'))) {
      const outer = path.dirname(path.dirname(path.dirname(dir)));
      const inCopy = path.basename(dir) === 'system' && path.basename(path.dirname(path.dirname(dir))) === 'worktrees';
      return inCopy && fs.existsSync(path.join(outer, 'system.json')) ? outer : dir;
    }
    if (path.dirname(dir) === dir) return null;
  }
}

export function commands() {
  if (!fs.existsSync(commandsFolder)) return [];
  return fs.readdirSync(commandsFolder).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)).sort();
}

// Runs one command, and gives its exit code.
export async function run(command, args = [], { cwd = process.cwd() } = {}) {
  const known = commands();
  if (!known.includes(command)) {
    console.error(refusalText({ stopped: 'the runner ran no command', changed: 'Nothing has changed.',
      why: command ? `there is no command "${command}".` : 'no command was given.', again: '',
      ways: [`run project {command} [args...], with one of ${known.join(', ')}.`] }));
    return 2;
  }
  const root = findRoot(cwd);
  if (!root) {
    console.error(refusalText({ stopped: `${command} didn't run`, changed: 'Nothing has changed.',
      why: `there is no system.json in ${path.resolve(cwd)} or any folder above it, so this isn't inside a system.`,
      ways: ['run it from the system\'s top folder, where system.json is.'] }));
    return 2;
  }
  const { default: main } = await import(pathToFileURL(path.join(commandsFolder, `${command}.mjs`)).href);
  const code = await main(args, { root });
  return typeof code === 'number' ? code : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  run(command, args).then((code) => { process.exitCode = code; }, (error) => {
    console.error(faultText(command, error));
    process.exitCode = 1;
  });
}

// A fault in the runner: not a refusal, and never in a refusal's form.
export function faultText(command, error) {
  const what = faultChanged();
  return [`${error.stack || error}`, '',
    `FAULT IN THE RUNNER: ${command} broke off with an error it doesn't expect. This is a bug in the runner, not something wrong with your work.`,
    '',
    `What may have changed: ${what === 'Nothing has changed.' ? 'nothing; it broke off before it changed anything.' : what ? `${what} It broke off after that point, so more may have changed.` : 'it can\'t tell. status shows where things stand.'}`,
    '',
    'What to do: keep the error above, which is the details, and report it as a bug in the runner. Run status to see where things stand before running it again.',
  ].join('\n');
}
