---
status: accepted
date: 2026-12-22
decision-makers: architect
---

# Keep the plugin's scripts and hooks in Node, and tell the person installing it that they need Node

## Context and Problem Statement

The decision, first. The scripts and hooks stay in Node, as they are, and the gap that matters for a public user is closed: a hook that can't find Node does nothing without a word, so the plugin says that it needs Node 18 or later on `PATH` where a person installing it reads it, the setup step stops and says how to get Node when `node` isn't found, and every hook stays in exec form (`"command": "node"` with `args`), which fails open on every platform.

No runtime comes with Claude Code. None of the install methods (the native installer, Homebrew, WinGet, apt, dnf, apk, npm) puts Node, Python or a shell on the machine, and only npm needs Node to be there already. So every choice asks the user to have something, apart from a mod, which covers only part of what the plugin runs. The question is which choice asks the least, fails most gently, and reads best.

Node asks for one thing, under one name, on every platform: `node`, which Claude Code's hooks reference uses for its own exec-form examples because "`node.exe` is a real binary" and "works on every platform". Python is not reliably there either. macOS's `/usr/bin/python3` is a stand-in until the Command Line Tools are installed, and on Windows `python` and `python3` open the Microsoft Store by default. Anthropic's own Python plugins carry a shell wrapper to find a working interpreter: 712 lines in one of them. That wrapper needs a POSIX shell, which native Windows has only with Git for Windows, now optional.

The question: what language should the plugin's scripts and hooks be written in, so that they work out of the box for a public user, fail open when the runtime is missing, and stay readable by the architect? A project's own checks, such as `npx cucumber-js`, belong to that project and are not part of this question.

### What each install method guarantees

