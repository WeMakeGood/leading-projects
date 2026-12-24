---
status: accepted
date: 2026-12-17
decision-makers: product owner
---

# Take each story through the finished product before building what it needs

In this page, a rule is a statement that had to hold and had a check.

[What the plugin keeps](what-the-plugin-keeps.md) replaces how this is held. Research comes before any task exists, the architect chooses the design on a question page, and the lead decides with the architect what is built next. No story is signed off, no outline is approved, the design need not be whole before building starts, and an open question holds back only what rests on it, by the lead's judgment.

## Context and Problem Statement

Small parts were built in the hope that they'd fit together. Nothing showed that the rules add up to what people need. How do research and design drive the whole project, so that when every task has passed, the product works and meets the need?

## Decision Drivers

* When every task has passed, the product works and meets the need
* What's missing is found before building, with the person
* A person can read all of it, from the first day
* Nothing keeps track of the whole

## Considered Options

* Design comes first, as an instruction
* A status of the whole design, kept up to date
* Each story is walked by itself, and the whole is read when someone asks to go on
* Any gap stops everything

## Decision Outcome

Chosen option: "Each story is walked by itself, and the whole is read when someone asks to go on", because each story shows its own gaps before what it needs is built, and nothing has to be kept up to date.

Each story says who needs it, what they want to do and why, with acceptance criteria, under its activity on a story map. A criterion that can't be answered is a question. Stories aren't linked to tasks: the project manager checks every change to the tasks against the stories, as [Trace stories to the build by the project manager's judgment, not by links](tracing-stories-to-rules.md) decides. A project already under way is the first case the design is made for.

### Consequences

* Good, because a story can be tried as soon as its own tasks have passed, so real use starts early and goes on throughout
* Good, because a task that serves no story is raised by the project manager before it's built
* Bad, because an acceptance criterion that nobody thought of still isn't there. Only someone who knows the need sees that.

## Pros and Cons of the Options

### Design comes first, as an instruction

* Good, because there's nothing to build
* Bad, because an instruction alone leaves gaps unseen. In a trial, tracing a plan's stories to its rules found needs with no rule, such as what happens after a correction, and a reader with no context then found more, such as that nothing said who decides that a story can wait.

### A status of the whole design, kept up to date

* Good, because it can be looked at any time
* Bad, because something has to update it whenever anything changes, and it can be wrong in between
* Bad, because it isn't needed. A trial that read this whole plan and listed every gap took 12 milliseconds, and one with 40 parts and 400 rules took 18.

### Each story is walked by itself, and the whole is read when someone asks to go on

* Good, because it's [story mapping](https://jpattonassociates.com/the-new-backlog/): walking through the steps with people "helps me find things I've missed"
* Good, because a question found while doing it is worth more than a guess. [Example mapping](https://cucumber.io/blog/bdd/example-mapping-introduction/) writes it down, and reads many of them as a story that isn't ready.
* Good, because tracing both ways is established practice: every need has something that meets it, and [anything with no need behind it is questioned](https://swehb.nasa.gov/display/SWEHBVB/SWE-059+-+Bidirectional+Traceability+Between+Software+Requirements+and+Software+Design). [Spec Kit](https://github.com/github/spec-kit/blob/main/templates/commands/analyze.md) looks for both before building too, as advice.
* Neutral, because a change found after the outline is agreed is reviewed against the stories, and holds back only a task that was added and isn't reviewed yet

### Any gap stops everything

* Good, because nothing is ever built on a design that isn't whole
* Bad, because one new question late in the build stops work that has nothing to do with it
* Not tried. It's the chosen option with a wider stop, so it can be changed to this in one place.

## More Information

The product owner decided on 2026-12-17 that research and design drive the build. Each story is taken through the finished product before anything it needs is built, and a story in the backlog doesn't hold the build. A ticked task is tested, complete and working. A project already under way is the first case to design for.

In trials with readers who had no context, a part of a story whose rule didn't do what it said was the first thing raised. A part that had been taken out, with its rules, wasn't noticed. Each was tried once.

When design starts from stories and research, the task list always matches what people need. Missing tasks are found and filled in early, so that when every task has passed, the product works.
