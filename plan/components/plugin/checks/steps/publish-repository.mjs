// The public repository as someone with only its address meets it. The made-up computer, the pasting and the reading
// of the README are publish-package.mjs's; setup, and the session that starts as the lead, are ready.mjs's steps.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import path from 'node:path';
import { PUBLIC, computer, paste, section, installed, body } from './publish-package.mjs';
import { git } from './ready.mjs';
import { SESSION_MS, quiet } from './sessions.mjs';

const slow = { timeout: SESSION_MS + 10000 };
// Nothing answers here: no command of this asks a model.
const NOWHERE = 'http://127.0.0.1:9';
const lines = (s) => s.split('\n').filter(Boolean);

// A repository on this computer that answers for the public address, so that this can be tried before there is one:
// see stand-ins/. It is named only by a world parameter, which the Check: line doesn't pass.
function standIn(world) {
  const to = world.parameters?.standIn;
  if (to === undefined) return null;
  assert.match(String(to), /^http:\/\/127\.0\.0\.1:\d+\/[\w.-]+$/, 'a stand-in is a repository served on this computer');
  process.stdout.write(`\nA stand-in answers for ${PUBLIC}: ${to}\n`);
  return to;
}

Given('the public repository, read by a computer with no GitHub sign-in', slow, async function () {
  const to = standIn(this);
  // Where its releases are read. A stand-in serves them under its own address.
  this.api = to ?? 'https://api.github.com/repos/WeMakeGood/leading-projects';
  const c = computer(this, to);
  const env = { ...quiet(c, NOWHERE), ...c.shut };
  const clone = path.join(c.base, 'clone.git');
  try {
    // A mirror takes every ref there. A bare clone takes only branches and tags, so history under another goes unseen.
    await git(c.base, env, 'clone', '-q', '--mirror', PUBLIC, clone);
  } catch (e) {
    assert.fail(`there is no public repository to read at ${PUBLIC}: without a GitHub sign-in it can't be cloned, so it isn't published yet, is private, or can't be reached.\n${e.message}`);
  }
  this.repository = (...args) => git(clone, env, ...args);
});

Then('main has one commit with no parent', async function () {
  assert.ok(lines(await this.repository('for-each-ref', 'refs/heads/main')).length, 'the repository has no branch main');
  const roots = lines(await this.repository('rev-list', '--max-parents=0', 'refs/heads/main'));
  assert.equal(roots.length, 1, `main has ${roots.length} commits with no parent`);
  this.first = roots[0];
});

Then('that commit carries the release tag for the version its plugin.json names', async function () {
  const releases = lines(await this.repository('tag', '--points-at', this.first)).filter((t) => t.startsWith('leading-projects--v'));
  assert.ok(releases.length, `the commit with no parent carries no release tag, so it isn't a first release: the tag is missing, or history from before it was published (${this.first.slice(0, 12)})`);
  const { version } = JSON.parse(await this.repository('show', `${this.first}:plugin/.claude-plugin/plugin.json`));
  const tag = `leading-projects--v${version}`;
  assert.ok(releases.includes(tag), `the first commit is tagged ${releases.join(' ')}, and its plugin.json names version ${version}`);
  assert.equal((await this.repository('cat-file', '-t', `refs/tags/${tag}`)).trim(), 'tag', `${tag} is a lightweight tag, with no message saying what installs get`);
  this.tag = tag;
});

// The publishing steps write their messages with blanks in braces, and a public one can't be taken back.
const BLANK = /\{(why|version|what[^}\n]*)\}/;
Then('neither that commit\'s message nor its release tag\'s is a blank left to fill', async function () {
  const said = {
    'the first commit\'s message': await this.repository('log', '-1', '--format=%B', this.first),
    'the release tag\'s message': await this.repository('tag', '--points-at', this.first, '--format=%(contents)'),
  };
  const blank = Object.entries(said).filter(([, s]) => !s.trim() || BLANK.test(s)).map(([what, s]) => `${what}: ${s.trim()}`);
  assert.deepEqual(blank, [], 'a blank is left unfilled');
});

// Where someone with only the address reads what installs get. It is asked for with no sign-in, so a draft, which
// only its writers see, counts as none.
Then('that release tag has a GitHub release holding its message', slow, async function () {
  const url = `${this.api}/releases/tags/${this.tag}`;
  let answer;
  try {
    answer = await fetch(url, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'release-check' }, signal: AbortSignal.timeout(20000) });
  } catch (e) {
    assert.fail(`the release at ${url} couldn't be read: ${e.cause?.message ?? e.message}`);
  }
  const limited = answer.status === 403 || answer.status === 429 ? '; GitHub limits how often one address may ask with no sign-in, so try again within the hour' : '';
  assert.ok(answer.status === 200, `there is no GitHub release for ${this.tag}, read with no sign-in (HTTP ${answer.status}${limited})`);
  const { body: text } = await answer.json();
  const flat = (s) => (s ?? '').replace(/\s+/g, ' ').trim();
  // The message alone, without the signature a signed tag carries after it.
  const message = await this.repository('tag', '--list', this.tag, '--format=%(contents:subject)%0a%(contents:body)');
  assert.ok(flat(text).includes(flat(message)), `the GitHub release for ${this.tag} doesn't hold the tag's message.\nthe release: ${flat(text)}\nthe tag: ${flat(message)}`);
});

Then('everything there starts from that commit and no other', async function () {
  const roots = lines(await this.repository('rev-list', '--max-parents=0', '--all'));
  const apart = lines(await this.repository('for-each-ref', '--no-contains', this.first, '--format=%(refname)'));
  assert.deepEqual({ roots, apart }, { roots: [this.first], apart: [] }, 'a ref there holds history that does not start at the first release');
});

When('the commands under {string} in the README it serves are pasted into a terminal there', slow, async function (name) {
  let served;
  try {
    served = await this.repository('show', 'refs/heads/main:README.md');
  } catch (e) {
    assert.fail(`the repository serves no README.md at the top of main\n${e.message}`);
  }
  await paste(this.computer, section(name, served));
});

Then('the plugin installed there is the release main holds', slow, async function () {
  const { version } = JSON.parse(await this.repository('show', 'refs/heads/main:plugin/.claude-plugin/plugin.json'));
  const at = await installed(this.computer, version);
  // What ready.mjs's steps for setup and for the lead look at.
  this.place = this.computer;
  this.installPath = at;
  this.public = { lead: body(at) };
});
