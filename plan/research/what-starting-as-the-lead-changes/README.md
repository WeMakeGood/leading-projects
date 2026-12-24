# What of a project's own stops applying once its sessions start as the lead

For the definition of [what setup names](../../components/plugin/README.md#setup-names-what-of-the-projects-own-would-act-or-stop-applying-once-sessions-start-as-the-plugins-lead).

```
node changes.mjs
```

Needs the `claude` CLI. It costs nothing and leaves your own Claude settings alone: model requests go to the stand-in that the plan's checks use. The last run, on Claude Code 2.1.325, is in [outputs/changes.txt](outputs/changes.txt).

The project is made up, with a `model` in its settings and its own MCP server in [`mcp-server.mjs`](mcp-server.mjs).

| `claude -p` | Model | Tools | The project's MCP tool |
| --- | --- | --- | --- |
| Before setup | the project's | the usual ones | runs |
| After setup | the lead's, `opus` | the lead's: no Write or Bash | "No such tool available" |
| After setup, with `--agent claude` | the project's | the same as before, with the same system prompt | runs |

`--agent claude` doesn't undo one thing: setup's `effortLevel` still applies, so a script whose project sets no `model` runs at `high` where it ran at `medium`.

## Ways to give an agent the project's tools

For [whether the plugin's agents use a project's MCP tools](../../questions/decided/do-the-plugins-agents-use-a-projects-mcp-tools.md).

```
node grants.mjs
```

The same needs; a few minutes. It edits the `tools` line of the builder's file, which the plugin's builder doesn't have (it has `disallowedTools`), so against today's plugin its cases on that file don't show what the table says. It changes a copy of the builder's file, or adds to a made-up project, has the lead start the agent, and calls two tools of a `desk` server and one of a `quay` server. The last run is in [outputs/grants.txt](outputs/grants.txt).

| What it tries | What it showed |
| --- | --- |
| `mcp__*` or `mcp__*__*` in `tools`, or `ToolSearch` | None of the project's tools can be called, and nothing says why |
| `mcp__desk__*` in `tools` | `desk`'s tools run; `quay`'s don't |
| `tools` left out, with `disallowedTools` | Every server's tools run, a server of the person's own included |
| The same, nothing allowed in `permissions` | Each call is refused |
| The same, a tool or a server denied | It can't be called |
| The project's own agent file named `leading-projects:builder` | Not used |
| The project's own agent under another name, with `mcp__desk__*` | `desk`'s tools run when the lead starts it |

## What the three get with `tools` left out

```
node opened.mjs [skills|tools|work|guards|proposed]
node scheduled.mjs
```

`opened.mjs` also needs `git`, and takes several minutes for all five parts. It gives the researcher, builder and verifier of a copy of the plugin a `disallowedTools` line in place of `tools`. `scheduled.mjs` keeps a session open until a scheduled prompt arrives, a minute or so. The last runs are in [outputs/opened.txt](outputs/opened.txt) and [outputs/scheduled.txt](outputs/scheduled.txt).

| What it tries | What it showed |
| --- | --- |
| Loading a skill of the project's and one of the person's own | Neither with `tools` listed; both with it left out |
| `Agent`, `Task`, `Workflow` with `Agent` withheld | All refused |
| `SendMessage` with only `Agent` withheld | The builder set a finished verifier going again on the builder's words |
| `CronCreate` with only `Agent` withheld | The builder's words reached the lead as a turn holding nothing else |
| `disallowedTools: Agent, SendMessage, CronCreate, RemoteTrigger` | Skills and MCP tools work; the two it tries of the withheld are refused; the lead can still continue each with `SendMessage` |
| A skill marked `context: fork`, loaded by the builder under that line | Runs in another agent, still without `Agent` or `CronCreate`. It writes a check file, which the builder is refused |
| `Write` and `Edit` on check files, code, `plan/` and boxes | Each refused to the role that is refused today |
| `NotebookEdit` | Writes where the role is refused `Write`; refused once the hook matches it too |

`EnterWorktree` was refused to the builder. [Where a worktree write is judged](../where-a-worktree-write-is-judged/README.md) covers writes in a worktree.

The stand-in's session isn't signed in to claude.ai, so it sends none of the tools that need that, `RemoteTrigger` among them.
