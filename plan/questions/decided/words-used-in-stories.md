---
status: accepted
date: 2026-12-17
decision-makers: product owner
---

# Keep stories in plain words, with no section of terms

## Context and Problem Statement

[stories](../../stories.md) uses words that mean something particular in this plugin, such as task and statement. They are defined in [the plugin's skill](../../../plugin/skills/leading-projects/SKILL.md), where they are used, and this plan's outline has no glossary (arc42, section 12). Should `stories.md` get a short section, "Words used here", so that someone reading the stories doesn't have to look elsewhere?

## Decision Drivers

* A story can be read by itself, without anything else to open
* A reader with no context is given one story, and nothing else, so a section at the top of the file never reaches it
* No second copy of a meaning that can drift from the first
* Some products need a glossary, because their domain does

## Considered Options

* No section. A glossary in the outline holds the terms.
* A short section, "Words used here", at the top of `stories.md`
* No section, and a story explains a term where it uses one that isn't plain

## Decision Outcome

Chosen option: "No section, and a story explains a term where it uses one that isn't plain", because a story must read by itself and a section at the top of the file can't reach the one who reads it with the least. A project whose domain needs a glossary, such as the terms and document structures of an accounting tool, keeps one.

### Consequences

* Good, because the story is whole wherever it's read, including by the reader given only that story
* Good, because no second list of meanings is kept
* Bad, because some stories get a few words longer
* Bad, because a term explained in two stories can be explained differently. A reader with no context would find it.

## Pros and Cons of the Options

### No section. A glossary in the outline holds the terms.

* Good, because there's one copy
* Bad, because the product owner has to open the outline, and a reader given one story doesn't have it

### A short section, "Words used here", at the top of `stories.md`

* Good, because the product owner has the terms in the file they read
* Bad, because it's a second copy of a glossary, kept by hand
* Bad, because a reader is given a story, not the file, so it doesn't see the section

### No section, and a story explains a term where it uses one that isn't plain

* Good, because it holds for every reader
* Bad, because of the extra words and the chance of two explanations

## More Information

The product owner decided on 2026-12-17 that stories stay in plain words with no section of terms, unless the product's domain needs a glossary.
