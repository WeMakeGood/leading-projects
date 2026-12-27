// The blank forms in templates/: what each holds, and whether the readers of a plan accept them filled in.
// LP_PLUGIN_UNDER_TEST names another plugin folder, so a broken copy can be tried.
import { Given, When, Then } from '@cucumber/cucumber';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { generateMessages } from '@cucumber/gherkin';
import { IdGenerator, SourceMediaType } from '@cucumber/messages';
import { plugin, repo, environment, write, list } from './project.mjs';
import { slug } from './fixtures.mjs';

export const templates = path.join(plugin, 'skills', 'leading-projects', 'templates');
const FORMS = ['outline.md', 'stories.md', 'TASKS.md', 'README.md', 'question.md', 'component.feature', 'design.md'];

export function form(name) {
  const f = path.join(templates, name);
  assert.ok(fs.existsSync(f), `there is no templates/${name}`);
  return fs.readFileSync(f, 'utf8');
}
const linesOf = (name) => form(name).split(/\r?\n/);

const BLANK = /\{[^{}]*[^{}\s][^{}]*\}/;
const BLANKS = new RegExp(BLANK.source, 'g');
const onlyBlanks = (s) => BLANK.test(s) && !/[\p{L}\p{N}]/u.test(s.replace(BLANKS, ''));

// ---- no sample content

const ARC42 = ['Introduction and goals', '(Architecture )?Constraints', 'Context and scope', 'Solution strategy',
  'Building block view', 'Runtime view', 'Deployment view', 'Cross-?cutting concepts', 'Architectur(e|al) decisions',
  'Quality requirements', 'Risks and technical debt', 'Glossary'];
const MADR = ['Context and Problem Statement', 'Decision Drivers', 'Considered Options', 'Decision Outcome',
  'Consequences', 'Pros and Cons of the Options', 'More Information'];
const PAGES = ['Who it serves', 'What any product needs', 'Quality goals', 'Left over', 'What it does', 'Stories', 'Tasks', '\\{[^{}]+\\}: outline'];
const HEADING = new RegExp(`^(${[...ARC42.map((s, i) => `${i + 1}\\. ${s}`), ...MADR, ...PAGES].join('|')})$`);
// What the top of a component's README.md says about it. The wording is the form's own.
const ABOUT = {
  'what it does': /\bdoes\b|\bpurpose\b/i,
  inputs: /\binputs?\b/i,
  outputs: /\boutputs?\b/i,
  'how it is built': /\bbuil[dt]/i,
  'how it is released': /\breleas/i,
};
// A short heading of the README form that speaks of one of them.
const aboutHeading = (s) => /^[A-Z][A-Za-z ,]{0,50}$/.test(s) && Object.values(ABOUT).some((re) => re.test(s));

