// Where the script is run from, for finding the project.
import { When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runScript, files } from './project.mjs';

// Paths are within the scenario's temporary folder; the project is its "project" folder.
When('{string} is run from the folder {string}', { timeout: 30000 }, function (command, from) {
  const cwd = path.join(this.base, from);
  fs.mkdirSync(cwd, { recursive: true });
  this.from = cwd;
  this.all = files(this.base);
  runScript(this, command.split(' | '), { cwd });
});
When('{string} is run from the folder {string} with LP_ROOT naming {string}', { timeout: 30000 }, function (command, from, root) {
  const cwd = path.join(this.base, from);
  fs.mkdirSync(cwd, { recursive: true });
  fs.mkdirSync(path.join(this.base, root), { recursive: true });
  this.from = path.join(this.base, root);
  this.all = files(this.base);
  runScript(this, command.split(' | '), { cwd, env: { LP_ROOT: this.from } });
});
Then('nothing has been written anywhere', function () {
  assert.deepEqual(Object.fromEntries(files(this.base)), Object.fromEntries(this.all), `something was written\n${this.run.out}`);
});
Then('the output names the folder it looked in', function () {
  assert.ok(this.run.out.includes(this.from), `${this.from} is not named:\n${this.run.out}`);
});
