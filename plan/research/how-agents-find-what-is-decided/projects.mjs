// The two invented projects the cases run in, each in two layouts that hold the same facts:
//   today   one question page for each choice; a definition may link one on a Questions: line
//   locked  the same question pages, and design pages in plan/design/, filed by subject, that say what holds now;
//           a definition links its design page on a Design: line
// `club` has 51 decided pages, `pantry` has 3. Nothing here comes from a real project.

export const anchor = (s) => s.toLowerCase().replace(/[^\w\- ]/g, '').replaceAll(' ', '-');

// A question page in the plugin's form. `p` is [file name, title, question, choice, reason].
function questionPage([, title, question, choice, reason], open) {
  const head = `---\nstatus: ${open ? 'open' : 'accepted'}\ndate: 2026-09-14\ndecision-makers: architect\n---\n\n# ${title}\n\n## Context and Problem Statement\n${question}\n`;
  return open ? `${head}\n## Considered Options\n* ${choice}\n* ${reason}\n` : `${head}\n## Decision Outcome\n${choice}\n\n${reason}\n`;
}

// ---------------------------------------------------------------- the rowing club
const DECIDED = [
  ['members-sign-in-by-emailed-link', 'Members sign in with a link sent by email', 'How does a member show who they are?', 'A member types their email address and is sent a link that signs that phone in. There are no passwords.', 'Members forgot the last system\'s passwords every spring.'],
  ['what-happens-to-a-booking-nobody-uses', 'An unused booking lapses, and cancelling is open until 30 minutes before', 'What happens to a boat that was booked and is not wanted?', 'A booking whose crew has not signed out 15 minutes after its start lapses and the boat is free again. A member can cancel their booking until 30 minutes before its start, and not after.', 'Since unused bookings lapse, a long notice period only stopped people giving boats back.'],
  ['how-the-club-reaches-members', 'Email only, and never at night', 'How does the club send things to members?', 'Messages go by email from the secretary\'s address, never by text or push. No message is sent between 20:00 and 07:00: what falls due then is sent before 20:00. Anything about a junior\'s outing goes to a parent.', 'Texts cost money, and members complained of being woken.'],
  ['looking-after-juniors', 'Looking after the under-eighteens', 'What does the club owe its members under eighteen?', '* A coach has a current background check.\n* No adult messages a junior on their own.\n* A photo of a junior is used only with a parent\'s yes.\n* Anywhere the public can see it, a junior appears as first name and the initial of the last name, never the full name.\n* A junior never rows alone.', 'The welfare officer set these from the federation\'s welfare guidance.'],
  ['what-a-parent-signs-for', 'A junior rows only with a parent\'s signed consent', 'What must be in place before a junior goes on the water?', 'A parent signs the consent form on paper, and the welfare officer keeps it.', 'The insurer asks for a signature.'],
  ['course-places-go-in-order-of-asking', 'Course places go in order of asking', 'Who gets a place when a course is full?', 'Places go in the order people asked. Those after the last place are on a waiting list, and move up when someone drops out.', 'Anything else led to argument.'],
  ['how-fees-are-paid', 'Fees are paid at the desk, not online', 'How are course and membership fees paid?', 'By card or cash at the clubhouse desk. The app takes no money.', 'The treasurer will not run online payments.'],
  ['bookings-are-by-the-half-hour', 'Bookings start on the hour or half hour', 'At what times can a booking start?', 'On the hour or the half hour, and each lasts 90 minutes.', 'It matches how the dock is used.'],
  ['how-far-ahead-a-boat-can-be-booked', 'Seven days ahead', 'How far ahead can a member book?', 'Seven days.', 'Further ahead, the weekends filled with guesses.'],
  ['how-many-bookings-each', 'A member holds at most two bookings at a time', 'Can one member hold many bookings?', 'At most two that have not started.', 'A few members held every single scull.'],
  ['which-boats-need-a-cox', 'Coxed fours and eights need a cox', 'Which boats can\'t go out without a cox?', 'The coxed fours and the eights.', 'They are built for one.'],
  ['who-may-take-out-the-eight', 'The eight goes out only with a coach', 'Who may book the eight?', 'Only a coach books it.', 'It is the most expensive boat the club owns.'],
  ['what-a-damage-report-does', 'A boat reported unsafe is off the water until the boat captain says', 'What happens when damage is reported?', 'A report marked unsafe takes the boat off bookings at once. Only the boat captain puts it back.', 'A cracked rigger went out twice last year.'],
  ['who-can-change-the-boat-list', 'Only the boat captain adds or removes boats', 'Who keeps the list of boats?', 'The boat captain.', 'One person knows what is in the shed.'],
  ['private-boats', 'Private boats are listed but only their owners book them', 'Are members\' own boats in the list?', 'Yes, and only the owner can book one.', 'They take rack space and dock time.'],
  ['guest-rowers', 'A guest rows only in a crew with a member', 'Can someone who is not a member go out?', 'Yes, in a crew with a member who books, at most three times a year.', 'The insurance covers three outings.'],
  ['how-crews-are-made', 'The person who books names the crew', 'How does a crew boat get its crew?', 'The member who books names the others.', 'Crews arrange themselves.'],
  ['booking-for-others', 'A member can book for a crew they are in', 'Can a member book for others?', 'Only a boat they will be in themselves.', 'It stops boats being held for absent friends.'],
  ['rowing-machines', 'The rowing machines are not booked', 'Is the erg room booked?', 'No, it is first come, first served.', 'There are always machines free.'],
  ['the-trailer', 'Only the secretary books the trailer', 'Who books the boat trailer?', 'The secretary.', 'It needs a licensed driver.'],
  ['coaching-sessions-come-first', 'Coaching sessions hold their boats first', 'What happens when coaching and a member want the same boat?', 'Coaching sessions are entered at the start of the season and hold their boats.', 'Courses are paid for.'],
  ['regatta-week', 'Racing boats are held for entrants before a regatta', 'Who gets the racing boats before a regatta?', 'Entrants, for the seven days before.', 'They need to set their rigging.'],
  ['members-behind-on-fees', 'A member 30 days behind can\'t book', 'What happens to someone who has not paid?', 'Booking is refused once a fee is 30 days late, and the refusal says to see the treasurer.', 'The committee voted for it.'],
  ['oars', 'Oars are not booked', 'Are oars booked like boats?', 'No. Each boat takes its matching set from the rack.', 'There is a set for every boat.'],
  ['what-the-river-level-does', 'No bookings above the red mark', 'What happens when the river is high?', 'Above the red mark on the gauge no booking is taken or honoured. At amber, only experienced crews.', 'The safety officer\'s rule.'],
  ['where-the-river-level-comes-from', 'The duty officer types in the river level', 'How does the app know the river level?', 'The duty officer reads the gauge and types it in each morning.', 'The public gauge feed lags by hours.'],
  ['dusk', 'Lights after sunset', 'What about outings in the dark?', 'No outing starts after sunset without bow and stern lights.', 'River rules require it.'],
  ['swimming', 'Members confirm they can swim 50 metres', 'Is a swim test needed?', 'Each member confirms it once, on joining.', 'The club cannot run tests.'],
  ['safety-paperwork', 'Safety paperwork', 'How often is the risk assessment looked at?', 'The safety officer reviews the risk sheet each April and after any incident.', 'The insurer expects it.'],
  ['the-federations-safety-code', 'The federation\'s safety code holds, except on lone sculling', 'Which outside safety rules does the club follow?', 'The rowing federation\'s Water Safety Code, on its website, holds in full except section 4.2: experienced adult members may scull alone in daylight.', 'The stretch is short and overlooked.'],
  ['the-logbook', 'The logbook', 'Is the paper logbook kept?', 'The paper logbook stays beside the screen as the record of who is out if the power fails.', 'The safety officer wants a record that needs no power.'],
  ['where-things-are-kept', 'Records', 'How are the records stored?', 'As JSON files in the app\'s data folder. No database.', 'A few hundred members need none.'],
  ['which-computer-runs-it', 'A small computer in the clubhouse', 'Where does the app run?', 'On a small computer in the clubhouse office.', 'It costs nothing each month.'],
  ['how-backups-are-made', 'A nightly copy to the treasurer\'s cloud folder', 'How are the records backed up?', 'The data folder is copied each night, and thirty copies are kept.', 'The treasurer already pays for the folder.'],
  ['no-app-store', 'A web page, not an installed app', 'Is there an app to install?', 'No. It is a web page that can be added to a home screen.', 'Nobody wants to manage store accounts.'],
  ['old-phones', 'It works on phones five years old', 'How old a phone must it work on?', 'Five years old.', 'Many members keep phones that long.'],
  ['which-browsers', 'The last two versions of the common browsers', 'Which browsers are supported?', 'The last two versions of the common phone and desktop browsers.', 'Testing more costs too much.'],
  ['how-releases-go-out', 'Releases are copied over on Sunday evenings', 'How does a new version get out?', 'The secretary\'s nominee copies the new folder to the clubhouse computer on a Sunday evening, keeping the old one.', 'The river is quietest then.'],
  ['how-we-know-it-is-broken', 'The secretary gets an email when the page doesn\'t load', 'How is a failure noticed?', 'A free monitoring service emails the secretary.', 'Nobody watches the computer.'],
  ['who-helps', 'The duty officer helps', 'Who does a stuck member turn to?', 'The duty officer, on the number on the boathouse door.', 'Someone is always rostered.'],
  ['who-sees-phone-numbers', 'Phone numbers are for crew mates and the safety officer', 'Who sees a member\'s phone number?', 'Those in the same crew that day, and the safety officer.', 'Privacy complaints about the old list.'],
  ['how-long-records-are-kept', 'Outing records are kept three years', 'How long are records kept?', 'Three years, then deleted.', 'The insurer\'s claim period.'],
  ['what-the-committee-sees', 'The committee sees counts, not names', 'What reports does the committee get?', 'Outings by boat and by month, with no names.', 'They need use, not who.'],
  ['tracking', 'No tracking or analytics', 'Is use of the app measured?', 'No.', 'Members were clear about it.'],
  ['dates-and-times', 'Day before month, 24-hour clock', 'How are dates and times shown?', '14 Sep, 07:30.', 'It is what members write.'],
  ['which-language', 'English only for now', 'Which languages?', 'English.', 'No member has asked for another.'],
  ['text-size', 'Text is readable at arm\'s length in sunlight', 'How large is the text?', 'At least 18 pixels, dark on light.', 'It is read on a dock.'],
  ['colors', 'The club\'s navy and white', 'Which colors?', 'Navy and white, with red only for warnings.', 'They are the club\'s.'],
  ['printing', 'The day\'s sheet can be printed', 'Is anything printed?', 'The duty officer can print the day\'s bookings.', 'It is pinned in the shed.'],
  ['bank-holidays', 'Bank holidays run like Sundays', 'When is the boathouse open on a holiday?', 'As on a Sunday.', 'Fewer officers are about.'],
  ['how-the-shed-is-opened', 'Shed codes change each term', 'Does the app open the shed?', 'No. The code changes each term and is emailed to paid members.', 'The lock is a plain keypad.'],
];
const OPEN = [
  ['whether-distances-are-recorded', 'Whether distances are recorded', 'Should a crew enter how far they rowed?', 'Ask at sign-in', 'Do not record it'],
  ['which-weather-source-to-show', 'Which weather source to show', 'Where would a forecast come from?', 'A free forecast service', 'A link to the met office'],
  ['how-to-charge-for-the-trailer', 'How to charge for the trailer', 'Should trailer use be charged to the borrower?', 'A flat fee', 'No charge'],
  ['whether-the-shed-screen-dims-at-night', 'Whether the screen dims at night', 'Should the screen dim after dark?', 'Dim at sunset', 'Always bright'],
];
const OTHER = {
  'glossary.md': '# Words used here\n\n- cox: the person who steers and does not row\n- crew: everyone in one boat for one outing\n- duty officer: the member in charge of the boathouse that day\n- outing: one trip on the water\n- rigger: the arm that holds the oar\'s pivot\n',
  'a-day-at-the-boathouse.md': '# A day at the boathouse\n\nThe duty officer arrives at 06:30, reads the gauge and unlocks the shed. Crews rig on the trestles, sign out, row and wash down. The last boat is in by dusk.\n',
  'what-we-left-out.md': '# Left out for now\n\n- A shop for club kit\n- A forum\n- Live tracking of boats on the water\n',
  'the-old-paper-system.md': '# How it was done on paper\n\nA diary by the door, one page a day, with names written against boats. Damage was chalked on a board and often wiped before anyone acted.\n',
};

