---
status: accepted
date: 2026-12-23
decision-makers: product owner, architect
---

# Give people two roles, and separate agents only where what they may do or see differs

## Context and Problem Statement

Agents judged their own work and turned proposals into decisions. Who does what, and who writes the plan?

## Decision Drivers

* Whoever builds something doesn't judge it
* Research happens in design, not in the middle of coding
* A role means something in a software project
* Design is decided with the people, not by an agent alone

## Considered Options

* For the people: one person called the decision-maker, or a product owner and an architect
* For the plan: the researcher writes it, or the project manager does and the researcher only answers questions

## Decision Outcome

Chosen for the people: "a product owner and an architect", because they're two kinds of judgment, and both names are already understood.

Chosen for the plan: "the project manager writes it, and the researcher only answers questions", because keeping track of the project and keeping its list up to date is what a project manager is for. Design belongs to the lead and the architect, in conversation.

### Consequences

* Good, because an organization can split the two people's roles and one person can hold both
* Bad, because each question has to say whose it is
* Good, because whoever finds the evidence doesn't choose the design
* Bad, because a decision reaches the plan through the lead's brief, and what the brief leaves out is missing until the project manager or the lead notices
* Bad, because the project manager checks against the stories changes it wrote down itself

## Pros and Cons of the Options

### One person called the decision-maker

* Bad, because it says that someone decides, not what they're responsible for

### A product owner and an architect

* Good, because the [Scrum Guide](https://scrumguides.org/scrum-guide.html) defines the product owner as accountable for the product's value, and able to delegate
* Good, because questions about how it's built need a different judgment from what people need

### The researcher writes the plan

* Good, because whoever found the evidence writes it down with nothing lost on the way
* Bad, because a researcher that designs and writes the plan goes past its question: in a small trial it built a whole app instead of answering one, and the project manager was never called

### The project manager writes the plan

* Good, because one role keeps what people need, what was decided, what is done and what is next
* Bad, because of the costs under Consequences

## More Information

**Product owner, a person:** owns the stories, says which ones are in the build and which wait in the backlog, decides questions about what people get, and tries what needs a person's test.

**Architect, a person:** during design, chooses the example to follow for each solved problem, once, and new designs. Both from what research found.

**Agents,** with their tools and models in [what the plugin keeps](what-the-plugin-keeps.md):

* **Lead:** talks with people, manages the research and applies it to the design in conversation with the architect, and hands out work. Gets the list approved before work starts. What kind of thing to make, where the person hasn't said, is a design decision they make together. Can't write files or run commands.
* **Researcher:** answers one question the lead gives it, from how others have solved the problem and from small tests, and brings back the answer with its evidence. Doesn't choose the design. Inside the project it writes only under `plan/research/`, its own tests included, which tick no box on the project's lists.
* **Project manager:** keeps the plan true: what people need, what was decided, what is done and what is next. Writes down what the lead and the architect decide (the outline, stories, tasks and their definitions, and decisions with reasons) and adds nothing of its own; what is missing or contradicts the plan goes back to the lead. Each time any agent hands work back, compares it with the list, brings the plan up to date, runs the checks after a build, and says what is done, what is next, and what drifted or was forgotten. Records that the person tried something. May write anything under `plan/` except check files and `plan/research/`, and agent instruction files (`CLAUDE.md`, `CLAUDE.local.md` and `AGENTS.md` in any folder, and `.md` files under a `.claude/` folder at any depth, except in a check folder or `plan/research/`). Doesn't tick a box by hand, and doesn't talk to the person.
* **Reader:** reads one page and what it links to, and nothing else. Can't write anything.
* **Verifier:** writes the checks. Can't write the product or the plan.
* **Builder:** writes the product, and runs the script's check on each task it finishes. Can't write the checks or anything under `plan/`, and doesn't tick a box by hand.

When a conversation or a project under way is taken in, the lead decides the stories with the product owner, a researcher answers what the code really does, and the project manager writes it down.

A small change to something that exists goes straight to a builder, who makes it and reruns the checks that cover it.

A project with no testing tool needs one before its first check: it goes on the list for approval, then a builder installs `@cucumber/cucumber` (`cucumber-js` on npm is [a different package](../../research/how-the-lead-works/README.md#the-check-line)). The builder does it without waiting for a failing check, and where the install has a box, the box's `Check:` shows that the tool runs. Check lines use `npx --no-install`, so that a check never downloads anything.

The two people's roles, product owner and architect, were agreed on 2026-12-17. The name `project-manager` was confirmed on 2026-12-17, because it names who does the work, not what it does.

Research happens during design, where problems are found and solutions settled. Building happens in the middle of coding. They need different agents working in different ways.
