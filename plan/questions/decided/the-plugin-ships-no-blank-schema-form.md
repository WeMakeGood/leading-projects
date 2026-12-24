---
status: accepted
date: 2026-12-23
decision-makers: architect
---

# Ship no blank schema form: a project's schema is a deliverable

## Context and Problem Statement

Does the plugin need a blank form for data schemas? Nothing in the plugin would tell anyone to fill one in, and nothing would read it.

## Considered Options

* A. Ship a blank `schema.json` among the forms
* B. Ship none, and have a project make its schemas the way it makes anything else

## Decision Outcome

Chosen option: "B", because designing data formats and schemas is part of the project, and a schema is a deliverable. It goes through the same steps as anything else the project makes: a researcher works out a rough design and tries it, the lead and the architect decide, a verifier writes its check first and later reviews it for consistency and fidelity, a builder builds it into the product, and the project manager tracks it on the list.

A project's schemas are written in [JSON Schema](https://json-schema.org/) ([formats](formats.md)).

### Consequences

* Good, because a schema has a box and a check, like the rest of the product
* Bad, because a project gets no starting form for one
