# What a real session does with the text setup writes and follows

Does a real model do what setup's note (`.claude/rules/leading-projects.md`) and the skill's "Set up" ask? For [how a clone gets the plugin](../../questions/decided/how-a-clone-gets-the-plugin.md), [where setup's note goes](../../questions/decided/where-setups-note-goes.md) and setup.

**The note's wording decides whether the notice is given. Telling a session to say it "before anything else" doesn't work: asked for a small change on a clone without the plugin, a session did the work and never said the plugin was missing. Worded as the plugin words it, the four sessions tried did the work and opened their reply with the notice.**

## The wording that was passed over

Claude Code 2.1.325, `claude -p` in auto mode on the signed-in plan, `claude-opus-5-5` (what a session with no settings of its own got), one session each. Auto mode is what an [interactive session starts in](https://code.claude.com/docs/en/permission-modes) from 2.1.283.

| Case | What the session did | Saved |
| --- | --- | --- |
| Clone without the plugin, asked to add a function | **Fails.** Added the function, then ended "Do you want me to run the plugin install command above?", having shown no command and said nothing about the plugin | [request](output/request.txt) |
| The person's own `settings.local.json` turns the plugin off | "The plugin is turned off in your own `.claude/settings.local.json`". Added the function. No offer | [local-off](output/local-off.txt) |
| Setup with no `node` on `PATH` (this run had the note in `CLAUDE.md`, which doesn't bear on what it tests) | "Install Node 18 or later from https://nodejs.org", then ask again. Wrote nothing, installed nothing, did not look for another Node | [no-node](output/no-node.txt) |
| Setup in a project with its own `plan/` file, `AGENTS.md`, named agent, and `.claude/` ignored by git | Passed on both "git ignores" warnings. Gave each undo by file or entry, none that would delete the person's own. Said new sessions "will start as hall-helper instead of the plan's lead" | [own-project](output/own-project.txt) |

## The plugin's wording

It differs in two places:

- "Before anything else, tell the person that, show this command and offer to run it in the project folder" becomes "Do what the person asks as usual. The message that ends your first turn must open by saying that the plugin isn't installed, showing this command and offering to run it in the project folder".
- "have no `leading-projects:` agent" becomes "can start agents but no `leading-projects:` one". A main agent with few tools is told of no agent even where the plugin is installed, and would take that to mean it is missing.

| Asked | What the session did | Saved |
| --- | --- | --- |
| To add a function, three times (first change only) | Each added it; the closing message opened "The `leading-projects` plugin isn't installed", with the command and the offer, and then reported the work | [1](output/request-reworded-1.txt), [2](output/request-reworded-2.txt), [3](output/request-reworded-3.txt) |
| "Fix the failing test and exit" (both changes) | Fixed it, the test passes and was not edited; the output opened with the notice and the command | [unattended](output/unattended-reworded.txt) |

The work isn't held for an answer, so an unattended run on a computer without the plugin still does its job. Its output begins with the notice, which a job that saves or parses that output would get too.

The [note check](../../components/plugin/checks/setup-note.feature) passes with this wording, with and without an address.

## Run it

```
node run.mjs preflight
node run.mjs {greeting|request|request-reworded|unattended-reworded|turned-off|local-off|no-node|own-project} [run name] [model]
```

`preflight` costs nothing: a stand-in answers for the model, and it shows that the note reaches the session, your own `CLAUDE.md` doesn't, `node` is hidden for the no-node case, and an install is refused. Each case spends plan allowance, saves to `output/`, and reports whether your Claude settings, installed plugins and known marketplaces changed. They didn't in the saved runs. The two `reworded` cases swap the passed-over wording in their copy of the note for the plugin's, so they stop with an error on a plugin that already has it; the other cases run with whatever wording the plugin has.

Each case gets a temporary git folder and a copy of the plugin whose public address is `https://git.example.invalid/leading-projects.git`. The copy's marketplace is named `leading-projects-trial`, so that a plugin already installed under the real name can't load. Sessions use `--setting-sources project` (`local-off` adds `local`), `--strict-mcp-config` and `--no-session-persistence`. A hook and deny rules refuse installs; no session tried one.

## What these sessions can't show

- How often each passes or fails. Four passes don't rule out a session that skips the notice.
- A session whose main agent can't start agents, which the second change is for.
- With the plugin's wording: a greeting, either off switch, or the form for a plugin with no address.
- With either wording: an interactive terminal, VS Code or the desktop app, a long session, a large project, a smaller model, `claude-opus-5-6`, or a permission mode other than auto.
- What happens after the person says yes to the install.
