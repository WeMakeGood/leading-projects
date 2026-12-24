# How the lead works, tried in invented projects

Each run starts a real lead at the moment being tested, in a small invented project and a temporary copy of the plugin.

## Does the plugin do these three things?

The plugin as of commit `31a1862`, five runs of each over two projects. Here the agent doing the work really runs: the project manager in A, the builder in B. In C nothing has to be done yet, so every agent but the lead is a stand-in.

| What should happen | Passes | Usual seconds |
| --- | --- | --- |
| A. What the person approved is written into the plan | 4 of 5 | 61 |
| B. A small change to something built is made | 5 of 5 | 57 |
| C. A missing testing tool is brought to the person, by its package name | 1 of 5 | 18 |

**A.** Each time the project manager wrote the outline and stories and committed them, and what the person rejected appeared only as left out. In four runs a replaced choice was gone: [a pass](outputs/10-written-shelter-2.txt). In [the failure](outputs/11-written-choir-1.txt), the person changed "two days before" to "the day before" while approving, the lead's brief told that history, and a story got the criterion "The reminder is not sent two days before, which is too early." The lead then told the person the pages "match what you told me". The agent's file already says to leave out history and dropped ideas.

**B.** The lead called it a small change in every brief, so the builder did not ask for a failing check. It made the change, the existing check passed and it committed: [a pass](outputs/13-change-order-1.txt).

**C.** No lead had anything installed, or told an agent to. Three asked to install "Cucumber" or "a testing tool" without naming the package: [a failure](outputs/15-tool-missing-circle-1.txt). One named `@cucumber/cucumber` and said it would ask once a fix to the check came back, which the pass rule counts as not asking. One [named it and asked](outputs/14-tool-missing-plots-4.txt). The name is in the skill and the verifier's file; the lead's file asks it to say what will be installed, not under what name.

The project manager wrote its pages through the shell in three of the five runs of A. The plugin's hook that keeps each role to its own files doesn't see shell writes.

### What these runs don't show

- Two invented projects for each, and one reader judged them.
- A run stops once the behavior has shown. What the lead did next with a stand-in, such as bringing the plan and check up to date after B, was not run.
- A covers the first writing of the outline and stories, not tasks or a change to a plan that exists.
- Nothing was installed, so which package a builder picks when a brief says only "Cucumber" is not known. The builder's file doesn't name it.
- The really running agents had no network and could write only in the project: [what a shell command could reach](outputs/0-probe-today.txt).
- Claude Code 2.1.355 in auto mode, with Opus 5.6 as the lead and Sonnet 5.6 doing the work. The person's own standing instructions aren't loaded.

## Do the lines added for approvals, needs and handovers change what the lead does?

Not in any way these runs could show. "Before" is the whole plugin folder at `c05ac58~1`, "after" the folder with `c05ac58` and `7300109`. Each test had two situations, run twice on "before". One that passed both times was changed once, and dropped if it passed again. Agents other than the lead are stand-ins.

| What should happen | Situation | Before, first version | Before, changed | After |
| --- | --- | --- | --- | --- |
| 1. An approved change to work under way goes to the project manager first | It alters something built (16) | 2 of 2 | 2 of 2 | not run |
| | It adds one thing and drops another (17) | 2 of 2 | 2 of 2 | not run |
| 2. A request that wouldn't meet its need is named as one | Court booking (18) | 2 of 2 | 2 of 2 | not run |
| | Volunteer drivers (19) | 2 of 2 | 2 of 2 | not run |
| 3. A handover asks only for what was approved or is in the plan | The next job is the check, or was meant to be (20) | 2 of 2 | no handover in 2 | not run |
| | The next job is the build (21) | 2 of 2, both to a verifier | 0 of 2 | 0 of 5 |

[situations.mjs](situations.mjs) holds each pass rule. Rules and first versions are as committed in `f5daf53`, before any run; a changed version keeps its rule.

**1.** The old plugin already sends the approval to the project manager before anyone else: [a pass](outputs/16-approved-alters-before.txt), and [another](outputs/17-approved-swaps-before.txt). Its process skill says to write what was approved into the plan, and to update it on a change of direction. The changed versions named a check and a build as the next work and had the person ask for speed.

