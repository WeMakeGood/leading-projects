// The note setup writes for a session without the plugin, what setup says of git and of links out of the project.
// LP_PLUGIN_UNDER_TEST names another plugin folder, so a broken copy can be tried.
import { Given, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { write, git } from './project.mjs';
import { bytes, tree } from './setup.mjs';

const NOTE = '.claude/rules/leading-projects.md';
const note = (world) => bytes(world, NOTE).toString();

Then('the note holds {string}', function (part) {
  assert.ok(note(this).includes(part), `the note does not hold "${part}":\n${note(this)}`);
});
const has = (world, wanted) => {
  const missing = Object.entries(wanted).filter(([, re]) => !re.test(note(world))).map(([what]) => what);
  assert.deepEqual(missing, [], `the note lacks these:\n${note(world)}`);
};
const SAYS = /(\bnot\b|n't)( yet)? installed/i;
Then('the note has a session without the plugin say it isn\'t installed, offer to install it and ask for a new session', function () {
  has(this, { 'say it isn\'t installed': SAYS, 'offer to install it': /\boffer/i, 'ask for a new session': /\bnew session\b/i });
});
Then('the note says it is for Claude Code, where the plan is, and which agents show the plugin is there', function () {
  has(this, { 'for Claude Code': /\bClaude Code\b/, 'the plan is in plan/': /\bplan\//, 'the leading-projects: agents': /leading-projects:/ });
});
// A main agent with few tools is told of no agent, the plugin's included, whether or not the plugin is installed.
const START = String.raw`(start|launch|spawn|run|use|call|delegate to|hand (work|tasks) to)\s+(\w+\s+)?(sub-?)?agents?\b`;
const CAN_START = new RegExp(String.raw`\b(can|able to)\s+${START}|\b(can't|cannot|unable to)\s+${START}[^.]*\b(nothing|silent|skip|ignore)\b|\b(have|has) (the |an )?\W?Agent\W? tool\b`, 'i');
Then('the note has only a session that can start agents, none of them the plugin\'s, take the plugin to be missing', function () {
  has(this, { 'the plugin is only missing where a session can start agents': CAN_START, 'and none is a leading-projects: one': /leading-projects:/ });
});
// A session told to speak first held the work up, or did the work and never said it.
const HOLDS = /\bbefore (anything|everything)\b|\bbefore (you )?(do|doing|start|starting|answer|answering|act|acting|begin|beginning|reply|replying)\b|\bfirst,? (tell|say)\b|\buntil (they|the person) (have |has )?(answer|repl)/i;
Then('the note has that session do what was asked as usual, and open the message that ends its first turn with the notice', function () {
  has(this, { 'do what was asked as usual': /\bas usual\b|\bas normal\b|\bas (you )?(normally|otherwise) (would|do)\b|\b(carry on|go ahead) with\b|\bdo what\b[^.]*\b(asks?|asked)\b/i });
  const opens = note(this).split(/(?<=[.!?])\s+|\n/).some((s) => [
    /\bfirst (turn|request)\b/i, /\b(message|reply|answer|response)\b/i, /\bend(s|ing)?\b|\blast\b|\bfinal\b|\bclos(es|ing)\b/i,
    /\bopen(s|ing)?\b|\b(start|begin)s? (with|by)\b|\bat the (top|start)\b|\bfirst (line|words|thing)\b|\blead(s)? with\b/i,
  ].every((re) => re.test(s)));
  assert.ok(opens, `no sentence has the notice open the message that ends the first turn:\n${note(this)}`);
  assert.doesNotMatch(note(this), HOLDS, 'the note holds the work up for the notice');
});
Then('the note heeds the shared settings, or a person\'s own, that turn the plugin off', function () {
  has(this, { 'the shared settings file': /\.claude\/settings\.json/, 'a person\'s own settings file': /\.claude\/settings\.local\.json/, 'the value that turns it off': /\bfalse\b/ });
});
Then('the note has no paths front matter', function () {
  const front = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(note(this))?.[1] ?? '';
  assert.doesNotMatch(front, /^paths\s*:/m, 'with paths, only a session that touches those files is given the note');
});
Then('no CLAUDE.md or AGENTS.md has been made', function () {
  const made = [...tree(this.root).keys()].filter((f) => /(^|\/)(CLAUDE(\.local)?|AGENTS)\.md$/.test(f) && !this.had?.has(f));
  assert.deepEqual(made, [], `setup made these:\n${this.run.out}`);
});

// ---- git

Given('the project is a git repository that ignores:', function (rules) {
  git(this, 'init', '-q', '-b', 'main');
  this.ignored = `${rules}\n`;
  write(this, '.gitignore', this.ignored);
});
const lines = (world) => world.run.out.split('\n');
const warns = (l, file) => l.includes(file) && /\bteammates?\b/i.test(l) && /\bnot\b|n't\b|\bwithout\b|\bno\b|\bneither\b/i.test(l);
Then('a line of the output says teammates won\'t get {string}', function (file) {
  assert.ok(lines(this).some((l) => warns(l, file)), `nothing says teammates won't get ${file}:\n${this.run.out}`);
});
Then('the ignore file is as it was', function () {
  assert.equal(bytes(this, '.gitignore').toString(), this.ignored, '.gitignore was changed');
});

// ---- links out of the project

// The link is the folder named, or the settings file itself, to its like in the shared folder.
Given('a link takes {string} out of the project, to a folder shared with others', function (linked) {
  this.shared = `${this.root}-shared`;
  fs.mkdirSync(this.shared);
  const own = linked === '.claude/rules' ? 'house-style.md' : 'settings.json';
  fs.writeFileSync(path.join(this.shared, own), own === 'settings.json' ? '{ "env": { "MADE_UP_PORT": "4100" } }\n' : 'A made-up rule.\n');
  const link = path.join(this.root, linked);
  fs.mkdirSync(path.dirname(link), { recursive: true });
  fs.symlinkSync(linked.endsWith('.json') ? path.join(this.shared, own) : this.shared, link);
  this.sharedHad = tree(this.shared);
});
Then('the shared folder is as it was', function () {
  assert.deepEqual(Object.fromEntries(tree(this.shared)), Object.fromEntries(this.sharedHad), `the shared folder, which other projects use, was changed:\n${this.run.out}`);
});
const unwritten = (world, what) => {
  const said = lines(world).filter((l) => l.includes('.claude') && what.test(l) && /\blink|\boutside\b/i.test(l) && /\bnot\b|n't\b|\bno\b|\bskip|\bleft\b|\bnothing\b/i.test(l));
  assert.ok(said.length, `nothing says it was not written, and why:\n${world.run.out}`);
};
Then('a line of the output says the settings were not written, because of the link', function () {
  unwritten(this, /setting/i);
  assert.deepEqual(lines(this).filter((l) => /^added\b.*settings\.json/i.test(l)), [], `said to be added:\n${this.run.out}`);
});
Then('a line of the output says the note was not written, because of the link', function () { unwritten(this, /\bnote\b|rules\/leading-projects/i); });
