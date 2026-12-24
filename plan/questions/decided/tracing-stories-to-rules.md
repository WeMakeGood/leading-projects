---
status: accepted
date: 2026-12-17
decision-makers: product owner
---

# Trace stories to the build by the project manager's judgment, not by links

In this page, a rule is a statement that had to hold and had a check.

## Context and Problem Statement

Stories are user stories in plain words, mapped under the activities people do, with acceptance criteria. The plugin still has to find any need that nothing in the build provides, and any task that nobody needs, so that when every task is closed the product does what the stories say. How are stories and tasks related?

## Decision Drivers

* The task list is what gets built. Stories aren't, and are what changes to the list are judged against.
* A story can be read by itself, without links to follow
* A need that nothing provides is found, and a task that nothing needs is found
* Nothing keeps track of the whole, and there's no second copy to keep in step
* A change to the tasks, or to a story, is seen by the person whose it is

## Considered Options

* Links to rules in each story
* A traceability matrix in its own file
* A tag on each rule naming the stories it's for
* A tag on each rule naming the acceptance criteria it meets
* No link: the project manager judges each change against the stories and the tasks

## Decision Outcome

Chosen option: "No link: the project manager judges each change against the stories and the tasks", because stories aren't the task list, so a link from each criterion to a rule makes the stories a list of tasks again, and because whether a task serves a story is a judgment that a link only claims. A link also hides work that serves many stories at once.

When a task is added or removed, or a story is added or changed, the project manager is given the change with the stories and the tasks, and raises any story left unserved and any task that serves none. A story in the backlog is checked too, so that a change can't take away what it will need laid first. What it raises goes to the lead.

The review isn't recorded and nothing is held back for it ([what the plugin keeps](what-the-plugin-keeps.md)). It rests on the project manager's judgment and the lead's.

### Consequences

* Good, because the stories keep nothing but the need, and the task list keeps nothing but the build
* Good, because there are no tag lines to grow with every criterion a rule meets, and no tag to move onto the wrong criterion when criteria are added, removed or reordered
* Good, because a task that serves a story in a way a tag wouldn't name is still found, because the project manager reads what the task does
* Good, because work that serves many stories at once is found. A part that most of a system rests on serves no one story, so per-task story links don't identify it, though it is essential to the whole product. Reading the stories for the components they need does.
* Bad, because what a link would have shown mechanically is a judgment now. A story left unserved or a task that serves none can be missed, and nothing proves it until the product is used. In a trial, a model given the stories and a change raised each planted finding in three of three runs and no false one, but that's one change.
* Bad, because the project manager's brief holds every story, so it grows with the stories

## Pros and Cons of the Options

### Links to rules in each story

* Good, because the story shows its rules where it's read
* Bad, because a story can't be read without opening the rules it links to
* Bad, because a rule doesn't say what it's for, so finding one that no story needs means reading every story

### A traceability matrix in its own file

* Good, because a [requirements traceability matrix](https://en.wikipedia.org/wiki/Traceability_matrix) is the established form
* Bad, because it's a second copy of what the stories and rules say, kept by hand, and it can be wrong in between
* Bad, because it's a record of the whole, which this plan keeps out
* Not tried, because of that

### A tag on each rule naming the stories it's for

* Good, because it's what [Xray](https://confluence.getxray.app/display/XRAY/Testing+using+Serenity+BDD+and+Cucumber+in+Java) does: a Cucumber tag links tests to the story they cover
* Bad, because a story with one rule looks whole, though one of its criteria may have nothing

### A tag on each rule naming the acceptance criteria it meets

* Good, because the link is kept on the thing that meets the need, pointing up to it, as in [Doorstop](https://doorstop.readthedocs.io/en/latest/reference/item.html), and it's [bidirectional traceability](https://swehb.nasa.gov/display/SWEHBVB/SWE-059+-+Bidirectional+Traceability+Between+Software+Requirements+and+Software+Design) with nothing to keep in step
* Good, because it was tried on this plan: 44 stories, 126 criteria and 49 rules were read and traced in 13 milliseconds, and 96 stories, 480 criteria and 400 rules in 16. Taking a tag off showed its criterion as a gap.
* Bad, because in the same trial, a criterion added at the top of a story was silently shown as met by the rule tagged for the criterion it displaced. Only the last criterion showed as a gap.
* Bad, because it makes each criterion a task to be met, and so the stories become the task list

### No link: the project manager judges each change against the stories and the tasks

* Good, because it's impact analysis, which [NASA's requirements management](https://www.nasa.gov/reference/6-2-requirements-management/) asks of every change: it's reviewed and its impact assessed
* Good, because it was tried for real. A model given this plan's stories, its task list and a change that removed two tasks and added two raised, in each of three runs, the story left unserved by one removal, the backlog story that lost its foundation in the other, and the added task that no story needs, and it didn't raise the added task that was needed. Given a change that added one needed task, in one run, it raised only the criteria of one new story that the list had no tasks for yet, which was true.
* Neutral, because a model's judgment varies between runs. The three runs agreed here, but that's one change, one model and one effort setting.
* Bad, because of the costs above

## More Information

The product owner and architect decided on 2026-12-17 that stories aren't the task list and what gets built is. Tasks are the parts of what's being built and the work under them. Stories are what changes to the task list are judged against. When a task is added or removed, the project manager checks the change against the stories and raises any story left unserved or any task that serves none, which is a judgment and part of why the project manager is an agent and not a script.

Because stories don't link to tasks, nothing needs to identify a criterion by its position or by an id. The criteria are numbered 1, 2, 3 in order, because Markdown shows a list's numbers by position whatever is written.

The stories' form and the story map come from the product owner's direction, with [INVEST](https://xp123.com/articles/invest-in-good-stories-and-smart-tasks/) for size and the [story map](https://jpattonassociates.com/the-new-backlog/)'s structure: activities in the order they're done, with stories under each. The backlog is [how a story that can wait is kept](a-story-that-can-wait-stays-on-the-map.md).