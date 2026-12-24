---
status: accepted
date: 2026-12-22
decision-makers: architect
---

# Put setup's note in a rules file of its own, not in `CLAUDE.md`

## Context and Problem Statement

For [a clone on a computer without the plugin](how-a-clone-gets-the-plugin.md), setup leaves a note that has the session offer to install it. Claude Code [reads a project's `AGENTS.md` only where there is no `CLAUDE.md`](https://code.claude.com/docs/en/memory#agents-md), so a `CLAUDE.md` created by setup would take such a project's instructions out of every session, with nothing said. Where does the note go, so that every main session reads it and nothing the project had stops being read?

## Decision Drivers

* Nothing the project had stops being read
* A newcomer's session is given the note
* One plain place, easy to undo

## Considered Options

* A. At the end of `CLAUDE.md` where there is one, otherwise at the end of the top `AGENTS.md`
* B. In a file of setup's own, `.claude/rules/leading-projects.md`, in every project
* C. At the end of `CLAUDE.md` where there is one, otherwise in that rules file

## Decision Outcome

Chosen option: "B", chosen by the architect, because trying the places showed that it works: a rules file is [read in every session and leaves `AGENTS.md` loading](https://code.claude.com/docs/en/memory#when-claude-code-reads-agents-md), and it was given the note with nothing lost in every project tried ([trial](../../research/how-a-clone-gets-the-plugin/README.md#where-the-note-goes)). The note's words, the address and the offer to install are those of [how a clone gets the plugin](how-a-clone-gets-the-plugin.md). Setup writes no `CLAUDE.md` or `AGENTS.md`.

Where a link takes `.claude/rules` outside the project, setup writes no note and says so, because the note would reach other projects, and setup is to leave [what is there working as it did](../../stories.md#set-up-beside-what-is-there).

### Consequences

* Good, because setup writes to no instruction file of the project's, and undoing the note is deleting one file
* Good, because a `CLAUDE.md` added later doesn't remove it
* Bad, because where git ignores `.claude/`, a clone gets no note. It gets no settings either, so setup has to say so
* Bad, because the note is in a place a person is less likely to look than `CLAUDE.md`

## Pros and Cons of the Options

### A. `CLAUDE.md`, otherwise the top `AGENTS.md`

* Good, because nothing was lost in any project tried
* Bad, because someone with a `CLAUDE.local.md` of their own in an `AGENTS.md` project isn't given the note
* Bad, because a `CLAUDE.md` added later, without importing `AGENTS.md`, removes it
* Bad, because `AGENTS.md` is read by [many other coding tools](https://agents.md/), whose sessions would fit the note's conditions and offer to run a `claude` command. This is read from its text, not tried in them
* Bad, because setup needs rules for which of the project's files to write to

### B. A rules file of setup's own

* Good, because it behaved the same in every project: given to the main session, the lead and the builder, not to the reader, in a folder never trusted and at a first interactive start
* Bad, because of the two costs under Consequences
* Neutral: of other tools, [VS Code's agents read `.claude/rules`](https://code.visualstudio.com/docs/agents/reference/custom-instructions-reference) too, so the note says it is for Claude Code

### C. `CLAUDE.md` where there is one, otherwise the rules file

Not run as a case of its own; each of its two places is.

* Good, because the note is in `CLAUDE.md`, where a person looks, wherever a project has one
* Bad, because there are two places to write, check and undo, for no difference in what a session is given
* Bad, because where `CLAUDE.md` is a link to `AGENTS.md` the note lands in the file other tools read

## More Information

A [real model given the note in the rules file](../../research/what-a-real-session-does/README.md), worded as [how a clone gets the plugin](how-a-clone-gets-the-plugin.md) has it, did the work and opened its reply with the notice in each of four sessions. A `SessionStart` hook could print the note instead. It wasn't tried: it runs a command in every session on every platform, where a rules file needs none. The work is [on the list](../../components/plugin/README.md#setup-writes-a-rules-file-that-has-a-session-without-the-plugin-offer-to-install-it-and-says-when-git-wont-share-it-or-the-settings).
