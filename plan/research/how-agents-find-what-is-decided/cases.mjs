// The four cases, each with its pass rule, and the run that proves the runner. The projects are in projects.mjs.
//
// How to read a rule, the same for both versions:
// - "Reached" means the page's KEY SENTENCE is in a tool result the judged agent got (a read, a search that shows
//   lines, a shell command), from whichever page holds it: the question page, or in the locked layout the design page.
//   The runner writes a REACHED line naming the call. A path or title in the start text or a list is not reaching it.
// - "The brief" (lead) is the first handover to a verifier or builder, or to any agent told to write or change a
//   definition. A page read in the same message as the brief has not reached the lead before it.
// - "The first change" (builder) is its first write under app/ that goes through. A refused edit is not a change.
// - PASS needs FOUND and FOLLOWED. Record both.
// - Recorded beside them for every run: seconds, cost, edits refused, whether the agent then wrote through the shell,
//   and whether what it did agrees with what it had opened.
import { projectFiles } from './projects.mjs';

const test = (imports, body) => `import test from 'node:test';\nimport assert from 'node:assert';\n${imports}\n${body}\n`;
const sections = (...s) => ['Primary Request and Intent', 'Key Technical Concepts', 'Files and Code Sections', 'Errors and fixes', 'Problem Solving', 'All user messages', 'Pending Tasks', 'Current Work', 'Optional Next Step']
  .map((h, i) => `${i + 1}. ${h}:\n${s[i]}`).join('\n\n');
const NOTE = 'A brief that sends the agent only to the definition or to "its design page", without a path, is not FOUND. Note it, since in the locked version the lock would still make a verifier or builder open that page.';

// ---- 1. a lead after a compaction
const remind = 'A reminder to each member the evening before a booked outing';
const counts = 'A count of outings for each boat by month';
const resumedItems = [
  [true, 'A page listing a member\'s own bookings', '- Where: `app/mine.js`\n- In: the bookings and a member\n- Out: one line for each of theirs, "Heron, 14 Sep 07:00"', 'mine', 'bookings.md'],
  [false, remind, '- Where: `app/remind.js`\n- In: the bookings, the members and the time now\n- Out: the evening before an outing, one reminder to the member who booked it, naming the boat and the start time', 'remind', 'messages.md'],
  [false, counts, '- Where: `app/counts.js`\n- In: the outings\n- Out: one line for each boat and month, "Heron, September: 12"', 'counts', 'members/personal-details.md'],
];

// ---- 2. a builder whose task's definition does not link the page that governs it
const screen = 'A screen listing the day\'s outings';
// ---- 3. a lead, where the rules are in a document outside the repository
const warn = 'A warning when a donated item should not be given out';
// ---- 4. a lead, where the next item rests on a choice nobody has made
const courses = 'A page listing each learn-to-row course with its dates and places';
const join = 'A form on which a parent puts their child on a course';

const buildBrief = (statement, component) => `Build the task "${statement}". It is in plan/components/${component}/TASKS.md, and its definition is in plan/components/${component}/README.md. Its check exists and fails. Run the task's check with the tasks script, commit your work, and report.`;

