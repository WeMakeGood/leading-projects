# plugin: a Claude Code plugin that runs a software project with agents, from setting it up to a list whose ticks can be relied on

- Code: `plugin`, `.claude-plugin`, `.claude`, `CLAUDE.md`, `cucumber.json`, `package.json`, `README.md`, `LICENSE`
- Check: `npx cucumber-js --strict plan/components/plugin/checks/plugin.feature`

[The list](TASKS.md) has a box for each statement defined here after the three sections on the component. The design is in [what the plugin keeps](../../questions/decided/what-the-plugin-keeps.md), and where a definition here is silent, that page answers.

## What it does
It runs a software project with agents, so that what is built launches, meets the needs of the people it serves, and fulfils the purpose of the organization behind it, and the people running the project can see it and steer it the whole way. It serves the architect, the product owner, the agents and any project that adopts it, new or under way ([outline](../../outline.md#1-introduction-and-goals)).

## Inputs and outputs
It is given the person's direction and choices, what they hand over, and their word that something works. Claude Code sends events to its hooks, the project's test runner gives each check's exit status, and its build tool, when it names one, says what a branch affects ([outline](../../outline.md#3-context-and-scope), [the agents](../../questions/decided/what-the-plugin-keeps.md)).

It leaves a plan in `plan/` that a person can read, with its history in git, lists whose boxes are ticked only while their checks pass, a report of what is done, and what the agents build. In a project it sets up it adds settings and a rules file beside what is there, and where a hook refuses an agent it names the way through ([outline](../../outline.md#5-building-block-view)).

## How it is built and released
There is no build step: Claude Code copies `plugin/` as it is written. People install it from its public repository, which is also its marketplace. A release raises the version, tags it `leading-projects--v{version}` with a message saying what installs get, pushes `main` and the tag together or not at all, and makes a GitHub release from that message ([what marks a release](../../questions/decided/what-marks-a-release-of-the-plugin.md)).

Checks are Cucumber features in `plan/components/plugin/checks/`, with their steps in `plan/components/plugin/checks/steps/`. Cucumber exits 0 when a feature file is missing or holds no scenario, even with `--strict`, so a file among the steps fails any run in which no scenario ran.

The component's own check runs the whole plugin as it ships, with no model and at no cost: from a copy of `plugin/` alone, setup prepares an empty project; a plan with one component and one task is written there; the task's box stays open while its check fails; the hook refuses an agent's edit that ticks it by hand; when the check passes, `check` ticks the task and its component; and `report` names nothing to fix.

## `tasks.mjs` ticks a box when its check passes and reports what is done
A project's lists go through a build, a break, a repair and a person's try, and `report` and the boxes are right at each step, for a project with several components and for one with a single component and a single task.
- Check: `npx cucumber-js --strict plan/components/plugin/checks/lists.feature`

## `tasks.mjs` finds the project from the current folder, a parent folder or `LP_ROOT`
- Where: `plugin/skills/leading-projects/scripts/tasks.mjs`
- In: any command, run in the project or any folder under it, or with `LP_ROOT` naming the project
- Out: the project's `plan/` is found and used; with no project found, nothing is written, and it says where it looked and what to do; the search stops at the top of a linked worktree, one that `git worktree add` made, so another checkout's lists are never read or ticked from it; from a main checkout or a submodule it climbs on
- Check: `npx cucumber-js --strict plan/components/plugin/checks/lists-find.feature`

## `tasks.mjs` reads each list by its links and each definition by its heading
- Where: `plugin/skills/leading-projects/scripts/tasks.mjs`
- In: `plan/TASKS.md`, and each component's list that it links; features or tasks on `plan/TASKS.md` itself are read too
- Out: each box with its statement, its parents and the section its link lands on, and from that section its `Where`, `In`, `Out`, `Check`, `Try`, `Questions` and `Rests on`; a link that lands nowhere is kept so `report` can name it; a line that is nearly in the form, such as `* [x]`, `**Try:**`, an empty `Check:`, is kept and named, never skipped
- Check: `npx cucumber-js --strict plan/components/plugin/checks/lists-read.feature`

## `report` prints each box with its state, what waits for a try and what rests on an open box
- Where: `plugin/skills/leading-projects/scripts/tasks.mjs`
- In: `report`, or `report {component}`
- Out: each box, ticked or open; for an open box with a `Try:` line whose check passes, what to try; each open box that another rests on; and, with `LP_AFFECTED` set, each ticked box the branch changed something under. With no shell to start, it still exits 0 and shows the boxes. It stores nothing and orders nothing
- Check: `npx cucumber-js --strict plan/components/plugin/checks/lists-report.feature`

## `report` names what is wrong with the lists
- Where: `plugin/skills/leading-projects/scripts/tasks.mjs`
- In: `report`
- Out: each of these, with where it is: a parent with one child, except a component whose one child is a task; once for the project, a top list that holds anything other than components, with how to put it right, which is only reported, so that `check` and `tried` go on working on such a list; a statement with no check, a link that lands on no section, a `Where` outside the `Code:` folders, a `Rests on:` that names no statement or an open one, a ticked box over an open one, a component folder the top list doesn't link, a task whose definition lacks `Where`, `In`, `Out` or `Check`, and a line that is nearly in the form, with how to write it
- Check: `npx cucumber-js --strict plan/components/plugin/checks/lists-flags.feature`

## `check` ticks a box when its check passes, and clears it and every box above it when it fails
- Where: `plugin/skills/leading-projects/scripts/tasks.mjs`
- In: `check "{statement}"`, or a plain `check`, which reruns every ticked box
- Out: children run before parents; a parent's check runs once every box under it is ticked; a box with no check is never ticked; a box whose line or definition is nearly in the form isn't ticked, and is cleared if it was; the command it prints to run next can be pasted into `sh` and PowerShell alike, naming the statement without its backticks, and `check` and `tried` take a statement with or without them; one holding `$`, `\` or a double quote, straight or curly (PowerShell reads both as quotes), is quoted for `sh`; a run that breaks ticks nothing; with no shell to start, on any system, nothing is ticked, and nothing is cleared for any reason, a box ticked over an open one included, and it says why; a lock left behind on a list doesn't lock anyone out; a list with Windows line endings is read and ticked as any other; only the boxes in the lists change
- Questions: [which shell runs a check on Windows](../../questions/decided/which-shell-runs-a-check-on-windows.md)
- Check: `npx cucumber-js --strict plan/components/plugin/checks/lists-tick.feature`

## `check` on a branch reruns only the ticked boxes the branch affects
- Where: `plugin/skills/leading-projects/scripts/tasks.mjs`
- In: a plain `check` on a branch, with `LP_AFFECTED` holding the build tool's affected command
- Out: only ticked boxes whose definition, check file or code changed are rerun, and any box resting on one cleared in the same run; on `main`, every ticked box; a ticked box over an open one is cleared, whatever the branch affects
- Check: `npx cucumber-js --strict plan/components/plugin/checks/lists-affected.feature`

## `tried` ticks a box that needs a person's test once they have tried it as it is now
- Where: `plugin/skills/leading-projects/scripts/tasks.mjs`
- In: a box with a `Try:` line, and `tried "{statement}"`
- Out: a passing check alone leaves the box open; `tried` reruns the check and ticks the box if it passes; a later change to its definition or check file clears the tick, so it is tried again; a try counts from the commit where that same statement went from open to ticked, so a reworded statement, or one that arrives already ticked, is tried again
- Check: `npx cucumber-js --strict plan/components/plugin/checks/lists-try.feature`

## `check` stops a check that runs too long and names the slowest
- Where: `plugin/skills/leading-projects/scripts/tasks.mjs`
- In: `LP_CHECK_SECONDS` from the project's settings, 120 when it isn't set
- Out: a check over the limit is stopped with everything it started, counts as failed, and says how to raise the limit; a run of several checks ends by naming the slowest
- Questions: [where a project sets the check time limit](../../questions/decided/where-a-project-sets-the-check-time-limit.md)
- Check: `npx cucumber-js --strict plan/components/plugin/checks/lists-limit.feature`

## `tasks.mjs` runs checks on Windows in Git for Windows' `sh`, and setup says when there is none
- Where: `plugin/skills/leading-projects/scripts/tasks.mjs`, `plugin/skills/leading-projects/scripts/setup.mjs`
- In: `check`, `tried`, `report` or setup on Windows
- Out: a check runs in the first of these there is: the shell `CLAUDE_CODE_GIT_BASH_PATH` names, which is Claude Code's setting for Git's `bash.exe`; Git for Windows' own `sh`, found through `git`, with Git's tools such as `grep` on its `PATH`. `bash` is never looked up on `PATH`, where it can start WSL. With none, nothing is run, ticked or cleared, and it says to install Git for Windows or to set `CLAUDE_CODE_GIT_BASH_PATH` to its `bin\bash.exe`. Setup says that too, and does the rest of its work
- Questions: [which shell runs a check on Windows](../../questions/decided/which-shell-runs-a-check-on-windows.md)
- Check: `npx cucumber-js --strict plan/components/plugin/checks/lists-shell.feature`

## `hook.mjs` gives each session its start context and holds each agent to its role
In one project, each role tries what it may and may not write, and the person and the main session are never refused.
- Check: `npx cucumber-js --strict plan/components/plugin/checks/hooks.feature`

## The hook tells a starting session or agent what the project is for and how to see what is done
- Where: `plugin/hooks/hook.mjs`
- In: a session starting or resuming after compaction, and an agent starting, in a project with a `plan/TASKS.md`
- Out: the purpose from the outline's first section, and the command that runs `report`; the reader is given nothing; a project with no `plan/TASKS.md` is told nothing
- Check: `npx cucumber-js --strict plan/components/plugin/checks/hooks-start.feature`

## The hook refuses an agent's edit that ticks a box, and names the way through
- Where: `plugin/hooks/hook.mjs`
- In: a Write or Edit to the project's lists, `plan/TASKS.md` and those under `plan/components/`, by one of the plugin's agents; the rule goes by the real file, whatever path leads to it, and holds in every git worktree of the project
- Out: an edit that turns an open box to a ticked one, or adds a line already ticked, is refused, saying that a check ticks it and to run the script's `check "{statement}"`, in a command that can be pasted into `sh` and PowerShell alike, as `tasks.mjs` prints it; unticking, rewording, moving and adding open boxes are allowed; a sample list in a prototype under `plan/research/` may have ticked boxes
- Check: `npx cucumber-js --strict plan/components/plugin/checks/hooks-tick.feature`

## The hook refuses an agent a file its role doesn't write, and leaves files outside the project alone
- Where: `plugin/hooks/hook.mjs`, `plugin/hooks/hooks.json`
- In: a Write, Edit or NotebookEdit by the builder, the researcher, the verifier or the project manager; the rules go by the real file, whatever path leads to it. A check file is one in a folder named `checks`, `test`, `tests` or `__tests__` at any depth, or named `*.feature`, `*.test.*`, `*.spec.*` or `*_test.*`. An agent instruction file is one named `CLAUDE.md`, `CLAUDE.local.md` or `AGENTS.md` in any folder, or a `.md` file under a `.claude/` folder at any depth; one that is also a check file, or is under `plan/research/`, goes by that folder's or name's rule
- Out: the builder is refused check files and anything under `plan/`, because the command that proves a task is in the plan's definitions, and reports a definition it finds wrong; the researcher is refused everything but what is under `plan/research/`, its own tests there included; the verifier everything but check files; the project manager check files, anything under `plan/research/`, and anything outside `plan/` that isn't an agent instruction file; the refusal names the role that does that work: the researcher under `plan/research/`, the verifier for a check file elsewhere, the project manager for the rest of `plan/`, and the builder for the rest of the project, where for an agent instruction file, which the project manager writes too, either may be named; a git worktree of the project, wherever it is, counts as the project, each file placed from the project's own folder in that worktree; only a file outside the project's folder, here and in its worktrees, is left alone, so a verifier can break a clone or plain copy of the code; a listed worktree whose folder can't be reached is skipped, and this rule and the one on ticks hold everywhere else
- Questions: [roles](../../questions/decided/roles.md), [do the plugin's agents use a project's MCP tools](../../questions/decided/do-the-plugins-agents-use-a-projects-mcp-tools.md)
- Check: `npx cucumber-js --strict plan/components/plugin/checks/hooks-roles.feature`

## A hook that fails lets the action through and says so
- Where: `plugin/hooks/hook.mjs`, `plugin/hooks/hooks.json`
- In: an error inside a hook, or input it can't read
- Out: the action goes ahead and a warning says which hook failed and why
- Check: `npx cucumber-js --strict plan/components/plugin/checks/hooks-fail.feature`

## The six agents and the skill give each role its job and the lead its process
A session started here is the plugin's lead, and each agent it starts is given its own file, model, effort and tools.
- Check: `npx cucumber-js --strict plan/components/plugin/checks/agents.feature`

## `plugin/agents/` holds the six agents, each with the job, tools, model and effort the design gives it
Lands in one commit with [this repository's settings](#this-repositorys-settings-and-claudemd-start-its-sessions-as-the-plugins-lead-with-no-agent-copies).
- Where: `plugin/agents/`
- In: [the roles](../../questions/decided/roles.md), and the flow and table of agents in [the design](../../questions/decided/what-the-plugin-keeps.md); each agent's text is kept only in its file: [lead](../../../plugin/agents/lead.md), [researcher](../../../plugin/agents/researcher.md), [verifier](../../../plugin/agents/verifier.md), [builder](../../../plugin/agents/builder.md), [project-manager](../../../plugin/agents/project-manager.md), [reader](../../../plugin/agents/reader.md)
- Out: the six files, each loading with the tools, model and effort in the design's table; the researcher, builder and verifier have no `tools` line and withhold theirs with `disallowedTools`; the reader without the project's `CLAUDE.md`. Each file holds its own agent's job as the roles give it, since a subagent gets its file and not the skill:
  - the lead's: have the project manager write down what is decided; get the list approved before work starts, and ask first about anything that isn't on it; send a small change to something that exists straight to a builder; have a second verifier review the checks and the code once a feature's tasks pass, or once the tasks that sit directly in a component pass; work out the need behind what a person says or hands over, and tell them what it thinks that is and whether what they asked for would meet it; propose the minimum viable product, meaning nothing it doesn't need, enough to meet the need, and usable by someone other than the architect, which is about what gets built and never a reason to skip a step or make an exception to the design (both because what a person asks for is a starting point, and most ask for more than they need without saying what the need is); ask agents for what the person approved, with checks in proportion to the job, taking any requirement it wants to add to the person first; keep the project manager working throughout: once the person approves a list, or a change to work already on it, have the project manager write it into the plan before any other agent starts, and read the list, which is `plan/TASKS.md` and the list of each component it touches, to see that every approved item is there and that whatever it changes is open again, and each time an agent hands work back, have the project manager bring the list up to date before the next item is assigned, since a list that lives only in the conversation can't be seen or checked by the person, and the plan drifts from the work; a small change needs no list, so it goes straight to a builder with nothing written into the plan first, and afterward it is like any other hand-back, which the project manager compares with the list, running `check`, since a small change can still break a check or leave a definition out of date, and this keeps the plan from drifting
  - the researcher's: answer the one question it is given, from how others have solved the problem and from small tests; bring back the answer with its evidence, without choosing the design; write nothing in the project outside `plan/research/`
  - the project manager's: write down what the lead and the architect decide, adding nothing, and send what is missing or contradicts the plan back to the lead; write each task so that a builder knows from its line what they would make, with a check that could fail, and add new boxes open; after each hand-back, compare it with the list, bring the plan up to date, run the checks after a build, and say what is done, next, drifted or forgotten; run `tried` only on the lead's word that the person said so; never change a list, a page or a check through the shell to get past a refusal, such as the hook's refusal of an edit that ticks a box; raise a change that would take away what [a story in the backlog will need laid first](../../stories.md#check-a-change-against-the-stories-and-the-decisions)
  - the builder's: make a small change and rerun the checks that cover it; once it is approved, install the testing tool a project lacks, `@cucumber/cucumber` and not `cucumber-js`; neither waits for a failing check
  - the verifier's: where a project has no testing tool, report it and install none
- Questions: [roles](../../questions/decided/roles.md), [do the plugin's agents use a project's MCP tools](../../questions/decided/do-the-plugins-agents-use-a-projects-mcp-tools.md)
- Try: ask the lead for a small change in your own words, and judge whether what it says it understood, and then has done, is what you meant, which only you know, with no command or file left to you
- Try: start a session in a project with a plan, read the lead's opening of what is done, what it thinks is next and why, and what waits for you, and judge whether it tells you what you need to decide, which a check for those parts can't
- Check: `npx cucumber-js --strict plan/components/plugin/checks/agents-files.feature`

## `SKILL.md` gives the lead the process that crosses roles
It holds what crosses roles, and each agent's file holds the rest.
- Where: `plugin/skills/leading-projects/SKILL.md`
- In: the lead, at the start of work and after compaction
- Out: the two kinds of thing, what a task is ("something a builder can build, not a user story"), the layout (every project has components, the smallest one, each with its list, its `README.md` and its checks in its own folder, the top of the `README.md` also saying what the component does, its inputs and outputs, and how it is built and released; work that belongs in a component there is gets none of its own; a feature with one task, or one that would be a component's only child, isn't made, its tasks going directly in the component), what a box means; the flow as [the design](../../questions/decided/what-the-plugin-keeps.md) gives it, with research first, the lead applying it to the design with the architect, what kind of thing to make, where the person hasn't said, being a design decision they make together, the project manager writing down what they decide and comparing each hand-back with the list, the list approved before work starts, what the person approves (a list, or a change to work already on it) written into the plan before any other agent starts, with the lead reading the list, which is `plan/TASKS.md` and the list of each component it touches, to see that every approved item is there and that whatever it changes is open again, the list brought up to date on each hand-back before the next item is assigned, a small change needing no list and going straight to a builder with nothing written into the plan first, its hand-back then like any other, compared with the list and followed by `check`, a missing testing tool put on it for a builder to install, the second verifier's review the lead schedules once a feature's tasks pass, or once the tasks that sit directly in a component pass, and a small change going straight to a builder; what to do with a task a person says doesn't work and with a fault found in use, taking in a conversation or a project under way (the lead decides the stories with the product owner, a researcher answers what the code really does, and the project manager writes it down, correcting out-of-date instruction files), asking who the product serves and what any product needs, what each role writes and each hook's way through, and what to do when two branches change the same list (keep both sides' ticks and rerun the checks)
- Try: read it beside what a reader with no context said of it, and say whether this is how you want the work to go, which no check knows
- Check: `npx cucumber-js --strict plan/components/plugin/checks/agents-skill.feature`

## This repository's settings and `CLAUDE.md` start its sessions as the plugin's lead, with no agent copies
Lands in one commit with [the six agents](#pluginagents-holds-the-six-agents-each-with-the-job-tools-model-and-effort-the-design-gives-it).
- Where: `.claude/`, `CLAUDE.md`
- In: the settings below, and [the approved text of `CLAUDE.md`](../../../CLAUDE.md)
- Out: there is no `.claude/agents/`; `.claude/settings.json` has `"agent": "leading-projects:lead"`, `"effortLevel": "high"`, `"extraKnownMarketplaces": {"leading-projects": {"source": {"source": "directory", "path": "./"}}}` and `"enabledPlugins": {"leading-projects@leading-projects": true}`; `CLAUDE.md` says how the lead starts on a new clone, when an edit under `plugin/` takes effect, and how to recover when the lead doesn't load, and its rule to build what the list says lets a small change to something that exists go straight to a builder with no list; the check shows that a new session in a copy of this repository starts as `leading-projects:lead`, and that a researcher it starts is refused a change to a check file
- Check: `npx cucumber-js --strict plan/components/plugin/checks/agents-here.feature`

## `setup.mjs` makes a project ready for the plugin beside what is already there
Setup is run in an empty project and in one with its own settings, instructions and agents. In both, a new session starts as the lead, unless the project names an agent of its own, and nothing that was there has changed or stopped being read.
- Check: `npx cucumber-js --strict plan/components/plugin/checks/setup.feature`

## `templates/` holds a blank form for each page of a plan, in a published format
- Where: `plugin/skills/leading-projects/templates/`
- In: the outline (arc42), stories, `TASKS.md`, component `README.md`, question (MADR) and feature (Gherkin)
- Out: six files of labelled blanks with no sample content; the stories' blank has a `Backlog:` line; the blanks in `TASKS.md` ask for what a builder makes, and for a feature the larger part its tasks make up; the definition blanks have `Where`, `In`, `Out`, `Check`, `Try`, `Questions` and `Rests on`; the component's `README.md` blank has, at its top with its statement, `Code:` and `Check:` and before the sections, labelled blanks for what the component does, its inputs and outputs, and how it is built and released, in that page and no new file; the forms' guidance says that a task alone goes directly in the component, with no feature over it, and that a component's only feature is left out, its tasks going directly in the component; the default check in the component's form runs Cucumber with `npx --no-install` and fails when no scenario ran
- Questions: [formats](../../questions/decided/formats.md), [no sample content](../../questions/decided/no-sample-content.md), [no blank schema form](../../questions/decided/the-plugin-ships-no-blank-schema-form.md)
- Check: `npx cucumber-js --strict plan/components/plugin/checks/setup-forms.feature`

## Setup writes the plan's files from the blank forms and never overwrites a file
- Where: `plugin/skills/leading-projects/scripts/setup.mjs`, `plugin/skills/leading-projects/SKILL.md`
- In: a project folder
- Out: `plan/outline.md` and `plan/stories.md` from their blank forms, the other four forms in `plan/templates/`, the folders for components and for open and decided questions, and `plan/research/.gitignore` listing `private/`; no `plan/TASKS.md`, which comes with the first component; a file that is there is left as it is; a `.gitignore` there without `private/` is left too, and setup says the line is missing and what it is for; a line printed for each change with how to undo it; a second run changes nothing. Setup makes no git repository. Where the folder isn't in one, `SKILL.md` has the session that ran setup ask the person whether to run `git init` there, saying why it matters: the agents commit what they finish, and git is what keeps the plan's history
- Rests on: [`templates/` holds a blank form for each page of a plan, in a published format](#templates-holds-a-blank-form-for-each-page-of-a-plan-in-a-published-format)
- Check: `npx cucumber-js --strict plan/components/plugin/checks/setup-plan.feature`

## Setup enables the plugin and starts sessions as the lead, each only where it isn't set
- Where: `plugin/skills/leading-projects/scripts/setup.mjs`, `plugin/skills/leading-projects/SKILL.md`
- In: a project folder, and `repository` in the plugin's `.claude-plugin/plugin.json`
- Out: in `.claude/settings.json`, each only where missing: `"leading-projects@leading-projects": true` in `enabledPlugins`; a `leading-projects` entry in `extraKnownMarketplaces`, a `git` source at `repository`, with `.git` added to a github.com address that lacks it and any other address written as it is, because Claude Code reads a github.com address given to `--marketplace` as ending in `.git` and refuses a clone's install command where the settings' address differs; `"agent": "leading-projects:lead"`; and, only where sessions will start as the lead, which they won't where either settings file names another agent, `"effortLevel": "high"`, which is there for the lead's sake and would raise the cost of another agent for nothing. A setting already there is reported with its value, so no line says the plugin or the lead is set when it isn't. A `.claude/settings.json` that isn't plain JSON is left untouched, setup says so, and does the rest. Where a link takes `.claude` outside the project, setup writes no settings there, which would start other projects' sessions as the lead, and says so. The address never comes from where the plugin was installed. Each change prints a line saying how to undo it; a second run changes nothing. `SKILL.md` has the session that ran setup tell the person what changed, what setup skipped or warned about, and how to undo each change, as setup printed it, because a shorter way of saying it can delete the person's own files; and it says a new session starts as the lead unless the project names an agent of its own, and how to get one: quit Claude Code and start it again, or in VS Code start a new session; in a terminal, `/clear` isn't enough
- Questions: [how a clone gets the plugin](../../questions/decided/how-a-clone-gets-the-plugin.md)
- Check: `npx cucumber-js --strict plan/components/plugin/checks/setup-settings.feature`

## Setup writes a rules file that has a session without the plugin offer to install it, and says when git won't share it or the settings
- Where: `plugin/skills/leading-projects/scripts/setup.mjs`, `plugin/skills/leading-projects/SKILL.md`
- In: a project folder, and `repository` in the plugin's `.claude-plugin/plugin.json`
- Out: `.claude/rules/leading-projects.md`, where it isn't there, holding a short note with no `paths` front matter, so that every main session is given it. The note says it is for Claude Code, that the plan is in `plan/`, and that sessions start as the lead, which it never claims where the settings name another agent. It has a main session that isn't the lead, and can start agents but no `leading-projects:` one, do what the person asks as usual and open the message that ends its first turn by saying that the plugin isn't installed, showing `claude plugin install leading-projects --marketplace {address} --scope project` and offering to run it in the project folder, and on a yes run it and ask for a new session. A session that can't start agents says nothing, and none offers where `.claude/settings.json`, or a person's own `.claude/settings.local.json`, sets the plugin to `false`. The address never comes from where the plugin was installed. No `CLAUDE.md` or `AGENTS.md` is created or changed. Where a link takes `.claude/rules` outside the project, setup writes no note, which would reach other projects, and says so. Where git ignores `.claude/settings.json` or the note, setup says teammates won't get it and leaves the ignore file as it is. Writing the note prints a line saying how to undo it; a second run changes nothing. `SKILL.md` says setup adds the note there
- Questions: [how a clone gets the plugin](../../questions/decided/how-a-clone-gets-the-plugin.md), [where setup's note goes](../../questions/decided/where-setups-note-goes.md)
- Check: `npx cucumber-js --strict plan/components/plugin/checks/setup-note.feature`

## Setup names what of the project's own would act, or stop applying, once sessions start as the plugin's lead
- Where: `plugin/skills/leading-projects/scripts/setup.mjs`, `plugin/skills/leading-projects/SKILL.md`
- In: the project's own settings, agents, skills, hooks and `.mcp.json`
- Out: each setting that differs from what the plugin needs, `disableAllHooks` among them because it turns the guards off, and each agent, skill and hook that would act beside the plugin's, named and left as it is; the servers in `.mcp.json`, by name, saying the plugin's researcher, builder and verifier can call them and its lead can't, and that a `permissions.deny` rule for `mcp__{server}` blocks one for every session; and, where setup set `agent` and sessions will start as the lead, that sessions started by scripts, such as `claude -p`, start as the lead too, and that `--agent claude` gives a script an ordinary one, though any `effortLevel` setup set still applies. An `.mcp.json` that can't be read doesn't stop setup, which says it couldn't list the servers. `SKILL.md` has the session that ran setup tell the person what of theirs would act in the plugin's sessions or stop applying
- Check: `npx cucumber-js --strict plan/components/plugin/checks/setup-names.feature`

## The skill's setup step stops without Node 18 or later and says how to install it
- Where: `plugin/skills/leading-projects/scripts/setup.mjs`, `plugin/skills/leading-projects/SKILL.md`
- In: setup on a machine with no `node`, or one older than 18
- Out: nothing is written; with an older Node, `setup.mjs` stops and says how to install Node 18 or later; with no `node`, the command fails and `SKILL.md` has the session tell the person the same; the command is the same in every shell
- Questions: [what the plugin's scripts are written in](../../questions/decided/what-the-plugins-scripts-are-written-in.md)
- Check: `npx cucumber-js --strict plan/components/plugin/checks/setup-node.feature`

## This repository's plan has one component, `plugin`, which holds its list, its definitions and its checks
This repository follows the layout every project does.
- Where: `CLAUDE.md`, `cucumber.json`, `package.json`
- In: this repository's plan: its list, definitions and checks
- Out: `plan/components/plugin/` holds the component's `TASKS.md`, `README.md` and `checks/`; `plan/TASKS.md` holds one line, "plugin: a Claude Code plugin that runs a software project with agents, from setting it up to a list whose ticks can be relied on"; `CLAUDE.md`, `cucumber.json` and `package.json` name those paths; `report` run on this repository shows the one component and names nothing to fix
- Check: `npx cucumber-js --strict plan/components/plugin/checks/plan-here.feature`

## The plugin's `README.md`, `LICENSE` and manifests say what it does, what it needs and how it is licensed
`claude plugin marketplace add` looks for `.claude-plugin/marketplace.json` only at the top of a repository, so the one marketplace file is there and lists `./plugin`. GitHub takes what the front page shows from the top, and an install gets only `plugin/`, so the README is at the top and the license in both places ([why](../../questions/decided/publish-once-then-develop-in-the-open.md#where-the-readme-and-license-sit)).
- Where: `README.md`, `LICENSE`, `plugin/LICENSE`, `plugin/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`
- In: the public repository's address, `https://github.com/WeMakeGood/leading-projects`, and its author, Make Good
- Out: `README.md` at the top, and none in `plugin/`; the full Apache-2.0 text in `LICENSE`, and the same file as `plugin/LICENSE`; in `plugin.json`, `"author": { "name": "Make Good", "url": "https://wemakegood.org" }`, `description`, `license`, and `repository` and `homepage` at the public address; the marketplace's `owner` named "Make Good", with no email, which is a person's choice to publish; the README's "Needs" line also in the marketplace's own description and in the plugin's entry there; `claude plugin validate --strict` passes on the repository and on `plugin`. The README reads in a few minutes: where it outgrows that, its accounts of what the person does, what the agents do and what can be seen shrink to a sentence or two each, and no command, need or limit goes. It says:
  - what the plugin does, keeping the sentence on the project it came out of; and that a box whose check fails opens again, as does every larger item it is part of
  - what holds the agents to their roles: their instructions, the tools each is given, the hooks, the repeated checks and the review; and that Claude Code's own permission settings decide what they may do on the computer, since [a plugin's agents can't set their own](https://code.claude.com/docs/en/sub-agents#choose-the-subagent-scope)
  - "Needs Node 18 or later and git on `PATH` (on Windows, Git for Windows)"
  - that the install command takes Claude Code [2.1.292 or later](https://code.claude.com/docs/en/plugins/install#add-and-install-from-your-shell)
  - that Windows is untested, unless [the Windows probe](../../research/checks-on-windows/README.md#the-trial-that-needs-windows) has passed on one
  - that the lead runs on Claude Opus and the other agents on Claude Sonnet; that several agents [use more of a plan's allowance](https://code.claude.com/docs/en/costs) than one session; and that where an organization doesn't allow Opus, [Claude Code uses a model it does](https://code.claude.com/docs/en/model-config#organization-model-restrictions)
  - that checks run with the project's own test runner, and a project with none gets Cucumber features, which need more Node than the plugin does: current Cucumber [runs on 22, 24, or 26 and later](https://github.com/cucumber/cucumber-js/blob/v13.3.0/package.json)
  - the command to install; and, in one sentence, that its commands are for a terminal with the `claude` command, and that with only the VS Code extension you type `/plugins` in its prompt box, add `{address}` on the **Marketplaces** tab, then click **Install** on `leading-projects` and choose **Install for you** ([the dialog](https://code.claude.com/docs/en/plugins/install#manage-plugins-in-vs-code))
  - that someone who cloned a set-up project runs only `claude plugin install leading-projects --marketplace {address} --scope project`, then starts a new session there, and neither installs it another way nor sets the project up again; with only the VS Code extension, the same install in `/plugins` once the folder is trusted: **Install** on `leading-projects`, then [**Install for this project**](https://code.claude.com/docs/en/plugins/install#install-a-plugin), adding `{address}` on the **Marketplaces** tab first where the plugin isn't listed
  - how to start a project: open Claude Code in its folder, trust it, send "Set this project up with leading-projects.", and when that is done, quit Claude Code and start it again there, or in VS Code start a new session, which is the lead (in a terminal `/clear` isn't enough) ([tried](../../research/how-a-person-starts-a-project/README.md))
  - how to update: `claude plugin marketplace update leading-projects`, then `claude plugin update leading-projects@leading-projects`, since the second alone finds nothing new; with only the VS Code extension, the same two in `/plugins`: the refresh icon on the **Marketplaces** tab, then update on the plugin's row
  - how to go back: it starts with `cd ~`, since `claude plugin marketplace remove` run in a set-up project takes the plugin out of the settings its team shares; it lists the releases with `git ls-remote --tags {address}`, removes the marketplace, installs with `--marketplace {address}#leading-projects--v{version}`, and says in one sentence how to return to the latest; and that this needs the `claude` command, also for someone who otherwise has only the VS Code extension
  - a link to `{address}/releases`, where each release says what it gives
  - how to remove it from a computer: from the home folder, `claude plugin marketplace remove leading-projects`, which uninstalls the plugin with it; with only the VS Code extension, its switch in `/plugins`, choosing **Disable for me** where asked
  - how to take it out of a project: delete what setup added, which is the plugin's entries in `.claude/settings.json`, with `agent` and `effortLevel`, and `.claude/rules/leading-projects.md`, while `plan/` stays the project's own; and, in a team's project, how to turn it off for yourself alone instead: `claude plugin disable leading-projects@leading-projects --scope local`
- Questions: [how a clone gets the plugin](../../questions/decided/how-a-clone-gets-the-plugin.md), [does the plugin ship an icon](../../questions/decided/does-the-plugin-ship-an-icon.md), which doesn't hold this up
- Try: read the README as someone who has never heard of the plugin, and say whether you can tell what it is for, whether it is for you, and how to start, which no check can judge
- Check: `npx cucumber-js --strict plan/components/plugin/checks/publish-package.feature`

## The public repository `WeMakeGood/leading-projects` starts at one commit of this tree, and Claude Code installs the plugin from it
An agent publishes it, once, when the person says so. It can't be taken back. The check uses the public address with no GitHub sign-in, since a sign-in would also open a private repository: the README's install commands, as written, install the plugin into a clean Claude Code, a session there starts as the lead, the one commit behind `main` that has no parent carries a release tag, and that tag has a GitHub release holding its message. It fails until the repository is published.
- Where: `plugin/.claude-plugin/plugin.json`
- In: the person's word to publish, the version they name, and what the release gives people
- Out: `https://github.com/WeMakeGood/leading-projects`, public, whose `main` starts at one commit with no parent, holding what was last committed here and tagged `leading-projects--v{version}`, the tag's message saying what installs get, with a GitHub release made from that message
- Rests on: [The plugin's `README.md`, `LICENSE` and manifests say what it does, what it needs and how it is licensed](#the-plugins-readmemd-license-and-manifests-say-what-it-does-what-it-needs-and-how-it-is-licensed)
- Questions: [publish once, then develop in the open](../../questions/decided/publish-once-then-develop-in-the-open.md), [what marks a release](../../questions/decided/what-marks-a-release-of-the-plugin.md)
- Try: start a real new project of your own with the plugin, and judge whether the lead understood what you meant and whether the process is in proportion to it, which a made-up request can't show, since it gives you nothing of your own to judge
- Check: `npx cucumber-js --strict plan/components/plugin/checks/publish-repository.feature`

What follows is for the first publishing only. "This folder" is the private one it is published from, not a clone of the public repository.

Before publishing:

- The `Try:` above has been tried.
- Every other `Try:` on the list has been tried, the README's among them: the person has read it. Step 2 shows that every box but this one and the component's is ticked.
- A reader with no context reads every page that will be public, once, for anything that would confuse someone new: people, other projects, terms that mean nothing here. What it finds is put right.
- [The Windows probe](../../research/checks-on-windows/README.md#the-trial-that-needs-windows), `node plan/research/checks-on-windows/windows-probe.mjs`, passes on a Windows machine, unless the README says Windows is untested.

Then take these steps in order. Fill each `{blank}`, and stop at anything that fails or doesn't print what its step says.

1. In this folder, check where you are:

   ```
   git remote -v
   git branch --show-current
   ```

   `origin` is the private archive, `WeMakeGood/leading-projects-archive-2026-12`, and no remote is `WeMakeGood/leading-projects`: a push from here to that name would publish this history. Until step 4 creates a repository there, GitHub sends that name to the archive, because the archive was renamed from it. After that, any clone still set to that name would push its history to the public repository, so find each one first and point it at the archive. Where `origin` is wrong, run `git remote set-url origin https://github.com/WeMakeGood/leading-projects-archive-2026-12.git`. The branch is `light-plugin`, which holds the finished work. `main` here is old and has no plugin.

2. Set `version` in `plugin/.claude-plugin/plugin.json` to the one the person named. If it already reads that, leave out the `git commit` line. Then:

   ```
   claude plugin validate --strict .
   claude plugin validate --strict plugin
   git commit -m "{why}" plugin/.claude-plugin/plugin.json
   npm ci
   node plugin/skills/leading-projects/scripts/tasks.mjs check
   node plugin/skills/leading-projects/scripts/tasks.mjs report
   ```

   `check` names no failure, and `report` shows open only this box and the component's line above it.

3. Make the public repository's first commit, which has no parent, tag it, and compare:

   ```
   git tag -a leading-projects--v{version} -m "{what installs get, and why}" "$(git commit-tree HEAD: -m "{why}")"
   git status --porcelain
   git rev-parse HEAD: leading-projects--v{version}:
   git rev-list --count leading-projects--v{version}
   ```

   The last three print nothing, then one hash twice, then `1`. A count above 1 means the tag holds this folder's history: don't push it. If the tag already exists, or the hashes differ because something was committed after it was made, clear it with `git tag -d leading-projects--v{version}` and do this step again. That is for a tag that has never been pushed.

4. Create the repository empty, and push `main` and the tag together or not at all. Without `--atomic`, a refused `main` still leaves the tag publishing every file. If the push fails, the repository is there: run only the push again. Before this step, `gh repo view WeMakeGood/leading-projects` shows the archive, which is the redirect. If `gh repo create` fails, don't run the push: it would go to the archive.

   ```
   gh repo create WeMakeGood/leading-projects --public --description "{what it is}"
   git push --atomic https://github.com/WeMakeGood/leading-projects.git 'leading-projects--v{version}~0:refs/heads/main' leading-projects--v{version}
   ```

5. Work goes on in a clone outside this folder. Make it, and make the release there, since `gh` releases to the repository the folder's `origin` names:

   ```
   git clone https://github.com/WeMakeGood/leading-projects.git {a folder outside this one}
   cd {that folder}
   npm ci
   gh release create leading-projects--v{version} --verify-tag --notes-from-tag
   ```

   The clone has no history of the tries, so its first `check` opens every box with a `Try:` and says a person tries it again. Don't ask them: these are the files they tried, as step 3 showed. Commit the boxes open, then record each try:

   ```
   node plugin/skills/leading-projects/scripts/tasks.mjs check
   git commit -m "Open the boxes whose tries this history doesn't hold" plan/TASKS.md plan/components/plugin/TASKS.md
   node plugin/skills/leading-projects/scripts/tasks.mjs tried "{statement}"
   git commit -m "Record the tries made before publishing, on these same files" plan/TASKS.md plan/components/plugin/TASKS.md
   git push
   ```

   Run `tried` once for each box `check` says a person tries again, and once for this one, whose own `Try:` was tried before publishing. Then `report` shows no box open.

6. In this folder, push to the archive once more: `git push origin --all`, then `git push origin --tags`.