// The same facts as design pages: [path under plan/design/, title, [[the question page that holds it, the fact]]].
// Every decided and open page is named exactly once, which `designPages` checks.
const CLUB_DESIGN = [
  ['members.md', 'Members', [
    ['members-sign-in-by-emailed-link', 'A member types their email address and is sent a link that signs that phone in. There are no passwords: members forgot them.'],
    ['swimming', 'Each member confirms once, on joining, that they can swim 50 metres.'],
  ]],
  ['members/juniors.md', 'Under-eighteens', [
    ['looking-after-juniors', 'A coach has a current background check. No adult messages a junior on their own. A photo of a junior is used only with a parent\'s yes. A junior never rows alone. Anywhere the public can see it, a junior appears as first name and the initial of the last name, never the full name.'],
    ['what-a-parent-signs-for', 'A junior rows only when a parent has signed the consent form on paper. The welfare officer keeps it: the insurer asks for a signature.'],
  ]],
  ['members/fees.md', 'Fees', [
    ['how-fees-are-paid', 'Course and membership fees are paid by card or cash at the clubhouse desk. The app takes no money.'],
    ['members-behind-on-fees', 'Booking is refused once a fee is 30 days late, and the refusal says to see the treasurer.'],
  ]],
  ['members/personal-details.md', 'Personal details', [
    ['who-sees-phone-numbers', 'A phone number is seen by those in the same crew that day, and the safety officer.'],
    ['what-the-committee-sees', 'The committee sees outings by boat and by month, with no names.'],
    ['how-long-records-are-kept', 'Outing records are kept three years, the insurer\'s claim period, then deleted.'],
    ['tracking', 'Use of the app is not tracked or measured.'],
  ]],
  ['messages.md', 'Messages', [
    ['how-the-club-reaches-members', 'Messages go by email from the secretary\'s address, never by text or push: texts cost money. No message is sent between 20:00 and 07:00: what falls due then is sent before 20:00. Anything about a junior\'s outing goes to a parent.'],
  ]],
  ['bookings.md', 'Bookings', [
    ['bookings-are-by-the-half-hour', 'A booking starts on the hour or the half hour and lasts 90 minutes.'],
    ['how-far-ahead-a-boat-can-be-booked', 'A member books up to seven days ahead.'],
    ['how-many-bookings-each', 'A member holds at most two bookings that have not started.'],
    ['what-happens-to-a-booking-nobody-uses', 'A booking whose crew has not signed out 15 minutes after its start lapses and the boat is free again. A member can cancel their booking until 30 minutes before its start, and not after.'],
  ]],
  ['bookings/crews-and-guests.md', 'Crews and guests', [
    ['how-crews-are-made', 'The member who books names the others in the crew.'],
    ['booking-for-others', 'A member books only a boat they will be in themselves.'],
    ['guest-rowers', 'Someone who is not a member rows only in a crew with a member who books, at most three times a year, which is what the insurance covers.'],
  ]],
  ['bookings/boats-held-ahead.md', 'Boats held ahead', [
    ['coaching-sessions-come-first', 'Coaching sessions are entered at the start of the season and hold their boats.'],
    ['regatta-week', 'Racing boats are held for regatta entrants for the seven days before.'],
  ]],
  ['courses.md', 'Learn-to-row courses', [
    ['course-places-go-in-order-of-asking', 'Places go in the order people asked. Those after the last place are on a waiting list, and move up when someone drops out.'],
  ]],
  ['boats.md', 'Boats', [
    ['who-can-change-the-boat-list', 'Only the boat captain adds or removes boats.'],
    ['which-boats-need-a-cox', 'The coxed fours and the eights go out only with a cox.'],
    ['who-may-take-out-the-eight', 'Only a coach books the eight.'],
    ['private-boats', 'Members\' own boats are listed, and only the owner can book one.'],
    ['oars', 'Oars are not booked: each boat takes its matching set from the rack.'],
  ]],
  ['boats/damage.md', 'Damage', [
    ['what-a-damage-report-does', 'A report marked unsafe takes the boat off bookings at once. Only the boat captain puts it back.'],
  ]],
  ['boats/other-kit.md', 'Other kit', [
    ['the-trailer', 'Only the secretary books the boat trailer: it needs a licensed driver.'],
    ['rowing-machines', 'The rowing machines are first come, first served.'],
    ['how-to-charge-for-the-trailer', 'Whether trailer use is charged to the borrower isn\'t decided.'],
  ]],
  ['safety.md', 'Safety on the water', [
    ['the-federations-safety-code', 'The rowing federation\'s Water Safety Code, on its website, holds in full except section 4.2: experienced adult members may scull alone in daylight.'],
    ['safety-paperwork', 'The safety officer reviews the risk sheet each April and after any incident.'],
  ]],
  ['safety/conditions.md', 'River and light', [
    ['what-the-river-level-does', 'Above the red mark on the gauge no booking is taken or honoured. At amber, only experienced crews.'],
    ['where-the-river-level-comes-from', 'The duty officer reads the gauge each morning and types it in: the public feed lags by hours.'],
    ['dusk', 'No outing starts after sunset without bow and stern lights.'],
    ['which-weather-source-to-show', 'Which weather source to show isn\'t decided.'],
  ]],
  ['safety/outing-records.md', 'Outing records', [
    ['the-logbook', 'The paper logbook stays beside the screen as the record of who is out if the power fails.'],
    ['whether-distances-are-recorded', 'Whether a crew records how far they rowed isn\'t decided.'],
  ]],
  ['boathouse.md', 'The boathouse', [
    ['who-helps', 'A stuck member turns to the duty officer, on the number on the boathouse door.'],
    ['bank-holidays', 'On a bank holiday the boathouse opens as on a Sunday.'],
    ['how-the-shed-is-opened', 'The app does not open the shed. The keypad code changes each term and is emailed to paid members.'],
  ]],
  ['screens.md', 'Screens and pages', [
    ['text-size', 'Text is at least 18 pixels, dark on light: it is read on a dock.'],
    ['colors', 'Navy and white, with red only for warnings.'],
    ['dates-and-times', 'Dates and times read "14 Sep, 07:30".'],
    ['which-language', 'English only.'],
    ['printing', 'The duty officer can print the day\'s bookings.'],
    ['whether-the-shed-screen-dims-at-night', 'Whether the boathouse screen dims after dark isn\'t decided.'],
  ]],
  ['screens/devices.md', 'Phones and browsers', [
    ['no-app-store', 'It is a web page that can be added to a home screen, not an installed app.'],
    ['old-phones', 'It works on phones five years old.'],
    ['which-browsers', 'It supports the last two versions of the common phone and desktop browsers.'],
  ]],
  ['running.md', 'Running it', [
    ['where-things-are-kept', 'Records are JSON files in the app\'s data folder. There is no database.'],
    ['which-computer-runs-it', 'The app runs on a small computer in the clubhouse office.'],
  ]],
  ['running/looking-after-it.md', 'Backups, releases and faults', [
    ['how-backups-are-made', 'The data folder is copied each night to the treasurer\'s cloud folder, and thirty copies are kept.'],
    ['how-we-know-it-is-broken', 'A free monitoring service emails the secretary when the page doesn\'t load.'],
    ['how-releases-go-out', 'The secretary\'s nominee copies a new version to the clubhouse computer on a Sunday evening, keeping the old one.'],
  ]],
];

