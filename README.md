# leading-projects

A Claude Code plugin that runs a software project with agents, for people who want to see what is really done, and to steer it.

## Is it for you?

Hand a project to agents and it is easy to lose hold of it: they report that the tests pass, parts you agreed on have been dropped, and there is no practical way to review what happened. This plugin came out of a project where exactly that happened, and which went weeks past its launch.

The answer here is a task list. **First you make the list. Then you do the list.** Each item says one thing that must be true of what you're building. It has a box, and a check that passes only when it is true. A script ticks the box when the check passes, and no agent ticks one by hand. A box whose check later fails opens again, as does every larger item it is part of.

**You** say what you want, choose how it is built, with what the agents found out in front of you, and try what only a person can judge.

**The agents** do the rest. You talk with one, the lead, which has others research, write each task's check first, then build and review.

**You can read**, in your project's `plan/` folder and its git history, what people need, what is done, each choice with its reason, and the experiments behind it.

**The design** is kept there too: pages in folders under `plan/design/` saying how each part of your product is meant to work, listed to every session at its start. Before one of the plugin's agents changes part of your product, it has to have read the design pages for that part, in full. If it uses a shell command to change it without having read them, it is told to go back and read them, and the lead is told too. It's a guard, not a guarantee: it covers only files your tasks name, and misses changes made by other tools you've connected to Claude Code.

**A long conversation** gets compacted: Claude Code replaces it with a summary, which can lose what you decided. The plugin asks the summary to keep your decisions. Afterward an agent compares your own words with the plan and writes in what you decided that it lacks; the lead asks you about anything unclear. Your words are read from the record Claude Code already keeps on your computer; the plugin keeps no copy.

