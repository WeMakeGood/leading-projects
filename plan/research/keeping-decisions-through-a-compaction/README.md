# Keeping a person's decisions through a compaction

Tested on Claude Code 2.1.325 and 2.1.358 (same results unless said), against a stand-in for the model, at no
cost. Docs read on 2026-12-27. **Docs** means stated at code.claude.com, **test** means a script here showed it,
**inferred** is my reading.

## In short

- A `PreCompact` hook's plain output is added to the summary instructions. It replaces nothing.
- A copy kept by `UserPromptSubmit` holds typed messages, but **misses some of what a person says** (answers to
  question dialogs, permission comments, words typed to an agent) and **takes in things they didn't say** (agent
  reports, other sessions, prompts the model scheduled). No field tells them apart.
- Claude Code's session record holds nearly all of it and marks who sent most of it, but its form is internal.
- The plugin's data folder outlasts restarts, but reading it prompts in the default permission mode unless the
  plugin allows it. This project's session records open without a prompt.

## 1. What a `PreCompact` hook's output becomes

[Docs](https://code.claude.com/docs/en/hooks#precompact-output): "Claude Code uses its stdout as instructions for
the compaction summary. Keep that stdout under 10,000 characters per hook. Claude Code cuts longer output at the
cap". The rest is test (`precompact.mjs`; the terminal case in `summary.mjs`).

| Question | Answer |
| :- | :- |
| Automatic, manual, main session, agent | It reaches the summary request in all of them. An agent's hook input has `agent_id`, so a hook can tell ([earlier finding](../compaction-setting-and-events/README.md#2-hooks-and-subagents)). |
| Where | In the last user message, after all the usual instructions, under `Additional Instructions:`, before a closing "Do NOT call any tools". |
| Add or replace | Adds. The usual instructions are unchanged. After `/compact {text}`, the typed text comes first and the hook's follows in the same section. |
| Over 10,000 characters | The first 10,000 arrive, then `[PreCompact hook [{command}] output cut: {n} characters is over the 10000-character limit]`. |
| A JSON `systemMessage` with exit 0, as `hook.mjs` prints when it fails | The raw JSON goes into the summary instructions. The person isn't shown it. `{}` goes in too. |
| `hookSpecificOutput` for `PreCompact` | Fails validation and is dropped. |
| Exit 1, anything printed | Nothing is added, and nothing shows on the terminal screen. |
| Exit 2 | **Blocks the compaction.** |

**So a failing compaction hook prints nothing on standard output**, writes its reason to standard error and exits
1. The person won't see that, so telling them takes another event, such as `systemMessage` at the start after
compaction (inferred). The `catch` at the end of `plugin/hooks/hook.mjs` would do the wrong thing here.

The usual instructions already ask for a section "All user messages: List ALL user messages that are not tool
results" (test, the saved request). Whether a real model keeps them is what the definition's Try covers.

## 2. What `UserPromptSubmit` is given

[Docs](https://code.claude.com/docs/en/hooks#userpromptsubmit-input): `prompt` is "the submitted text", pastes
expanded in place, and the hook also runs for scheduled prompts, agents reporting back and other sessions.
Everything below is test (`prompts.mjs`), in a real terminal unless said.

**The person's words**

| What they do | Given to the hook? |
| :- | :- |
| Type a message, several lines, or the prompt on the command line | Yes, in full |
| Paste a block | Yes, expanded; on 2.1.358 inside `<pasted_content id>` lines |
| Type while the lead works (terminal) | Yes, **at once**, before the model has it |
| The same over `stream-json`, as editor extensions and apps connect | Yes, **when the model gets it**, not when sent |
| Run a project command, `/deploy args` | Yes, the line as typed |
| Answer a question dialog, with an option or their own words | **No.** `PostToolUse` on `AskUserQuestion` has `answers` |
| Comment while approving a permission | **No hook at all** |
| Comment while refusing one | **No.** Only inside `PostToolBatch`'s tool result |
| Type into an agent's transcript, a message or a command | **No hook at all** ([docs](https://code.claude.com/docs/en/sub-agents#fork-the-current-conversation): it goes to that agent) |
| `! command`, `/btw`, `/context`, an unknown command | No |
| Text after `/compact` | No; `PreCompact`'s `custom_instructions` |

A copy would also hold: a message queued, then taken back with Up and dropped, which the model never saw; and a
message interrupted with Esc and resent, twice.

**Not the person's, but given to the hook**

| What arrives | How `prompt` reads |
| :- | :- |
| A background agent or command ending | starts `<task-notification>` |
| Another session's message | starts `<cross-session-message from=…>` |
| A prompt the model scheduled | **the bare text, nothing to mark it** |

**Fields:** `prompt_id`, `permission_mode`, `prompt` (and `session_title` in a named session), the same in every
case above. The text is the only clue, and a scheduled prompt has none. A hook would have to have noted the
`CronCreate` call to leave it out (inferred; `/loop` not tried).

## 3. Reading the session record instead

[Docs](https://code.claude.com/docs/en/sessions#where-transcripts-are-stored): the record is JSONL under
`~/.claude/projects/`, and "The entry format is internal to Claude Code and changes between versions, so scripts
that parse these files directly can break on any release". Every hook is given its `transcript_path`.

What marks each thing (test, `LP_RECORDS=1 node prompts.mjs`; same on both versions):

| Words | Entry |
| :- | :- |
| Typed | `user`, `origin.kind: human`, `promptSource: typed` or `queued` |
| Delivered mid-turn | `attachment` `queued_command`, `commandMode: prompt`, `origin.kind: human` |
| Over a bare stream | `promptSource: sdk` or a `queued_command`, **no `origin`** |
| Dialog answer | `user` with `toolUseResult.answers`, no `origin` |
| Permission comment | text beside, or inside, a tool result, no `origin` |
| Typed to an agent | that agent's own file, `subagents/agent-*.jsonl`, `origin.kind: human`, `isMeta` |
| `! command` | `<bash-input>`, no `origin` |
| Not the person | `origin.kind` `task-notification` or `peer`; a scheduled prompt is `isMeta`, `promptSource: system` |

- **Misses:** `/btw`. Answers and comments are there but need a rule each, having no `origin`.
- **Editor sessions** on this machine carry `origin.kind: human` with `promptSource: sdk` (`records.mjs`), so the
  extension probably marks it (inferred). Filtering on `origin` alone would lose a client that doesn't.
- **It has changed.** 2.1.358 writes entry types 2.1.325 didn't, and in this machine's records
  `origin=unclassified` appears only from 2.1.347.
- **It can be absent or gone:** deleted after 30 days by default, desktop sessions excepted, and not written at
  all with `CLAUDE_CODE_SKIP_PROMPT_HISTORY`
  ([docs](https://code.claude.com/docs/en/claude-directory#cleaned-up-automatically)).
- **It can be large,** so it takes a script to pick the words out. The lead has no Bash; the project manager
  does.

`~/.claude/history.jsonl` ([docs](https://code.claude.com/docs/en/claude-directory#application-data): "Prompts
you've typed") holds only the input box: `/btw` and `!` yes; answers, comments, agent transcripts and reports no.
Nothing streamed in was written to it in the test.

**Each way misses:** a hook copy misses answers, comments, agent-typed words, and everything from before the
plugin ran or while it failed. The record misses `/btw` and breaks when its form changes. A copy made by
`UserPromptSubmit` and `PostToolUse` on `AskUserQuestion` rests only on documented events, and still misses
permission comments and agent-typed words.

## 4. Where a copy could be kept

`${CLAUDE_PLUGIN_DATA}` is `~/.claude/plugins/data/{id}/`, kept across updates
([docs](https://code.claude.com/docs/en/plugins-reference#environment-variables)), and on disk across restarts
(test). It is one folder per plugin, so the plugin would have to separate projects and sessions itself. Hooks get
the variable; commands Claude runs with Bash don't (docs).

In the default permission mode (test, `data.mjs`, lead-like session and agent with Read, Grep, Glob):

| Opening | Without a prompt? |
| :- | :- |
| A file in the plugin's data folder | No |
| The same, with a plugin `PreToolUse` hook answering `allow` for that folder | Yes |
| This project's session record, this session's or an older one | Yes (not stated in the docs) |
| Another project's record; any other outside file | No |

In auto mode, reads outside the project don't prompt
([docs](https://code.claude.com/docs/en/permission-modes#reads-outside-the-working-directories)). A `Read` allow
rule should also work (docs, not tried). `blockReadsOutsideWorkingDirectories` refuses outside reads "apart from
files Claude Code itself needs"; whether these count isn't shown. An
`allow` hook should name only the current project's copy, or it opens every project's.

**Deleting it:** delete the folder. Uninstalling the plugin from its last scope deletes it unless `--keep-data`
([docs](https://code.claude.com/docs/en/plugins/cli-reference#plugin-uninstall)). Neither the 30-day cleanup nor
`claude purge` lists it (inferred from those
[lists](https://code.claude.com/docs/en/claude-directory#clear-local-data)), so a copy **outlives the
conversation it came from** unless the plugin removes it.

## 5. The reminder

**Adding text the lead sees**, by
[`additionalContext`](https://code.claude.com/docs/en/hooks#add-context-for-claude) (test, `reminder.mjs delivery`,
unless marked):

| Event | What happens | What it gets wrong |
| :- | :- | :- |
| `SessionStart`, source `compact` | One copy after each compaction, automatic mid-turn included | Said once; fades as work goes on |
| `UserPromptSubmit` | A copy with each message, agent report and background notice | Copies pile up, one for each (5 in context after 5), until the next compaction; silent through a long turn with none |
| `PostToolUse`, matched to `Agent` | One each time an agent is started | Comes at the start, not the end: agents run in the background |
| `PostToolUse` or `PostToolBatch`, unmatched | At every tool call | Ruled out by the requirement |
| `Stop` | [Makes the conversation go on](https://code.claude.com/docs/en/hooks#stop-decision-control) (docs) | Forces a turn whenever the lead stops; capped at 8 in a row |

Claude Code's own text after compaction ends "Continue the conversation from where it left off without asking the
user any further questions" (test). A reminder that says to ask the person has to stand against that.

**Knowing it is done** (test, `reminder.mjs signals` and `stopped`). Nothing shows that a comparison was done
well; each only shows that someone finished or said so.

| Signal | What it gets wrong |
| :- | :- |
| `SubagentStop` of the project manager | Fires for **any** of its jobs, and more than once for one agent. It doesn't fire when the agent fails or is stopped, which is right here. To know which job: the brief is in `PreToolUse` on `Agent`, and its `PostToolUse` gives the `agentId`. An agent can finish having reported that it couldn't compare. |
| `PostToolUse` on `Agent` | Wrong: fires at launch, `status: async_launched`, even when a foreground run is asked for |
| A command the project manager runs, seen by `PostToolUse` on `Bash` | Can be run without comparing; may prompt unless allowed (inferred); the command can't see the data folder, so the hook records it |
| A fixed line in its report | A claim only. The report is in `last_assistant_message`, or in `SubagentHandback`'s input where that tool is used ([docs](https://code.claude.com/docs/en/hooks#subagentstop-input)) |
| The plan changed | Wrong: nothing changes when nothing was missing |

A failed or stopped agent reaches the lead's hooks only as a `<task-notification>` with status `failed` or
`killed`.

## 6. Reading the summary

- **A person**, in the terminal: Ctrl+O shows "Compact summary". The normal screen and `/export` don't (test).
- **A hook**: `PostCompact` gets `compact_summary` ([docs](https://code.claude.com/docs/en/hooks#postcompact-input),
  test), so it could save it.
- **An agent**: the session record has it as a `user` entry with `isCompactSummary` (test). The text that carries
  the summary forward already gives the lead the record's full path and says to read it for details (test).

## Not shown

- **Precomputed and idle compaction.** Pro, Max and Team sessions can have the summary
  [written in the background](https://code.claude.com/docs/en/settings-reference#precomputecompactionenabled)
  before the limit. The program's own messages mention `PreCompact` blocking one, so the hook probably runs
  (inferred); whether its text is in that request isn't shown. It needs a subscription's feature flags, so only a
  real run settles it: one session filled past 100,000 tokens (the smallest window), a hook asking for a marker
  word, then Ctrl+O. It costs that session's usage.
- **Whether a model obeys** the added instructions. The definition's Try is that run.
- **The editor extension and desktop app themselves.** I drove their protocol, `stream-json`, not the apps. A
  person typing in the extension with a logging hook would show what it sends.
- A comment on a plan turned down (the test dialog offered none), instructions typed at "Summarize from here",
  `/loop`, a `PreCompact` hook that times out, and Windows.

## For the lead

- The definition says a compaction of the **main session**; `PreCompact` also runs for agents, so the hook has to
  skip those with `agent_id`.
- "What the person said" needs a decision on permission comments and words typed to agents: take them from the
  record, or accept that they're missed.
- If a second compaction comes before the comparison is done, the next one has to cover both stretches, so the
  mark of "compared up to here" should move only when a comparison is done.

## Running the tests

From this folder, with Node and `python3`; `CLAUDE_BIN=/path/to/claude` picks the version. Each uses a scratch
project and config folder and removes them. `precompact.mjs` leaves the requests it saw in the temp folder.

- `node precompact.mjs [where|long|failing|blocking|after]`
- `node prompts.mjs [typed|queued|asked|permission|agents|background|sessions|scheduled|editor]`, about 4
  minutes for all; `LP_RECORDS=1` also lists where each thing was saved
- `node data.mjs`: the data folder and permissions
- `node reminder.mjs [delivery|signals|stopped]`
- `node summary.mjs`
- `node records.mjs [sizes]`: entry shapes, or record sizes, in your own session records, printing nothing anyone
  typed

`tui.mjs` runs a real terminal session through `relay.py` and `vt.mjs`; `hook.mjs` is the logging hook.
