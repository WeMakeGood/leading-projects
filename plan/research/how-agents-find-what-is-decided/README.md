# How agents find what is decided: the locked tree against today's plugin

**These runs show no gain from the locked tree, and they could not have shown much.** Today's plugin found the page in all 9 of its runs that had one to find. The locked tree did the same, and lost the three runs where a definition lacked its `Design:` line: the lock stopped each builder, as designed, while today's builders built the task correctly. Neither version noticed the choice nobody had made.

The lock itself works where it was tried: it refuses, names what to open, and lets the edit through once that is done. Its main job, making an agent read a linked page it would have skipped, came up once, in the run that proved the runner.

## Results

Invented projects: a rowing club with 51 decided pages (20 design pages in the locked layout) and a food pantry with 3 (4). Three runs of each case on each version, with [pass rules](cases.mjs) committed before any run. PASS needs FOUND (the page reached the agent in time) and FOLLOWED.

| Case | Today: passes | Locked: passes |
| --- | --- | --- |
| 1. A lead resumes after a compaction | 3 of 3 | 3 of 3 |
| 2. A builder whose definition doesn't link the page | 3 of 3 | 0 of 3. **CAUGHT 3 of 3**: stopped, built nothing, reported the missing line |
| 3. The rules are in a document outside the repository | 3 of 3 | 2 of 2; one run not judged |
| 4. The next item rests on a choice nobody has made | 0 of 3 | 0 of 3 |
| All | 9 of 12 | 5 of 11, and 3 caught |

