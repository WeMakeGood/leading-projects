# A hook that runs a builder's check, in auto mode

Can a hook run the check when a builder reports `DONE {statement}`, and tell the caller a box stayed open? The plugin has no such hook, and this trial is part of why ([what the plugin keeps](../../questions/decided/what-the-plugin-keeps.md)).

Tried on Claude Code 2.1.325, main session and subagents on Haiku 5.5, `claude -p`, on the signed-in plan. Reference: [hooks](https://code.claude.com/docs/en/hooks#subagentstop).

In auto mode the hand-back is never refused: a failed check is added to the report, and the caller continues the builder with `SendMessage`. Outside auto mode the builder is sent back once. The hook keeps no state and reads no file of Claude Code's.

## What such a hook can do

| | Auto mode | Outside auto mode |
| --- | --- | --- |
| Event | `PreToolUse`, matcher `SubagentHandback` | `SubagentStop` |
| The report | `tool_input.message` | `last_assistant_message` |
| Check passes | tick the box, return nothing | the same |
| Check fails | allow, with the failure added to `message` | `{"decision":"block","reason":"…"}` |
| Fails again | nothing to tell apart: each report is handled the same way | `stop_hook_active` is `true`: `{"systemMessage":"…"}`, no decision |

The auto-mode return on a failure:

```json
{ "hookSpecificOutput": { "hookEventName": "PreToolUse", "permissionDecision": "allow",
  "updatedInput": { "message": "{the report}\n\nAdded by the leading-projects DONE hook, not by the agent:\n{statement}: the check failed, so the box stays open.\n{output}" } } }
```

- `updatedInput` replaces the whole input, so copy `tool_input` and change `message`.
- `permissionDecision: "allow"` is there because the reference says auto mode can deny a changed call that has no decision ([`updatedInput` in auto mode](https://code.claude.com/docs/en/hooks#pretooluse-updatedinput-in-auto-mode)). In the runs both forms delivered.
- Entries: `SubagentStop`, and `{"matcher": "SubagentHandback", …}` under `PreToolUse`, each with `"timeout": 600`.
- Errors: exit 0 with a `systemMessage`, as `hook.mjs` does. The report goes through unchanged.
- The builder's transcript is not read to send it back in auto mode: its format is undocumented, and a misread refuses the builder until its report is lost.

[`plugin/hooks/proto.mjs`](plugin/hooks/proto.mjs) is this logic with a stand-in check.

## `DONE` twice

After a delivered hand-back, `SubagentStop` had no `last_assistant_message` in any auto run, so the hook finds no `DONE` line there. It needs nothing to tell the two apart. The reference allows closing text there; if it held `DONE` lines the check would run again, which ticks or clears the same box. A `block` returned then did nothing in the one run that tried it (run 1).

## What it costs

- **Auto mode warns the caller about every changed report.** Each report the hook added to arrived with "The server-side auto mode classifier (the safety classifier) was unavailable when reviewing this subagent's work. Please carefully verify the subagent's actions and output before acting on them." That was 4 of 4 changed reports and none of the unchanged ones, with and without `allow`. The reference says the classifier reviewed what the agent wrote, not what the hook returned; that the change causes the warning is inferred from the runs. It suggests a failed builder's report goes without that review.
- **The send-back depends on the caller.** The builder is not told the check failed, so the caller's `SendMessage` has to carry the output.

## Runs

Each run's hook input and returns are in `output/{run}.hooks.txt`, the session's messages in `output/{run}.session.txt`.

| Run | Mode | What it showed |
| --- | --- | --- |
| `1-auto-both` | auto | Order: `SubagentStart`, `PreToolUse` hand-back, `PostToolUse`, `SubagentStop` (with one refusal, two `PreToolUse`). A `block` at `SubagentStop` after a delivered hand-back was recorded as a blocking error and the builder ended anyway. |
| `2-default-proto` | default | `SubagentStop` only, with the report; `block` sends the builder back; `stop_hook_active` is `true` the second time; the caller gets one report. |
| `4-auto-errors` | auto | A hook that exits 1, outlasts its `timeout` or prints broken JSON: the report is delivered. A timeout adds a warning to the session. |
| `6-default-proto-resume` | default | `stop_hook_active` is `false` again after `SendMessage`, so a resumed builder gets its own send-back. |
| `7-auto-added` | auto | Four builders at once. A passing report arrived unchanged, as did one whose hook threw. Two failing ones arrived once each, with the failure added (with and without `allow`), and the warning. No builder was refused. |
| `8-auto-continued` | auto | With `allow`: the caller continued a failed builder with `SendMessage`; its next report arrived with its own failure added. The caller read the added text as the hook's note. |

## Not tried

- An interactive or editor session, where the reference says auto mode can deny a call a hook changed.
- Whether the person sees the warning, or a `systemMessage`, on screen.
- Another model, a builder inside another subagent, an agent team, or a check that runs for minutes inside `PreToolUse`.
- The final `proto.mjs` at `SubagentStop` was run only by calling the function on made-up input; runs 2 and 6 show the same returns in a session.

## To run it

```sh
./run.sh NAME auto|default proto|explore|errors "PROMPT"
```

It runs from a new temporary git folder with only this plugin and no user settings, on the signed-in plan with any `ANTHROPIC_API_KEY` removed. Each run spends plan allowance. `scrub.mjs` removes paths, ids and the user name, and cuts long strings. The prompts of each run are in its session file.