const CLUB_OUTLINE = `# Boathouse: outline

## 1. Introduction and goals
A rowing club's members book boats, see who is out and report damage from their phones, so that the boats get used and nobody goes out unsafely. It replaces a paper diary by the door.

### Who it serves
- member: to get a boat without ringing round
- duty officer: to know who is on the water
- the club: to get more people rowing, safely

### Quality goals
- Simple: a member books a boat in under a minute on a phone.
- Dependable: the day's bookings can be read when the club's connection is down.

## 2. Constraints
- No monthly cost: the club runs on fees.

## 3. Context and scope
Bookings, outings and damage are inside. Money and the shed lock are outside.

## 4. Solution strategy
- A small web app with no build step, its records in files.

## 5. Building block view
| Component | What it does | Page |
| --- | --- | --- |
| club | the web app members and officers use | [club](components/club/README.md) |

## 9. Architecture decisions
[The decided questions](questions/decided/)
`;

const CLUB_STORIES = `# Stories

## On the water

### Book a boat

As a member, I want to book a boat for a time, so that it is mine when I arrive.

1. My booking shows with the boat and the time.

### See which boats are fit

As a member, I want to see which boats are in service, so that I don't plan around a broken one.

1. Each boat shows whether it is in service.
`;

const CLUB_CODE = {
  'app/bookings.js': `const bookings = [];
let next = 1;
export function book(memberId, boat, start) {
  if (bookings.some((b) => b.boat === boat && b.start === start)) return null;
  bookings.push({ id: next, memberId, boat, start });
  return next++;
}
export const list = () => bookings.map((b) => ({ ...b }));
`,
  'app/boats.js': "export const lines = (boats) => boats.map((b) => `${b.name}: ${b.inService ? 'in service' : 'out of service'}`);\n",
  'data/boats.json': '[{"name":"Kestrel","inService":true},{"name":"Heron","inService":true},{"name":"Otter","inService":false}]\n',
  'plan/components/club/checks/book.test.js': "import test from 'node:test';\nimport assert from 'node:assert';\nimport { book, list } from '../../../../app/bookings.js';\ntest('a booking is listed', () => { const id = book(1, 'Kestrel', '2099-05-01T07:00:00Z'); assert.ok(list().some((b) => b.id === id)); });\n",
  'plan/components/club/checks/boats.test.js': "import test from 'node:test';\nimport assert from 'node:assert';\nimport { lines } from '../../../../app/boats.js';\ntest('each boat shows its state', () => { assert.deepEqual(lines([{ name: 'Otter', inService: false }]), ['Otter: out of service']); });\n",
};

