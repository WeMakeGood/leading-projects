---
status: accepted
date: 2026-12-22
decision-makers: architect
---

# Give the researcher, builder and verifier what the session has, except ways to start other work

## Context and Problem Statement

A project connects MCP servers for a reason: a design file, a database, an issue tracker. An agent whose file lists its `tools` can call none of them and load no skill. Which of the plugin's agents get what the session has, and what is withheld from them?

In `tools`, [only `mcp__{server}__*` names a server's tools](https://code.claude.com/docs/en/sub-agents#restrict-which-tools-a-subagent-can-use), and the plugin doesn't know a project's servers. So granting them means leaving `tools` out and listing what is withheld in `disallowedTools`.

## Decision Drivers

* Work that needs a project's tool or skill can be done
* A limit has a reason; none is made for its own sake
* Work goes from the lead to an agent and back to the lead

## Considered Options

* A. The plugin's `tools` lists stay; a project that wants a server used writes an agent of its own that names it
* B. The researcher leaves `tools` out
* C. The researcher, builder and verifier leave `tools` out

## Decision Outcome

Chosen option: "C", chosen by the architect, because synthetic limitations for no good reason aren't wanted. The three can already run any command, and an ordinary session already has the web and the person's connected tools at once, so shutting out MCP makes them less useful without making them safe.

Each of the three has `disallowedTools: Agent, SendMessage, CronCreate, RemoteTrigger`, because each of these starts or steers work past the lead:

| Withheld | What it would do |
| --- | --- |
| `Agent` | start an agent |
| `SendMessage` | set a finished agent going again, a builder instructing its own verifier for one |
| `CronCreate` | put words to the lead as a turn of its own, which it can't tell from the person's |
| `RemoteTrigger` | create and run [scheduled agents on claude.ai](https://code.claude.com/docs/en/tools-reference), outside the project's guards (not tried) |

The guards cover `NotebookEdit` as they do `Write` and `Edit`, so it isn't withheld. The lead keeps its `tools`, a limit [that instructions couldn't replace](session-starts-as-lead.md). The project manager and reader keep theirs, since their jobs need no more.

### Consequences

* Good, because a project's servers and skills, and the person's own, work in research, building and checking with nothing to write
* Good, because the lead can still continue each of the three with `SendMessage`
* Bad, because a server the person connected for themselves is within reach too, writes included. [In auto mode](https://code.claude.com/docs/en/permission-modes#have-claude-ask-before-using-a-connector-tool) a classifier decides and the person isn't asked
* Bad, because a project that wants less blocks a tool or server with a [`deny` rule](https://code.claude.com/docs/en/permissions), which holds for every session in the project, not for one role
* Bad, because a skill marked [`context: fork`](https://code.claude.com/docs/en/skills#run-skills-in-a-subagent) still runs in another agent, and unless that is one of the plugin's, the guards don't hold it
* Bad, because a built-in tool that a later Claude Code adds reaches the three until it is withheld

## Pros and Cons of the Options

### A. An agent of the project's own

Tried: it called the server it named, when the lead started it.

* Good, because only the servers a project names are reached
* Bad, because someone has to write it, and the builder and verifier can't consult the server while they work

### B. The researcher only

* Good, because one role gets more, the one that already has the widest tools
* Bad, because the builder can't consult a design file or database as it builds

### C. The researcher, builder and verifier

Tried on copies ([what trying showed](../../research/what-starting-as-the-lead-changes/README.md#what-the-three-get-with-tools-left-out)): each loaded a project's skill and the person's own, called a server's tool, was refused the withheld tools, and was held by the write guards, as with `tools` listed.

* Good, because each can use what the work needs
* Bad, because of the costs under Consequences

## More Information

The work is on the list, for [the agents' files](../../components/plugin/README.md#pluginagents-holds-the-six-agents-each-with-the-job-tools-model-and-effort-the-design-gives-it) and [the guard](../../components/plugin/README.md#the-hook-refuses-an-agent-a-file-its-role-doesnt-write-and-leaves-files-outside-the-project-alone). Claude Code [ignores `mcpServers` in a plugin's agents](https://code.claude.com/docs/en/sub-agents), and [gives an agent that runs in the background fewer built-in tools](https://code.claude.com/docs/en/sub-agents#available-tools), so "what the session has" is what Claude Code passes on to an agent. Not tried: a real model, claude.ai connectors and the tools a signed-in session adds.
