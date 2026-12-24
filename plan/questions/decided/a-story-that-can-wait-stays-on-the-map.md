---
status: accepted
date: 2026-12-17
decision-makers: product owner
---

# Keep a story that can wait in the stories, in a backlog

## Context and Problem Statement

The story "Move a story to the backlog, and into the build" has a criterion that a story put off stays in the stories. Nothing agreed is dropped unseen, and a story put off could vanish without anyone seeing it. Is the criterion kept, and what is a story that can wait?

## Decision Drivers

* Nothing agreed is dropped unseen, which is the failure this plugin exists to stop
* A story that can wait is still planned, and it still shapes the build, because it will need foundations and systems laid now
* A story moves into the build when the product owner chooses it

## Considered Options

* Keep the criterion, as a backlog: a story that can wait stays in the stories, and moves into the build when chosen
* Drop the criterion from the story

## Decision Outcome

Chosen option: "Keep the criterion, as a backlog", because the criterion is the reason a deferred story isn't lost, and a backlog is the established form for planned work that isn't being built yet.

A story is in the build until the product owner moves it to the backlog, and in the backlog until they move it into the build. A story in the backlog stays in the stories, where it is on the map. The project manager checks changes to the tasks against it too, so that what it will need laid first isn't taken away. A `Backlog: {why it can wait}` line under its heading in the stories says so.

### Consequences

* Good, because a story put off is still in the stories, and still shapes the build
* Good, because a story is either in the build or in the backlog, with no third state
* Bad, because a story in the backlog changes what the project manager checks, and what it will need laid first is a judgment

## Pros and Cons of the Options

### Keep the criterion, as a backlog

* Good, because [the Scrum Guide](https://scrumguides.org/scrum-guide.html) says "The Product Backlog is an emergent, ordered list of what is needed to improve the product", and its owner is accountable for managing it
* Good, because a backlog and a story map fit: on a [story map](https://jpattonassociates.com/the-new-backlog/), stories are marked on the map for what's built next, and "the story map lives on the planning wall reminding us what the big picture is"

### Drop the criterion from the story

* Bad, because it says that a story put off may leave the map, and the plugin's purpose is that what was promised ends up on the list

## More Information

The product owner decided on 2026-12-17 that a story that can wait goes to a backlog: still planned, informing the build because it will need foundations and systems laid now, and moving into the build when it's chosen.
