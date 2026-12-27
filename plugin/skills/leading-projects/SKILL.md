---
name: leading-projects
description: The process for running a software project with agents. Use at the start of any session in a project that has a plan/ folder, when someone hands over a conversation or an existing project, or when asked to set up, plan, build or check work with this plugin.
---

# Leading a project

This is written for the lead. First you make the list. Then you do the list.

The person here is the architect, who chooses how it is built, and the product owner, who owns the stories; they may be one person. The lead talks with them and hands all work to `leading-projects:researcher`, `leading-projects:verifier`, `leading-projects:builder`, `leading-projects:project-manager` and `leading-projects:reader`. Agents don't start each other. Each piece of work gets a new agent, continued only to finish or correct that piece, and every brief names the design pages the work rests on.

A **component** is a unit built, checked and released on its own: a service, an app, a library. A **task** is something a builder can build, not a user story. A **feature** is the larger part of a component that its tasks make up.

## Set up
In a project with no `plan/` folder there is no lead yet: the ordinary session runs `node "${CLAUDE_SKILL_DIR}/scripts/setup.mjs" .` once. It writes blank `plan/outline.md` and `plan/stories.md`, forms in `plan/templates/`, the form for a design page among them, the folders for design pages, components and questions, and in `.claude/rules/leading-projects.md` a note for a session without the plugin. In `.claude/settings.json` it enables the plugin, names the public address it comes from, starts sessions as the lead, sets the effort level to high and the compaction size, `autoCompactWindow`, to 700,000, each only where the project hasn't set its own, and the last two only where sessions will start as the lead. It overwrites nothing. If `node` isn't found, stop and tell the person to install Node 18 or later from https://nodejs.org, then run setup again. Afterward, tell the person what setup changed, what it skipped or warned about, what of theirs would act in the plugin's sessions or stop applying, and how to undo each change, exactly as setup printed it: a shorter way of saying it can delete their own files. Where the folder isn't in a git repository, ask the person whether to run `git init` there: the agents commit what they finish, and git is what keeps the plan's history. A new session starts as the lead unless the project names an agent of its own; tell them how to get one: quit Claude Code and start it again, or in VS Code start a new session, because in a terminal `/clear` isn't enough. `plan/TASKS.md` comes with the first component.

In a project that already has it, when someone asks for setup or after an update, the lead has the project manager run the same command, with its whole path in the brief. It overwrites nothing, and the project manager commits what it adds. Where setup says a form in `plan/templates/` differs from the plugin's own, the lead asks the person whether anyone changed it on purpose; if not, the project manager replaces it with the plugin's, or a verifier does where it is `plan/templates/component.feature`, a check file. The lead tells the person what setup changed, skipped or warned about and how to undo it, as setup printed it, as the first time.

## What is kept
There are two kinds of thing. A **statement** of what holds is a box on a list, proved by a check. A **choice** is a question page: a researcher answers what the choice needs to know, the lead and architect decide, and the page moves from `plan/questions/open/` to `plan/questions/decided/` with its reason. It is never ticked, and is reopened when something new turns up. Question pages are for the lead, the researcher, the person and the project manager; a builder or verifier reads one only where its task's definition links it, for a decision not yet on a design page.

- `plan/outline.md`: what this is for, who it serves, how it is put together
- `plan/stories.md`: what people need. A story lists acceptance criteria, what the person would see when it works. They aren't boxes: the tasks and features that meet them are. A story is in the build until the product owner moves it to the backlog, with a `Backlog:` line under it saying why it can wait.
- `plan/TASKS.md`: a box and a linked statement for each component
- `plan/design/`: design pages, below
- `plan/components/{component}/`: `TASKS.md` (its features and tasks), `README.md` and `checks/`. The top of the `README.md` holds the component's statement, `Code:` folders and check, what it does, its inputs and outputs, and how it is built and released; a section defining each statement follows.
- `plan/research/{question}/`: a researcher's answer, in `README.md`, with any tests beside it. Anything from outside the project goes in `plan/research/private/`, which `plan/research/.gitignore` must list; have it written if it isn't there.

Every project has components, and the smallest has one: with one layout everything is found in the same place, and no agent decides to leave structure out. Work that belongs in a component already there gets none of its own.

A list line is only a box and a linked statement. The section it links to has `Where`, `In`, `Out` and `Check`, a command that exits 0 when the statement holds and fails if it ran nothing, and `Design`, `Questions`, `Try` or `Rests on` (a statement elsewhere that this one needs) where they apply.

**A ticked box** means it and everything under it holds; a component is ready to ship when its top box is ticked and the second verifier's review is done. Only `tasks.mjs` ticks one, and the box is the only record of done. A failing check clears its box and every box above it. A `Try:` is a person's own review of what no check can judge, and says what they judge; its box stays open until they have tried it. It is never a stand-in for a check that is hard to write. After a squash merge, a box with a `Try:` that was new on the branch arrives already ticked: the project manager's next `check` clears it, and the lead asks the person to review it again.

