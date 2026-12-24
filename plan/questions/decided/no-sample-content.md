---
status: accepted
date: 2026-12-17
decision-makers: product owner
---

# Ship labelled blanks, never sample content

## Context and Problem Statement

An agent that's shown an example copies its content into work it has nothing to do with. How does the plugin show what a page should look like?

## Decision Drivers

* What's shipped fits any product
* An agent can tell what goes in each place

## Considered Options

* A filled-in example
* Labelled blanks

## Decision Outcome

Chosen option: "Labelled blanks", because an example's details anchor everything written after it.

### Consequences

* Good, because nothing from one product leaks into another
* Bad, because a blank explains less than an example, so its label has to be exact

## Pros and Cons of the Options

### A filled-in example

* Good, because it's quick to understand
* Bad, because agents take its subject as the pattern

### Labelled blanks

* Good, because it's what MADR's and arc42's own templates do

## More Information

The same goes for what kind of project it is. Nothing shipped assumes who a project serves, what its organization is for, or where its money comes from. The project's own outline says so.

The product owner decided on 2026-12-17 that nothing shipped uses specific examples, because an example anchors what an agent infers. Pages have labelled blanks.

A check's own examples are different. They're the exact values a statement is held to.