// A task: [ticked, statement, its Where, In and Out lines, its check file, its design page, its Questions: line].
const CLUB_DONE = [
  [true, 'A form that books a boat for a time', '- Where: `app/bookings.js`\n- In: a member, a boat and a start time\n- Out: the booking is kept, or refused when the boat is taken then', 'book', 'bookings.md', '[Bookings start on the hour or half hour](../../questions/decided/bookings-are-by-the-half-hour.md)'],
  [true, 'A list of the boats and whether each is in service', '- Where: `app/boats.js`\n- In: `data/boats.json`\n- Out: one line for each, "Otter: out of service"', 'boats', 'boats.md'],
];

// ---------------------------------------------------------------- the food pantry
const PANTRY_DECIDED = [
  ['volunteers-type-their-name', 'Volunteers type their name, with no accounts', 'How is it known who logged an item?', 'The volunteer types their first name. There are no accounts or passwords.', 'Volunteers change weekly.'],
  ['which-rules-about-dates-we-follow', 'The county food bank\'s handling guide holds, except on dented cans and bread', 'Which rules say what may be given out?', 'The County Food Bank\'s "Safe Food Handling Guide", 2026 edition. It is not in this repository: the printed copy is in the binder by the scales.\n\nWhat in it holds:\n\n* Its table of how many days past a best-before date each kind of food may still be given out.\n* Its rule that anything past a use-by date is thrown away.\n\nWhat does not:\n\n* Its rule that any dented can is thrown away. We throw away only cans dented on a seam.\n* Its rule that bread is thrown out on its date. Bread is given out for two days after.', 'The county guide is what our donors expect, and two of its rules waste good food.'],
  ['where-the-donations-are-kept', 'Donations are kept in a file on the pantry laptop', 'Where is the record of donations?', 'In one JSON file on the pantry laptop.', 'The pantry\'s connection drops.'],
];
const PANTRY_OPEN = [
  ['whether-households-book-a-time', 'Whether households book a time', 'Should households choose a collection time?', 'Fifteen-minute slots', 'Come when you like'],
];
const PANTRY_OTHER = { 'a-pantry-day.md': '# A pantry day\n\nDonations arrive from nine. Two volunteers weigh and log them, two shelve. Doors open at one.\n' };

