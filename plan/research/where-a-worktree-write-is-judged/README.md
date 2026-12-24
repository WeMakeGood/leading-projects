# Where a write in a git worktree is judged

For the hook's two refusals, of [a tick by hand](../../components/plugin/README.md#the-hook-refuses-an-agents-edit-that-ticks-a-box-and-names-the-way-through) and of [another role's file](../../components/plugin/README.md#the-hook-refuses-an-agent-a-file-its-role-doesnt-write-and-leaves-files-outside-the-project-alone), and for [where `tasks.mjs` finds the project](../../components/plugin/README.md#tasksmjs-finds-the-project-from-the-current-folder-a-parent-folder-or-lp_root).

Tried: real `claude` sessions, and the hook given one event for each place a file can be, each on a plugin without the worktree rule and on one with it. The rule, which the plugin has, makes the hook read git's own record of the repository's worktrees and place each file from the worktree it is in, and makes `tasks.mjs` stop searching at the top of a worktree. In the saved outputs, `as it is` is the plugin without the rule, and `proposed` is with it.

## What a hook is given

On Claude Code 2.1.325 ([output](outputs/as-it-is.txt)):

| The builder works in a worktree because | `CLAUDE_PROJECT_DIR` | `cwd` and `file_path` |
| --- | --- | --- |
| the Agent tool gave it one (`isolation`) | the project | the worktree |
| the session entered one (`EnterWorktree`) | the project | the worktree |
| the session was started with `--worktree`, or in a worktree beside the project | the worktree | the worktree |
| it writes into one beside the project, from a session in the project | the project | `cwd` the project, `file_path` the worktree |

## What gets through

| Case | Without the rule | With it ([output](outputs/proposed.txt)) |
| --- | --- | --- |
| Tick and plan page written by the builder in a worktree of its own | written | refused |
| The same after `EnterWorktree` | written | refused |
| The same into a worktree beside the project | written | refused |
| The same where the project is a folder of the repository | written | refused |
| Session started in the worktree | refused | refused |
| `check` in a worktree whose branch has no plan | ticks the main checkout's box, on the main checkout's code | says there is no project; nothing is touched |

Without the rule the hook also refuses the builder `src/app.js` in a worktree named `tests`, because the name is read as part of the path. With it, the file is written.

With the rule, another repository, a clone, a plain copy of a worktree and a submodule are judged as without it ([output](outputs/cases.txt)). One write takes about 2 ms longer with 20 worktrees, in a hook that takes about 75 ms; no git command is run. If git's record of a worktree can't be read, the hook fails, says so and lets every write through, the main checkout's included.

Claude Code itself refuses an isolated agent's write into the main checkout, so a builder in a worktree can't tick the main lists with `Write` or `Edit`.

## Not tried

A worktree made by a `WorktreeCreate` hook without git, Windows, and a repository with a remote, where Claude Code [branches a new worktree from the remote's default branch](https://code.claude.com/docs/en/worktrees#choose-the-base-branch) unless `worktree.baseRef` is `head`.

## Left out

Dropping a leading `.claude/worktrees/{name}/` from the path is one line. It misses a worktree anywhere else, and a project that is a folder of its repository, whose worktrees are outside the project's folder.
