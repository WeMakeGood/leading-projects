# What is new in leading-projects

## 0.6.0

The plugin is new from the ground up, for projects made of several components that each have a repository of their own.

- **It doesn't carry on a project set up with 0.5 or earlier.** Those have a `plan/` folder and a list of boxes, which this version doesn't read. Keep such a project on `leading-projects--v0.5.1`, or set it up again with this one.
- A project is one folder with its design, contracts and tasks, and each component's repository inside it. Every session starts there.
- You design with the lead, which works out what a change reaches before anyone is sent to build it. Each task runs in a session of its own, in every repository it needs.
- `project status` shows where everything stands, from the pages, git and Claude Code's own list of sessions.
- Nothing is pushed without your say.