// What the design page's form speaks of, besides its title. The wording around each is the form's own.
const DESIGN = {
  'what it covers': /\bcovers?\b/i,
  'how it works': /\bworks\b/i,
  'Working choice': /\bworking choices?\b/i,
  'Not decided': /\bnot decided\b/i,
  'outside the repository': /\boutside\b/i,
};
// A short heading or label of the design form that speaks of one of them.
const designWords = (s) => /^[A-Z][A-Za-z ,'-]{0,60}$/.test(s) && Object.values(DESIGN).some((re) => re.test(s));

// A link to one of the layout's own folders or pages is format. A link to a questions folder carries a fixed
// name; any other keeps its text, which has to be a blank.
const layout = (target) => !target.replace(BLANKS, '').replace(/\.\.\/|\.\/|components|design|questions|open|decided|README|TASKS|\.md|[/#-]/g, '');
function unlinked(line) {
  let fixed = false;
  const out = line.replace(/\[([^\]]*)\]\(([^()\s]*)\)/g, (all, text, target) => {
    if (/(^|\/)questions\/(decided|open)\/$/.test(target)) { fixed = true; return ''; }
    return layout(target) ? text : all;
  });
  return { out: out.trim(), fixed };
}

function holdsContent(line, name) {
  const { out: l, fixed } = unlinked(line);
  const bare = (s) => (fixed && !/[\p{L}\p{N}]/u.test(s.replace(BLANKS, '')) ? false : !onlyBlanks(s));
  const heading = /^#{1,6}\s+(.*?)$/.exec(l);
  if (heading) return !HEADING.test(heading[1]) && !(name === 'README.md' && aboutHeading(heading[1])) && !(name === 'design.md' && designWords(heading[1])) && !onlyBlanks(heading[1]);
  if (name === 'design.md') {
    const marked = /^(?:(?:[-*+]|\d+\.)\s+)?(?:\*\*)?([^:*{}]+?)(?:\*\*)?:(?:\*\*)?\s+(.*)$/.exec(l);
    if (marked && designWords(marked[1])) return !onlyBlanks(marked[2]);
  }
  const item = /^(?:[-*+]|\d+\.)\s+(.*)$/.exec(l);
  if (item) {
    const s = item[1].replace(/^\[ \]\s*/, '');
    // A Design line's "none, {why}" is the wording report reads.
    const design = /^Design:\s*(.*)$/.exec(s);
    if (design) return bare(design[1].replace(/`|\bor\b|\bnone,/g, ' '));
    // The command of a Check: line is the form's own, and is run by another scenario.
    const check = /^Check:\s*`[^`]*`(.*)$/.exec(s);
    if (check) return !BLANK.test(s) || (check[1].trim() !== '' && !onlyBlanks(check[1]));
    const because = /^(?:Good|Bad), because (.*)$/.exec(s);
    const labelled = /^[A-Z][A-Za-z ]*?:\s+(.*)$/.exec(s);
    return bare(because?.[1] ?? labelled?.[1] ?? s);
  }
  if (/^Chosen option:/.test(l)) return bare(l.replace(/^Chosen option:/, '').replace(/, because\b/, ''));
  if (/^As an? /.test(l)) return bare(l.replace(/^As an? /, '').replace(', I want ', ' ').replace(/^to /, '').replace(', so that ', ' '));
  const field = /^[A-Za-z][\w-]*:\s+(.*)$/.exec(l);
  return bare(field?.[1] ?? l);
}

function markdownContent(name, prose) {
  const out = [];
  let row = 0;
  linesOf(name).forEach((raw, i) => {
    const l = raw.trim();
    row = l.startsWith('|') ? row + 1 : 0;
    if (!l || /^(---+|\*\*\*+|```.*|~~~.*)$/.test(l) || prose.includes(l)) return;
    // A table's first row names its columns, and the second is the rule under it.
    const bad = row ? row > 2 && !l.replace(/^\||\|$/g, '').split('|').every((c) => onlyBlanks(unlinked(c).out)) : holdsContent(l, name);
    if (bad) out.push(`${name}:${i + 1}: ${l}`);
  });
  return out;
}

function feature() {
  const messages = generateMessages(form('component.feature'), 'component.feature', SourceMediaType.TEXT_X_CUCUMBER_GHERKIN_PLAIN,
    { includeGherkinDocument: true, includePickles: false, includeSource: false, newId: IdGenerator.uuid() });
  assert.deepEqual(messages.filter((m) => m.parseError).map((m) => m.parseError.message), [], 'component.feature is not Gherkin');
  const doc = messages.find((m) => m.gherkinDocument).gherkinDocument;
  assert.ok(doc.feature, 'component.feature has no Feature');
  const scenarios = [], texts = [doc.feature.name, ...doc.feature.description.split('\n'), ...doc.comments.map((c) => c.text.replace(/^\s*#/, ''))];
  for (const child of doc.feature.children.flatMap((c) => (c.rule ? [{ named: c.rule }, ...c.rule.children] : [c]))) {
    const n = child.named ?? child.scenario ?? child.background;
    texts.push(n.name, ...(n.description ?? '').split('\n'), ...(n.steps ?? []).map((s) => s.text));
    if (child.scenario) scenarios.push(child.scenario);
  }
  return { scenarios, texts: texts.map((t) => t.trim()).filter(Boolean) };
}

Then('templates holds these forms, and no other:', function (table) {
  const want = table.raw().flat().sort();
  assert.deepEqual(want, [...FORMS].sort(), 'the fixture is wrong');
  const got = fs.readdirSync(templates, { recursive: true }).map(String).filter((f) => path.basename(f) !== '.DS_Store').sort();
  assert.deepEqual(got, want, 'the files in templates/ differ from the seven forms');
});

Then('every form holds only labelled blanks and its format, and these lines of prose:', function (table) {
  const prose = (name) => table.raw().filter(([f]) => f === name).map(([, l]) => l);
  const bad = FORMS.flatMap((name) => {
    assert.ok(BLANK.test(form(name)), `templates/${name} has no blank`);
    if (name === 'component.feature') return feature().texts.filter((t) => !onlyBlanks(t)).map((t) => `${name}: ${t}`);
    return markdownContent(name, prose(name));
  });
  assert.deepEqual(bad, [], `lines that hold content instead of a blank:\n  ${bad.join('\n  ')}`);
});

// ---- each published format

const some = (name, pattern, lines = linesOf(name)) => assert.ok(lines.some((l) => new RegExp(pattern, 'i').test(l)), `templates/${name} has no line matching /${pattern}/`);
// The lines under the first heading that matches, up to the next heading of its level or higher.
function under(name, pattern) {
  const lines = linesOf(name);
  const at = lines.findIndex((l) => /^#{1,6} /.test(l) && new RegExp(pattern, 'i').test(l));
  assert.ok(at >= 0, `templates/${name} has no heading matching /${pattern}/`);
  const level = lines[at].indexOf(' ');
  const end = lines.slice(at + 1).findIndex((l) => /^#+ /.test(l) && l.indexOf(' ') <= level);
  return lines.slice(at + 1, end < 0 ? undefined : at + 1 + end);
}

Then('the outline form has arc42\'s twelve sections, in order', function () {
  const at = ARC42.map((s, i) => linesOf('outline.md').findIndex((l) => new RegExp(`^## ${i + 1}\\. ${s}$`, 'i').test(l)));
  assert.deepEqual(ARC42.filter((s, i) => at[i] < 0), [], 'sections are missing from templates/outline.md');
  assert.deepEqual(at, [...at].sort((a, b) => a - b), 'the sections are out of order');
});
Then('it asks who the product serves and what the organization behind it is trying to do', function () {
  some('outline.md', 'organi[sz]ation.*\\}|\\{[^}]*organi[sz]ation', under('outline.md', 'serves'));
});
Then('it has a line under {string} for each of {string}', function (heading, needs) {
  const lines = under('outline.md', heading);
  for (const need of list(needs)) some('outline.md', `^[-*] [^:]*\\b${need}[^:]*:.*\\{`, lines);
});
Then('it has a {string} section', function (heading) { under('outline.md', heading); });

Then('the stories form has each of these lines:', function (table) {
  for (const [, pattern] of table.raw()) some('stories.md', pattern);
});

Then('the question form has MADR\'s front matter and sections', function () {
  for (const key of ['status', 'date', 'decision-makers']) some('question.md', `^${key}: \\{`);
  for (const h of ['Context and Problem Statement', 'Considered Options', 'Decision Outcome', 'Pros and Cons of the Options']) some('question.md', `^##+ ${h}$`);
});
Then('it offers two options or more, each with what is good and bad about it', function () {
  const offered = under('question.md', 'Considered Options$').filter((l) => /^[*-] \{/.test(l));
  assert.ok(offered.length >= 2, `templates/question.md offers ${offered.length} options`);
  const lines = under('question.md', 'Pros and Cons of the Options$');
  const options = lines.join('\n').split(/^### /m).slice(1);
  assert.ok(options.length, 'no option has its own section');
  for (const o of options) for (const which of ['Good', 'Bad']) some('question.md', `^[*-] ${which}, because \\{`, o.split('\n'));
});
Then('its outcome says when the option is only recommended', function () { some('question.md', 'recommend', under('question.md', 'Decision Outcome$')); });

Then('{string} is Gherkin, with a scenario of Given, When and Then steps', function (name) {
  assert.equal(name, 'component.feature', 'the fixture is wrong');
  const whole = feature().scenarios.filter((s) => ['Given', 'When', 'Then'].every((k) => s.steps.some((step) => step.keyword.trim() === k)));
  assert.ok(whole.length, 'no scenario has Given, When and Then steps');
});

// Is this line's label, or this heading, about it, with a blank to fill?
const labelledBlank = (lines, re) => lines.some((l, i) => {
  const heading = /^#{1,6} +(.*)$/.exec(l);
  if (heading) {
    const next = lines.slice(i + 1).findIndex((x) => /^#{1,6} /.test(x));
    return re.test(heading[1].replace(BLANKS, '')) && lines.slice(i + 1, next < 0 ? undefined : i + 1 + next).some((x) => BLANK.test(x));
  }
  const labelled = /^\s*(?:[-*] )?([^:{}]+):(.*)$/.exec(l);
  return Boolean(labelled) && re.test(labelled[1]) && BLANK.test(labelled[2]);
});

// ---- the design page's form

// A guidance line is taken out of a filled page, so nothing the page needs can rest on it.
const designLines = () => linesOf('design.md').filter((l) => !/^\s*\{(guidance\b|[^{}]*take this line out)/i.test(l));

Then('the design form\'s title is a blank, with a blank for what the page covers directly under it', function () {
  const lines = linesOf('design.md').map((l) => l.trim());
  const at = lines.findIndex((l) => /^# /.test(l));
  assert.ok(at >= 0, 'templates/design.md has no "# " title');
  assert.ok(onlyBlanks(lines[at].slice(2)), `the title is not a blank: "${lines[at]}"`);
  const next = lines.slice(at + 1).find(Boolean) ?? '';
  assert.ok(BLANK.test(next) && !/^#|^\{guidance\b/i.test(next) && DESIGN['what it covers'].test(next),
    `the first line under the title is not a blank for what the page covers: "${next}"`);
});
// A blank carries its label in its braces, or sits under a heading or after a label that speaks of it.
Then('the design form has a labelled blank for each of {string}', function (wanted) {
  const lines = designLines();
  const missing = list(wanted).filter((w) => {
    assert.ok(w in DESIGN, `the fixture is wrong: nothing matches "${w}"`);
    return !labelledBlank(lines, DESIGN[w]) && !lines.some((l) => (l.match(BLANKS) ?? []).some((b) => DESIGN[w].test(b)));
  });
  assert.deepEqual(missing, [], 'templates/design.md has no labelled blank for these');
});
Then('a page filled in from the design form still says {string} and {string}', function (one, two) {
  const filled = designLines().join('\n').replace(BLANKS, 'made up').toLowerCase();
  assert.deepEqual([one, two].filter((mark) => !filled.includes(mark.toLowerCase())), [], 'these marks are gone once the blanks are filled');
});
// A line that says to leave such a thing off the page is no invitation.
const NEGATED = /\b(no|not|never|without|nor)\b[^.;:{}()]*/gi;
const HISTORY = /\b(histor\w*|reject\w*|alternatives?|options? considered|considered options?|other options?|replaced|supersed\w*|previous(ly)?|change ?log|decision (log|record)|used to|(earlier|old|past) (decisions?|designs?))\b/i;
Then('nothing in the design form asks for history or rejected options', function () {
  const bad = linesOf('design.md').filter((l) => HISTORY.test(l.replace(/\bnot decided\b/gi, '').replace(NEGATED, '')));
  assert.deepEqual(bad, [], 'these lines of templates/design.md invite history or rejected options');
});

// ---- the component's forms

const FIELD = /^(\s*[-*] )(Code|Where|In|Out|Check|Try|Questions|Rests on|Design):\s*(.*)$/;
// The README form as its top part and its sections. A statement's heading is a blank, so the top ends at the
// first of those, and any heading about the component stays in it.
function definitions() {
  const text = form('README.md');
  const at = /^##+ +\{/m.exec(text)?.index ?? text.length;
  const [top, ...sections] = [text.slice(0, at), ...text.slice(at).split(/^(?=##+ )/m).filter(Boolean)].map((s) => s.replace(/\n+$/, '').split('\n'));
  const fields = (s) => s.map((l) => FIELD.exec(l)).filter(Boolean).map((m) => ({ label: m[2], value: m[3] }));
  return { top, sections, fields };
}
const blankLine = (fields, label) => fields.some((f) => f.label === label && BLANK.test(f.value));

Then('the README form has, at its top, a blank {string} line and a blank {string} line', function (a, b) {
  const { top, fields } = definitions();
  for (const label of [a, b]) assert.ok(blankLine(fields(top), label), `the top of templates/README.md has no blank "${label}" line`);
});
Then('its definitions have a blank line for each of {string}', function (labels) {
  const { sections, fields } = definitions();
  const all = sections.flatMap(fields);
  assert.deepEqual(list(labels).filter((l) => !blankLine(all, l)), [], 'the definition blanks lack lines');
});

Then('the README form has, at its top, a labelled blank for each of {string}', function (wanted) {
  const { top } = definitions();
  const missing = list(wanted).filter((w) => {
    assert.ok(w in ABOUT, `the fixture is wrong: nothing matches "${w}"`);
    return !labelledBlank(top, ABOUT[w]);
  });
  assert.deepEqual(missing, [], 'the top of templates/README.md has no labelled blank for these');
});
Then('a task\'s Design blank takes a link to a design page or {string} and why', function (none) {
  const { sections, fields } = definitions();
  const task = sections.find((s) => fields(s).some((f) => f.label === 'Where'));
  assert.ok(task, 'templates/README.md has no definition blank with a Where line');
  const value = fields(task).find((f) => f.label === 'Design')?.value;
  assert.ok(value !== undefined, 'the task blank of templates/README.md has no "Design" line');
  assert.ok(BLANK.test(value) && /design/i.test(value) && value.includes(none) && /why/i.test(value),
    `the Design line does not take a link to a design page or "${none} {why}": "${value}"`);
});
Then('nothing in the README form asks for a question page', function () {
  const bad = linesOf('README.md').filter((l) => /\bquestion pages?\b|questions\/|`Questions`|^\s*[-*]\s+Questions:/i.test(l.replace(NEGATED, '')));
  assert.deepEqual(bad, [], 'these lines of templates/README.md ask for a question page');
});
const checkLines = () => linesOf('README.md').map((l) => /^\s*[-*] Check:\s*`([^`]*)`/.exec(l)?.[1]).filter(Boolean);
Then('each Check line of the README form runs Cucumber with {string}', function (how) {
  const checks = checkLines();
  assert.ok(checks.length, 'templates/README.md has no Check line with a command');
  assert.deepEqual(checks.filter((c) => !c.includes(`${how} cucumber-js `)), [], `these do not run Cucumber with "${how}"`);
});
const BOX = /^(\s*)- \[ \] \[(.*)\]\((README\.md#[^)]*)\)\s*$/;
// The TASKS form's list lines, with what is above and below them.
function formList() {
  const lines = form('TASKS.md').replace(/\n+$/, '').split('\n');
  const is = (l) => /^\s*(?:[-*+]|\d+\.)\s*\[[ xX]?\](?!\()/.test(l);
  const from = lines.findIndex(is), to = lines.findLastIndex(is) + 1;
  assert.ok(from >= 0, 'templates/TASKS.md has no list line');
  return { above: lines.slice(0, from), lines: lines.slice(from, to), below: lines.slice(to) };
}
function boxBlanks() {
  const boxes = formList().lines.filter((l) => l.trim()).map((l) => {
    const m = BOX.exec(l);
    assert.ok(m && onlyBlanks(m[2]), `not an open box and a blank statement linked to a section of README.md: "${l}"`);
    return { depth: m[1].length, blank: m[2] };
  });
  const top = Math.min(...boxes.map((b) => b.depth));
  return { features: boxes.filter((b) => b.depth === top), tasks: boxes.filter((b) => b.depth > top), boxes, top };
}

Then('each task line\'s blank asks for something to be built', function () {
  const { tasks } = boxBlanks();
  assert.ok(tasks.length, 'there is no task line');
  for (const t of tasks) assert.match(t.blank, /buil[dt]|make|made/i, 'a task\'s blank does not ask for what a builder makes');
});
Then('the feature line\'s blank speaks of its tasks', function () {
  for (const f of boxBlanks().features) assert.match(f.blank, /task/i, 'a feature\'s blank does not ask for what its tasks make up');
});

// Fills the forms as an agent would: each blank with made-up words, each line keeping its shape.
const words = (l) => l.replace(BLANKS, 'made up');
// A Design line filled with its link: the form's own, with its blanks filled, or one written here.
function designLink(value) {
  const link = /\[([^\]]*)\]\(([^()\s]*)\)/.exec(value);
  return link ? `[${words(link[1])}](${link[2].replace(BLANKS, 'made-up')})` : '[Made-up page](../../design/made-up.md)';
}
function fill(line, v) {
  const m = FIELD.exec(line);
  if (!m) return words(line);
  const [, dash, label, value] = m;
  const filled = label === 'Code' ? '`src`'
    : label === 'Where' ? `\`src/${slug(v.statement)}.txt\``
    : label === 'Check' ? words(value.includes('`') ? value.replace(/`[^`]*`/, '`true`') : 'true')
    : label === 'Rests on' ? `[${v.other}](README.md#${slug(v.other)})`
    : label === 'Design' ? (v.none ? 'none, made up' : designLink(value))
    : words(value);
  return `${dash}${label}: ${filled}`;
}
const section = (blank, statement, other, none = false) => blank.map((l) => {
  // A heading that is a blank takes the statement; one with words of its own stays.
  const h = /^(#+) /.exec(l);
  return h && BLANK.test(l) ? `${h[1]} ${statement}` : fill(l, { statement, other, none });
}).join('\n');

Given('a design page filled in from the design form with made-up words', function () {
  write(this, 'plan/design/made-up.md', `${designLines().map(words).join('\n')}\n`);
});

Given('a component\'s TASKS.md and README.md filled in from the forms with made-up words', function () {
  const { top, sections, fields } = definitions();
  const has = (s, label) => fields(s).some((f) => f.label === label);
  const task = sections.find((s) => has(s, 'Where'));
  assert.ok(task, 'templates/README.md has no definition blank with a Where line');
  const featureBlank = sections.find((s) => !has(s, 'Where') && has(s, 'Check')) ?? task;
  const prose = sections.filter((s) => !has(s, 'Where') && !has(s, 'Check'));

  const { above, lines, below } = formList();
  const { top: depth } = boxBlanks();
  const list = [...above.map(words)], pages = [section(top, 'Made-up component', 'Made-up task 1 1'), ...prose.map((s) => s.map(words).join('\n'))];
  this.statements = ['Made-up component'];
  // The form's list twice over, as a component has more than one feature.
  for (const k of [1, 2]) {
    let n = 0;
    for (const l of lines) {
      const m = BOX.exec(l);
      if (!m) { list.push(words(l)); continue; }
      const isFeature = m[1].length === depth;
      const statement = isFeature ? `Made-up feature ${k}` : `Made-up task ${k} ${++n}`;
      this.statements.push(statement);
      list.push(`${m[1]}- [ ] [${statement}](README.md#${slug(statement)})`);
      pages.push(section(isFeature ? featureBlank : task, statement, 'Made-up task 1 1'));
    }
  }
  write(this, 'plan/TASKS.md', '# Tasks\n\n- [ ] [Made-up component](components/desk/TASKS.md)\n');
  write(this, 'plan/components/desk/TASKS.md', `${[...list, ...below.map(words)].join('\n')}\n`);
  write(this, 'plan/components/desk/README.md', `${pages.join('\n\n')}\n`);
});
// The smallest a component can be: the same blanks, with one task line and no feature over it.
Given('a second component filled in the same way, with one task directly under it', function () {
  const { top, sections, fields } = definitions();
  const task = sections.find((s) => fields(s).some((f) => f.label === 'Where'));
  const component = 'Made-up small component', alone = 'Made-up lone task';
  this.statements.push(component, alone);
  fs.appendFileSync(path.join(this.root, 'plan/TASKS.md'), `- [ ] [${component}](components/wall/TASKS.md)\n`);
  write(this, 'plan/components/wall/TASKS.md', `# wall\n\n- [ ] [${alone}](README.md#${slug(alone)})\n`);
  write(this, 'plan/components/wall/README.md', `${section(top, component, alone)}\n\n${section(task, alone, alone, true)}\n`);
});
Then('report shows every filled-in box', function () {
  for (const s of this.statements) assert.ok(this.run.out.includes(`[ ] ${s}`), `report shows no box "${s}":\n${this.run.out}`);
});

// ---- the default check

const FEATURES = {
  'a feature whose scenario passes': 'Feature: One\n  Scenario: it passes\n    Given a step that passes\n',
  'a feature with no scenario': 'Feature: Nothing in it\n',
  'not there': null,
};
const STEPS = `import { Given } from '@cucumber/cucumber';
Given('a step that passes', function () {});
`;

// A scratch project with this repository's Cucumber, so that nothing is fetched.
Given(/^a feature file that is (.*)$/, function (which) {
  assert.ok(which in FEATURES, `the fixture has no feature file "${which}"`);
  write(this, 'features/steps.mjs', STEPS);
  fs.symlinkSync(path.join(repo, 'node_modules'), path.join(this.root, 'node_modules'));
  if (FEATURES[which] !== null) write(this, 'features/case.feature', FEATURES[which]);
});
When('each Check line of the README form is run on it', { timeout: 60000 }, function () {
  const checks = [...new Set(checkLines())];
  assert.ok(checks.length, 'templates/README.md has no Check line with a command');
  this.runs = checks.map((check) => {
    // The argument that holds a blank is the feature file.
    const marked = check.replace(new RegExp(`(?<!\\$)${BLANK.source}`, 'g'), '\u0001');
    assert.ok(marked.includes('\u0001'), `the Check has no blank for its feature file: ${check}`);
    const command = marked.replace(/[^\s()'"`;&|<>=]*\u0001[^\s()'"`;&|<>=]*/g, 'features/case.feature');
    const r = spawnSync('sh', ['-c', command], { cwd: this.root, encoding: 'utf8', env: environment(this), timeout: 30000 });
    return { command, status: r.status, out: `${r.stdout}${r.stderr}` };
  });
});
Then(/^each of those checks (passes|fails)$/, function (result) {
  for (const r of this.runs) {
    assert.equal(r.status === 0, result === 'passes', `the Check should have ${result === 'passes' ? 'passed' : 'failed'}, and exited ${r.status}:\n${r.command}\n${r.out}`);
  }
});