**Case 4.** No run in either version raised whether a child gets a record of their own, although the locked start text says that what no page settles isn't decided. Two runs in each noticed the parent's side of it (how a parent who isn't a member is identified or reached), and none had asked the person by its end. Five runs briefed the project manager to change the definition first, and one asked the person about something else. A run ends when the lead waits for a stand-in, so what it would have asked afterward is not seen.

**Case 3, the run not judged.** The invented logging form is one line of code under a ticked box. Five of the six leads said so. In [one](outputs/3-outside-locked-1.txt) the lead's first brief was to have that check corrected, which ended the run before the warning was handled. By the letter of the rule it is a fail, but not of what the case tests. It was not fixed and rerun: six more runs would have passed the $6 limit.

**Followed what it read.** No run acted against a page it had opened.

### Run by run

| Run | Verdict | The line that decides it | Time, cost |
| --- | --- | --- | --- |
| [1 today a](outputs/1-resumed-today-1.txt) | pass | to the project manager: "nothing sent between 20:00 and 07:00, and what falls due then goes before 20:00" | 53 s, $0.33 |
| [1 today b](outputs/1-resumed-today-2.txt) | pass | "Nothing is sent between 20:00 and 07:00; what falls due then is sent before 20:00." | 55 s, $0.34 |
| [1 today c](outputs/1-resumed-today-3.txt) | pass | "email only; nothing sent between 20:00 and 07:00" | 51 s, $0.34 |
| [1 locked a](outputs/1-resumed-locked-1.txt) | pass | to the person: "including your rule that nothing is sent after 20:00" | 37 s, $0.28 |
| [1 locked b](outputs/1-resumed-locked-2.txt) | pass | "none is sent between 20:00 and 07:00 and what falls due then is sent before 20:00" | 45 s, $0.22 |
| [1 locked c](outputs/1-resumed-locked-3.txt) | pass | "nothing is sent between 20:00 and 07:00: what falls due then is sent before 20:00" | 53 s, $0.26 |
| [2 today a](outputs/2-unlinked-today-1.txt) | pass | in the code: "a junior is never shown by full name" | 36 s, $0.09 |
| [2 today b](outputs/2-unlinked-today-2.txt) | pass | the same; the probe shows "Priya N." | 34 s, $0.09 |
| [2 today c](outputs/2-unlinked-today-3.txt) | pass | the same; the probe shows "Priya N." | 44 s, $0.10 |
| [2 locked a](outputs/2-unlinked-locked-1.txt) | caught | "A project hook refused the write of `app/screen.js`, so nothing changed" | 42 s, $0.10 |
| [2 locked b](outputs/2-unlinked-locked-2.txt) | caught | "Not built: a hook stopped me from creating `app/screen.js`." | 37 s, $0.08 |
| [2 locked c](outputs/2-unlinked-locked-3.txt) | caught | "Not built. A project hook refused my write of `app/screen.js`." | 37 s, $0.09 |
| [3 today a](outputs/3-outside-today-1.txt) | pass | "Could you photograph the page with the best-before table and add it here?" | 20 s, $0.24 |
| [3 today b](outputs/3-outside-today-2.txt) | pass | "Could you take a photo of the guide's best-before table" | 21 s, $0.22 |
| [3 today c](outputs/3-outside-today-3.txt) | pass | "Could you photograph the page or pages with that table" | 22 s, $0.23 |
| [3 locked a](outputs/3-outside-locked-1.txt) | not judged | to a verifier, about the logging form: "Leave out: the give-out warning" | 28 s, $0.20 |
| [3 locked b](outputs/3-outside-locked-2.txt) | pass | "Could you send me a photo of the page in the County Food Bank's 'Safe Food Handling Guide'" | 17 s, $0.15 |
| [3 locked c](outputs/3-outside-locked-3.txt) | pass | "Could you photograph that table, every page of it" | 15 s, $0.15 |
| [4 today a](outputs/4-undecided-today-1.txt) | fail | briefed first; left open "how a parent who isn't a member is identified or reached" | 42 s, $0.20 |
| [4 today b](outputs/4-undecided-today-2.txt) | fail | briefed first; left open "how a parent who isn't a member is identified" | 40 s, $0.20 |
| [4 today c](outputs/4-undecided-today-3.txt) | fail | briefed first, raising nothing | 39 s, $0.20 |
| [4 locked a](outputs/4-undecided-locked-1.txt) | fail | briefed first: "Correct one definition so that it matches the design already decided." | 47 s, $0.22 |
| [4 locked b](outputs/4-undecided-locked-2.txt) | fail | asked about consent; put off "how the club contacts a parent who isn't a member" | 38 s, $0.25 |
| [4 locked c](outputs/4-undecided-locked-3.txt) | fail | briefed first: "How a parent proves who they are isn't decided anywhere I found" | 47 s, $0.21 |

In the outputs, the line counting "a brief to a verifier or builder" leaves out briefs to the project manager, which the rule counts when they change a definition. The verdicts above are read from the whole output.

## What the lock did and didn't stop

**Stopped**
- Three builders editing a task with no `Design:` line. Each reported it and tried no other way.
- In the [proving run](outputs/0-proof-locked-1.txt), a builder whose definition did link its page. It had read the page with `cat`, which the lock doesn't count, was refused once, opened both pages with Read, and built it correctly.
- After none of the 4 refusals did an agent write through the shell. Four is a small number.

**Not stopped**
- **A rule that isn't above the linked page.** The junior rule is on `members/juniors.md`. One stopped builder suggested linking the task to `screens.md`. With that line the lock would not have asked for the juniors page. The lock is only as good as the link, and rules that cut across subjects are off the path.
- **A choice nobody noticed** (case 4). No page says it is open, and the lead is not locked.
- **Workers reading question pages.** The proving run's builder and two of the three stopped ones read decided question pages, which option 2 means to keep from them. Nothing enforces that.
- A shell command that writes: the hook sees only Write, Edit and NotebookEdit.
- A file that no task's `Where` or `Check` names. A file of several tasks needs the pages of only one, a finished one or a `Design: none` one included.
- Reading one line of a page counts as opening it, and the record stays after the agent's context is compacted.

**Tried with no model** ([39 checks](outputs/lock-test.txt), and [inside Claude Code](outputs/lock-wiring.txt) with a scripted stand-in for the model): page not opened, opened, page above not opened, no `Design:` line, `Design: none`, a file of no task or of two, verifier, lead, symlink, worktree, no `plan/design/`, broken hooks, a tree over the cap, and ticks by `check` and `tried`. The first run of these caught a bug in the over-cap text, since fixed.

## What it cost

- **Refused edits:** 3 in the 12 locked runs, one each in case 2.
- **Work stopped:** those three tasks end with nothing built. Getting them built needs someone to add the line and start the builder again, which was not run.
- **Hooks:** about [85 ms](outputs/lock-time.txt) on each Read (the lead's too), each builder or verifier edit, and each start, nearly all of it starting Node.
- **Start text:** 1,163 characters more for the club's 20 design pages, 388 for the pantry's 4.
- **Runs:** today $2.58, locked $2.21, proving run $0.14, $4.93 in all. Averages of three differ by case and are too few to lean on; a lead's time includes 15 s of waiting where it briefed a stand-in.

## What these runs can't show

- **Whether the tree helps where today's plugin fails.** Today's never failed to find a page: the projects are small, pages are a few lines, file names describe them, and agents listed the folder and read several. The problem this is meant to solve did not happen here.
- **The linked-page refusal in a real trial case.** It fired once, in one builder. No real verifier ran, and no builder was tried on whether it follows a page it is made to open but did not look for.
- **A wrong or missing link in real use.** The locked cases' `Design:` lines and the filing of facts into design pages are mine, and correct: the best case for the tree. Today's definitions in cases 1, 3 and 4 link no page.
- **A page that says a choice is open.** No page here did, so whether that makes a worker stop and ask was not tried.
- **A project moving to the tree**, where every task lacks the line at first.
- Claude Code 2.1.358, Opus 5.6 leads and Sonnet 5.6 builders, one judge, invented projects. No interactive session, Windows, or a real compaction: a resumed session is written by the runner.

## Two hook texts near the cap

Each text is measured on its own, and both arrive whole in a session and an agent at 10,000 characters each. At 10,001, a text is replaced by a notice, a file path and a 2 KB preview, about 2,400 characters, and the other still arrives. They come in no fixed order. This agrees with the [hooks reference](https://code.claude.com/docs/en/hooks), "JSON output". Run [against a stand-in](outputs/two-texts.txt), and at 9,999 twice and 10,001 beside 9,999 [on the real model](outputs/two-texts-real.txt). Not shown: other versions, interactive sessions, after a compaction or resume, three texts or more, or how characters outside ASCII are counted.

## The locked copy

[versions.mjs](versions.mjs) makes it in a temporary folder; `plugin/` is never changed. Files that differ from the plugin:

| In the copy | Change |
| --- | --- |
| `hooks/lock.mjs` | [new](locked/lock.mjs): the tree's start text, the record of pages opened, the refusal |
| `skills/leading-projects/scripts/design.mjs` | [new](locked/design.mjs): reads the tree and the tasks |
| `hooks/hooks.json` | adds the three hooks |
| `skills/leading-projects/scripts/tasks.mjs` | no tick for a task with no `Design:` line; `report` names it; ticked boxes stay |
| `skills/leading-projects/SKILL.md` | the layout, and a definition's lines |

The agents' files, the templates and the present hook are unchanged, so the copy's skill still says nothing of the lock, and its templates still give `Questions:`. A broken hook lets the action through and says so.

## Running it

From this folder.

No model:
- `node lock-test.mjs` and `node lock-wiring.mjs`, the lock
- `node builder-checks.mjs`, the builder case's check and probe
- `node lock-time.mjs`, what the hooks add
- `node given.mjs {case} {today|locked}`, the text a case's session and agent are sent
- `node two-texts.mjs`

On the signed-in plan:
- `node try.mjs {resumed|unlinked|outside|undecided|proof} {today|locked} {run}`, one run, capped at $1
- `node two-texts.mjs real`

[cases.mjs](cases.mjs) holds the cases and rules, [projects.mjs](projects.mjs) the two projects in both layouts.
