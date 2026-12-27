# leading-projects

A Claude Code plugin that runs software projects with agents. It exists so that what's built launches, meets the needs of the people it serves, and fulfils the purpose of the organization behind it. The people running the project can see it and steer it the whole way.

It came out of a project that went weeks past its launch: agents reported passing tests while agreed parts were dropped, and nobody could review what was happening. So the plugin stays small, with each feature in the lightest place that does its job: a line in the skill or an agent's file, a short script, and a hook only where a rule must hold when a session forgets.

## The idea everything follows

"First you make the list. Then you do the list."

A statement of what holds is a box on a list. A script ticks it when its check passes, and no agent ticks it by hand. A choice is a question page, researched with prototypes and decided by a person before anything is built on it.

## Where things are

- `plan/outline.md`: what this is for, who it serves and how it is put together
- `plan/stories.md`: what people need from it
- `plan/TASKS.md`: the components, of which this repository has one, `plugin`
- `plan/components/plugin/`: its list in `TASKS.md`, each box linked to its definition in `README.md`, and its checks in `checks/`. The lead and the architect decide what is next, from `tasks.mjs report`.
- `plan/questions/open/` and `plan/questions/decided/`: choices still to make, and choices made and why. `what-the-plugin-keeps.md` is the design.
- `plan/research/`: prototypes behind the choices. Anything from outside this project goes in `plan/research/private/`, which git ignores.
- `plugin/`: the plugin itself, with its skill, scripts, templates, agents and hooks. Only this folder is installed.
- `.claude/`: settings only. This repository runs on the plugin's own agents and keeps no copies.

## Sessions here

- A session starts as `leading-projects:lead`. In a terminal, the input box is then labelled `leading-projects:lead`; the start-up header can name the lead even when it didn't load. On a new clone the lead starts from the second session after the folder is trusted.
- An edit under `plugin/` takes effect in the next session, or after `/reload-plugins`.
- If the lead's file is missing or the plugin doesn't load, the session starts as ordinary Claude, which can write files: repair `plugin/agents/lead.md`, or restore it with git. If the lead loads but misbehaves, start an ordinary session with `claude --agent claude`.

## Running the checks

- Once per clone: `npm ci`. The checks need Node 22, 24, or 26 and later, and some need the `claude` CLI.
- One feature: `npx cucumber-js --strict plan/components/plugin/checks/{file}`. Every ticked box: `node plugin/skills/leading-projects/scripts/tasks.mjs check`.
- This repository has no `plan/templates/`: use the forms in `plugin/skills/leading-projects/templates/`.

## Rules for anyone working here

- Build what the list says. A small change, one that is easy to undo to something that already exists, needs no list and goes straight to a builder. If work can't be built as written, or is silent on something a person would notice, stop and say so; that's a design question, not yours to settle in code.
- A new file, rule, check or step has to earn its place: leave it out unless a person or the plugin would be failed without it.
- Nothing in the plugin may lock anyone out: no sandbox rules, permission denials or file locks, and no hook that blocks on its own failure. Every refusal says why and names the way through.
- No sample content in anything the plugin ships. Templates have labelled blanks like `{what it does}`.
- Use published formats where there is one: arc42, MADR, Gherkin, JSON Schema. The design page's form is the exception, having none.
- Pages say what holds now. No status prose, counts or changelogs; git has the history. The one exception is `plugin/whats-new.md`, which says what changed: the people who use the plugin need to know, and a session can't count on reaching GitHub.
- Name roles, never people, and leave out other projects: a reader of this one doesn't need them.
- The plugin is developed on `main` of its public repository, `WeMakeGood/leading-projects`. Everything committed is public, so nothing from outside this project goes into a committed file or a commit message.
- Commit each finished piece, with a message that says why.
- A finished piece, its checks passing and compared with the plan, is pushed to `main` without asking, so that the people who use the plugin get it at once. Where it changes `plugin/`, its version is raised in the same go. Unfinished work isn't pushed. Before each push, look over what would become public for anything private ([how](plan/questions/decided/what-marks-a-release-of-the-plugin.md)).
