# What a person gets on a clone, on a computer without the plugin

For [how a clone gets the plugin](../../questions/decided/how-a-clone-gets-the-plugin.md).

```
node clones.mjs
```

It needs the `claude` CLI, `git` and `python3`, on macOS or Linux, and takes a few minutes. It costs nothing and leaves your Claude settings alone: each made-up computer has its own temporary home and settings folder, the public repository is a git repository served from this machine, and model requests go to a stand-in that answers with who was asked. `screen.py` drives the interactive sessions. The last run is in [outputs/clones.txt](outputs/clones.txt), with Claude Code 2.1.325.

| Case | What it tries | What it showed |
| --- | --- | --- |
| A | Settings enable the plugin and name the lead, no marketplace | An ordinary session every time, with nothing said. The header says `@leading-projects:lead` all the same, and `/plugin` lists no errors |
| B | The same, naming the marketplace | Trusting the folder adds the marketplace to the computer but installs nothing. The session is ordinary; `/plugin`'s Errors tab and `claude -p` name the install command; the start screen doesn't. After the command, the next session is the lead |
| C | The command, before the folder was ever opened | `install {plugin}@{marketplace}` fails; `install {plugin} --marketplace {address}` works, and the first session is the lead |
| D | That one command with no marketplace named | Works the same. A git worktree of the clone is covered; a second clone needs the command again |
| E | A person who has a marketplace of that name from a local folder | They keep theirs, their lead starts, and the Errors tab has a line about the mismatch |
| F | A copy of the plugin committed in `.claude/skills/` | No command: the first session is ordinary, the second is the lead |
| G | What Claude Code records about where a marketplace came from | The address for one added from an address, the folder's path for one added from a folder |
| H | The ordinary session runs the command with its own Bash tool, the command allowed in advance | It installs, and the next session is the lead |

The input box is labelled `leading-projects:lead` only in sessions that really are the lead.

The install command rewrites `.claude/settings.json` in its own layout and key order, keeping every value. `clones.mjs` writes the file that way already, so its runs show no change.

## Where the note goes

For [where setup's note goes](../../questions/decided/where-setups-note-goes.md). `where-the-note-goes.mjs` runs `setup.mjs`, puts its block where each option would, and records which of the project's own instructions, and whether the block, reach a session on a clone. It takes the block from a `CLAUDE.md`, so it needs a `setup.mjs` that writes it there. The plugin's writes a rules file instead, so the script doesn't run against the plugin as it is. Its run is in [outputs/where-the-note-goes.txt](outputs/where-the-note-goes.txt).

| What it tries | What it showed |
| --- | --- |
| A `CLAUDE.md` block in every project | Where a project relied on `AGENTS.md`, wherever the file was, it stopped being read |
| Block in `CLAUDE.md`, else the top `AGENTS.md` | Nothing lost. Not given to someone with their own `CLAUDE.local.md` in an `AGENTS.md` project, and gone once a `CLAUDE.md` without the import is added |
| Block in `.claude/rules/leading-projects.md` | Given in every project, nothing lost; kept when a `CLAUDE.md` is added; not given to the reader; given in a folder never trusted |
| Git ignores `.claude/` | A clone has no settings in any case, and no rules file |

Not tried: any other coding tool. [What a real session does](../what-a-real-session-does/README.md) with the note in a rules file is tried apart.

## What neither run tries

A repository on a real public host, the desktop app, VS Code, a cloud session and Windows. The stand-in can show only that the block reaches an ordinary session, and that the command runs from one; what a real model does with the note is in [what a real session does](../what-a-real-session-does/README.md). What auto mode or a permission prompt does with the command isn't tried either: case H allows it in advance.
