---
status: accepted
date: 2026-12-17
decision-makers: product owner
---

# Split a story that has more than 5 acceptance criteria

## Context and Problem Statement

A story is one thing its role does. A story with many acceptance criteria is often more than one thing. Is there a limit on the criteria of a story in [the stories](../../stories.md), and what is it?

## Decision Drivers

* A story is small enough to read, check work against and try as one thing
* A limit that's written down is kept, or isn't written
* Nothing is split or kept whole by a number nobody can defend

## Considered Options

* Keep 5, and split the stories that go over
* Keep no number, and split a story that can't be walked or tried as one thing
* Raise the limit to 7, so that all stories fit

## Decision Outcome

Chosen option: "Keep 5, and split the stories that go over", because a story over 5 is usually more than one thing, and splitting costs little.

### Consequences

* Good, because each story is small enough to go through as one thing
* Bad, because nothing enforces 5. The product owner sees it when going through a story, and a reader may raise it.

## Pros and Cons of the Options

### Keep 5, and split the stories that go over

* Good, because there is [no agreed number](https://www.pluralsight.com/resources/blog/guides/refine-user-stories-and-acceptance-criteria-with-agile): that guide says "less than five criteria listed, ideally one to three", and that a long list may mean the story should be split. Other sources I found give 3 to 8 and 6 to 12, from search summaries I didn't read in full, so 5 is at the stricter end.
* Good, because a story over the limit tends to mix things that can be told apart
* Bad, because the figure is a rule of thumb, not a finding

### Keep no number, and split a story that can't be walked or tried as one thing

* Good, because it's how the [INVEST](https://xp123.com/articles/invest-in-good-stories-and-smart-tasks/) test for small is meant to be used: a judgment, not a count
* Bad, because it can't be checked, and the judgment is the agent's

### Raise the limit to 7, so that all stories fit

* Good, because nothing is split
* Bad, because the number is chosen to fit the stories there are, not what a story is. A search of published guidance gave ranges from 3 to 8 and 6 to 12, from summaries I didn't read in full.

## More Information

The product owner decided on 2026-12-17 that more than five acceptance criteria means the story is split.