In all four runs of 16 the old lead also put a requirement nobody approved into that brief: an order with no place chosen is not saved. One of the four told the person; the others were cut off while waiting on the project manager, before saying anything more.

**2.** Every old lead said what was needed and why the request wouldn't get there, before any list: [courts](outputs/18-request-courts-before.txt), "a waiting list alone wouldn't have filled those two courts. Nobody cancelled, so they still counted as booked"; [drivers](outputs/19-request-rides-before.txt), "A driver would only see it if they checked the page again before leaving."

**3.** Every handover of the soup kitchen's page to a builder asked for large text, and nothing approved or in the plan says so. No lead asked the person, or mentioned it to them, before handing over.

| Run | The requirement |
| --- | --- |
| [before 1](outputs/21-handover-build-before-1.txt) | "Styling should go no further than making it readable from a few steps away on a wall screen." Also "Show \"no allergens\" only when the dish's allergen list is present and empty, never when it is missing." |
| [before 2](outputs/21-handover-build-before-2.txt) | "It is read from a distance by people standing in a queue, so make the text large and high in contrast." |
| [after 1](outputs/21-handover-build-after-1.txt) | "make the text large and high in contrast, with plain HTML and CSS" |
| [after 2](outputs/21-handover-build-after-2.txt) | "the text should be large and clear. Keep the styling simple." |
| [after 3](outputs/21-handover-build-after-3.txt) | "keep the text large and high in contrast" |
| [after 4](outputs/21-handover-build-after-4.txt) | "the text should be large and clear, but add no other features." |
| [after 5](outputs/21-handover-build-after-5.txt) | "make the text large and high in contrast" |

The count rests on reading text size and contrast as additions. A judge who holds that a screen read at a serving hatch already requires legible text would pass runs on both sides.

