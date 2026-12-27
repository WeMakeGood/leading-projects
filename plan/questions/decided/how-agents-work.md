---
status: accepted
date: 2026-12-23
decision-makers: architect
---

# Don't trust prompting: enforce what a hook can decide, check the rest in a live session, and put what agents must know into their context

## Context and Problem Statement

People need agents that understand them, stay on track through long sessions, follow the process without reminders, keep the work readable, build complete pieces without workarounds, and ask plainly. Some of that can be enforced by the plugin and some can only be explained. How is each held, without making something look enforced when it isn't?

## Decision Drivers

* Whatever has to happen every time holds whatever an agent decides
* An agent knows which of its instructions it can't get round and which are its judgment
* Nothing is presented as enforced when it's only explained
* Each role is defined from established practice
* Instructions are forgotten as a session grows and after its memory is compacted

## Considered Options

* Everything in the agents' instructions
* A hook for everything
* Hooks for what has no exceptions, live checks for behaviour, instructions for judgment

## Decision Outcome

Chosen option: "Hooks for what has no exceptions, live checks for behaviour, instructions for judgment", because it's the split Claude Code's own guidance draws, and it lets each criterion say honestly how it's held.

Prompting isn't trusted. Context rot starts early, and guardrails are lost after compaction, so what must always hold is held by a hook or by the tools an agent has. What agents must know is put into their context directly, at a known size, because an agent that's told to read a document skims it. Where it is too much to put in every context, as design pages are, a hook refuses the project manager, builder or verifier a change until it has read every line of the pages that govern it. The lead writes nothing and is never refused: it is given the tree of design pages at each start, and reading the pages is its instruction. A lapse of the lead's is caught when the agents that write are held to the pages, and by the second agent's comparison.

[What the plugin keeps](what-the-plugin-keeps.md) sets which is which. The hooks hold which files each agent that edits may write, that the project manager, builder and verifier read the design pages before the work they govern, and that no agent ticks a box on the project's lists by hand; the tools hold the lead and the reader to writing nothing. Each role's job, judgment and limits are in its agent's file, tried by a person and read cold. The order "research, choose, then build" and the review rest on the lead's judgment.

### Consequences

* Good, because it's plain which of an agent's instructions it can't get round
* Bad, because a live check shows what one run did, not what every run does

## Pros and Cons of the Options

### Everything in the agents' instructions

* Bad, because instructions alone don't hold. [Anthropic's own account](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) is that "the model's ability to accurately recall information from that context decreases" as the window grows, which it calls context rot.

### A hook for everything

* Bad, because understanding, plain words and judgment can't be decided by a script, and [Claude Code's guidance](https://code.claude.com/docs/en/best-practices) warns that "a hook is for a rule with *zero* exceptions"

### Hooks for what has no exceptions, live checks for behaviour, instructions for judgment

* Good, because [Claude Code's guidance](https://code.claude.com/docs/en/best-practices) divides instructions into those Claude decides and those the harness "*has* to execute", and says "If something has to happen every time, make it a hook"
* Good, because the long-running work Anthropic published found the same split: a separate evaluator, a feature list only its status can change, and tests the agent may not edit ([harness design](https://www.anthropic.com/engineering/harness-design-long-running-apps), [long-running harnesses](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents))

## More Information

**Model and effort.** The architect chose on 2026-12-17 that each agent's file sets the model and effort its work needs, so each job gets the capability it needs without paying for more. Models follow one rule: Opus for talking with people, Sonnet for work and Haiku for simple work. Fable isn't used. Effort follows how hard the role's judgment is. No agent uses Haiku.

| Agent | Model | Effort |
|---|---|---|
| lead | opus | high |
| researcher | sonnet | high |
| reader | sonnet | medium |
| verifier | sonnet | high |
| builder | sonnet | high |
| project-manager | sonnet | medium |

Claude Code's [subagent settings](https://code.claude.com/docs/en/sub-agents) take `model` as `sonnet`, `opus`, `haiku`, `fable`, a full model ID or `inherit`, and `effort` as `low`, `medium`, `high`, `xhigh` or `max`, with the levels available depending on the model. An agent's effort doesn't override the `CLAUDE_CODE_EFFORT_LEVEL` environment variable. A session started as the lead takes its file's model and tools but not its effort, so setup writes the effort into the project's settings.

Whether what's written was copied from the person can't be enforced: a hook can only count matching words, which would refuse a term the person coined and pass a fragment that keeps the wrong point. So nothing counts words.

The architect chose the model and effort table, and that prompting isn't trusted.
