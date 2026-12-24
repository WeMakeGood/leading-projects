---
status: accepted
date: 2026-12-17
decision-makers: product owner
---

# Make trying part of closing a task, and launching a system the product has

## Context and Problem Statement

A story map can put trying and launching at the end, after building. But a story is tried as soon as its tasks have passed, and a product is released many times. Are trying and launching two steps, or one, and are they steps at all?

## Decision Drivers

* Real use starts early and goes on throughout
* A task closes only when it works
* Releasing is used again and again, so it's built and checked like any other part of the product
* Nothing keeps track of the whole

## Considered Options

* One activity, "Try and launch"
* Two activities, "Try" and "Launch"
* Trying is part of closing a task, and launching is a system the product has

## Decision Outcome

Chosen option: "Trying is part of closing a task, and launching is a system the product has", because neither is a step at the end. Trying is testing before a task closes, and releasing is a feature of the app that's used every time.

A task whose definition has a `Try:` line isn't closed until its checks pass and a person has tried it and said it works. The stories have no activity for trying or launching: the stories about trying are under "Build", worded for a task. "Cover what any product needs" asks about releasing and putting back a bad release, so releasing becomes a part of the product that agents build and check like any other. No stage in the plan is called launch.

### Consequences

* Good, because trying happens where the work is, task by task, so what a person sees and confirms is part of closing
* Good, because a product's release system is built and checked, not assumed
* Bad, because which tasks need a person's test is a judgment, and a task that needed one and didn't get the line is closed without it

## Pros and Cons of the Options

### One activity, "Try and launch"

* Bad, because the order in it, trying a story before launch, hides that trying begins during the build, and launch isn't a step

### Two activities, "Try" and "Launch"

* Bad, because a map with a "Try" activity after "Build" still shows trying as later than building, when it overlaps. The map can't show an overlap.
* Bad, because "Launch" is still a step at the end

### Trying is part of closing a task, and launching is a system the product has

* Good, because the [Scrum Guide](https://scrumguides.org/scrum-guide.html) says "Work cannot be considered part of an Increment unless it meets the Definition of Done": what has to be true before work counts as finished is part of finishing it, not a later activity
* Good, because [continuous delivery](https://martinfowler.com/bliki/ContinuousDelivery.html) treats release as something the product is kept ready for, with a deployment pipeline, so that "the software can be released to production at any time"
* Neutral, because the nested list gives the grouping: a part's own checks, and a person's test of a part, come after what's under it

## More Information

The product owner decided on 2026-12-17 that trying is testing before a task closes, not a separate activity at the end, and that launch is a system the product has, used again and again, and not a step.
