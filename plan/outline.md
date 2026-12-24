# leading-projects: outline

## 1. Introduction and goals
A Claude Code plugin that runs a software project with agents, so that what is built launches, meets the needs of the people it serves, and fulfils the purpose of the organization behind it, and the people running the project can see it and steer it the whole way. It exists because on a real project agents reported passing tests while agreed parts were dropped, and nobody could review what was happening.

### Who it serves
- Architect: chooses how it is built with what the agents found out in front of them, and decides with the lead what is built next.
- Product owner: owns the stories, says what is in the build and what waits, and tries what needs a person's test.
- The agents (lead, researcher, verifier, builder, project manager, reader): each gets one clear job and what it needs to do it.
- A project that adopts the plugin, new or already under way: gets a plan a person can read, and lists whose ticks can be relied on.

### Quality goals
- True: a box is ticked only while its check passes, and what the plan says holds now.
- Scannable: a person sees at a glance what is done and what isn't, and can follow it down to why.
- Small: each feature is in the lightest place that does its job.
- Never locks anyone out: every refusal says why and names the way through.

## 2. Constraints
- Published formats only: arc42, MADR, Gherkin and JSON Schema ([formats](questions/decided/formats.md)).
- No sample content in anything shipped ([no sample content](questions/decided/no-sample-content.md)).
- No sandbox rules, permission denials or file locks, and no hook that blocks on its own failure.
- The scripts and hooks run on Node 18 or later with nothing else to install ([what the scripts are written in](questions/decided/what-the-plugins-scripts-are-written-in.md)). Installing the plugin needs git. On Windows, that is Git for Windows, which ticking a box also needs; the hooks and setup don't ([which shell runs a check](questions/decided/which-shell-runs-a-check-on-windows.md)).
- Only `plugin/` is installed; nothing outside it reaches a user.

## 3. Context and scope
Inside: the plugin (`plugin/`) and the plan that describes it (`plan/`).

| Outside | What passes between them |
| --- | --- |
| Claude Code | starts sessions and agents from the plugin's files, sends events to its hooks, and installs it from a marketplace |
| git | holds the plan, the lists and their history, which is all two computers share |
| The project's test runner | runs each check; the plugin reads only whether it exits 0 |
| The project's build tool, when it names one | says what a branch affects |

Not in it: dashboards, a changelog, and deploying a project's product.

## 4. Solution strategy
"First you make the list. Then you do the list." The design, with its reasons, is [what the plugin keeps](questions/decided/what-the-plugin-keeps.md).

- Statements are checked and choices are decided. A statement of what holds is a box; a choice is a question page.
- Research comes before any task, and any tests it ran are in files a person can open.
- A script ticks a box when its check passes, and clears it, with every box above it, when the check fails.
- Every feature and component has its own check, so a ticked box means that everything under it works together.
- What must hold when a session forgets is a hook or a limit on an agent's tools. The rest is judgment, in the agents' files.

## 5. Building block view
The plugin is one component, `plugin`. Its features and tasks are [on its list](components/plugin/TASKS.md), defined in [its README](components/plugin/README.md). The blocks inside it are these.

| Block | What it does | What others rely on |
| --- | --- | --- |
| Skill, `skills/leading-projects/SKILL.md` | tells the lead the process that crosses roles | loaded by the lead at the start of work |
| Agents, `agents/` | give each of the six roles its job, judgment, tools, model and effort | started by the lead by full name, such as `leading-projects:builder` |
| Lists script, `scripts/tasks.mjs` in the skill | reads and ticks the lists | `report [component]`, `check`, `check "{statement}"`, `tried "{statement}"` |
| Setup script, `scripts/setup.mjs` in the skill | makes a project ready beside what is there | run once in a project; safe to run again |
| Templates, `templates/` in the skill | give each page of a plan a blank form | copied by setup |
| Hooks, `hooks/` | give the start context and hold the write limits | the write limits act only on `leading-projects:` agents; the start context also goes to sessions and to other agents, but not the reader |
| Package, `.claude-plugin/`, `README.md` and `LICENSE` at the top, `plugin/LICENSE` | lets people find, install and update it | the marketplace and plugin name, `leading-projects@leading-projects` |

The hooks never run a check or write a list.

## 6. Runtime view
A feature, from need to ready:

1. The lead asks a researcher what the design turns on, applies the answers with the architect, who chooses, and has the project manager write down what they decide: the question page, the feature's box, its tasks and their definitions.
2. The lead checks that each task is worth doing, decides with the architect what comes next, and gets the list approved. What is approved is in the plan before any other agent starts.
3. A verifier writes each check and shows it failing. A builder builds until it passes, and runs the lists script's `check "{statement}"` on the task, which ticks the box if it passes.
4. The project manager compares the work with the list, reruns the ticked boxes and commits the lists.
5. A second verifier reviews the checks and the code. The person tries what needs a person, and the lead tells them the feature is ready.

When a check fails later, its box and every box above it open, and the work goes back to step 3, or to step 1 when the design was wrong. A small change to something that exists goes straight to a builder, who makes it and reruns the checks that cover it.

## 7. Deployment view
People install the plugin from its public repository, `WeMakeGood/leading-projects`, which is also its marketplace and where it is developed, starting clean of the history it was made in ([publish once, then develop in the open](questions/decided/publish-once-then-develop-in-the-open.md)). Claude Code copies `plugin/` into its cache and updates the copy when the version goes up, and each release says what it gives on the repository's releases page ([what marks a release](questions/decided/what-marks-a-release-of-the-plugin.md)). A project that was set up names that address in its shared settings, and a rules file of setup's there says what to do on a computer without the plugin ([how a clone gets the plugin](questions/decided/how-a-clone-gets-the-plugin.md), [where setup's note goes](questions/decided/where-setups-note-goes.md)). In this repository the plugin is read in place, so an edit takes effect in the next session or after `/reload-plugins`.

## 8. Crosscutting concepts
- The box is the only record of done. There is no hash, date or status word, and git shows when a box changed.
- The hooks refuse only this plugin's agents, and only on files in the project. The person and the main session are never refused. The start context also goes to sessions and to other agents, except the reader.
- A hook that fails lets the action through and says so.
- An agent that is refused reports it, and the role that does that work takes it on.
- Pages say what holds now, and name roles, never people.

## 9. Architecture decisions
[The decided pages](questions/decided/), of which [what the plugin keeps](questions/decided/what-the-plugin-keeps.md) governs. Choices still to be made are in [open](questions/open/).

## 10. Quality requirements
- A check that can't fail isn't a check: each is seen to fail before its task is built, and a run in which nothing ran counts as failed.
- Checks take minutes: one that runs over `LP_CHECK_SECONDS` is stopped, and the slowest are named ([the time limit](questions/decided/where-a-project-sets-the-check-time-limit.md)).
- Someone who has never seen a project can open its list and say what is done and what isn't.

## 11. Risks and technical debt
- The hooks can't see what a shell command writes, so an agent that ignores its instructions could tick a box, or change a check or a definition. The rerun and the second verifier's review are what catch it.
- The order "research, choose, then build", and the review, rest on the lead's judgment. A lapse shows in the lists and commits.
- Between a change and the next rerun, a ticked box can be out of date.
- Two branches that tick neighbouring boxes conflict when merged. Keeping both ticks and rerunning the checks settles it.