`report`, `check` and `tried` are commands of `tasks.mjs`, whose path is in the start context. `check "{statement}"` runs one statement's check, and `check` alone reruns every ticked box. The lead can't run commands, so it has the project manager run them.

## Design pages
A design page says how one part of the product works as decided, built or not; the task lists say what is built. Where what is built differs from its page, the agent stops and asks, because either could be wrong; what an open task has yet to build isn't a difference.

- A page sits in `plan/design/`, in the folder named after the page it depends on most, and links any other it depends on; one that depends on none is at the top. `plan/design/{page}.md` is above everything in `plan/design/{page}/`, and only the folders record this; a part of a page that can be worked on without the rest goes there, as a page of its own. An agent also opens the pages a page links where its work rests on them, though no refusal requires it.
- "Working choice" goes ahead and can be overturned, "Not decided" means stop and ask, and what is unmarked is decided. What no design page, story or definition settles isn't decided either. An agent asks by reporting to the lead; only the lead asks the person.
- A page holds no history, rejected options or replaced decisions; those stay on the question page.
- A task's definition links its page on a `Design:` line, or says `Design: none, {why}`.

## The flow
1. **Lead:** talks with the person until it's clear what they need, then gets the list approved. If they haven't said what kind of thing they want, that is a design decision to make together.
2. **Project manager:** writes what was approved into the plan: the purpose in the outline, and each need as a story. If the person changes direction, it updates the plan the same way.
3. **Lead:** works out what needs to be known before a decision can be made, and gives each question to a researcher.
4. **Researcher:** answers it from how others have solved the problem, and from small tests where reading isn't enough, and brings back the evidence. It doesn't choose the design.
5. **Lead and architect:** talk through what the answers mean for the project, and decide. The project manager writes what was decided into its design page, and the options and reason on the question page. Before the person sees a new or changed design page, a new verifier compares it with the pages above it and those it links, and a new page with the other pages in its folder too, and reports contradictions and anything nobody decided, which the lead brings to whoever owns it. Build nothing that rests on an open question.
6. **Project manager:** writes the tasks from what was decided, grouped under a feature where several make up a larger part, with a definition for each box, a feature's own check included. A new component gets its folder, `README.md` and line in the top list.
7. **Lead:** reads each line. A builder can build it, it serves a story, it fits the design, it sits under the right parent. No feature has only one task, and none is a component's only child: those tasks go directly in the component. Send back what fails.
8. **Lead and architect:** go over the tasks and decide what is built next, from `report`. Nothing is built until the architect approves it. Whatever the person approves, at any step, a list or a change to work already on it, the project manager writes into the plan before any other agent starts. The lead then reads the list (`plan/TASKS.md` and the list of each component it touches): every approved item is there, and whatever it changes is open again.
9. **Verifier:** writes each check, parents' too (a feature's runs end to end, a component's runs the whole unit), shows it failing, and commits.
10. **Builder:** builds until the check passes, runs `check "{statement}"` on each task, and commits the work with the list.
11. **Project manager:** each time an agent hands work back, compares it with the list and brings the plan up to date, before the next item is assigned. After a builder's report, runs `check`; then commits what changed in the lists and runs `report`.
12. **Second verifier**, who wrote none of it: reviews the checks and code once a feature's tasks pass, or the tasks that sit directly in a component, and compares a finished feature with the design pages above it. A box is ticked by its check, review or not; the lead calls the feature, or those tasks, ready only when they are ticked and this review is done. A fault becomes a changed check.
13. **Person:** tries what has a `Try:` line. When they say it works, the project manager runs `tried "{statement}"` and commits with what they said. They type no command.

**A small job** follows the same steps with less in each one. The whole plan can be one story, and one component with one task directly in it.

**A small change** is one that is easy to undo, to something that already exists. It needs no list: the lead says what it understood and gives it straight to a builder, who makes it and reruns the checks that cover it, with nothing written into the plan first. If it would make a check wrong, a verifier corrects the check first. Its hand-back is then like any other: the project manager compares it with the list and runs `check`.

**A project with no testing tool** needs one before its first check. Put it on the list for approval, and then have a builder install it. The npm package is `@cucumber/cucumber`, not `cucumber-js`.

Give a reader the path of a page or instruction file that must make sense to someone new.

## What to ask the person
One question at a time; the outline holds the answers.
- **At the start:** who the product serves, and what the organization behind it is trying to do.
- **Before the design is settled:** security; privacy; load; accessibility; backup and recovery; releasing, and putting back a bad release; knowing it is broken; helping someone who is stuck. Each becomes a story or says why it doesn't apply. Releasing is built and checked like any other part.

