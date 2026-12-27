# Can a hook tell what a shell command changed?

Tested on macOS (APFS, M2 Max), Node 26.13, git 2.56, Claude Code 2.1.358 and 2.1.325, with a stand-in for the
model, at no cost. "Docs" means stated by the source linked, "test" means a script here showed it, "inferred" is
my reading.

## The answer

**Yes, by the hook's own look, not by what Claude Code offers.** Before and after each command, note the size,
times, file number and content of only the files the reading lock covers.

- **What changed:** right in every case tried but one, a command that goes on in the background.
- **Delay:** about 165 to 185 ms on each shell command, of which 160 is starting Node twice. Each look is 1 to
  11 ms where the tasks' `Where:` lines cover a few hundred files, even in a project of 80,000.
- **Blame:** it can't know who changed a file, only that it changed while the command ran. In this project's
  records another agent's file-tool write to a file the role would be looked at for fell inside 1.2% of builders'
  commands, 3.0% of verifiers' and none of project managers'. The hook could take those out (inferred). Other
  agents' shell writes and the person's edits it couldn't, and I couldn't count them.

Claude Code's own list of changed files can't carry the check: a plugin can't turn it on.

## 1. Which files changed

### Claude Code's own list

A `PostToolUse` hook on `Bash` can get
[`tool_response.bashEditDiff`](https://code.claude.com/docs/en/hooks#bash), which the docs call "best effort and
in public beta" and say not to use "to enforce a policy" (`builtin.mjs`):

- **When it is there** (docs, test): with `CLAUDE_CODE_BASH_EDIT_DIFF=1` in the shell, or
  [`bashEditDiffEnabled`](https://code.claude.com/docs/en/settings-reference#basheditdiffenabled) in the person's
  own or managed settings; a project's settings can't turn it on, by either name. With neither, the docs give it
  only in auto and bypass modes where Claude Code tells Claude to edit through the shell; under the stand-in,
  bypass alone gave none. In the records of real sessions it was rare (agents' records don't keep the field).
- **Listed** (test): changed, new, deleted and moved files, one changed again, one committed in the same command,
  what a merge or checkout brought in.
- **Not listed** (test): anything by a command that fails, a background command, a file git ignores, a change in
  another worktree.
- **Others' changes** (test): the person's and the session's appeared in an agent's list, marked `shared` when
  another command ran at the same time.

### The hook's own look

`compare.mjs`, each case in a new repository that already holds an uncommitted change and an untracked file.
"miss" is a changed file not listed; "extra" is a file listed whose content is as before.

| Command | git status | status, sizes and times, HEAD | git tree | stat of covered files | covered, with content |
| :- | :- | :- | :- | :- | :- |
| Clean file, new, deleted, moved | ok | ok | ok | ok | ok |
| A file already changed or untracked, changed again | **miss** | ok | ok | ok | ok |
| Changed and committed; merge; checkout | **miss** | ok | ok | ok | ok |
| A file git ignores | **miss** | **miss** | **miss** | ok | ok |
| Changed and put back; rewritten with the same text | ok | ok | ok | extra | ok |
| Formatter rewrites everything unchanged | ok | extra | ok | extra | ok |
| Same length, old modification time put back | ok | ok | ok | ok | ok |
| The command fails after changing | ok | ok | ok | ok | ok |
| Goes on in the background | **miss** | **miss** | **miss** | **miss** | **miss** |

- "git tree" writes a tree through a copy of the index, as tools that keep a
  [shadow repository](https://docs.cline.bot/core-workflows/checkpoints) after each tool use do. It adds objects
  to the repository.
- `git status` [lists no ignored files](https://git-scm.com/docs/git-status) unless asked.
- The times that catch a change are those [git itself compares](https://git-scm.com/docs/racy-git). The change
  time can't be set back by a program; on a file system with coarse times a same-size rewrite can slip through.
- A merge or checkout an agent runs is listed as its change, in every way. It did change the files, but the work
  is someone else's.
- The hook runs after a failing command only if it is also on
  [`PostToolUseFailure`](https://code.claude.com/docs/en/hooks#posttoolusefailure) (docs, test).
- Not tried: [`FileChanged`](https://code.claude.com/docs/en/hooks#filechanged). By the docs it watches named
  files whoever writes them, its input names no agent or command, and it has no way to tell a model anything.

## 2. What it costs

`timing.mjs`, warm, median of 7, on a machine also running other agents. Time added is "before" plus "after" plus
two hook starts. Starting a hook that does nothing takes **80 ms**; the plugin would start one before and one
after **every** shell command in the session, whoever runs it.

| Look before / after, ms | 300 files | 50,000 files and 30,000 ignored |
| :- | :- | :- |
| git status | 13 / 7 | 85 / 85 |
| status, sizes and times, HEAD | 11 / 11 | 102 / 90 |
| git tree | 17 / 23 | 106 / 143 |
| stat of every file (not `node_modules`) | 1 / 1 | 182 / 202 |
| stat of covered files (340) | 1 / 1 | 1 / 1 |
| covered, with content (340) | 6 / 6 | 10 / 11 |
| stat, a `Where:` naming all of `src/` | 1 / 1 | 214 / 211 |
| content, a `Where:` naming all of `src/` | 6 / 6 | 1578 / 1547 |

- Working out what is covered, from 100 tasks and 40 design pages: 2 to 3 ms. In this repository it is 28 files.
- The last row reads every file at every look. Keeping each file's hash beside its size and times, and reading it
  again only when those change, should bring it near the stat row (inferred, not built).
- The look before has to be kept for the look after: 24 KB for 340 files, 3.8 MB for 50,000.

## 3. Whose change it was

`records.mjs`, this project's own session records, with hundreds of commands or more for each role. A window
runs from the command's call to its result.

| | builder | verifier | project manager |
| :- | :- | :- | :- |
| Another wrote, with a file tool, a file the role is looked at for | 1.2% | 3.0% | 0% |
| The same, commands over 30 s | 5.0% | 7.2% | |
| Another agent's shell command ran meanwhile (it may have written nothing) | 33% | 35% | 32% |

- "Looked at for" follows the guard's roles: a builder outside `plan/` and checks, a verifier checks, a project
  manager `plan/design/`. Looking at every covered file whatever the role would blame more: a write of any file
  fell inside 4.9% of all agents' commands.
- These are overlaps, not notices. They count any file of those kinds, covered or not, and a notice is false only
  if the agent also hasn't read the file's pages.
- **What could be taken out** (inferred, not built): the plugin already runs after `Write` and `Edit`, so it
  could note who wrote what and drop those from another's list. For two commands that overlap, each could leave
  a mark, and the notice could say the file may be another's.
- **What can't:** the person's editor, and another agent's script that writes while this command runs.
- **Worktrees** (test, `where.mjs`): the hook's `cwd` is the agent's worktree and `CLAUDE_PROJECT_DIR` the main
  folder. Looking only at `cwd`'s copy, others in the main folder can't be blamed on it, but its writes into the
  main folder by full path are missed. In a subagent in the main folder, `cd` didn't move `cwd`.

## 4. Telling the agent and the lead

`telling.mjs`, both versions.

| Route | Who the model text reached |
| :- | :- |
| `additionalContext` from `PostToolUse` or `PostToolUseFailure` on the agent's command | that agent, with the command's result; not the lead |
| `systemMessage` from the same | no model; the docs show it to the person |
| `additionalContext` from `SubagentStop` | the agent, which goes on; not the lead |
| Lead, agent in the foreground: `PostToolUse` on `Agent`, or `PostToolBatch`, in the main session | the lead, with the agent's result |
| Lead, agent in the background: `UserPromptSubmit` in the main session | the lead, when the agent reports back ([docs](https://code.claude.com/docs/en/hooks#userpromptsubmit), test) |

- Nothing here blocks. A hook can't send the lead a message by itself: it has to keep a note and hand it over
  from one of the main session's hooks, one more Node start each time that hook runs.
- The lead hears only once the agent is done, unless the lead is making tool calls meanwhile (inferred).
- A `Stop` hook also reaches the lead, by making it take another turn.
- The [docs](https://code.claude.com/docs/en/hooks#add-context-for-claude) advise wording added context as fact,
  not as a command, or the model may treat it as an injected instruction.

## 5. What it would still not see

- A command in the background, or one that leaves a process behind, unless it writes while a later command of the
  agent's runs. No hook marked a background command's end (test). A further look when the agent stops could
  catch some, over a longer gap and with more blame (inferred).
- A file changed and put back.
- Files no task's `Where:` or `Check:` names: the lock doesn't cover them either.
- Writes by tools that are neither file tools nor the shell, such as a connected server's.
- The `PowerShell` and `Monitor` tools unless the matcher names them. `Monitor` runs in the background anyway.
- The lead's, the researcher's and the person's commands, which the lock doesn't cover.

## New questions for the design

- **A new design page made by the shell looks like an old one afterwards.** The lock asks for the pages beside it
  only while it doesn't exist. The look before knows it was new, and has to say so.
- **A design page an agent had read counts as changed once the shell rewrites it**, by it or by another, so the
  notice would ask for it to be read again.
- **Look at every covered file, or only those the role may write?** The first also catches a builder writing a
  check or a page, at more blame.

## Not shown

- How often agents really change covered files through the shell, so what share of notices would be false.
- How often another's shell command or the person writes during a command.
- Linux and Windows. The timings are one machine's, and the overlap counts one project's records.
- `UserPromptSubmit` on an agent's report in an interactive terminal (tested with `-p`; the docs state it).
- The covered set in `timing.mjs` leaves out `Check:` patterns with `*`.

## Running the tests

From this folder, with Node; `CLAUDE_BIN=/path/to/claude` picks the version. Each makes throwaway projects in the
temporary folder and removes them. The stand-in is `../compaction-setting-and-events/standin-usage.mjs`.

- `node compare.mjs`: what each way lists, case by case (`ways.mjs` holds the ways).
- `node timing.mjs`: what each costs; about a minute and a half.
- `node builtin.mjs [when|what|others]`: Claude Code's own list.
- `node telling.mjs [foreground|background]`: who receives what a hook says.
- `node where.mjs`: the folder a hook is told, and background commands.
- `node records.mjs`: counts from your own records of this project, printing no content.
