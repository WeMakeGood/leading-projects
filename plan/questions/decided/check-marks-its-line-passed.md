---
status: accepted
date: 2026-12-17
decision-makers: architect
---

# Let a check mark the one line it's for as passed

## Context and Problem Statement

Agents called work done that wasn't, dropped agreed things, and let status pages go stale. Adding a rule against each error never ends. How does the list stay true?

## Decision Drivers

* An error has no way to happen, so it needs no rule against it
* Nothing has to know the state of everything
* A person can see each task, open or closed
* Ordinary work isn't blocked

## Considered Options

* A rule against each error
* Work out the state of the whole from the plan
* A check marks the one line it's for as passed

## Decision Outcome

Chosen option: "A check marks the one line it's for as passed", because it stays true without anything keeping track of the whole.

[What the plugin keeps](what-the-plugin-keeps.md) sets the form: the mark is the box on the list and nothing else, and a failing check clears its box and every box above it.

### Consequences

* Good, because a check ticks only its own line. A feature or component has a check of its own, which runs once everything under it is ticked.
* Good, because agents can work on different parts without sharing a file that holds everything
* Bad, because nothing gives a total. Someone who wants one can count the open lines.

## Pros and Cons of the Options

### A rule against each error

* Good, because each is easy to read
* Bad, because it only covers errors somebody has thought of
* Bad, because one such rule would have locked agents out of ordinary work

### Work out the state of the whole from the plan

* Good, because nothing is written by hand
* Bad, because it needs something that reads everything each time anything changes
* Bad, because counts hide the tasks behind them

### A check marks the one line it's for as passed

* Good, because it's how a task list between people works: do it, have it checked, check it off
* Good, because GitHub treats approvals the same way, and can [dismiss one when what was approved changes](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
* Neutral, because a later change can break something that has passed. It no longer counts as passed when its check next runs and fails.

## More Information

The architect decided on 2026-12-17 that no total of the whole project is kept, and each piece is checked and marked passed by itself. Keeping totals costs effort and adds nothing.

An agent takes as many tasks as the work needs. Each task is checked and marked passed on its own.