From [Advanced setup](https://code.claude.com/docs/en/setup) and [Hooks reference](https://code.claude.com/docs/en/hooks), read 2026-12-22, and the prototype below.

| Install | Node | Python | POSIX shell |
| :- | :- | :- | :- |
| Native installer, macOS | No | No (a stand-in that offers the Command Line Tools) | Yes, the system's |
| Native installer, Linux and WSL | No | No; whatever the distribution has | Yes; Alpine needs `bash` added |
| Native installer, native Windows | No | No (a Store shortcut) | Only with Git for Windows, which is optional |
| Homebrew, WinGet, apt, dnf, apk | No | No | As the system |
| npm | Yes, 18 or later, because npm needs it | No | As the system |

- "The npm package installs the same native binary as the standalone installer … The installed `claude` binary does not itself invoke Node." (Advanced setup, Install with npm.)
- The listed dependencies are ripgrep, "usually included", and Git, "optional". On Alpine, "Claude Code itself requires `bash` or `zsh`". (Advanced setup.)
- Native Windows: "Installing Git for Windows is optional. It provides Git Bash". Without it, "Claude Code runs shell commands via the PowerShell tool". (Advanced setup, Install on native Windows.)
- What runs a hook: with `args` set (exec form, which the plugin uses), "Claude Code resolves `command` as an executable on `PATH` and spawns it directly"; there's no shell. Without `args`, the command goes to "`sh -c` on macOS and Linux, Git Bash on Windows, or PowerShell when Git Bash isn't installed". (Hooks reference, Exec form and shell form.)
- What a missing runtime does: a hook that "fails to start" is a non-blocking error and "the action proceeds", unless the hook sets `onFailure` to `"block"`. On Windows without Git Bash, a shell-form `PreToolUse`, `PermissionRequest` or `PreSkillShellCommand` hook that fails "can instead block the action". (Hooks reference, Exit code output; Failed hooks on Windows without Git Bash.)
- macOS: `/usr/bin/python3` "links to a usually older and incomplete version of Python provided by and for use by the Apple development tools, Xcode or the Command Line Tools for Xcode" ([Using Python on macOS](https://docs.python.org/3/using/mac.html)). Without those tools it offers to install them.
- Windows: running `python.exe` opens a shortcut "to the latest version of the community's package published in the Microsoft Store"; run with arguments it returns an error code ([Python on Windows FAQ](https://learn.microsoft.com/windows/python/faqs)).

### What the prototypes showed

In [plan/research/script-runtime/](../../research/script-runtime/README.md), with the commands and the output as run.

- **A clean Linux machine with only the native install** (Debian slim, Claude Code 2.1.356): on `PATH` were `sh`, `bash` and `perl` from the image, and no `node`, `python3`, `bun`, `deno`, `jq` or `git`. The install added one 335 MB binary.
- **Hooks in exec form.** With `node` and `python3` missing, both hooks failed to start, logged as `Executable not found in $PATH: "node"` and `status code 1`, the non-blocking kind. Nothing reached the person outside the debug log. The `sh` hook ran.
- **The runtime inside Claude Code isn't offered to plugins.** The binary is a Bun single-file executable: it carries `Bun v1.5.0`, `/$bunfs/root` and `BUN_BE_BUN`. Asked with `BUN_BE_BUN=1` to run a JavaScript file, in the shell and from a hook, it answered as Claude Code and ran nothing.
- **Mods run without any runtime.** The write guard's rule, written as a mod with three tests, passed under `claude plugin test` on the same machine with no Node and no Python.

### What Anthropic's plugins and widely used community plugins use

Read 2026-12-22 from shallow clones.

- **[anthropics/claude-plugins-official](https://github.com/anthropics/claude-plugins-official)**, 43 plugins and 14 external ones.
  - Hook commands are 14 `sh`, 12 `bash` and 4 `python3`. Most of the `sh` and `bash` ones start Python.
  - security-guidance runs every hook through `sg-python.sh`, a 712-line bash wrapper. It tries `python3`, `python` and `py -3`, and skips the Windows Store stand-in. Its README asks for "Python 3.8+ on `PATH`".
  - claude-security does the same with `hooks.sh`, which tells the person when no Python 3.9 or later is found. Its `--tui` "needs Node.js 18 or newer".
  - hookify calls `python3` directly and asks for Python 3.7 or later.
  - receipts and session-report run `node {script}.mjs` from their skills.
  - theme-examples and code-modernization are TypeScript mods.
  - The discord, telegram, fakechat and imessage servers run with `bun`, and their READMEs list Bun as a prerequisite.
- **[anthropics/skills](https://github.com/anthropics/skills)**: 74 Python files and 4 JavaScript files.
- **[anthropics/claude-code](https://github.com/anthropics/claude-code)**: its plugins now live in claude-plugins-official. Its `mods/` folder holds the source of built-in mods, in JavaScript and TypeScript.
- **[obra/superpowers](https://github.com/obra/superpowers)** (about 342,000 stars): one `SessionStart` hook, a bash script. A file that is both a batch file and a shell script, `run-hook.cmd`, starts it and finds Git Bash on Windows.
- **[thedotmack/claude-mem](https://github.com/thedotmack/claude-mem)** (about 124,000 stars): Bun and Node. Its hooks are `sh -c` lines that look for `bun`, and for `node` under nvm, Homebrew and `~/.local/bin`.
- **[wshobson/agents](https://github.com/wshobson/agents)** (about 44,000 stars): its few hooks are shell scripts.
- **[EveryInc/compound-engineering-plugin](https://github.com/EveryInc/compound-engineering-plugin)** (about 27,000 stars): its skills' scripts are mostly Python and shell, with a few in Node.
- **[disler/claude-code-hooks-mastery](https://github.com/disler/claude-code-hooks-mastery)** (about 4,000 stars): Python hooks started with `uv run`.

So there's no single practice. Python is the most common by file count, and it comes with a wrapper wherever it has to work on Windows. Small hooks are shell. Node and Bun are used where the authors write JavaScript. Anthropic's documentation is the one place that recommends a form: `node` in exec form. It is also the only runtime that Claude Code [installs package dependencies for](https://code.claude.com/docs/en/plugins/loading) when it caches a plugin (npm or Bun lockfiles); Python dependencies are left to the plugin.

## Decision Drivers

* Works for a public user on macOS, Linux, WSL and native Windows, with and without Git Bash, with as little to install as possible
* When the runtime is missing, every hook lets the action through and the person is told what to install; no hook blocks on its own failure
* The architect can read and review every line
* Stays small: about a dozen short files, no dependencies to install
* Tested offline, the same way on every platform
* The same code runs from a hook and from a command: the agents run `setup`, `report` and `check` through the Bash tool, and a person can run the same command in a terminal

## Considered Options

* Node
* Python
* POSIX shell
* A compiled binary, or a runtime bundled with the plugin
* Bun or Deno
* A mod: JavaScript that Claude Code runs in its own process

## Decision Outcome

Chosen option: "Node", decided by the architect on 2026-12-22, with setup stopping where Node is missing. The reason: Node is the one runtime asked for under one name on every platform Claude Code supports (a real executable on Windows, and exec-form hooks that fail open even without Git Bash), Anthropic's hooks reference recommends this form, and the architect reads it. The code already exists, so nothing is rewritten.

What holds:
- The plugin's scripts and hooks are Node, with no dependencies: they use only Node's built-in modules, so nothing is installed with the plugin.
- Every hook stays in the direct `"command": "node"` form with `"args": [...]` and no `onFailure`, so a missing Node lets every action through on every platform.
- The plugin's README and its marketplace description say "Needs Node 18 or later and git on `PATH` (on Windows, Git for Windows)", where an installer reads it. Git is named because installing from the public repository needs it.
- Ticking a box on Windows needs Git for Windows, because checks run in its `sh` ([which shell runs a check](which-shell-runs-a-check-on-windows.md)); the hooks and setup don't.
- The setup step in `SKILL.md` checks for `node`. When it is missing, setup stops and tells the person how to install Node 18 or later. Setup is the first thing anyone runs, so a missing Node shows up there as a plain message instead of a shell error.

### Consequences

* Good, because nothing is rewritten: `hook.mjs`, `tasks.mjs` and `setup.mjs` stay as they are
* Good, because `node` is one name on every platform, where Python is `python3`, `python` or `py -3` and needs a wrapper to find
* Good, because exec form needs no shell, so it doesn't depend on Git Bash on Windows, and a missing `node` fails open there too
* Good, because the scripts run the same from a hook, from an agent's Bash command and from a terminal, and this repository's checks already run them under Node
* Bad, because a user without Node must install it. No Claude Code install method provides it, apart from the npm one, which needs it already
* Bad, because while Node is missing, the hooks do nothing, and only the debug log says so. The person is told at setup, and an agent's first `node` command fails where it can be seen, but a session started without setup gets no warning
* Bad, because a project whose test runner isn't Node installs one more thing

## Pros and Cons of the Options

### Node

* Good, because the hooks reference uses `"command": "node"` in exec form for its examples and says "The `node` plus script-path pattern works on every platform because `node.exe` is a real binary"
* Good, because Claude Code installs a plugin's npm or Bun dependencies when it caches the plugin. The plugin has none, but the support is there if it ever needs one
* Good, because the code exists and the architect reads it easily
* Bad, because it is not on any machine by default, and no Claude Code install method puts it there
* Bad, because when it's missing a hook is silent; the prototype showed only a debug-log line

### Python

* Good, because it is the most common language in Anthropic's own plugins and skills by file count
* Good, because many Linux desktop systems have it, since their own tools use it. That's an inference: the slim image in the prototype had none
* Bad, because it is not reliably there either: on macOS it's a stand-in until the Command Line Tools are installed, and on Windows it's a Store shortcut that returns an error when given arguments
* Bad, because the command differs by platform (`python3`, `python`, `py -3`), so Anthropic's plugins start it through a shell wrapper, 712 lines in security-guidance. A wrapper needs a POSIX shell, which native Windows has only with Git for Windows
* Bad, because a wrapper runs in shell form. On Windows without Git Bash, a shell-form `PreToolUse` hook that fails can block the action unless `onFailure` is `"continue"` (Claude Code 2.1.295 or later), which goes against the rule that no hook blocks on its own failure
* Bad, because every script would be rewritten in a language the architect reads less easily

### POSIX shell

* Good, because macOS, Linux and WSL always have `sh`, and the prototype's `sh` hook ran on a bare machine
* Good, because it is what most small hooks in Anthropic's and the community's plugins use
* Bad, because native Windows has it only with Git for Windows, which Claude Code now calls optional, and without it the hook runs in PowerShell
* Bad, because the work is parsing Markdown lists, links and anchors, reading hook input as JSON, and running and reading checks. Shell has no JSON parser (`jq` isn't installed by default; the prototype had none), and the hash tool's name differs between macOS (`shasum`) and Linux (`sha256sum`)
* Bad, because it would be longer and harder to read and to test than the Node it replaces

### A compiled binary, or a runtime bundled with the plugin

* Good, because nothing needs to be installed: the binary runs as it is
* Bad, because the plugin must ship one build for each platform Claude Code supports (eight, by the npm package's list), or a runtime tens of megabytes in size, and a pipeline to build them
* Bad, because a public user and the architect can't read a binary in the repository, which works against the plugin's aim of being small, readable files that can be reviewed
* Bad, because a marketplace plugin carrying executables is harder to trust and review. claude.ai and Cowork don't install a plugin with a top-level `bin/` folder

### Bun or Deno

* Good, because both run the same JavaScript and TypeScript, and Anthropic's chat-server plugins use Bun
* Bad, because they fail the same way Node does when missing, and fewer users have them
* Bad, because the Bun inside Claude Code isn't offered to plugins: the prototype's `BUN_BE_BUN=1` run did nothing

### A mod: JavaScript that Claude Code runs in its own process

* Good, because it needs nothing installed: the prototype's guard and its tests ran under `claude plugin test` with no Node and no Python
* Good, because it is JavaScript the architect reads, and a hook that throws is skipped, so it fails open by default ([React to events](https://code.claude.com/docs/en/plugins/mods/events))
* Good, because it has events for what the hooks do (`tool.call` with the calling agent's id, and `agent.spawn` for an agent starting)
* Bad, because it covers only what Claude Code runs on an event or as a mod's own command or tool. `setup`, `report` and `check`, which the agents now run through the Bash tool, would either become mod commands that no terminal or CI job can run, or stay scripts that still need a runtime: Node plus a mod, two ways to keep up
* Bad, because more things turn it off than turn off hooks: `--safe-mode`, `--bare`, `disableAllHooks`, an organization's `allowManagedModsOnly`, and WSL sessions in the Desktop app ([Mods overview](https://code.claude.com/docs/en/plugins/mods/overview)). Where the built-in guard loads (Team and Enterprise logins), a user-installed mod's handlers for the settings-hook events don't run
* Bad, because it needs Claude Code 2.1.287 or later, and its API is new: many of its documented behaviours are tied to recent versions. Anthropic's plugin directory has extra rules for a plugin that ships a mod
* Bad, because the hooks would be rewritten against a different API, and neither the guard nor the start context is tried as a mod in a live session

## More Information

Prototypes: [plan/research/script-runtime/](../../research/script-runtime/README.md), with the Dockerfile, the probe plugin, the probe mod, the commands and the output as run.

Sources, read 2026-12-22:
- Claude Code, [Advanced setup](https://code.claude.com/docs/en/setup): install methods, dependencies, native Windows and Git Bash, the npm package and Node
- Claude Code, [Hooks reference](https://code.claude.com/docs/en/hooks): exec form and shell form, the Windows note on `node.exe`, non-blocking errors, `onFailure`, failed hooks on Windows without Git Bash
- Claude Code, [Plugin manifest reference](https://code.claude.com/docs/en/plugins-reference) and [Plugin loading](https://code.claude.com/docs/en/plugins/loading): `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}`, the automatic install of Node package dependencies
- Claude Code, [Mods overview](https://code.claude.com/docs/en/plugins/mods/overview), [React to events](https://code.claude.com/docs/en/plugins/mods/events), [Mods reference](https://code.claude.com/docs/en/plugins/mods/reference), [Test a mod](https://code.claude.com/docs/en/plugins/mods/test), [Manage mods for your organization](https://code.claude.com/docs/en/plugins/mods/admin)
- Python, [Using Python on macOS](https://docs.python.org/3/using/mac.html); Microsoft, [Python on Windows FAQ](https://learn.microsoft.com/windows/python/faqs)
- The repositories listed under "What Anthropic's plugins and widely used community plugins use"; star counts from the GitHub API on the same day
