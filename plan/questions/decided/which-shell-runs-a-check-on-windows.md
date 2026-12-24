---
status: accepted
date: 2026-12-22
decision-makers: architect
---

# Run checks on Windows in the `sh` that comes with Git for Windows

## Context and Problem Statement

A box is ticked only by `tasks.mjs`, which runs the statement's `Check:` command through `sh`. Claude Code runs on native Windows [with or without Git for Windows](https://code.claude.com/docs/en/setup#set-up-on-windows). Without it there is no `sh`. With it, a [default install](https://github.com/git-for-windows/build-extra/blob/main/installer/install.iss) puts `git` on `PATH` and leaves `sh` off, so a script started from Claude Code's [PowerShell tool](https://code.claude.com/docs/en/tools-reference#powershell-tool), the primary shell for claude.ai and Console accounts, is expected not to find it. That is inferred: nothing here has run on Windows.

The question: which shell runs a check on Windows?

## Decision Drivers

* A check means the same on every system, so a box ticked on one person's machine doesn't clear on another's
* [Native Windows works, with and without Git Bash, with as little to install as possible](what-the-plugins-scripts-are-written-in.md)
* Nothing locks anyone out: what is missing is said, with the way through
* No dependencies to install with the plugin

## Considered Options

* A. The `sh` of Git for Windows, which the script finds for itself
* B. The system's own shell, as npm scripts use
* C. Leave the script's `sh` as it is, and require it on `PATH`

## Decision Outcome

Chosen option: "A", chosen by the architect, because the `sh` that comes with git works, and a reasonably set-up computer has it. Checks are already written for `sh`, the blank form's own check among them; a team on different systems ticks the same boxes; and the plan is shared through git, which on Windows usually means Git for Windows, `sh` included.

What holds is [on the list](../../components/plugin/README.md#tasksmjs-runs-checks-on-windows-in-git-for-windows-sh-and-setup-says-when-there-is-none). In short:

* Ticking a box on Windows needs Git for Windows. The hooks and setup don't.
* With no shell, nothing is run, ticked or cleared, and it says to install Git for Windows.
* The plugin's README says so.

### Consequences

* Good, because one command means the same everywhere, and no check has to be rewritten
* Good, because a default Git for Windows install is enough, whichever of Claude Code's shell tools starts the script
* Bad, because a Windows user without Git for Windows must install it before anything is ticked, though Claude Code runs without it
* Bad, because the lookup relies on where Git for Windows keeps its files
* Bad, because it is unproven on Windows until [the trial](../../research/checks-on-windows/README.md#the-trial-that-needs-windows) is run there

## Pros and Cons of the Options

### A. The `sh` of Git for Windows, which the script finds for itself

Built, and checked against stand-ins for Git with no Windows behind them; [the probe](../../research/checks-on-windows/README.md#the-trial-that-needs-windows) tries it on Windows. GitHub Actions does the same for [`shell: bash` on Windows](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstepsshell), as Claude Code does for its [shell-form hooks](https://code.claude.com/docs/en/hooks#exec-form-and-shell-form).

* Good and bad: as under Consequences

### B. The system's own shell, as npm scripts use

`/bin/sh`, and `cmd.exe` on Windows, which is [npm's default](https://docs.npmjs.com/cli/v11/using-npm/config#script-shell). Not tried: there is no `cmd.exe` here.

* Good, because Node is all anyone needs, with or without Git
* Good, because a plain call such as `npx cucumber-js …` or `npm test` is written the same in both
* Bad, because anything beyond that is written for one system: quoting, `VAR=1 command`, `./script.sh`, `grep`. A check written on a Mac can fail on a teammate's Windows machine and clear the box there
* Bad, because the blank form's default check, which fails a run with no scenarios, is `sh` and would have to be rewritten. It fails to parse in PowerShell (tried); `cmd.exe` has no `$(…)` either

### C. Leave the script's `sh` as it is, and require it on `PATH`

On Windows that means working in WSL, or installing Git with its "optional Unix tools" added to `PATH`. Not tried.

* Good, because there is no lookup to write or keep
* Good, because WSL behaves as Linux does, and Claude Code [supports it](https://code.claude.com/docs/en/setup#set-up-on-windows)
* Bad, because a default native Windows setup can't tick a box
* Bad, because the Git choice is not the default, and its installer warns that it replaces Windows's own `find` and `sort`

## More Information

[Prototypes](../../research/checks-on-windows/README.md): what was tried, what was only read, and the trial that needs Windows.

A shell shipped inside the plugin, as some package managers do, was left out: it is the dependency [the scripts' language](what-the-plugins-scripts-are-written-in.md) was chosen to avoid.

Decided 2026-12-22 by the architect.