What holds each agent to its role is its instructions, the tools it is given (the lead, for one, can't write files or run commands), hooks (small scripts that refuse some file edits), the repeated checks and the review. What the agents may do on your computer is decided by Claude Code's own permission settings, because a plugin's agents [can't set their own](https://code.claude.com/docs/en/sub-agents#choose-the-subagent-scope).

## What it needs

Needs Node 18 or later and git on `PATH` (on Windows, Git for Windows).

- The install command needs Claude Code 2.1.292 or later.
- The plugin has not been tested on Windows.
- It adds a tenth to two tenths of a second to each file read and edit, message and shell command: in all your projects, set up or not, if you [installed it for yourself](#install); only in that project if you [installed it for a cloned one](#if-you-cloned-a-set-up-project). Its refusals act only on its own agents.
- The lead runs on Claude Opus and the other agents on Claude Sonnet. Several agents use more of your plan's allowance than one session does. Where your organization doesn't allow Opus, Claude Code uses a model it does.
- Checks run with your project's own test runner. A project with none gets Cucumber features (tests written in plain sentences), which need a newer Node than the plugin does: current Cucumber runs on Node 22, 24, or 26 and later.

## Install

If you cloned a project that is already set up, skip this and see [If you cloned a set-up project](#if-you-cloned-a-set-up-project).

This adds this repository as a marketplace (a place Claude Code installs plugins from) and installs the plugin:

```sh
claude plugin install leading-projects --marketplace https://github.com/WeMakeGood/leading-projects
```

The commands on this page are for a terminal with the `claude` command; with only the VS Code extension, type `/plugins` in its prompt box, add `https://github.com/WeMakeGood/leading-projects` on the **Marketplaces** tab, then click **Install** on `leading-projects` and choose **Install for you**.

## Start a project

Setting up adds a `plan/` folder, entries in `.claude/settings.json` that turn the plugin on and start sessions as the lead at high effort, and a note in `.claude/rules/`. It overwrites nothing. The agents commit their work to the project's git repository; if the folder isn't one yet, you are asked whether to make it one.

1. Open Claude Code in the project's folder, new or existing, and trust the folder.
2. Send this:

   ```text
   Set this project up with leading-projects.
   ```

3. When that is done, quit Claude Code and start it again there, or in VS Code start a new session. In a terminal, `/clear` isn't enough.

The new session is the lead, unless the project already names an agent of its own. Tell it what you want built, or hand it what you have, such as notes of a conversation or a project already under way. `claude --agent claude` starts an ordinary session.

So that compaction, and what it can lose, comes later, setup also raises the compaction size, `autoCompactWindow`, from about 400,000 tokens (pieces of text a model counts) to 700000, unless the project has its own agent or size. Long conversations are then likely (not measured) to use more of your plan's allowance. This reaches everyone working in the project's folder, and subagents, up to what the model holds, even over `/autocompact`; the same key in `.claude/settings.local.json` gets you your own size back.

Once what setup wrote in `.claude/` is committed, teammates' sessions start as the lead too. Without the plugin theirs are ordinary ones that offer to install it, but still at high effort and the larger size.

## Update

Automatic updates are off until a team turns them on for its project. Everyone on a project should be on the same version, so this is done once for the project, not by each person:

- **In a terminal:** open Claude Code in the project's folder, type `/plugin`, open the **Marketplaces** tab, choose `leading-projects`, then **Turn on auto-update** (**Enable auto-update** in some versions).
- **With only the VS Code extension:** there is no switch for this, so ask Claude to add `"autoUpdate": true` to the `leading-projects` entry under `extraKnownMarketplaces` in the project's `.claude/settings.json`.

Either way, commit `.claude/settings.json`: that is what brings it to the whole team. Then start a new session.

From then on, a new version is fetched within about ten minutes of your first message in a session. It is used from your next session, or after `/reload-plugins`.

To update by hand, which in a team that leaves automatic updates off everyone does when the team moves to a new version:

```sh
claude plugin marketplace update leading-projects
claude plugin update leading-projects@leading-projects
```

Run both, since the second alone finds nothing new, then start a new session: one already open goes on with the hooks it started with. With only the VS Code extension, in `/plugins` click the refresh icon on the **Marketplaces** tab, then update on the plugin's row.

[What is new](plugin/whats-new.md) says what has changed. When you start a session as the lead on a newer version, the lead tells you what is new, once.

An update can bring forms or settings that a project set up earlier lacks, so one person then asks for setup again in each set-up project ("Set this project up with leading-projects.") and sees that what it adds is committed; it overwrites nothing, and says which forms there differ from the new ones. Someone who has just cloned a project doesn't do this.

## Go back to an earlier release

Going back needs the `claude` command, also if you otherwise use only the VS Code extension ([how to get it](https://code.claude.com/docs/en/setup)). Start in your home folder, as written: removing the marketplace inside a set-up project takes the plugin out of the settings your team shares.

List the releases:

```sh
cd ~
git ls-remote --tags https://github.com/WeMakeGood/leading-projects
```

Then, with the number after `--v` in the release you want in place of `{version}`, install it, which gives you the plugin in all your projects:

```sh
cd ~
claude plugin marketplace remove leading-projects
claude plugin install leading-projects --marketplace https://github.com/WeMakeGood/leading-projects#leading-projects--v{version}
```

To return to the latest release, run `cd ~` and the `remove` line again, then the command under [Install](#install).

## Remove

### From your computer

```sh
cd ~
claude plugin marketplace remove leading-projects
```

This uninstalls the plugin too. Starting in your home folder leaves a team's shared settings alone. With only the VS Code extension, turn off the plugin's switch in `/plugins`, choosing **Disable for me** where asked.

Removing it leaves the notes on how far each comparison got, in `leading-projects/` in Claude Code's own folder (`~/.claude`, unless you have moved it). They hold none of your words, and you can delete them.

### From a project

Delete only what setup added, which it listed when it ran. In `.claude/settings.json` that can be the `leading-projects@leading-projects` entry under `enabledPlugins`, the `leading-projects` entry under `extraKnownMarketplaces`, `agent` set to `leading-projects:lead`, `effortLevel` set to `high`, and `autoCompactWindow` set to `700000`. Leave any value that was there before, or that differs from these. Delete `.claude/rules/leading-projects.md` too. The `plan/` folder is yours to keep.

In a team's project, you can instead turn the plugin off for yourself alone, from the project's folder:

```sh
claude plugin disable leading-projects@leading-projects --scope local
```

## If you cloned a set-up project

A project is set up if it has the file `.claude/rules/leading-projects.md`. In its folder, run only this command, then start a new session there. It's fine to run if you already have the plugin, for yourself or for another project. Don't install the plugin another way, and don't set the project up again.

```sh
claude plugin install leading-projects --marketplace https://github.com/WeMakeGood/leading-projects --scope project
```

With only the VS Code extension, trust the folder, type `/plugins` in its prompt box, click **Install** on `leading-projects` and choose **Install for this project**; if it isn't listed, add `https://github.com/WeMakeGood/leading-projects` on the **Marketplaces** tab first. Then start a new session.

## License

[Apache-2.0](LICENSE).
