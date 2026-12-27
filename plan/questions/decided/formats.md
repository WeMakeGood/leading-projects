---
status: accepted
date: 2026-12-17
decision-makers: architect
---

# Use published formats, and build only what enforces them

## Context and Problem Statement

Tools and formats for this already exist. What's adopted and what's built?

## Decision Drivers

* A person can walk through each part
* An agent can't mark its own work done
* Nothing agreed is dropped unseen
* It works on a project already under way

## Considered Options

* OpenSpec
* Spec Kit
* Beads
* Published formats with our own enforcement

## Decision Outcome

Chosen option: "Published formats with our own enforcement", because it's the only one that can meet all four. A design page follows no published format: it is plain Markdown in the plugin's own blank form ([what the plugin keeps](what-the-plugin-keeps.md)).

### Consequences

* Good, because people and agents already know the formats
* Bad, because the enforcement is ours to maintain

## Pros and Cons of the Options

### OpenSpec

* Good, because specs are kept by part, with scenarios
* Bad, because the agent that builds a task also marks it passed
* Bad, because its guide says "no phase gates" and unfinished work can be archived

### Spec Kit

* Good, because research and data come before tasks
* Bad, because the building agent marks its own tasks passed
* Bad, because it's organized by feature, not by part

### Beads

* Good, because it handles what depends on what
* Bad, because tasks live in a database a person can't read through
* Bad, because finished tasks are summarized away

### Published formats with our own enforcement

* Good, because each does one job well: [arc42](https://docs.arc42.org/) for the outline and components, [MADR](https://adr.github.io/madr/) for questions, [Gherkin](https://cucumber.io/docs/gherkin/reference/) for checks, [JSON Schema](https://json-schema.org/) for data, which a project uses when it builds a schema: the plugin [ships no form for it](the-plugin-ships-no-blank-schema-form.md)
* Good, because Cucumber runs Gherkin as tests
* Bad, because arc42 has no place for the stories. They're a [story map](https://jpattonassociates.com/the-new-backlog/) written as a list: the activities in the order the work happens, and under each its stories, each in the form [As a {role}, I want {what}, so that {why}](https://www.mountaingoatsoftware.com/agile/user-stories) with its acceptance criteria.

## More Information

The architect decided on 2026-12-17 to use the formats, structures and role definitions established practice already has, rather than tools and systems a model would make up. The hard work goes into research.

The first three were judged from their source and documents, not run.
