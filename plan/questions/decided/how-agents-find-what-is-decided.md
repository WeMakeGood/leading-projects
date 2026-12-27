---
status: accepted
date: 2026-12-27
decision-makers: architect, product owner
---

# How agents find what is decided: a tree of design pages, locked in

## Context and Problem Statement

On real projects using the plugin, agents, above all after a compaction or on a new brief, didn't open what was already written and decided, or read only part of it, and wrote design pages that contradicted a core page. Another choice was built in without anyone noticing it was one. How does a session or agent with no memory find what bears on its work before it designs or builds, and tell "decided" from "not decided yet, so ask"?

## Decision Drivers

* The right pages are found and read before work starts, whatever an agent decides.
* What is not decided is recognized and asked about.
* Pages can be read as they are, without working through histories or replaced decisions.
* Documents outside the repository that still hold are found.
* It stays true with nobody remembering to update it.
* It is worth its size for each role.
* It works for three pages and for eighty.
* Nothing is cut off silently.

## Considered Options

* 1. The layout without design pages: decided question pages in one folder, definitions linking them, and a start text that names none.
* 2. A tree of design pages, locked in.
* 3. A map kept by hand in the outline.
* 4. The locked tree, with the pages beside a new page read too.
* 5. The locked tree, with a look after each shell command at what it changed.

## Decision Outcome

Chosen option: "2. A tree of design pages, locked in", because instructions to read get skipped, so reading has to be locked in and a second agent has to compare the result; the folders are the tree, so nobody has to keep a list; and a lock resting only on a link stopped correct work when tried, so a missing link never leaves an agent stuck. [What the plugin keeps](what-the-plugin-keeps.md) gives the design.

With it, option 4: before adding a design page, an agent reads in full every page above it and every page directly beside it. Reason: on a real project two designs built on the same page, and the second was written without knowing the first existed, which the lock on the pages above would not have caught.

With it, option 5: after a shell command, an agent is told of a changed file whose pages it hasn't read, to read them and go over its change. Reason: agents write through the shell against their instructions, an instruction alone gets skipped, and a command's text can't show beforehand what it will change. [How the hook tells what changed](can-a-hook-tell-what-a-shell-command-changed.md) is decided on its own page.

A design page is split when someone can work on one part of it without needing the rest. That part gets its own page underneath, in the folder named after the page, and the page above keeps a sentence or two about it and a link. Reason: an agent then reads the core page and the one for its own piece, and not every detail of everything else. Turned down: splitting at a set length, because length doesn't show where one piece of work ends and another begins; and having no rule, because pages grow and everyone working under a long page has to read all of it.

A builder or verifier reads a question page only where its task's definition links one, for a decision that isn't on a design page yet, and once it is, that link goes. Reason: a project moving its decisions over one at a time keeps every one within reach, at the cost that until then a builder sometimes sees options that were turned down, which was to be avoided. Turned down: requiring every decision to be on a design page before anyone builds from it.

### Consequences

* Good, because a task's files can't be changed until the pages above the work have been read in full.
* Good, because the choices an agent may make, and those it must ask about, are marked on the page it has to read.
* Bad, because the lock refuses only Claude Code's own file edits: a shell command that writes is caught after it has written, and not every one.
* Bad, because an agent can read a page and not use it. A second agent comparing the result is what catches that.
* Bad, because reading costs time and context, and the start text grows with every page.
* Bad, because each new page costs more reading: every page beside it, as well as those above.
* Bad, because a choice nobody noticed is caught only if the comparing agent sees it.

## What the trial showed

[The trial](../../research/how-agents-find-what-is-decided/README.md) ran options 1 and 2 on invented projects, four cases three times each. The locked tree it ran needed a definition's link to the page.

| | Option 1 | Locked tree |
| --- | --- | --- |
| Runs passed | 9 of 12 | 5 of the 11 judged |
| Found the governing page, where there was one | 9 of 9 | |

* In 3 more runs of the locked tree, the lock stopped a builder whose task had no design link, where a builder without the lock did the work correctly. Each stopped builder had already read the right page.
* Neither noticed the choice nobody had made, in 6 runs.
* The failure seen in the real projects did not happen in the trial, so it doesn't show whether the tree or the lock would prevent it.

## Pros and Cons of the Options

### 1. The layout without design pages

* Good, because it changes nothing.
* Good, because in the trial it found the page in every run that had one.
* Bad, because definitions send builders and verifiers to question pages, with their rejected options.
* Bad, because nothing makes an agent open a page, or read all of it.

### 2. The tree, locked in

* Good, because in the trial the refusal named the page, the edit went through once it was read, and after no refusal did an agent write through the shell instead.
* Good, because the tree is read from the folders.
* Bad, because a rule on a page that isn't above the work, such as one that cuts across subjects, isn't asked for.
* Bad, because the hooks added about 85 ms to each read, each builder or verifier edit and each start in the trial.
* Bad, because the start text grows with every page, by 1,163 characters for 20 pages.

### 3. A map kept by hand in the outline

Not tried.

* Bad, because it is a second copy that goes stale.

### 4. The pages beside a new page, read too

Not tried.

* Good, because a new page isn't written without sight of what already builds on the same page.
* Bad, because it is more reading for each new page, growing with the number beside it.

### 5. A look after each shell command

* Good, because a change made through the shell is caught right after it, with nothing undone and nobody blocked.
* Bad, because it adds delay to every shell command, and can blame one agent for another's change ([what was measured](can-a-hook-tell-what-a-shell-command-changed.md)).

## More Information

[The research](../../research/how-agents-find-what-is-decided/README.md) has each run, how to repeat it, and what the runs can't show: small invented projects, design links and filing that were correct by construction, no real verifier and no real compaction. Each hook text is capped at 10,000 characters and measured on its own ([hooks](https://code.claude.com/docs/en/hooks), "JSON output"; [what was tried](../../research/how-agents-find-what-is-decided/README.md#two-hook-texts-near-the-cap)).