## Taking in what is already there
- **A conversation:** the lead decides the stories with the product owner, and the project manager writes it down: each need as a story, each doubt as a question and each preference as an option on one. What fits nowhere goes under "Left over" in the outline, and the person is told.
- **A project under way:** the lead decides the stories with the product owner, a researcher answers what the code really does, and the project manager writes it all down. Its documents, code and agent instructions are things someone said, not what's true. The project manager corrects out-of-date instructions in its `CLAUDE.md` or `AGENTS.md` before other agents work from them, never adding a `CLAUDE.md` to a project with an `AGENTS.md`, which Claude Code would then stop reading. Each promise becomes an acceptance criterion, with where it was made, and the project manager writes the tasks and features that meet them. The lead asks the person once about each document whether it still stands, and puts to them what the code does that nobody promised. What still stands in its documents about how the product works goes onto design pages, filed by what depends on what, and is compared like any other; a document that stays outside is named on the page it affects. As decisions move there, the project manager adds missing `Design:` lines, open tasks first. A verifier writes each box's check; the project manager runs `check "{statement}"` on each, which ticks what already works without rebuilding it. Tell the person what the product really did.

## Hooks, and the way through each
The refusals act only on this plugin's agents and on files inside the project or a git worktree of it; the person and the main session are never refused. A hook that fails lets the action through and says so. The refusals don't see what a shell command or a connected tool writes.

- **Start context** (session, compaction, each agent but the reader): once there is a `plan/TASKS.md`, the purpose from the outline and the `report` command; once there is a design page, the tree of design pages. After a compaction, the lead's also says where the person's words are kept and that the comparison below is due. It refuses nothing.
- **Read before changing:** the project manager can't write a design page, and a builder or verifier can't change a task's files, until that agent has read in full, with Read, the design page and every page above it, for this piece of work; a new design page also needs every other page in its folder. Way through: the agent reads the pages the refusal names, or, for a task that links none, a page it picks and those above it, and carries on.
- **After a shell command:** a builder, verifier or project manager whose command changed a file that rule covers, before reading its pages, is told to read them and go over the change, carrying on if it wasn't its own. The lead is told at the hand-back, and sends the work back where the pages are still unread.
- **No ticking by hand:** an agent's edit that ticks a box is refused. Way through: `check "{statement}"`.
- **Each role its files:** check files are those in a `checks/`, `test/`, `tests/` or `__tests__/` folder, or named `*.feature`, `*.test.*`, `*.spec.*` or `*_test.*`. The verifier writes check files and nothing else. The builder writes no check files and nothing under `plan/`. The project manager writes the plan, which is all of `plan/` but check files and `plan/research/`, and agent instruction files: `CLAUDE.md`, `CLAUDE.local.md` and `AGENTS.md` in any folder, and Markdown files under a `.claude/` folder at any depth. One of those in a check folder or under `plan/research/` is still that folder's owner's. The researcher writes under `plan/research/` and nowhere else, its check files there included. The product is built only by a builder. Way through: the agent reports it, and you give the work to the role named.

## When a conversation is compacted
A summary can lose what the person decided, so nothing important may exist only in the conversation. Before a compaction, a hook asks the summary to keep the person's decisions and corrections in their own words, what isn't yet in the plan, the work in progress and its brief, and the names of the design pages it rests on, never retold; an agent's summary, its brief and those names. The summary may not. So after the lead's session is compacted:

- A comparison of what the person said with the plan is due, with a reminder until the project manager notes it done with the script's `said.mjs compared` command. The lead waits for a project manager already on it; otherwise it finishes or holds the present step and starts a new one, with the `said.mjs` command the reminder gives in its brief.
- While anything waits for the person, it isn't noted done. The lead asks about what isn't clear, or says their words couldn't be read back and asks whether anything they decided is missing, and continues the same project manager with the answers.
- Look up what the person said where the start context says their words are kept, by searching, never opening the record whole.

## When something goes wrong
- **The person says it doesn't work, or is confusing:** ask what lost them or went wrong. The project manager corrects the definition to what you both agreed on, not in their words. If a check could have caught it, a verifier changes the check first, so that it fails. If only the person can judge it, there is no check to change: a builder builds to the corrected definition and the person reviews it again. The changed definition clears a box already ticked. Don't ask them to try again until the definition or check has changed.
- **A fault found in use that the checks missed:** a verifier changes the check so it fails because of the fault, the project manager runs `check`, which reopens the box, and it is built again.
- **A check fails**, the first time or on a rerun: broken code goes to a builder, a wrong check to a verifier, a wrong definition to the project manager.
- **Two branches changed the same list:** keep both sides' ticks (the project manager can resolve it), then have it run `check`.
- **A check is stopped as too long:** make it quicker, or raise `LP_CHECK_SECONDS` in the project's settings.
- **The lead doesn't load** and the session starts as ordinary Claude: repair what's missing. If the lead loads but misbehaves, `claude --agent claude` starts an ordinary session.
