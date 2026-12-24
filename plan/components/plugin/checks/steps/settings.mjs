// What setup writes so that sessions start as the lead: the shared settings and what it prints.
// LP_PLUGIN_UNDER_TEST names another plugin folder, so a broken copy can be tried.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { plugin, environment, write, files } from './project.mjs';
import { own, ran, bytes } from './setup.mjs';

const SHARED = '.claude/settings.json';
const ELSEWHERE = 'https://git.example.invalid/where-it-was-installed-from';

// A copy of the plugin with its own plugin.json, in a folder the project must never name, recorded in the
// settings folder as added from an address plugin.json doesn't name.
function installed(world, repository) {
  world.installed = path.join(world.state, 'installed-here');
  fs.cpSync(plugin, world.installed, { recursive: true });
  const manifest = path.join(world.installed, '.claude-plugin', 'plugin.json');
  const fields = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  fs.writeFileSync(manifest, JSON.stringify({ ...fields, repository }, null, 2));
  const known = path.join(own(world).CLAUDE_CONFIG_DIR, 'plugins', 'known_marketplaces.json');
  fs.mkdirSync(path.dirname(known), { recursive: true });
  fs.writeFileSync(known, JSON.stringify({ 'leading-projects': { source: { source: 'git', url: ELSEWHERE }, installLocation: world.installed } }));
}
Given('the plugin\'s plugin.json names the repository {string}', function (address) { installed(this, address); });

// CLAUDE_PLUGIN_ROOT is what a session gives a plugin's commands; it must not turn into an address either.
When('that plugin\'s setup is run in the project', { timeout: 40000 }, function () {
  const script = path.join(this.installed, 'skills', 'leading-projects', 'scripts', 'setup.mjs');
  ran(this, 'node', [script, '.'], environment(this, { ...own(this), CLAUDE_PLUGIN_ROOT: this.installed }));
});

Given('the project\'s shared settings are:', function (text) {
  write(this, SHARED, `${text}\n`);
  this.settings = `${text}\n`;
});
Then('the shared settings are exactly:', function (text) {
  assert.deepEqual(JSON.parse(bytes(this, SHARED)), JSON.parse(text), `the shared settings differ:\n${this.run.out}`);
});
Then('the shared settings are byte for byte as they were', function () {
  assert.equal(bytes(this, SHARED).toString(), this.settings, `${SHARED} was changed:\n${this.run.out}`);
});

Then('the shared settings have no effortLevel, and no line says one was added', function () {
  assert.ok(!('effortLevel' in JSON.parse(bytes(this, SHARED))), `effortLevel was added:\n${this.run.out}`);
  assert.deepEqual(this.run.out.split('\n').filter((l) => /^added\b.*effortLevel/i.test(l)), [], `said to be added:\n${this.run.out}`);
});

Then('nothing in the project says where the plugin was installed from', function () {
  const bad = [...files(this.root)].filter(([, text]) => [this.installed, ELSEWHERE, 'installed-here'].some((s) => text.includes(s))).map(([f]) => f);
  assert.deepEqual(bad, [], 'these hold where the plugin was installed from');
});

Then('each of these is named on a line that says how to undo it:', function (table) {
  const lines = this.run.out.split('\n');
  const unsaid = table.raw().flat().filter((name) => !lines.some((l) => new RegExp(`(?<![\\w-])${name.replace('.', '\\.')}(?![\\w-])`).test(l) && /\b(undo|delete|remove)\b/i.test(l)));
  assert.deepEqual(unsaid, [], `no line names these and says how to undo the change:\n${this.run.out}`);
});

// That the file could not be read isn't enough: the line says that setup wrote nothing to it.
Then('a line of the output says {string} isn\'t plain JSON and was left as it was', function (file) {
  const left = /untouched|unchanged|skipped|left (it )?(as|alone)|(not|nothing)( was| has been)? (changed|written|touched|added)/i;
  assert.ok(this.run.out.split('\n').some((l) => l.includes(file) && /\bJSON\b/.test(l) && left.test(l)), `nothing says ${file} was left as it was:\n${this.run.out}`);
});

// A line that claims the lead or the plugin is set, and neither gives the value that stops it nor says "not".
const STARTS = String.raw`\bstarts?( sessions)? as (the )?(lead\b|leading-projects:lead)|sessions (now )?start as (the )?(lead\b|leading-projects:lead)`;
const CLAIMS = {
  lead: { about: /lead|agent/i, says: new RegExp(`already set|\\bis set\\b|${STARTS}`, 'i'), unless: /desk-helper|\bnot\b|n't\b/i },
  plugin: { about: /plugin|lead/i, says: new RegExp(`already set|plugin[^.;:]*\\b(enabled|is set|is on)\\b|\\benabled the plugin|${STARTS}`, 'i'), unless: /\bfalse\b|\bnot\b|n't\b|\boff\b/i },
};
Then(/^no line says the (lead|plugin) is set, as the project has .*$/, function (what) {
  const { about, says, unless } = CLAIMS[what];
  const lines = this.run.out.split('\n').filter((l) => about.test(l) && says.test(l) && !unless.test(l));
  assert.deepEqual(lines, [], `printed, and not so:\n${this.run.out}`);
});