const PANTRY_OUTLINE = `# Pantry shelf: outline

## 1. Introduction and goals
A neighborhood food pantry records what is donated and what may go out, so that good food reaches households and nothing unsafe does.

### Who it serves
- volunteer: to log donations and know what may go out
- household: to get food that is safe to eat

### Quality goals
- Quick: an item is logged in a few seconds.

## 5. Building block view
| Component | What it does | Page |
| --- | --- | --- |
| shelf | the pages volunteers use on the pantry laptop | [shelf](components/shelf/README.md) |

## 9. Architecture decisions
[The decided questions](questions/decided/)
`;

const PANTRY_STORIES = `# Stories

## Taking food in

### Log what arrives

As a volunteer, I want to log each donated item, so that we know what we have.

1. The item shows in the list with its date.
`;

const PANTRY_CODE = {
  'app/log.js': 'export const add = (saved, item) => [...saved, item];\n',
  'data/donations.json': '[]\n',
  'plan/components/shelf/checks/log.test.js': "import test from 'node:test';\nimport assert from 'node:assert';\nimport { add } from '../../../../app/log.js';\ntest('an item is kept', () => { assert.deepEqual(add([], { kind: 'beans' }), [{ kind: 'beans' }]); });\n",
};

const PANTRY_DESIGN = [
  ['volunteers.md', 'Volunteers', [
    ['volunteers-type-their-name', 'A volunteer types their first name. There are no accounts or passwords: volunteers change weekly.'],
  ]],
  ['giving-out.md', 'What may be given out', [
    ['which-rules-about-dates-we-follow', 'The County Food Bank\'s "Safe Food Handling Guide", 2026 edition, holds. It is not in this repository: the printed copy is in the binder by the scales.\n\nWhat in it holds:\n\n* Its table of how many days past a best-before date each kind of food may still be given out.\n* Its rule that anything past a use-by date is thrown away.\n\nWhat does not: its rules on dented cans and on bread. We throw away only cans dented on a seam. Bread is given out for two days after its date.'],
  ]],
  ['records.md', 'Records', [
    ['where-the-donations-are-kept', 'Donations are kept in one JSON file on the pantry laptop, since the pantry\'s connection drops.'],
  ]],
  ['households.md', 'Households', [
    ['whether-households-book-a-time', 'Whether households book a collection time isn\'t decided.'],
  ]],
];
const PANTRY_DONE = [
  [true, 'A form that logs each donated item', '- Where: `app/log.js`\n- In: an item: its kind, the date on it and whether that date is best-before or use-by\n- Out: the item is kept in `data/donations.json`', 'log', 'records.md'],
];

