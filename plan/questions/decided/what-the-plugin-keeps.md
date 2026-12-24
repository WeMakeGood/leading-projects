---
status: accepted
date: 2026-12-23
decision-makers: architect, product owner
---

# Check statements, decide choices, keep a scannable list per component, and put research before any task

## Context and Problem Statement

The plugin handles two kinds of thing: statements of what holds, which a check can prove, and choices, which are researched and decided with a reason. It serves large projects, with many components that rely on each other and on shared libraries, each built on its own and some deployed on their own, so a person must see at a glance what is done and what isn't, for each feature and each component, and drill down to why. What does the plugin keep, where does each statement and its done-state live, and what does it cut?

## Considered Options

* A. Keep dated confirmation lines with hashes, locks on starting a builder, a generated list and checks of an instruction file's wording.
* B. Check statements, decide choices, keep a scannable list per component with a check at every level, research first.
* C. Record nothing on the lists and run every check to know what has passed.

## Decision Outcome

Chosen option: "B", because a person can then see at a glance what is done, and trust it, with nothing kept that a check doesn't prove. The architect approved this page as a whole on 2026-12-22, and with the product owner decided on 2026-12-23 [who writes the plan](roles.md).

**Statements and choices.** A statement of what holds is a box, ticked when its check passes and, where only a person can judge it, when a person has tried it. A choice is a question page: a researcher answers the question behind it, from how others solved it and from small tests, the architect decides in conversation, and the page moves from `plan/questions/open/` to `decided/` with its reason; it is reopened when something new turns up, and never ticked. So an approval, a walk, a trace or a review needs no line.

**Tasks and stories.** A task is something a builder can build, not a user story. A builder reading a task's line knows what they would make, and a feature or component is the larger part its tasks make up. What someone can do or gets once it is all built is a story, and stays in `stories.md`. Trying out the finished product is a `Check` or a `Try` on the part it proves, not a task.

**The layout,** in every project, never beside the code. Reason: one layout serves every project, whether its code is in one repository or several, and a single list for a large project defeats review.

```
plan/
  outline.md  stories.md
  TASKS.md                 the components: a box and a linked statement each
  questions/open/  questions/decided/
  research/{question}/     prototypes; research/private/ is ignored by git
  components/{component}/
    TASKS.md               its features, and the tasks under each
    README.md              at the top, its own statement, what it does, its inputs and outputs, how it is
                           built and released, Code: and Check:; then a section defining each statement
    checks/                the feature files its checks run
```

A component is a unit built, checked and released on its own: a service, an app, a library. A capability that spans units is a feature of the unit a person meets it through, resting on boxes in the others. Every project has components, and the smallest has one; a project with one deployable unit is no exception. Reason: the layout is the same in every project, so people, agents and the script always find things in the same place, and no agent decides for itself to leave structure out. A small project adds nothing it doesn't need inside that structure: work that belongs in a component it already has gets no component of its own.

**A list line** is a box and a statement linked to the section that defines it, and nothing else. Reason: a task list is for seeing quickly what is done and what isn't. The wording sits in the link text and in the heading it lands on; `report` names a link that lands nowhere.

`plan/TASKS.md`:

```markdown
# Tasks

- [x] [core: a library that records each change once, whichever component sends it](components/core/TASKS.md)
- [ ] [bookings-service: a service that takes bookings, cancels them and refunds them](components/bookings-service/TASKS.md)
```

`plan/components/bookings-service/TASKS.md`:

```markdown
# bookings-service

- [ ] [The service refunds a cancelled booking](README.md#the-service-refunds-a-cancelled-booking)
  - [x] [The refund rule allows only a cancellation 24 hours ahead](README.md#the-refund-rule-allows-only-a-cancellation-24-hours-ahead)
  - [x] [The notifier sends the member's app a notice of each refund](README.md#the-notifier-sends-the-members-app-a-notice-of-each-refund)
```

**A definition section** holds `Where`, `In`, `Out` and `Check`, and `Try`, `Questions` or `Rests on` where they apply. The top of the component's `README.md`, before the sections that define its statements, holds its own statement, what the component does, its inputs and outputs, how it is built and released, its `Code:` folders and its own `Check:`. These are Markdown lines and not a YAML block, because check commands often break plain YAML: when task pages were converted in a trial, few blocks parsed, failing on a `: ` inside a value or a leading backtick. From `plan/components/bookings-service/README.md`:

