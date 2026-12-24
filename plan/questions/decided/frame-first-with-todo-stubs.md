---
status: accepted
date: 2026-12-21
decision-makers: architect
---

# Build a component's frame first, with `TODO {task}` stubs

## Context and Problem Statement

A check needs something to run against before its task is built, and something must say who makes it. [Take each story through the finished product before building what it needs](design-drives-the-build.md) starts from "Small parts were built in the hope that they'd fit together"; the story [Close a feature only when everything under it works together](../../stories.md#close-a-feature-only-when-everything-under-it-works-together) needs the connections to run, and checks run at the end do not show that. Is a component's frame built first?

## Considered Options

* A. No frame. The builder or verifier makes a stub when a check needs one. Cost: no step guarantees the stubs exist or that the pieces connect, so a check may crash instead of fail on its assertion, and a mismatch between pieces shows only at the end.
* B. A frame first: before a component's tasks are filled in, the builder puts up everything the component connects, end to end, with each unbuilt piece a stub marked `TODO {task}`; the frame is checked by running it end to end; the stubs are then filled in task by task. Cost: a check for the frame, and stubs that are replaced.

## Decision Outcome

Chosen option: "B", because it is the established walking-skeleton practice (Alistair Cockburn's walking skeleton; tracer bullets in *The Pragmatic Programmer*): a thin end-to-end version that runs from the start, which the rest is grown into. The connections then exist and run before any component's own check, which answers "Small parts were built in the hope that they'd fit together".

The builder builds the frame first when a component is new, with each piece not yet built left as a stub marked `TODO {task}`. Each task's check is then shown failing by assertion against the stubs, and built until it passes. A finished task leaves no stub of its own behind.

The frame has no task of its own ([what the plugin keeps](what-the-plugin-keeps.md)): "frame first" is in the builder's instructions, and the component's whole-unit check, written before anything is built, runs the frame end to end.

### Consequences

* Good, because a mismatch between the pieces of a component shows when the frame runs, not when the last task passes
* Good, because every later check fails on its assertion against a real stub and not by crashing
* Bad, because stubs are written to be replaced
* Bad, because a frame can run end to end and still say nothing true about each piece, so it does not replace the task checks