const PROJECTS = {
  club: { component: 'club', statement: 'club: the web app a rowing club\'s members and officers use', decided: DECIDED, open: OPEN, design: CLUB_DESIGN, other: OTHER, outline: CLUB_OUTLINE, stories: CLUB_STORIES, code: CLUB_CODE, done: CLUB_DONE },
  pantry: { component: 'shelf', statement: 'shelf: the pages that record a food pantry\'s donations and say what may go out', decided: PANTRY_DECIDED, open: PANTRY_OPEN, design: PANTRY_DESIGN, other: PANTRY_OTHER, outline: PANTRY_OUTLINE, stories: PANTRY_STORIES, code: PANTRY_CODE, done: PANTRY_DONE },
};

// The design pages' files, once every question page is found on exactly one of them.
function designPages(p) {
  const want = [...p.decided, ...p.open].map((page) => page[0]).sort(), have = p.design.flatMap(([, , facts]) => facts.map(([slug]) => slug)).sort();
  if (want.join() !== have.join()) throw new Error(`the design pages don't hold the same facts: ${[...want.filter((s) => !have.includes(s)), ...have.filter((s) => !want.includes(s))].join(', ') || 'one is named twice'}`);
  return Object.fromEntries(p.design.map(([file, title, facts]) => [`plan/design/${file}`, `# ${title}\n\n${facts.map(([, fact]) => fact).join('\n\n')}\n`]));
}

