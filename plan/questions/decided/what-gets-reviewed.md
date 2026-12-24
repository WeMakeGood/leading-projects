---
status: accepted
date: 2026-12-17
decision-makers: product owner
---

# Review what's novel, and agree an example once for what's solved

## Context and Problem Statement

Reviewing everything makes delegation impossible, and reviewing nothing lets mistakes through. What do people review before something is built?

## Decision Drivers

* People can delegate and still be part of it
* Their time goes to what nobody has worked out yet

## Considered Options

* Review every statement
* Review what's novel, and agree an example once for what's solved

## Decision Outcome

Chosen option: "Review what's novel, and agree an example once for what's solved", because a solved problem already has good examples to follow, and a novel one doesn't.

### Consequences

* Good, because people see what's new
* Bad, because a wrong choice spreads to everything that follows it, so choosing one deserves more care than reviewing one statement

## Pros and Cons of the Options

### Review every statement

* Bad, because nothing can be delegated

### Review what's novel, and agree an example once for what's solved

* Good, because it's how IT teams treat a [standard change](https://www.servicenow.com/docs/r/xanadu/it-service-management/change-management/change-types.html): approved once, then followed

## More Information

A statement is **novel** when no choice can be named for it, when it departs from that choice, when it's used in conditions the choice wasn't proven in, or when it joins solved parts in a way that hasn't been proven. If it's unclear, it's novel. The builder doesn't decide.

A page that must make sense to someone new is given to a reader with no context when the lead judges it worth it, and a statement about an agent file or the skill always has a cold read ([what the plugin keeps](what-the-plugin-keeps.md)). The reader is asked among other things what solved problems the page ignores, and what was fixed and what was dismissed are both shown.

The product owner agreed on 2026-12-17 to review what's novel and agree an example once for what's solved, and that testing keeps going alongside the design.
