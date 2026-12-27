# The compaction setting, and how a hook learns that an agent's memory or brief changed

Tested on Claude Code 2.1.358 and 2.1.325, with `claude -p` and a stand-in for the model, at no cost.
"Docs" means stated at code.claude.com, "test" means a script here showed it, "inferred" is my reading.

## 1. The compaction setting

**Name and shape** (docs, test): a top-level number in `.claude/settings.json`.

```json
{ "autoCompactWindow": 700000 }
```

The [settings reference](https://code.claude.com/docs/en/settings-reference#autocompactwindow): "number of
tokens, at least `100000`. Claude Code caps the value at your model's context window". The other two forms are
`modelSettings.{model}.autoCompactWindow`, one model at a time and what `/autocompact` writes, and
`env.CLAUDE_CODE_AUTO_COMPACT_WINDOW`.

**It is a window, not the point of compaction.** At 700,000 a subagent reporting 660,000 tokens wasn't
compacted and one reporting 670,000 was (test). The point is about 667,000 (inferred: the window less 20,000
and 13,000). The docs say the same of other sizes: at 400K "compaction runs at about 367K tokens".

**The project's value beats a person's own `/autocompact`.** `/autocompact` writes to user settings, which rank
below the project's ([precedence](https://code.claude.com/docs/en/settings#settings-precedence)). All from
`precedence.mjs`, with 700000 in the project and 500000 as the person's:

| The project's form | The person's own | Window used |
| :- | :- | :- |
| top-level | `/autocompact` 500k or `auto`, or top-level, in user settings | 700k |
| per model | `/autocompact` 500k, or top-level, in user settings | 700k |
| top-level | `.claude/settings.local.json`, either form | the person's |
| per model | top-level in `.claude/settings.local.json` | the person's |
| top-level | `--autocompact 500k`, or a shell export of the variable | 500k |
| `env` variable | user settings, local settings, or a shell export | **700k** |

- No form tried in the project's shared file gives way to a choice in user settings. A person gets their own
  back with `settings.local.json` (`"auto"` there works too), the flag or, unless the project uses `env`, a
  shell export. The `env` form beats even local settings, and the docs say most `env` values from a project
  wait for folder trust.
- A person who then runs `/autocompact 500k` is told: "set to 500k tokens, but a higher-priority override is
  active (700k tokens)". The value is still saved to their user settings. I didn't check whether an
  interactive session says anything at start-up.
- For "only where it isn't set": within one file a per-model entry beats the top-level key (docs), and a
  top-level key in local settings beats a per-model one in shared settings (test).

**Reach** (test):

- Every session started in the project's root, whatever agent it runs as, `-p` included. It can't be given to
  the lead alone: an agent's `autoCompactWindow` front matter "has no effect" for the session's own agent
  ([docs](https://code.claude.com/docs/en/sub-agents#subagent-auto-compact-window)).
- Not a session started in a subfolder, in a git repository or not.
- Subagents. With nothing set, a subagent reporting 500,000 tokens was compacted on 2.1.358; with 700000 in
  the project it wasn't. A subagent's front matter can only lower the window (docs).
- A smaller model is capped. `/autocompact` says "700k tokens (from settings) · capped to 200k by model" for
  Haiku 4.5, and a Haiku subagent was compacted at its own limit. Nothing fails.

## 2. Hooks and subagents

| What happens | Hooks in the agent, in order | `agent_id`, `agent_type` |
| :- | :- | :- |
| Subagent compacted automatically | `PreCompact` (`trigger: auto`), `SessionStart` (`source: compact`), `PostCompact` | both, on all three |
| Session compacted, automatically or `/compact` | the same three | no `agent_id`; `agent_type` only if the session runs as an agent |
| Finished subagent sent a message | `SubagentStart` again, same `agent_id`, before its next tool call; no `SessionStart` | both |
| Working subagent sent a message | nothing for the message, only its usual tool hooks; the sender's side is below | - |

- **Docs.** The hooks page doesn't say that the compaction events fire for subagents. The
  [changelog](https://code.claude.com/docs/en/changelog) does, at 2.1.323: "Fixed `PreCompact`, `PostCompact`
  and post-compaction `SessionStart` hooks not receiving `agent_id` and `agent_type` when a subagent
  compacts". Before that version a hook can't tell a subagent's compaction from the session's. On resume,
  [`SubagentStart`](https://code.claude.com/docs/en/hooks#subagentstart) runs "when Claude
  [resumes a subagent]".
- **Test.** `events.mjs`, both versions, project hooks and plugin hooks, foreground and background.
- **Real sessions.** In the records of real sessions, nearly every subagent compaction is followed by a
  `SessionStart:compact` hook entry in the subagent's own record (`records.mjs`). The few others are on 2.1.331;
  I don't know why. A hook on `SessionStart` with matcher `compact` is what leaves these entries.
- **No subagent compacts by hand.** With its transcript open, "`/compact`, `/clear`, and `/rewind` act on the
  main conversation" ([docs](https://code.claude.com/docs/en/sub-agents#fork-the-current-conversation)).
- **`PreCompact` doesn't mean a compaction happened.** After only one exchange it fired and Claude Code gave
  up ("no assistant messages in summarize set, bailing"). `SessionStart` and `PostCompact` didn't follow.
- **The summarizer shows up as an agent.** Each compaction adds a `SubagentStop` with a new `agent_id`, no
  `SubagentStart`, and an `agent_type` that is empty (or the session's agent).
- The plugin already has a `SessionStart` hook with no matcher, so it now runs inside a compacted subagent too.

### What `Read` gives a hook

`agent_id`, `agent_type` and `tool_input` (`file_path`, and `offset`, `limit`, `allow_large` when given) are
on `PreToolUse` and `PostToolUse`. Line counts are only on `PostToolUse` (test; the docs give the
[input](https://code.claude.com/docs/en/hooks#read) but not this result):

```json
"tool_response": { "type": "text", "file": { "filePath": "…", "content": "…",
  "numLines": 4, "startLine": 3, "totalLines": 11 } }
```

Counting lines from it (`read.mjs`):

- `numLines` is what came back, from `startLine`. Several reads can be added up as ranges.
- `totalLines` counts an empty line after the final newline: 10 lines of text report 11. Reading `limit: 10`
  returns `numLines: 10`, `totalLines: 11`, so a count that wants all 11 never finishes.
- A whole-file read over the token limit succeeds with part of it: `numLines: 1004`, `totalLines: 3001`,
  `truncatedByTokenCap: true`.
- A range over the token limit, a file over 256 KB and a missing file go to `PostToolUseFailure`, with no
  `tool_response`.
- An `offset` past the end succeeds with `numLines: 0`. An empty file reports 1 and 1.
- With `offset: 0`, `startLine` is 0 on 2.1.325 and 1 on 2.1.358.
- Reading an unchanged file again returns its content. The "unchanged" stub was removed in 2.1.317
  (changelog).

## 3. A new message to an agent, seen from the sender

**Yes, the plugin can tell** (test, both versions). `PreToolUse` and `PostToolUse` fire for the tool
`SendMessage` in the sender, whether the receiving agent is working or finished. In the main session they have
no `agent_id`. None of these fields is in the docs.

| Hook | `tool_input` | `tool_response` |
| :- | :- | :- |
| `PreToolUse` | `to`, `summary`, `message`, `type`, `recipient`, `recipient_kind` (`agent` or `name`), `content` | none |
| `PostToolUse` | `to`, `summary`, `message` | `success`, `message`, `pin: { id, name, ref }`; `resumedAgentId` if it was finished |

A send that reaches nobody still fires both, with `success: false` and no `pin`.

**Which agent it is for.** `pin.id` is the `agent_id` the receiver's own hooks carry, sent by id or by name.
Before the send, at `PreToolUse`:

- Sent to an id, `recipient` is that id.
- Sent to a name, the input holds only the name. The id is in the session's
  `{transcript_path less .jsonl}/subagents/agent-{id}.meta.json`, whose `name` was there at that moment (test).
  The [docs](https://code.claude.com/docs/en/sub-agents#message-a-subagent-by-name-after-a-restart) point to
  these files for this lookup.
- `Agent`'s `PostToolUse` also pairs them: `tool_input.name` with `tool_response.agentId`. It carries `agentId`
  always, but for a foreground agent only once that agent has finished. `SubagentStart` has no name.

A name worked with agent teams off too, though `Agent` then lists no `name` field: one passed anyway was kept.
The [docs](https://code.claude.com/docs/en/sub-agents#resume-subagents) mention names with teams on.

**Order** (test: `sending.mjs order`, holding one hook for five seconds).

- **Working agent.** With `PreToolUse` held, the message stayed away until the hook returned. So that hook runs
  before the message can arrive. With `PostToolUse` held, the agent got the message while the hook still ran,
  so **`PostToolUse` is too late** to start the reads again: it could wipe a read made for the new brief.
- **Finished agent.** `PreToolUse` runs before the agent's `SubagentStart`, which waits for it. `PostToolUse`
  and `SubagentStart` run side by side, in either order.
- **One gap** (inferred). The message arrives at the agent's next request, not at `PreToolUse`. A read that the
  agent finishes in between counts as made after the reset, though it hadn't seen the brief yet.

## Not shown

- A message typed by a person into a subagent's open transcript. No `SendMessage` call is involved, and I
  don't know which hook, if any, sees it. It needs an interactive terminal.
- A send from one agent to another. I'd expect the same hooks, with the sender's `agent_id` (inferred).
- A send to `name [ref]`, a form the tool's description allows.
- Nothing was run in an interactive terminal. The test compactions took the program's "reactive" route; a real
  session may take another. The records cover `SessionStart` there, not `PreCompact` or `PostCompact`.
- Agent teammates, forks and idle compaction.
- That `autoCompactWindow` applies before a folder is trusted (inferred: it isn't among the keys the
  [docs](https://code.claude.com/docs/en/settings#common-cases) list as waiting).
- A resume after quitting Claude Code. The docs' wording covers it.

None of this needs a paid run. The stand-in in an interactive terminal would cover the typed message and the
compaction route.

## Running the tests

From this folder, with Node; `CLAUDE_BIN=/path/to/claude` picks the version. Each makes a scratch project and
settings folder, never touches yours, and removes it.

- `node precedence.mjs`: which window wins, asked of `claude -p /autocompact`.
- `node events.mjs [compacted|plugin|givenup|reach|session|manual|resumed|working]`: what hooks fire.
- `node read.mjs`: what a hook is given about a `Read`.
- `node sending.mjs [byId|byName|failed|order]`: what the sender's hooks are given, and when. It puts
  `logging-hook.mjs` on every event but the two that would take over worktrees.
- `node records.mjs`: counts in your own session records, printing no content.

`standin-usage.mjs` is the stand-in. It reports whatever token count a test asks for, which makes Claude Code
compact for real.