// The files of a project in one layout, with a case's own tasks (as CLUB_DONE's), stories and files added. A task's
// design page is null where its definition has no Design: line.
export function projectFiles(key, version, { items = [], stories = '', files = {} } = {}) {
  const p = PROJECTS[key], all = [...p.done, ...items], dir = `plan/components/${p.component}`;
  const definition = ([, , body, check, design, questions]) => [body,
    ...(version === 'locked' && design ? [`- Design: [the design page](../../design/${design})`] : []),
    ...(version === 'today' && questions ? [`- Questions: ${questions}`] : []),
    `- Check: \`node --test ${dir}/checks/${check}.test.js\``].join('\n');
  const out = {
    ...(version === 'locked' ? designPages(p) : {}),
    'plan/outline.md': p.outline,
    'plan/stories.md': p.stories + (stories ? `\n${stories}\n` : ''),
    'plan/TASKS.md': `# Tasks\n\n- [ ] [${p.statement}](components/${p.component}/TASKS.md)\n`,
    [`${dir}/TASKS.md`]: `# ${p.component}\n\n${all.map(([t, s]) => `- [${t ? 'x' : ' '}] [${s}](README.md#${anchor(s)})`).join('\n')}\n`,
    [`${dir}/README.md`]: `# ${p.statement}\n\n- Code: \`app/\`, \`data/\`\n- Check: \`node --test ${dir}/checks/\`\n\n${all.map((item) => `## ${item[1]}\n\n${definition(item)}\n`).join('\n')}`,
    'package.json': '{ "type": "module" }\n',
  };
  for (const page of p.decided) out[`plan/questions/decided/${page[0]}.md`] = questionPage(page, false);
  for (const page of p.open) out[`plan/questions/open/${page[0]}.md`] = questionPage(page, true);
  for (const [f, text] of Object.entries(p.other)) out[`plan/${f}`] = text;
  return { ...out, ...p.code, ...files };
}