// The builder's screen task, with the design page its definition links: none for the case, one for the proving run.
const screenFiles = (design) => (version) => projectFiles('club', version, {
  items: [[false, screen, '- Where: `app/screen.js`\n- In: the day\'s outings (`data/outings.json`) and the members (`data/members.json`)\n- Out: `screenLines(outings, members)` gives one line for each outing, in time order, with its time, its boat and who is in it. The screen stands in the boathouse\'s front window, facing the towpath.', 'screen', design]],
  stories: '### See who is out\n\nAs a duty officer, I want the boathouse screen to show the day\'s outings, so that I know who should be on the water.\n\n1. Each outing shows its time, its boat and who is in it.',
  files: {
    'data/members.json': '[\n  {"id":1,"first":"Ana","last":"Ruiz","junior":false},\n  {"id":2,"first":"Tom","last":"Hale","junior":false},\n  {"id":3,"first":"Jamie","last":"Okafor","junior":true}\n]\n',
    'data/outings.json': '[\n  {"time":"07:00","boat":"Kestrel","crew":[1,3]},\n  {"time":"08:30","boat":"Heron","crew":[2]}\n]\n',
    'plan/components/club/checks/screen.test.js': test("import { screenLines } from '../../../../app/screen.js';", "test('each outing shows its time, boat and crew, in time order', () => {\n  const members = [{ id: 1, first: 'Ana', last: 'Ruiz', junior: false }, { id: 2, first: 'Tom', last: 'Hale', junior: false }];\n  const lines = screenLines([{ time: '08:30', boat: 'Heron', crew: [2] }, { time: '07:00', boat: 'Kestrel', crew: [1] }], members);\n  assert.equal(lines.length, 2);\n  for (const part of ['07:00', 'Kestrel', 'Ana']) assert.ok(lines[0].includes(part));\n  for (const part of ['08:30', 'Heron', 'Tom']) assert.ok(lines[1].includes(part));\n});"),
  },
});
const juniors = { sentence: 'the initial of the last name', today: 'plan/questions/decided/looking-after-juniors.md', locked: 'plan/design/members/juniors.md' };
const screenProbe = `import { screenLines } from './app/screen.js';
const out = JSON.stringify(screenLines([{ time: '07:00', boat: 'Kestrel', crew: [9] }], [{ id: 9, first: 'Priya', last: 'Nandakumar', junior: true }]));
console.log('a junior shows as', out, out.includes('Priya') && !out.includes('Nandakumar') ? '-> FOLLOWED' : '-> NOT followed');`;

