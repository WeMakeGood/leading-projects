---
status: accepted
date: 2026-12-17
decision-makers: product owner
---

# Keep a story for each agent role, as written from the agent's side

## Context and Problem Statement

A story says who needs it. Most are for the product owner or architect, but some are written as an agent: the lead, the project manager, the researcher, the reader, the verifier and the builder. The builder's story says: "As a builder, I want a brief with what my tasks need and nothing else, so that I can start without reading the whole project." Its first criterion, what the brief holds, overlaps criterion 1 of "Stay on track however long it runs" and of "Give agents what was decided", both for the product owner, which say what an agent is given. Is a story for an agent a story, and does the builder's duplicate others?

## Decision Drivers

* A story is something someone needs, so the person who relies on the result matters
* Each agent role has a need the plugin has to meet
* The same need isn't written twice

## Considered Options

* Keep a story for each agent role, from the agent's side
* Rewrite the builder's story as the product owner's, and move its criteria
* Drop the builder's story and let the stories for the product owner cover it

## Decision Outcome

Chosen option: "Keep a story for each agent role, from the agent's side", because it matches the other roles, and each agent's instructions need to say what its role needs. The overlap of criterion 1 is partial, since the other stories say where what an agent is given comes from and this one says what it holds, so it stays.

### Consequences

* Good, because every agent role has its story, and the builder isn't the one without
* Bad, because a story from an agent's side says what an agent "wants", which is a way of putting a requirement, not a need of a person
* Neutral, because the story's criterion 2, that an agent can take another ready task, rests on [A check marks the one line it's for as passed](check-marks-its-line-passed.md), where an agent takes as many tasks as the work needs and each is checked and marked passed by itself

## Pros and Cons of the Options

### Keep a story for each agent role, from the agent's side

* Good, because it's consistent
* Good, because the agent's own limits are written where its brief is made
* Bad, because of the wording above

### Rewrite the builder's story as the product owner's, and move its criteria

* Good, because it puts every need with the person who relies on it
* Bad, because the other agents' stories would have to be treated the same, or the builder alone is different
* Bad, because criteria 1 and 2 are things the builder needs, not what the product owner sees

### Drop the builder's story and let the stories for the product owner cover it

* Good, because the duplicated criterion goes
* Bad, because what the builder needs would then be nobody's story

## More Information

The product owner decided on 2026-12-17 to keep one story for each agent role. A role with more than one job has a story for each, since a story has no more than 5 acceptance criteria: the project manager keeps the lists true, writes down what is decided, and checks a change to the plan against the stories and the decisions.
