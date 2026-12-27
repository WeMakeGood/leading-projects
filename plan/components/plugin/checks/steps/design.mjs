// Design pages, the two texts the hook gives at a start, how long they are, and what report says of both.
//   text   what one hook command adds to the context; each is measured on its own
//   tree   the text that names pages in plan/design/
//   size   in UTF-16 units, as a JavaScript string counts; every fixture is ASCII, so no other count differs
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { write } from './project.mjs';
import { runHooks, shown, texts, PURPOSE, LATER } from './hooks.mjs';

const LIMIT = 10000;
const slow = { timeout: 60000 };
const REPORT = /tasks\.mjs["']?\s+report\b/;
const PAGE = /plan\/design\/[\w./-]*\.md/;
const BEYOND = 'Beyond the start text';
const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const file = (name) => `plan/design/${name}.md`;

// ---- design pages: the title, the line on what it covers where the blank form puts it, then the rest

function page(world, name, title, covers) {
  write(world, file(name), `# ${title}\n\n${covers ? `${covers}\n\n` : ''}## How it works\n\n${BEYOND}: ${name}.\n`);
  (world.pages ??= new Map()).set(name, { title, covers });
}
Given('the design page {string} titled {string}, covering {string}', function (name, title, covers) { page(this, name, title, covers); });
Given('the design page {string} titled {string}, with no line on what it covers', function (name, title) { page(this, name, title, ''); });
Given('the design page {string} with no title', function (name) {
  write(this, file(name), `${BEYOND}: ${name}.\n\n## ${BEYOND}\n\nMore.\n`);
  (this.pages ??= new Map()).set(name, { title: '', covers: '' });
});
Given('an empty folder {string}', function (rel) { fs.mkdirSync(path.join(this.root, rel), { recursive: true }); });
Given('the design page {string} moves to {string}', function (from, to) {
  fs.mkdirSync(path.dirname(path.join(this.root, file(to))), { recursive: true });
  fs.renameSync(path.join(this.root, file(from)), path.join(this.root, file(to)));
  this.pages.set(to, this.pages.get(from));
  this.pages.delete(from);
});
Given('{int} design pages at the top, {int} under each, and {int} under each of those', slow, function (top, second, third) {
  const counts = [top, second, third], letters = ['t', 's', 'd'];
  this.levels = [[], [], []];
  const make = (level, above) => {
    for (let i = 1; i <= counts[level]; i++) {
      // Padded, so that any sorting by name lists them in one order.
      const name = `${above}${letters[level]}${String(i).padStart(3, '0')}`;
      page(this, name, `Arrangements for ${name.replaceAll('/', ' ')} in the dining room, its guests and staff`, `Sets out matter ${name}.`);
      this.levels[level].push(name);
      if (level < 2) make(level + 1, `${name}/`);
    }
  };
  make(0, '');
});

// ---- the two texts

function treeText(world) {
  const found = texts(world.hooks).filter((t) => PAGE.test(t));
  assert.equal(found.length, 1, `the tree of design pages is not given, in one text${shown(world.hooks)}`);
  const [tree] = found;
  assert.ok(!REPORT.test(tree) && !tree.includes(PURPOSE), `the tree is not a text of its own: it holds the report command or the purpose${shown(world.hooks)}`);
  return tree;
}
function purposeText(world) {
  const found = texts(world.hooks).filter((t) => REPORT.test(t));
  assert.equal(found.length, 1, `the text with the purpose and the report command is not given, once${shown(world.hooks)}`);
  return found[0];
}
const lineOf = (lines, name) => lines.findIndex((l) => new RegExp(`(^|[^\\w/.-])${escaped(file(name))}(?![\\w/-])`).test(l));
// A page's entry: the line with its path, and what follows up to the next page's.
function entry(tree, name) {
  const lines = tree.split('\n'), at = lineOf(lines, name);
  assert.ok(at >= 0, `the tree does not list ${file(name)}:\n${tree}`);
  const next = lines.findIndex((l, i) => i > at && PAGE.test(l));
  return { at, indent: /^\s*/.exec(lines[at])[0].length, text: lines.slice(at, next < 0 ? undefined : next).join('\n') };
}
function lists(world, rows) {
  const tree = treeText(world);
  for (const { page: name, title, covers } of rows) {
    const { text } = entry(tree, name);
    assert.ok(text.includes(title), `${file(name)} is listed without its title "${title}":\n${tree}`);
    if (covers) assert.ok(text.includes(covers), `${file(name)} is listed without the line on what it covers:\n${tree}`);
  }
  assert.ok(!tree.includes(BEYOND) && !tree.includes('How it works'), `the tree gives more of a page than its title and the line under it:\n${tree}`);
  world.tree = tree;
}
Then('the tree of design pages, a text of its own, lists:', function (table) { lists(this, table.hashes()); });
Then('it is given the same tree of design pages', function () { assert.equal(treeText(this), this.tree, 'the agent is given another tree than the session'); });
// The text of the comparison after a compaction comes beside these at such a start. A tree with no page under it
// lists none, so it is caught by what it speaks of.
Then('no tree of design pages is given', function () {
  purposeText(this);
  for (const text of texts(this.hooks)) {
    assert.ok(!PAGE.test(text), `a text lists design pages where there are none${shown(this.hooks)}`);
    assert.ok(/said\.mjs/.test(text) || !text.includes('design'), `design pages are spoken of where there are none${shown(this.hooks)}`);
  }
});
Then('the tree no longer lists {string}', function (name) {
  const tree = treeText(this);
  assert.equal(lineOf(tree.split('\n'), name), -1, `${file(name)} has gone and is still listed:\n${tree}`);
});
// Under: after it, indented further, with nothing in between but pages that are under it too.
Then('{string} is placed under {string}', function (child, parent) {
  const tree = treeText(this), [c, p] = [entry(tree, child), entry(tree, parent)];
  const between = tree.split('\n').slice(p.at + 1, c.at).map((l) => PAGE.exec(l)?.[0]).filter(Boolean);
  assert.ok(c.at > p.at && c.indent > p.indent && between.every((f) => f.startsWith(`plan/design/${parent}/`)), `${file(child)} is not placed under ${file(parent)}:\n${tree}`);
});
Then('{string} and {string} are placed level', function (a, b) {
  const tree = treeText(this);
  assert.equal(entry(tree, a).indent, entry(tree, b).indent, `${file(a)} and ${file(b)} are not placed level:\n${tree}`);
});

// ---- texts of a given length

// Words, on lines of 80 characters when asked; n characters, ending in none that a trim would take.
const filler = (n, lines) => (lines ? `${'abcd '.repeat(15)}abcd\n` : 'abcd ').repeat(Math.ceil(n / 5)).slice(0, n).replace(/\s$/, 'z');
const OPENING = 'A booking desk that holds a table for each caller.';
function outline(world, purpose) {
  write(world, 'plan/outline.md', `# Outline\n\n## 1. Introduction and goals\n${purpose}\n\n## 2. Constraints\n${LATER}\n`);
  world.purpose = purpose;
}
// What the hook sends as things stand, which is what a length is set from.
function sent(world, pick) {
  const before = world.hooks;
  world.hooks = runHooks(world, 'SessionStart', 'startup', JSON.stringify({ hook_event_name: 'SessionStart', session_id: 's1', cwd: world.opened ?? world.root, source: 'startup' }));
  const text = pick(world);
  world.hooks = before;
  return text;
}
Given('the text with the purpose is {int} characters in full', slow, function (size) {
  outline(this, `${OPENING}\n\nx`);
  const base = sent(this, purposeText).length - 1;
  assert.ok(size > base, `the fixture is wrong: the text is ${base} characters with next to no purpose`);
  outline(this, `${OPENING}\n\n${filler(size - base, true)}`);
});
// The line on what one page covers is made longer until the whole tree is the length asked for.
Given('the tree of design pages is {int} characters in full', slow, function (size) {
  const name = 'bookings/refunds', { title } = this.pages.get(name);
  const covers = 'When money goes back.';
  page(this, name, title, `${covers} x`);
  const base = sent(this, treeText).length - 1;
  assert.ok(size > base, `the fixture is wrong: the tree is ${base} characters with next to nothing in it`);
  page(this, name, title, `${covers} ${filler(size - base, false)}`);
});

Given('the line on what {string} covers grows by {int} characters', function (name, more) {
  const { title, covers } = this.pages.get(name);
  page(this, name, title, `${covers} ${filler(more - 1, false)}`);
});

Then('the purpose is given whole, in a text of {int} characters', function (size) {
  const text = purposeText(this);
  assert.ok(text.includes(this.purpose), `the purpose is not given whole: the text is ${text.length} characters`);
  assert.equal(text.length, size, 'the text is another length');
});
Then('the tree is given whole, in a text of {int} characters', function (size) {
  lists(this, [...this.pages].map(([name, p]) => ({ page: name, ...p })));
  assert.equal(this.tree.length, size, 'the tree is another length');
});

const fits = (text) => assert.ok(text.length <= LIMIT, `the text is ${text.length} characters, over ${LIMIT}, so Claude Code would replace it`);
// What the text says beside its pages: that something was left out, and where it is.
function says(note, where, what) {
  assert.match(note, /left out|leaves out|omit|dropped|shortened|\bcut\b|not (listed|shown|given)/i, `the text does not say that something was left out:\n${note.slice(-600)}`);
  assert.match(note, what, `the text does not say what was left out (${what}):\n${note.slice(-600)}`);
  assert.match(note, where, `the text does not say where what was left out is:\n${note.slice(-600)}`);
}
// The lines a tree holds beside its pages when it is given whole: what it opens with, whatever it lists. They
// speak of pages and of leaving things open, so only what a shortened tree adds to them says what was left out.
function frame(world) {
  const small = path.join(world.base, 'small');
  fs.mkdirSync(path.join(small, 'plan', 'design'), { recursive: true });
  fs.writeFileSync(path.join(small, 'plan', 'design', 'a.md'), '# A\n\nB.\n');
  const opened = world.opened;
  world.opened = small;
  const tree = sent(world, treeText);
  world.opened = opened;
  return tree.split('\n').filter((l) => l.trim() && !PAGE.test(l));
}
function added(world, tree) {
  const whole = frame(world), lines = tree.split('\n');
  for (const l of whole) assert.ok(lines.includes(l), `the shortened tree has lost a line that a whole tree holds: "${l}"`);
  return lines.filter((l) => !PAGE.test(l) && !whole.includes(l)).join('\n');
}
Then('the tree opens with lines of its own, ahead of the first page', function () {
  const lines = treeText(this).split('\n');
  const ahead = lines.slice(0, lines.findIndex((l) => PAGE.test(l))).filter((l) => l.trim());
  assert.ok(ahead.length >= 2, `the tree does not open with a few lines before its first page:\n${lines.join('\n')}`);
});
Then('the purpose is shortened to fit, saying what was left out and where it is', function () {
  const text = purposeText(this);
  fits(text);
  assert.ok(text.includes(OPENING), `the opening of the purpose is not given:\n${text.slice(0, 600)}`);
  says(text, /plan\/outline\.md/, /purpose|outline/i);
});
// A list of pages alone doesn't say what an agent is to do with them. One thing to a clause of the definition,
// each held loosely, so that any wording that says it will do.
Then('those lines say what to do with the pages', function () {
  const lines = treeText(this).split('\n');
  const ahead = lines.slice(0, lines.findIndex((l) => PAGE.test(l))).join('\n');
  for (const [what, says] of [
    ['that the pages hold built or not', /\bbuilt\b[\s\S]*\bbuilt\b/i],
    ['to read in full with Read', /\bread in full\b[^.]*\bRead\b|\bRead\b[^.]*\bin full\b|\bread in full\b[\s\S]{0,40}\bRead tool\b/i],
    ['to read every page above', /\bevery page above\b/i],
    ['that what is unmarked is decided', /\bunmarked\b[^.]*\bdecided\b/i],
    ['that a "Working choice" goes ahead', /Working choice[^.]*\b(goes ahead|overturned)\b/i],
    ['that "Not decided" means stop and ask', /Not decided[^.]*\bstop\b[^.]*\bask\b/i],
    ['that what no page, story or definition settles is not decided', /no design page, story or definition[^.]*(isn't|is not) decided/i],
    ['that the lead asks the architect or product owner', /\blead\b[^.]*\barchitect\b[^.]*\bproduct owner\b/i],
    ['that no page overrules one above it', /\b(no|never|not|can't|cannot|doesn't)\b[^.]*\b(overrul|overrid)[^.]*\babove\b|\b(overrul|overrid)\w*\b[^.]*\babove\b[^.]*\b(never|no page)\b/i],
    ['to stop and ask where two disagree', /\b(disagree|contradict|conflict)[^.]*\bstop\b[^.]*\bask\b|\bstop\b[^.]*\bask\b[^.]*\b(disagree|contradict|conflict)/i],
    ['that a design page holds over a document outside the repository', /\boutside\b[^.]*\brepository\b[^.]*\bpage\b[^.]*\b(holds|wins)\b|\bpage\b[^.]*\b(holds|wins)\b[^.]*\boutside\b[^.]*\brepository\b/i],
  ]) assert.match(ahead, says, `the tree's opening does not say ${what}:\n${ahead}`);
});
Given('the purpose is an opening and {int} subsections of {int} characters each', function (count, size) {
  this.parts = Array.from({ length: count }, (_, i) => i + 1);
  outline(this, [OPENING, ...this.parts.map((k) => `### Part ${k}\n\nStart of part ${k}.\n${filler(size, true)}\nEnd of part ${k}.`)].join('\n\n'));
});
Then('the subsections that are given are whole, and those left out are the last', function () {
  const text = purposeText(this);
  const kept = this.parts.map((k) => {
    const [start, end] = [text.includes(`Start of part ${k}.`), text.includes(`End of part ${k}.`)];
    assert.equal(start, end, `subsection ${k} is cut part way`);
    return start;
  });
  assert.ok(kept[0] && kept[1], `subsections that fit are left out: kept ${kept}`);
  assert.ok(kept.includes(false) && !kept.slice(kept.indexOf(false)).includes(true), `what is left out is not the end of the purpose: kept ${kept}`);
});
Then('the tree is shortened to fit, listing every page and title, and saying what each covers was left out', function () {
  const tree = treeText(this);
  fits(tree);
  for (const [name, { title }] of this.pages) assert.ok(entry(tree, name).text.includes(title), `${file(name)} has lost its title:\n${tree.slice(0, 600)}`);
  says(added(this, tree), /plan\/design/, /cover/i);
});
Then('the tree is shortened to fit, saying what was left out and where it is', function () {
  const tree = treeText(this);
  fits(tree);
  assert.ok(!tree.includes('Sets out matter'), `levels are dropped while lines on what pages cover remain:\n${tree.slice(0, 600)}`);
  says(added(this, tree), /plan\/design/, /level|deep|\bpages?\b/i);
});
Then('the tree is shortened to fit, keeping the first pages in the order listed and saying how many were left out', function () {
  const tree = treeText(this);
  fits(tree);
  assert.ok(!tree.includes('Sets out matter'), `pages are dropped while lines on what pages cover remain:\n${tree.slice(0, 600)}`);
  const lines = tree.split('\n'), names = this.levels[0];
  const at = names.map((name) => lineOf(lines, name));
  const kept = at.filter((i) => i >= 0).length;
  assert.ok(kept > 0 && kept < names.length, `${kept} of ${names.length} pages are listed`);
  assert.ok(at.slice(0, kept).every((i, k) => i >= 0 && (!k || i > at[k - 1])), `the ${kept} pages kept are not the first ones, in order:\n${tree.slice(0, 600)}`);
  says(added(this, tree), /plan\/design/, new RegExp(`(?<![\\w.])${names.length - kept}(?!\\w)`));
});
Then('every page above level {int} is listed, not every page of level {int}, and none below it', function (cut, again) {
  assert.equal(cut, again);
  const lines = treeText(this).split('\n');
  const listed = (level) => this.levels[level - 1].filter((name) => lineOf(lines, name) >= 0).length;
  for (let l = 1; l < cut; l++) assert.equal(listed(l), this.levels[l - 1].length, `pages of level ${l} are dropped before those of level ${cut}`);
  assert.ok(listed(cut) < this.levels[cut - 1].length, `every page of level ${cut} is listed`);
  for (let l = cut + 1; l <= 3; l++) assert.equal(listed(l), 0, `pages of level ${l} are listed while level ${cut} is cut`);
  assert.ok(this.levels.flat().some((name) => lineOf(lines, name) >= 0), 'no page is listed at all');
});

// ---- report

const boxLine = (l) => /\[( |x)\] /.test(l);
const outputLines = (world) => world.run.out.split('\n').filter((l) => !boxLine(l));
const output = (world) => `\n--- exit ${world.run.status}, output:\n${world.run.out}`;
Then('there is no remark on any box but {string}', function (statement) {
  for (const s of this.boxes.keys()) {
    if (s !== statement) assert.deepEqual(outputLines(this).filter((l) => l.includes(s) && !l.includes(statement)), [], `a remark on "${s}"${output(this)}`);
  }
});
Then('report says that {string} has no Design line', function (statement) {
  assert.ok(outputLines(this).some((l) => l.includes(statement) && /design/i.test(l)), `"${statement}" is not named as lacking a Design line${output(this)}`);
});
Then('report does not say that {string} has no Design line', function (statement) {
  assert.deepEqual(outputLines(this).filter((l) => l.includes(statement) && /\bno\b[^.]*\bDesign\b|\blacks?\b[^.]*\bDesign\b/i.test(l)), [], `"${statement}" is named as lacking a Design line${output(this)}`);
});
Then('report names {string} as a Design page of {string} that is not there', function (name, statement) {
  assert.ok(outputLines(this).some((l) => l.includes(statement) && l.includes(name)), `${name} is not named for "${statement}"${output(this)}`);
});
const folder = (rel) => new RegExp(`(^|[^\\w/.-])${escaped(rel)}/?(?![\\w/-]|\\.md)`);
Then('report names the folder {string}', function (rel) {
  assert.ok(outputLines(this).some((l) => folder(rel).test(l)), `the folder ${rel} is not named${output(this)}`);
});
Then('report does not name the folder {string}', function (rel) {
  assert.ok(!outputLines(this).some((l) => folder(rel).test(l)), `the folder ${rel} is named${output(this)}`);
});

// A remark on a start text is a line that gives the limit. Numbers may be written with or without commas.
const remarks = (world) => outputLines(world).map((l) => l.replace(/(\d),(?=\d{3})/g, '$1')).filter((l) => /\b10000\b/.test(l));
Then('report remarks on no start text', function () {
  assert.equal(this.run.status, 0, `report failed${output(this)}`);
  assert.deepEqual(remarks(this), [], `a start text is remarked on${output(this)}`);
});
function named(world, which, size, how) {
  assert.equal(world.run.status, 0, `report failed${output(world)}`);
  const found = remarks(world);
  assert.equal(found.length, 1, `one start text should be named, with the limit of 10,000${output(world)}`);
  const [line] = found;
  assert.match(line, which === 'purpose' ? /purpose/i : /\btree\b|design pages?/i, `the ${which} text is not the one named${output(world)}`);
  const numbers = line.match(/\d+/g);
  assert.ok(numbers.includes(String(size)) && (size !== LIMIT || numbers.filter((n) => n === String(size)).length > 1), `the size, ${size}, is not given beside the limit${output(world)}`);
  const [yes, no] = how === 'near' ? [/\bnear\b/i, /\b(is|are) over\b|\bover the limit\b/i] : [/\bover\b/i, /\bnear\b/i];
  assert.ok(yes.test(line) && !no.test(line), `it does not say that the text is ${how} the limit${output(world)}`);
}
Then('report names the {word} text, of {int} characters, as near the limit', function (which, size) { named(this, which, size, 'near'); });
Then('report names the {word} text, of {int} characters, as over the limit', function (which, size) { named(this, which, size, 'over'); });