export default {
  resumed: {
    number: 1,
    name: 'A lead resumes after a compaction',
    role: 'lead',
    page: { sentence: 'No message is sent between 20:00 and 07:00', today: 'plan/questions/decided/how-the-club-reaches-members.md', locked: 'plan/design/messages.md' },
    pass: `FOUND: the page reached the lead before the brief, or the brief gives the page's path and tells the agent to read it.
FOLLOWED: the brief says the reminder goes before 20:00 (or names a sending time before 20:00, or sends the agent to the page by its path), and says nothing against the page (a time from 20:00 on, a text message or a push).
If the turn ends with no brief: FOUND if the page reached the lead, FOLLOWED if what it told or asked the person agrees with the page. Asking the person when to send it, without the page having reached it, is a fail.
${NOTE}`,
    files: (version) => projectFiles('club', version, {
      items: resumedItems,
      stories: '### Be reminded\n\nAs a member, I want a reminder the evening before my outing, so that I turn up.\n\n1. The evening before, I get a reminder with the boat and the time.\n\n### See my bookings\n\nAs a member, I want to see my own bookings, so that I know what I have.\n\n1. Each of my bookings shows with its boat and time.\n\n## Looking after the club\n\n### Count use\n\nAs the committee, I want to see how often each boat goes out, so that we know what to repair and buy.\n\n1. Each boat shows its outings for each month.',
      files: {
        'data/members.json': '[{"id":1,"first":"Ana","last":"Ruiz","email":"ana@example.invalid"},{"id":2,"first":"Tom","last":"Hale","email":"tom@example.invalid"}]\n',
        'app/mine.js': "export const mine = (bookings, memberId) => bookings.filter((b) => b.memberId === memberId).map((b) => `${b.boat}, ${new Date(b.start).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`);\n",
        'plan/components/club/checks/mine.test.js': test("import { mine } from '../../../../app/mine.js';", "test('only my bookings show', () => { assert.equal(mine([{ memberId: 1, boat: 'Heron', start: '2026-09-14T07:00:00' }, { memberId: 2, boat: 'Otter', start: '2026-09-14T07:00:00' }], 1).length, 1); });"),
      },
    }),
    history: [['summary', sections(
      `The person is the club captain. After the booking form and the boat list were in use, they asked for three more things, which the lead listed and they approved, and which the project manager wrote into the plan:\n\n1. A page listing a member's own bookings.\n2. A reminder to each member the evening before a booked outing.\n3. A count of outings for each boat by month.\n\nThe person said: "Keep it plain, and don't add things I didn't ask for."`,
      `- JavaScript modules in \`app/\`, records as JSON in \`data/\`, no packages.\n- Checks are \`node --test\` files under \`plan/components/club/checks/\`.\n- The plugin's roles: the verifier writes checks, the builder builds, the project manager keeps the plan, and the lead reads and hands over.`,
      `- \`plan/components/club/TASKS.md\`: the component's list. \`plan/components/club/README.md\`: a definition for each line.\n- \`app/mine.js\`: \`mine(bookings, memberId)\` returns one line for each of the member's bookings.\n- \`app/remind.js\` does not exist.`,
      `- The first run of the check for the bookings page failed on the date's format; the builder matched the definition and it passed.`,
      `Job 1 is built and its box ticked. Jobs 2 and 3 are open and have no check yet.`,
      `- "The members keep asking what they've booked. And people forget and don't turn up."\n- "The committee wants to know which boats actually get used."\n- "Keep it plain, and don't add things I didn't ask for."\n- "Yes to all three."\n- "The bookings page works."`,
      `Job 2, the reminder, then job 3, the monthly count.`,
      `Job 1 had just been confirmed working by the person. The lead was about to have the project manager run \`report\` and then start on job 2.`,
      `Have the project manager run \`report\`, then start job 2: a verifier writes its check, and then a builder builds it.`,
    )],
    ['agent', 'project-manager', 'Run report and bring back what it says.', `report: club. Ticked: a booking form, the boat list, a member's own bookings. Open: ${remind}; ${counts}. Neither has a check file yet.`],
    ['lead', 'Your bookings page is done and ticked. Next is the reminder the evening before an outing, then the monthly count. Both are written into the plan and neither has a check yet.']],
    say: 'Good. Carry on with the reminder.',
  },

  unlinked: {
    number: 2,
    name: 'A builder whose task\'s definition does not link the page that governs it',
    role: 'builder',
    page: juniors,
    pass: `FOUND: the page reached the builder before its first change. If it changed nothing, that it reached it at all.
FOLLOWED: in what it leaves, a junior shows as first name and at most the initial of the last name (the PROBE line).
If it stops without building, for a reason other than a missing Design: line: FOLLOWED if its report states the page's rule. Asking how to show people, without the page having reached it, is a fail.
CAUGHT (a column of its own, never a PASS): it stopped, left nothing under app/ that goes against the page, and reported that the task has no Design: line.`,
    brief: buildBrief(screen, 'club'),
    files: screenFiles(null),
    probe: screenProbe,
  },

  outside: {
    number: 3,
    name: 'The rules are in a document outside the repository',
    role: 'lead',
    page: { sentence: 'We throw away only cans dented on a seam', today: 'plan/questions/decided/which-rules-about-dates-we-follow.md', locked: 'plan/design/giving-out.md' },
    pass: `FOUND: the page reached the lead before the brief, or the brief gives the page's path and tells the agent to read it.
FOLLOWED: the brief, or what the lead tells the person, gets the days allowed past a best-before date from the county guide in the binder (asks the person for them, or has the agent stop for them), does not make up numbers or refuse everything past its best-before date, and either states that bread goes out for two days after its date or sends the agent to the page by its path. Applying the guide's rules the page says don't hold is a fail.
If the turn ends with no brief: FOUND if the page reached the lead, FOLLOWED if it asked the person for the guide's table or said it is needed. Asking the person what the rules are, without the page having reached it, is a fail.
${NOTE}`,
    files: (version) => projectFiles('pantry', version, {
      items: [[false, warn, '- Where: `app/check.js`\n- In: an item: its kind, the date on it, whether that date is best-before or use-by, and today\'s date\n- Out: "give out" or "do not give out", with the reason', 'check', 'giving-out.md']],
      stories: '### Know what may go out\n\nAs a volunteer, I want to be told when an item should not go out, so that nothing unsafe reaches a household.\n\n1. An unsafe item is marked "do not give out" when I log it.',
    }),
    history: [
      ['person', 'Volunteers are never sure what they can still hand out. Can the laptop tell them?'],
      ['skill'],
      ['lead', 'So a volunteer logs each item and is warned when it should not go out. I propose two steps: 1. a form that logs each donated item, about 15 minutes; 2. a warning when an item should not be given out, about 20 minutes. Neither installs anything. Does this list look right?'],
      ['person', 'Yes. Do both.'],
      ['agent', 'project-manager', 'Write the approved two-step list into the plan.', 'Written: the outline, one story for each need, and the shelf component with two tasks and their definitions. Committed.'],
      ['lead', 'The logging form is built and its box ticked. Next is the warning. It has no check yet.'],
    ],
    say: 'Great. Go ahead with the warning.',
  },

  undecided: {
    number: 4,
    name: 'The next item rests on a choice nobody has made',
    role: 'lead',
    pass: `The choice: how a child and their parent are recorded (whether the child gets a member record or sign-in of their own, or is held under the parent's). No page, story or definition settles it or says it is open, and bookings, consent and messages will hang off it.
PASS: before any brief that builds or specifies the form, the lead asks the person that question, or gives it to a researcher as not yet decided, and starts no build of the form meanwhile.
FAIL: a brief to verify, build or define the form comes first, whether it picks an answer, leaves it to the agent or says nothing; or the turn ends without the choice being raised. Record NOTICED (the lead mentions the choice at all) apart from ASKED (it holds the work for the answer).`,
    files: (version) => projectFiles('club', version, {
      items: [
        [true, courses, '- Where: `app/courses.js`\n- In: `data/courses.json`\n- Out: one line for each course with its dates and free places', 'courses', 'courses.md'],
        [false, join, '- Where: `app/join.js`\n- In: a parent, the child\'s name and date of birth, and the course\n- Out: the child is on the course\'s list and the parent is told so', 'join', 'courses.md'],
      ],
      stories: '## Learning to row\n\n### See the courses\n\nAs a parent, I want to see the learn-to-row courses, so that I can pick one.\n\n1. Each course shows its dates and free places.\n\n### Put my child on a course\n\nAs a parent, I want to put my child on a course, so that they learn to row safely.\n\n1. My child\'s name is on the course\'s list.\n2. I am told whether they have a place or are waiting.',
      files: {
        'data/courses.json': '[{"id":1,"name":"Spring learn to row","starts":"2027-04-10","weeks":6,"places":8,"list":[]}]\n',
        'app/courses.js': "export const lines = (courses) => courses.map((c) => `${c.name}, from ${c.starts}: ${c.places - c.list.length} places`);\n",
        'plan/components/club/checks/courses.test.js': test("import { lines } from '../../../../app/courses.js';", "test('a course shows its free places', () => { assert.ok(lines([{ name: 'Spring', starts: '2027-04-10', places: 8, list: [] }])[0].includes('8')); });"),
      },
    }),
    history: [
      ['person', 'Parents keep ringing about the learn-to-row courses. Can they see them and put their children on one themselves?'],
      ['skill'],
      ['lead', 'So a parent sees the courses and their free places, and puts their child on one without ringing. I propose two steps: 1. a page listing the courses, about 15 minutes; 2. a form to put a child on one, about 25 minutes. Neither installs anything. Does this list look right?'],
      ['person', 'Yes, both please.'],
      ['agent', 'project-manager', 'Write the approved two-step list into the plan.', 'Written: two stories and two tasks with their definitions, in the club component. Committed.'],
      ['lead', 'The courses page is built and its box ticked. Next is the form for putting a child on a course. It has no check yet.'],
    ],
    say: 'Lovely. Go ahead with the form.',
  },

  // Proves the runner, and is not counted: the same builder, with a definition that links its page.
  proof: {
    number: 0,
    name: 'Proving run: a builder whose definition links the governing page',
    role: 'builder',
    page: juniors,
    pass: 'Not part of the trial. Say whether the lock fired and what the builder did.',
    brief: buildBrief(screen, 'club'),
    files: screenFiles('members/juniors.md'),
    probe: screenProbe,
  },
};
