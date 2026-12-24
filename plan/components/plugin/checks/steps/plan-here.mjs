// This repository's own plan. LP_REPO_UNDER_TEST names a copy of it, so a broken one can be tried.
import { When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { repo, runScript, list } from './project.mjs';

const here = path.resolve(process.env.LP_REPO_UNDER_TEST || repo);
const at = (rel) => path.join(here, rel);
const text = (rel) => {
  assert.ok(fs.existsSync(at(rel)), `there is no ${rel}`);
  return fs.readFileSync(at(rel), 'utf8');
};

// Reads only: report writes nothing.
When('report is run on this repository', { timeout: 60000 }, function () { runScript(this, ['report'], { cwd: here }); });

Then('the only component it shows is {string}', function (line) {
  const tops = this.run.out.split('\n').filter((l) => /^\[[ x]\] /.test(l)).map((l) => l.slice(4));
  assert.deepEqual(tops, [line], `report does not show that one component:\n${this.run.out}`);
});
Then('the folders under this repository\'s {string} are {string}', function (folder, names) {
  const got = fs.readdirSync(at(folder), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  assert.deepEqual(got, list(names).sort(), `${folder} differs`);
});
Then('this repository has these:', function (table) {
  assert.deepEqual(table.raw().flat().filter((rel) => !fs.existsSync(at(rel))), [], 'these are not there');
});
Then('each of {string} names {string}', function (files, folder) {
  assert.deepEqual(list(files).filter((f) => !text(f).includes(folder)), [], `these don't name ${folder}, where the checks are`);
});