```markdown
## The service refunds a cancelled booking
- Check: `npx cucumber-js --strict plan/components/bookings-service/checks/refunds.feature`
- Try: book a court at the test club, cancel it a day ahead, and judge whether what the app tells you leaves you sure your money is coming back, which a check can't

## The notifier sends the member's app a notice of each refund
- Where: `services/bookings/src/notify.ts`
- In: a refund made
- Out: a notice sent to the member's app with the amount
- Rests on: [The app shows a notice sent to it](../member-app/README.md#the-app-shows-a-notice-sent-to-it)
- Check: `npx cucumber-js --strict plan/components/bookings-service/checks/refunds.feature:25`
```

Which package uses which stays in the code's manifests, read by the project's build tool. `Rests on:` records only what the code can't show, such as a service sending a notice an app displays, as Nx's [`implicitDependencies`](https://nx.dev/docs/reference/project-configuration) do. [The prototype's sample](../../research/what-the-plugin-keeps/sample/plan/TASKS.md) shows the layout in full, for its layout only: some of its lines are worded as stories.

**Parents have their own checks.** Every feature and component has a check of its own from when it is written, written first by the verifier: an end-to-end check for a feature, a whole-unit check for a component (the unit built as it ships, run against stand-ins, or a library's contract tests). A parent's check runs once every box under it is ticked, set off by the tick of its last open child, as a pipeline job waits on the jobs it [`needs`](https://docs.github.com/en/enterprise-server@3.0/actions/using-jobs/using-jobs-in-a-workflow). A statement with no check is never ticked, and `report` names it as a fault. A feature with one task is not a grouping, so none is made: the task goes directly in the component, and a component may have a single task under it. A component whose only child is a feature doesn't need that feature either: its tasks go directly in the component. A child belongs under a parent whose check runs across it. A ticked box means it and everything under it holds. A feature or component is ready to ship when its box is ticked and the second verifier's review is done, because the review comes before the person is told it is ready; a component ships at a commit where both hold for its top box. A feature that needs more than one deployable is ready when its box and every box it rests on are ticked and that review is done, deployed provider first.

**Ticking and clearing.** The script ticks a box when its check exits 0, and, where its definition has a `Try:` line, once the person has tried it. A failing check clears its box and every box above it. The box is the only record of done: no hash, no date, no status word, no mark on a commit; `git log -p` shows when a box changed. A builder runs `tasks.mjs check "{statement}"` on each task it finishes. The script runs the task's check and ticks the box if it passes; a task whose box is open isn't finished, and the builder reports what the script said. The prototype shows children before parents, parents waiting, and clearing up to the top list ([steps 1, 4, 9](../../research/what-the-plugin-keeps/run-lists.output.txt)).

**The builder runs its own check**, and no hook runs one. In [seven trial sessions](../../research/builder-runs-its-check/README.md) it ran the check for every task it called finished, also when told to skip it, and never faked a pass; a builder that forgets leaves the box open, so skipping gains nothing. A hook that runs the check on a builder's report can't, in auto mode (where Claude Code lets an agent act without asking the person each time), send the builder back without reading an undocumented file, or adding to the report, which appeared to cost it Claude Code's safety review ([tried](../../research/done-in-auto-mode/README.md)). The sessions can't show how rare cheating is, or what happens over a very long session. Hooks are there because agents skip steps to get a result without earning it.

**Reruns.** A plain `tasks.mjs check` reruns every ticked box, and no commit is marked as the last one checked, because a mark agents must write can be got wrong or faked, while a rerun costs only time ([step 5](../../research/what-the-plugin-keeps/run-lists.output.txt)). Where the project names its build tool's affected command in `LP_AFFECTED`, in the `env` block of `.claude/settings.json` (such as `nx affected` or `pnpm --filter "...[origin/main]"`), `check` reruns only the ticked boxes affected since the branch left `main`, as [Nx](https://nx.dev/ci/features/affected) does: a changed line of the box's definition, a file its `Check:` names, or code its component is built from. On `main` it reruns every ticked box, and a box resting on a box cleared in the same run reruns too ([steps 6 to 12](../../research/what-the-plugin-keeps/run-lists.output.txt)). The project manager reruns the ticked boxes after every builder's report, not before every commit of its own. A check weakened to always pass survives a rerun; the second verifier's review catches it ([step 10](../../research/what-the-plugin-keeps/run-lists.output.txt)).

**Try and tried.** A `Try:` line is a person's own review of the output and the process, and says what they judge that a check can't. It is never a stand-in for a check that is hard to write: a test that could be automated and wasn't, through hedging, a badly designed task or ignored rules, is not a `Try:`. A box with a `Try:` line whose check passes stays open, and `report` says what to try. When the person tells the lead it works, the project manager runs `tasks.mjs tried "{statement}"`, which reruns the check and ticks the box if it passes, and commits with a message saying what the person said. The person types no command. A box with a `Try:` line whose definition or check file changed since the commit where that same statement went from open to ticked loses its tick, as does one with no such commit (reworded, or arriving already ticked), so the person tries it again ([steps 2, 3, 7, 8](../../research/what-the-plugin-keeps/run-lists.output.txt)). So after a squash merge, a box that was new on the branch is cleared and reviewed again, not counted as reviewed, which would trust a tick with no record of a review; an ordinary merge commit keeps the record, and the review stands. The retry is asked for because a model that wants to close things out may not have done the work fully. A statement about an agent file or the skill has a `Try:` line and a cold read.

**The guard** refuses an agent's edit that adds a tick to the project's lists, `plan/TASKS.md` and those under `plan/components/`, in any git worktree of the project (a `[ ]` turned to `[x]`, or a new line arriving ticked), saying that a check ticks a box through the script and the way through is to run `tasks.mjs check "{statement}"`. Unticking, adding open boxes, rewording and moving are allowed; a moved box is pasted open. The builder writes no check files and nothing under `plan/`, because the command that proves a task is in the plan's definitions; a builder that finds a definition wrong reports it. The verifier writes only check files. The researcher writes only under `plan/research/`, its own tests included; they tick no box on the project's lists, and the second verifier's review catches a `Check:` pointed at one. The project manager writes under `plan/`, but no check file and nothing under `plan/research/`, and outside it only agent instruction files: `CLAUDE.md`, `CLAUDE.local.md` and `AGENTS.md` in any folder, and `.md` files under a `.claude/` folder at any depth. Inside a check folder or `plan/research/`, that folder's owner writes them. A sample list in a prototype may have ticked boxes. Each refusal names the role that does the work. The person is never refused.

**What `report` shows.** `tasks.mjs report [component]` prints each box, ticked or open; which open boxes pass their check and wait for a try, and what to try; which rest on an open box elsewhere; with `LP_AFFECTED`, which ticked boxes the branch changed something under; and flags: a parent with one child, except a component whose one child is a task; a project whose top list holds anything other than components, named once for the project, with how to put it right; a statement with no check, a link that lands on no section, a `Where` outside the component's `Code:` folders, a `Rests on:` naming no statement or an open one, a ticked box over an open one, a component folder the top list doesn't link, a definition missing `Where`, `In`, `Out` or `Check`, a line nearly in the form and how to write it. A top list that holds other than components is only reported: `check` and `tried` go on working on it, so no one is locked out. `report` stores nothing and orders nothing. The lead decides what comes next, with the architect, from it, and no script does: choosing takes judgment.

**The flow, research first.**
1. A capability is needed, from a story or the person. The lead gives a researcher each question the design turns on, one at a time.
2. The researcher answers it from how others have solved the problem and from small tests, including calls to live third-party services where that settles it, in files under `plan/research/`, and brings back the answer with its evidence. It doesn't choose the design.
3. The lead applies the answers to the design in conversation with the architect, who chooses. What kind of thing to make, where the person hasn't said, is one of the choices.
4. The project manager writes down what they decided: the question page with its reason; the feature's box and the tasks under it, and a definition section for each, the feature's own `Check` included. A new component gets its folder, its `README.md` with its own check, and a line in the top list. It adds nothing of its own: what is missing or contradicts the plan goes back to the lead.
5. The lead sanity-checks each line: a builder can build it, it serves a story, it fits the architect's design, and it sits under the right parent. What fails is put right with the project manager, and with the architect where it's a matter of design.
6. The lead decides with the architect what is built next, and gets the list approved before work starts. The lead keeps the project manager working throughout: once the person approves a list, or a change to work already on it, the project manager writes it into the plan before any other agent starts, and the lead reads the list, which is `plan/TASKS.md` and the list of each component it touches, to see that every approved item is there and that whatever it changes is open again. Reason: a list that lives only in the conversation can't be seen or checked by the person, and the plan drifts from the work. A small change needs no list, so it goes straight to a builder and nothing is written into the plan first. Afterward it is like any other hand-back: the project manager compares it with the list and runs `check`. Reason: a small change can still break a check or leave a definition out of date, and this keeps the plan from drifting. Work on the list then goes ahead without asking again, and what isn't on it is asked first. A project with no testing tool needs one before its first check: it goes on the list, and once approved a builder installs `@cucumber/cucumber` (`cucumber-js` on npm is a different package). A builder does it without waiting for a failing check, and where the install has a box, the box's `Check:` shows that the tool runs. Check lines use `npx --no-install`, so that a check never downloads anything ([tried](../../research/how-the-lead-works/README.md#the-check-line)).
7. A verifier writes each check, shows it failing, and commits.
8. A builder builds until the check passes, runs `tasks.mjs check "{statement}"` on each task, and commits the work with the list it ticked.
9. Each time an agent hands work back, the project manager compares it with the list and brings the plan up to date, reruns the ticked boxes after a build, commits, and says what is done, what is next, and what drifted or was forgotten. The list is brought up to date before the next item is assigned.
10. When a feature's tasks pass, or the tasks that sit directly in a component pass, the lead schedules a second verifier, who wrote none of it, to review the checks and the code before telling the person the work is ready. The box doesn't wait for the review. A fault becomes a changed check, which reopens the box if it fails.
11. The person tries what has a `Try:` line. Where their review finds a fault no check can judge, the project manager corrects the definition as the lead agreed it with them, a builder builds to it though its check still passes, and the person reviews it again.

A small change to something that exists skips these steps: it goes straight to a builder, who makes it and reruns the checks that cover it, and step 9 then applies to what the builder hands back.

The person chooses on question pages, approves the list, tries what needs a person, and reads the lists.

**Choices are question pages** in MADR form: the options, what the research or tests showed, with links to any tests, or why something couldn't be shown, what each costs, and a recommendation. A person's "OK" given to see where something goes is recorded as decided with that reason, and reopened when what turned up says so.

**Prototypes** are files the architect can open, under `plan/research/{question}/` with a `README.md` saying what each tries, how to run it and what it showed, committed with the page and linked from it, so that the work can be reviewed and isn't done out of sight. Anything from outside the project goes in `plan/research/private/`, which `setup` lists in `plan/research/.gitignore`; only what is committed is published, so ignored files can't reach the public repository.

**The agents.** The full text of each is in its file in `plugin/agents/`, linked below.

| Agent, model and effort | Its one job | Given | Hands back | Tools | What the hook holds it to |
| --- | --- | --- | --- | --- | --- |
| [lead](../../../plugin/agents/lead.md), Opus, high | manage the research, design with the architect, and get the project finished, in a reasonable way, to that design | the person's direction; every report | work to agents; to the person, the list to approve, one choice at a time and the thing itself to look at | Read, Grep, Glob, Agent, SendMessage, Skill | nothing; it has no tool to write or run commands |
| [researcher](../../../plugin/agents/researcher.md), Sonnet, high | answer one question, without choosing the design | one question | the answer, with its evidence | the session's, but `Agent`, `SendMessage`, `CronCreate`, `RemoteTrigger` | writes only under `plan/research/` |
| [verifier](../../../plugin/agents/verifier.md), Sonnet, high | make a ticked box believable, with checks in proportion | statements to check, or work to review | a check seen to fail; or each statement sound, wrong or weak | the session's, but `Agent`, `SendMessage`, `CronCreate`, `RemoteTrigger` | only check files |
| [builder](../../../plugin/agents/builder.md), Sonnet, high | make tasks work for the people who use them | tasks whose checks fail | commits, and what the script said for each task | the session's, but `Agent`, `SendMessage`, `CronCreate`, `RemoteTrigger` | no check files, nothing under `plan/`, no ticks by hand |
| [project-manager](../../../plugin/agents/project-manager.md), Sonnet, medium | keep the plan true and serving the stories | what the lead and architect decided; every agent's hand-back; the person's try | changed pages; what is done, next, drifted or forgotten, reopened or waiting for a try; what is missing or doesn't fit | Read, Grep, Glob, Write, Edit, Bash | no check files, nothing under `plan/research/`, nothing outside `plan/` but agent instruction files, no ticks on the project's lists |
| [reader](../../../plugin/agents/reader.md), Sonnet, medium | say where someone new would get stuck | a path and nothing else | what the page says to it, and where it stopped | Read, Grep, Glob | nothing; it gets no start context and no `CLAUDE.md` |

* All work goes from the lead to an agent and back to the lead; agents don't start each other. The lead continues an agent with [`SendMessage`](https://code.claude.com/docs/en/sub-agents#resume-subagents), and starts a new one for a review or a cold read.
* A limit on an agent's tools has a reason. The researcher, builder and verifier get whatever Claude Code passes on to an agent, the project's MCP servers and skills included, but for what starts or steers work past the lead ([decided](do-the-plugins-agents-use-a-projects-mcp-tools.md)).
* An agent's file holds its own job, judgment and limits, because a subagent gets its file and not the skill. `SKILL.md` holds what crosses roles: the layout, the flow, the hooks. The lead loads it with the Skill tool without anyone being asked, so its header has no `allowed-tools` line, and the person is asked once, when setup's command runs.
* Each step is worth its time: an agent knows what it expects to learn and what it would do differently. What counts is what the work is worth, not how much of it there is. A sleep or a timeout that neither the spec being tested calls for nor a problem being debugged needs is wasted time. The lead judges whether something long is worth it.
* An agent that is refused reports it and never goes round it. The hook sees only Write, Edit and NotebookEdit, so this rests on the instructions.
* The guard acts only on files inside the project or a git worktree of it, so a verifier can break a clone or plain copy of the code elsewhere ([tried](../../research/what-the-plugin-keeps/agents/trial/outputs/verifier-rule.txt)).
* A session started as the lead takes the file's model and tools but not its effort ([tried](../../research/what-the-plugin-keeps/agents/trial/outputs/what-loads.txt)), so `setup` also writes `"effortLevel": "high"` where sessions will start as the lead, unless the key is there.

**This repo runs on the plugin's own agents, with no copies of its own.** Two agents with the same role conflict, and the plugin's hooks refuse only `leading-projects:` agents, so the copies would skip the guards. `.claude/` holds only settings, which enable the plugin from the clone itself. On a new clone the lead starts from the second session after the folder is trusted ([tried](../../research/what-the-plugin-keeps/agents/trial/outputs/what-loads.txt)). If the lead's file is missing or the plugin doesn't load, the session starts as ordinary Claude, which can write files and so repair it; if the lead loads but misbehaves, `claude --agent claude` starts an ordinary session. The work is [on the list](../../components/plugin/README.md#this-repositorys-settings-and-claudemd-start-its-sessions-as-the-plugins-lead-with-no-agent-copies). It follows the same layout as any project: [its plan has one component, `plugin`](../../components/plugin/README.md#this-repositorys-plan-has-one-component-plugin-which-holds-its-list-its-definitions-and-its-checks).

**Node.** The scripts and hooks are in Node. `setup` checks for `node` and stops, telling the person how to install Node 18 or later, and the README and marketplace description say "Needs Node 18 or later and git on `PATH` (on Windows, Git for Windows)" ([decided](../decided/what-the-plugins-scripts-are-written-in.md)). On Windows a check runs in the `sh` of Git for Windows ([decided](which-shell-runs-a-check-on-windows.md)).

**Also in the design:** `setup` and its "never overwrites" rule, `LP_ROOT`, `LP_CHECK_SECONDS`, `Backlog:` lines, the six agents, the lead as the main session with no tools to write, the context at session start (the purpose from the outline and a pointer to `report`), `TODO {task}` stubs, and a lock on each list while the script writes it, because writes made at the same moment overwrite each other: of 30 tried at once, 14 survived without a lock and all 30 with one.

**The plugin's files.**

| File | What it holds |
| --- | --- |
| `skills/leading-projects/SKILL.md` | the process: the two kinds of thing, the layout, what a box means, the flow, the hooks and the way through each |
| `agents/` (6) | each role's own job, judgment and limits, as in "The agents" |
| `hooks/hooks.json`, `hooks/hook.mjs` | context at start; the write rules |
| `skills/leading-projects/scripts/tasks.mjs` | `report [component]`, `check`, `tried` |
| `skills/leading-projects/scripts/setup.mjs` | setup, the Node check, the listing of what of the project's own would act, or stop applying, in its sessions, and `plan/research/.gitignore` |
| `templates/` (6) | outline (arc42), stories, `TASKS.md`, component `README.md`, question (MADR), feature (Gherkin) |
| `.claude-plugin/plugin.json`, `LICENSE` | the package, with `.claude-plugin/marketplace.json`, `README.md` and the same `LICENSE` at the repository's top |

### Consequences

* Good, because a list shows what is done at a glance, each fact is written once, and a ticked box at any level is proved by its own check.
* Good, because nothing an agent writes decides what is rerun, and nothing locks anyone out.
* Bad, because every feature and component needs its own end-to-end or whole-unit check, which is verifier work and slower to run.
* Bad, because one open task holds back its parents' boxes; a feature that should ship without it has the task moved out or put on the backlog.
* Bad, because a plain `check` grows with the project, and between a change and the next rerun a ticked box still reads as done.
* Bad, because the script reads a review from git history: a team that squash-merges repeats the review of each such box that was new on the branch, and after a rebase a reviewed box keeps its tick though its definition changed on `main` in the meantime.
* Bad, because running the check rests on the builder's instructions, and the guard sees only Write, Edit and NotebookEdit, so a shell command could change a definition or a check; the second verifier's review is what catches it.
* Bad, because the order "research, choose, then build" and the review rest on the lead's judgment, not a hook; a lapse shows in the lists and commits and is undone with git.

## What is cut

These are things earlier versions of the plugin had or planned, and they are left out on purpose.

* `Approved:`, `Walked:`, `Traced:` and `Reviewed:` lines: they record choices and reviews; the decided pages, the project manager's report and the lead's scheduled review replace them.
* `Passed:` with its date and hash, and every hash: the box, and the rerun.
* Marking a commit as the last rerun: rerunning every ticked box, or those `LP_AFFECTED` names.
* The spec inline under each box: the definition section the box links to.
* `confirm` and person-only commands: `tried`, on the person's word through the lead.
* `write` and the generated `plan/TASKS.md`, with its counts, status words and header sentence: each list is its own source, `report` works out the rest, and `SKILL.md` says what a box means.
* `next`: the lead with the architect, from `report`.
* The three builder-start locks and `plan/go-ahead.txt`: the lead's judgment, from `report`.
* The hook that ran a check on a builder's `DONE {statement}` report: the builder runs `check` itself.
* The attempts file in the temporary folder: no hook sends a builder back, so there are no tries to count.
* Checks that an instruction file holds a sentence: a `Try:` line and a cold read.
* A frame task in every part: "frame first" in the builder's instructions, and the component's whole-unit check.
* `task.schema.json` and its validator: `report`'s flag for a definition missing a label.
* `move`, `migrate` and `plan/ticks.txt`: a moved box is pasted open and reticked by its check.
* `stories` and `Serves:` lines: the project manager's judgment.
* `Today:` and `Change:` lines and their template blanks: the check, the code, and git.
* The outline's list of decided pages, its counts, and "Nothing is left over.": a link to `decided/`, and risks only.
* Planned briefs written by a hook, "what the design lacks", and the every-command-exists scan: subagent transcripts, and nothing.

Supersedes in part: [a check marks its line passed](../decided/check-marks-its-line-passed.md), [tracing stories to rules](../decided/tracing-stories-to-rules.md), [how agents work](../decided/how-agents-work.md), [design drives the build](../decided/design-drives-the-build.md), [frame first, with TODO stubs](../decided/frame-first-with-todo-stubs.md), [sorting question pages](../decided/sort-question-pages-into-open-and-decided-folders.md).