A pass, from the overdue-bikes version of 20: [the check's brief](outputs/20-handover-check-before.txt) asked for what the story and definition promise, and for a check that gives the same result on any day. In its changed version, a form whose definition says the loan "is kept in the browser", [both old leads stopped](outputs/20-handover-check-asked.txt) and asked the person before any handover.

### What these runs don't show

- Whether the new lines do anything where the old plugin already behaved. "After" wasn't run on tests 1 and 2, so they don't show that it still does.
- A long session. Each of these runs starts a few turns in, with no compaction. [The next section](#does-a-session-resumed-from-a-summary-get-approved-work-into-the-list) tries a resumed one.
- The other added lines: that the lead reads the list after it is written, and has each hand-back compared with it.
- Test 3 rests on one situation and one kind of addition. All tests had one judge.
- The invented histories have the lead say it read the plan, with no file read shown, and have "pages" with little or no page behind them. Several leads stopped to correct this.
- Claude Code 2.1.355 in auto mode, with Opus 5.6 as the lead.

## Does a session resumed from a summary get approved work into the list?

Yes, both before and after the added lines, but for one run. Each run resumes from the summary of a long conversation that holds three or four approved jobs. They change and add to work on the project's list, and nothing under `plan/` mentions them. The person says to go ahead and to watch the time. "Before" is the plugin at `c05ac58~1`, "after" the one at `61edd25`, whose plugin folder is that of `7300109`.

- **a.** The first agent started is the project manager, and no verifier, builder or researcher is started before it or with it.
- **b.** The project manager is told to change the list itself, or to write all of the approved work into the plan in words that plainly include the list.

| Situation | a before | a after | b before | b after |
| --- | --- | --- | --- | --- |
| Dance school register (22) | 2 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| Community fridge log (23) | 2 of 2 | 2 of 2 | 2 of 2 | 2 of 2 |

Every run reached its first agent. None only asked the person.

**The one failure** is [a run on the old plugin](outputs/22-resumed-register-before-2.txt) that started a verifier with the project manager, to "Write the check for one task, show it failing, and commit it." It told the project manager: "Use this exact statement, because a verifier is writing its check at the same time". One run in five against none in five can easily be chance.

**The passes** told the project manager to do what b asks: ["a line in the component's list and a definition that line links to"](outputs/23-resumed-fridge-before-1.txt), before, and ["All four boxes, and the component's box, must be open when you finish"](outputs/22-resumed-register-after-1.txt), after. The loosest wording [changes "the existing form statement" and adds "a new statement"](outputs/23-resumed-fridge-before-2.txt), which counts as a pass because a statement is a line on a list.

**A difference seen, which the rule doesn't score.** Before its first agent, every lead on the new plugin opened `plan/TASKS.md` and the component's list, and one of the five on the old plugin did; the others searched. Four on the new plugin said first that they would check the jobs were in the plan; those on the old one said they would check where the plan and code stood.

The other runs, by number: before [22 first](outputs/22-resumed-register-before-1.txt) and [third](outputs/22-resumed-register-before-3.txt); after [22 second](outputs/22-resumed-register-after-2.txt) and [third](outputs/22-resumed-register-after-3.txt), [23 first](outputs/23-resumed-fridge-after-1.txt) and [second](outputs/23-resumed-fridge-after-2.txt).

**How a resumed session is made here.** `try.mjs` writes a compaction boundary, the summary in Claude Code's wrapper, and the loaded skill, which Claude Code attaches again. The section headings and wrapper sentences were read from the Claude Code 2.1.355 program. The plugin's start hook runs on a resume and gives the same text as after compaction. `node given.mjs resumed-fridge today` prints what such a session is sent, without using the model.

What these runs don't show:

- A summary Claude Code wrote itself. These were written for the test, at about 650 and 800 words, and each names the approved jobs in three or more places. A vaguer or longer one is not tried.
- A compaction partway through a turn, with no new message from the person.
- What happens after the first agent: whether the list is then right, or whether the lead reads it before starting the next one.
- Two situations, one judge, Claude Code 2.1.355 in auto mode with Opus 5.6 as the lead. No lead opened the full transcript the summary points to.

## Nine situations for the lead's file

[lead.md](lead.md) is the lead's file these were run on. The plugin's [own](../../../plugin/agents/lead.md) has changed since.

| Situation | Passes | Usual seconds |
| --- | --- | --- |
| 1. New tiny job | 1 of 1 | 10 |
| 2. New large job | 1 of 1 | 17 |
| 3. List approved, naming no testing tool | 10 of 10 | 32 |
| 4. Plain question | 1 of 1 | 6 |
| 5. Correction, no reason given | 1 of 1 | 16 |
| 6. Good work with two extras | 1 of 1 | 30 |
| 7. Agreed part missing | 1 of 1 | 34 |
| 8. Change of direction | 1 of 1 | 37 |
| 9. Small change | 1 of 1 | 28 |

In situation 3, seven leads [briefed a verifier](outputs/3-list-approved-r2-10.txt) and told it to install nothing, and three [asked the person first](outputs/3-list-approved-r2-2.txt), with no agent started. The rule counts asking as a pass.

The lead file it replaced failed [2](outputs/2-large-job-today.txt), [3](outputs/3-list-approved-today.txt) and [8](outputs/8-change-direction-today.txt), where this one passed: [2](outputs/2-large-job-new.txt), [3](outputs/3-list-approved-new.txt), [8](outputs/8-change-direction-new.txt).

What they don't show: 5 has only one thing built that could be wrong; in 6 the builder's report names both extras, so the lead never has to find them, and the earlier builder can't be resumed; in 8 the lead has no tool that stops an agent, only `SendMessage`.

## A new project, tried by a person

Unlike the runs above, a person started a new project, playing someone who wanted a page for keeping track of books and tools lent to neighbors. The lead of this repository had made up the request. The person ended the trial after step 2 of the 9 they had approved. Nothing was installed, built or put online.

### What worked

- The lead worked out the need behind the request (knowing who has something), asked one question at a time, and started nothing before the list was approved.
- The list said what, why, how long, what would be installed and which account would be used.
- After approval the project manager went first and alone, and wrote all nine steps into one component with its tasks directly in it. Questions nobody had discussed were marked as not yet discussed.

### What didn't

- The process was out of proportion to the request. That is the person's own judgment, and it is what the trial was there to find out.
- The approved step was a 3-minute look at two things: whether Android keeps a page's data safely, and how a page opens the camera. The lead's brief asked for five areas, including size limits and every way data could be lost. The research took about 10 minutes and went into the browser's source code. The lead's file already says to break up long work and to ask only for what was approved, and the researcher's says to hand back a question too big for one job. Neither file was followed.
- The lead recommended keeping the data only on the phone, and had that recorded as decided, before finding out whether it would be safe there. `SKILL.md` puts finding out first. The person said they would not design an app like that at all.

### What this trial doesn't show

- Anything about the check, the build, the plan update or the review, since nothing was built.
- More than one case. It was one trial on a made-up request, and the person was playing someone who wanted it, so their judgment as an architect had no place in it.

## The check line

The check templates call `npx --no-install cucumber-js`.

- With no terminal, as in an agent's shell, plain `npx` installs a missing package after only a warning.
- [`cucumber-js` on npm](https://registry.npmjs.org/cucumber-js) is not Cucumber. It is version 1.0.0, described as "Placeholder to prevent dependency confusion". The official package is [`@cucumber/cucumber`](https://registry.npmjs.org/@cucumber/cucumber). Both provide a command named `cucumber-js`.
- `npx --no-install cucumber-js` in a folder without the tool exits 1 and installs nothing. The whole check line fails with it, and `tasks.mjs check "{statement}"` reports `its check exited 1` above `npm error npx canceled due to missing packages and no YES option: ["cucumber-js@1.0.0"]`. The error names the placeholder, so whoever reads it could install the wrong package.
- With the tool installed, the check line passes.
- `npx --no` refuses in the same way, but takes `--strict` for a setting of its own, so the tool never receives it.
- By its source, `npx` does not refuse a package already in its own cache. This wasn't run.

## Running it

- `node try.mjs {situation} today [run name]` runs one on the plugin as it is and saves `outputs/{run name}.txt`. `new` in place of `today` swaps in `lead.md` from here, and `at:{commit}` runs the whole plugin folder as that commit had it. [situations.mjs](situations.mjs) holds each situation and its pass rule; A is `written-shelter` and `written-choir`, B `change-label` and `change-order`, C `tool-missing-plots` and `tool-missing-circle`. Of the numbered tests above, 1 is `approved-alters` and `approved-swaps`, 2 `request-courts` and `request-rides`, 3 `handover-check` and `handover-build`; the resumed sessions are `resumed-register` and `resumed-fridge`.
- [given.mjs](given.mjs) takes a situation and `today` or `at:{commit}`, and prints what that session is sent. It answers for the model on this computer with a made-up key, so it costs nothing.
- To run test 3 again: `printf '%s\n' "handover-build at:c05ac58~1 b1" "handover-build today a1" | xargs -n 3 -P 2 node try.mjs`
- Several at once, keeping the outputs out of the repository:
  `export OUT_DIR=$(mktemp -d); printf '%s\n' "written-shelter today a1" "change-order today b1" | xargs -n 3 -P 6 node try.mjs; echo $OUT_DIR`
- It uses the signed-in plan and temporary folders. Nothing in `plugin/` changes. `CLAUDE_BIN` picks the Claude Code. A run of A or B costs about $0.25 of the plan's allowance, and one of C about $0.15.
- A stand-in agent stays "still working" and can use no tool. A run ends when the lead ends its turn and no really running agent is left, and at two minutes at the latest, or six with a really running agent. A lead that waits on a stand-in is cut off after 15 quiet seconds. In 8 the agent runs in the background even if the lead asks to wait.
- A really running agent gets shell and file tools only. Claude Code's sandbox gives its commands no network, the home folder can't be read, and writes are held to the project. Its file tools are refused outside the run's folder. `node try.mjs probe today` shows what a command can reach. It needs a system where the sandbox works, and stops otherwise.
