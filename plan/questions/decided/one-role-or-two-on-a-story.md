---
status: accepted
date: 2026-12-17
decision-makers: product owner
---

# Give each story one role

## Context and Problem Statement

A story begins "As a {role}". Some needs are had by both the product owner and the architect. A story is meant to be one thing its role does. It's also what each change to the plan is checked against. Does a story name one role, or can it name two?

## Decision Drivers

* A story says who needs it
* The same need isn't written twice, because two copies drift apart
* The role means something in a software project, as [Give people two roles](roles.md) decided
* The project manager checks each change to the plan against the stories, so a story needs one point of view

## Considered Options

* Name "product owner or architect" on those stories
* One story for each role
* One name for either role, "decision-maker"
* One role on each story, the one whose need it chiefly is

## Decision Outcome

Chosen option: "One role on each story, the one whose need it chiefly is", because whoever checks against a story needs one role's outcomes, and copying a story for the other role would write the same need twice.

A need about what people get is the product owner's. "Choose between options" names the architect, who chooses how it's built from researched options. The assignment is a judgment, cheap to change.

### Consequences

* Good, because each story has one role, as the story form asks, and is gone through once
* Bad, because a story can no longer say that the other role has the same need. Whoever checks a story for one role doesn't see the other's.

## Pros and Cons of the Options

### Name "product owner or architect" on those stories

* Good, because it says what's true, that either role can have this need
* Bad, because whoever checks outcomes has two points of view in one story, and a story that names two roles can't be read as one thing its role does

### One story for each role

* Good, because each story has one role
* Bad, because each such story is written twice, with the same criteria, and a criterion changed in one has to be changed in the other

### One name for either role, "decision-maker"

* Bad, because [Give people two roles](roles.md) rejected it. It says that someone decides, not what they're responsible for.

### One role on each story, the one whose need it chiefly is

* Good, because it keeps one copy of each need and one point of view for whoever checks against it
* Good, because the [Scrum Guide](https://scrumguides.org/scrum-guide.html) defines the product owner as accountable for the product's value, and the architect's judgment is separate, so each need has a clear owner
* Bad, because which role it is can be argued for the stories that both roles meet

## More Information

The product owner decided on 2026-12-17 that each story has one role.
