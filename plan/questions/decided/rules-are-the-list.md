---
status: accepted
date: 2026-12-17
decision-makers: architect
---

# Use the statements the product is held to as the task list

In this page, a rule is a statement on a list, which a check proves.

## Context and Problem Statement

A separate task file can leave out something that was agreed, and somebody has to notice. How is the work listed?

## Decision Drivers

* The list is everything that makes up the thing, and done parts stay on it
* A task has exact specs and outputs
* It can be taken in at a glance
* There's one list and one source of truth, with no second copy to keep in step

## Considered Options

* A file for each task
* The rules are the tasks

## Decision Outcome

Chosen option: "The rules are the tasks", because a list that is the agreed rules can't leave one out, and it's the only list. Whether the rules themselves are enough is settled in [design](design-drives-the-build.md).

The list is each statement the product is held to, a box linked to the section that defines it. A feature file is one way to check a statement, and is not the list ([what the plugin keeps](what-the-plugin-keeps.md)).

### Consequences

* Good, because a builder has nothing to guess between the task and the rule
* Good, because an agent can take several at once and each is still checked by itself
* Good, because there's no second copy to keep in step
* Bad, because work with no visible result, such as a tidy-up, has no place on the list. It belongs to the rule that needs it.

## Pros and Cons of the Options

### A file for each task

* Good, because a task can cut across rules
* Bad, because it needs its own check that every rule is covered

### The rules are the tasks

* Good, because a Gherkin rule already says what's expected, with exact values
* Good, because it's a work breakdown structure: the product, its parts, and what each must do. NASA's [WBS Handbook](https://www.nasa.gov/wp-content/uploads/2023/08/nasa-work-breakdown-structure-handbook.pdf) defines one as "a product-oriented hierarchical division of the hardware, software, services, and data required to produce the program's or project's end product(s)".
* Neutral, because the list sets no order: the lead decides with the architect what is built next

## More Information

The product owner and architect decided on 2026-12-17 that there is one list and one source of truth. The tasks are the product's components and features and the statements under them, nested. Stories aren't the list. They're what changes to the list are judged against, as [Trace stories to the build by the project manager's judgment, not by links](tracing-stories-to-rules.md) decided.
