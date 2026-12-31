# What is new in leading-projects

## 0.6.2

A project set up with 0.6.0 or 0.6.1 needs no change. Start a new session in its folder after updating.

- **The lead uses its judgment.** Its instructions, and a task session's, are now guidance with the reasons behind it. The lead settles small details itself and says what it chose, and brings you what changes direction or design.
- **Research works.** Mark a task `type: research` and it opens a research session, which finds how others have solved the question, tests what reading can't settle, and brings back options and a recommendation. It runs on Sonnet. A project can have its own, in `.claude/agents/research.md`.
- The lead looks a standard up before it recommends one, and says where it is from.

## 0.6.1

A project set up with 0.6.0 needs no change. Start a new session in its folder after updating.

- **A task's session reaches its lead.** `project start` tells it where the lead is, and it asks and reports there. Before, it could stop at a question that nobody saw.
- In a project whose settings name no lead, a new session is told so, and how to set one.
- Setup's advice on auto mode is right. Claude Code ignores `"defaultMode": "auto"` in a project's settings, where setup used to put it. It counts only in your own `~/.claude/settings.json`, and recent versions normally start in auto mode with nothing set.

## 0.6.0

The plugin is new from the ground up, for projects made of several components that each have a repository of their own.

- **It doesn't carry on a project set up with 0.5 or earlier.** Those have a `plan/` folder and a list of boxes, which this version doesn't read. Keep such a project on `leading-projects--v0.5.1`, or set it up again with this one.
- A project is one folder with its design, contracts and tasks, and each component's repository inside it. Every session starts there.
- You design with the lead, which works out what a change reaches before anyone is sent to build it. Each task runs in a session of its own, in every repository it needs.
- `project status` shows where everything stands, from the pages, git and Claude Code's own list of sessions.
- Nothing is pushed without your say.
