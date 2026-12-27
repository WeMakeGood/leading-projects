---
status: accepted
date: 2026-12-17
decision-makers: architect
---

# Have another agent write each check first and see it fail, and rerun it

In this page, a rule is a statement on a list, which a check proves.

## Context and Problem Statement

Tests passed while the product didn't work. How is a check trusted, and what happens when it's changed or the code turns out to be faked?

## Decision Drivers

* What is marked passed can be tested, stands by itself and works
* Checks come from what's agreed, not from what was built
* An empty check can't count
* They take minutes, not days

## Considered Options

* The builder writes the tests
* Another agent writes them first, and each is seen to fail once
* Another agent writes them first, and the proof belongs to the check's exact code
* Break the code in many small ways

## Decision Outcome

Chosen option: "Another agent writes them first, and each is seen to fail once", because it's the established test-first practice, with the writing and the building kept apart. No hook records the failure and no proof is stored against a check's code, because the box is the only record of done: every ticked box is rerun, and the second verifier's review catches a check that was made weaker ([what the plugin keeps](what-the-plugin-keeps.md)).

When a verifier finds that the code is wrong or faked, or that a check is weak, it changes the check and shows it failing, which opens the box until the check passes. A verifier who wrote none of it looks at the checks and the code before the person is told a feature is ready. A ticked box means the work was tested, stands alone and works.

### Consequences

* Good, because a check that passed is run again after every builder's report
* Good, because the same passing check can't close a task that was found wrong
* Bad, because a rule added to something already built may pass straight away. The verifier then shows it failing on a copy with that code taken out.

## Pros and Cons of the Options

### The builder writes the tests

* Bad, because agents "[reliably skew positive when grading their own work](https://www.anthropic.com/engineering/harness-design-long-running-apps)"
* Not tried, because it is the failure this page is about

### Another agent writes them first, and each is seen to fail once

* Good, because a time limit on the whole run keeps it quick
* Bad, because in a trial a check changed afterwards kept its proof while accepting any answer at all

### Another agent writes them first, and the proof belongs to the check's exact code

* Good, because Cucumber's messages name the files that hold each example's steps, so it works in any language
* Good, because in a trial code with its answers written in passed its check, a check that also tried another number failed on it, and the code written properly then passed
* Neutral, because Cucumber doesn't name files that the steps bring in. In a trial, a change to one went unnoticed, so every file in `checks/` without steps counts too.
* Bad, because a check made weaker still failed when nothing was built, so failing again doesn't show that it's as strong as it was. In a trial, a second verifier saw both a weak check and faked code, and passed sound work. Each was tried once.

### Break the code in many small ways

* Good, because [mutation testing](https://stryker-mutator.io/docs/) finds weak checks
* Bad, because it runs the checks many times over, and tools exist only for some languages. A project can add one.
* Not tried, because of that cost

## More Information

The architect decided on 2026-12-17 that a task marked passed has been tested, stands alone and works, and anything short of that isn't done. A check is written first by another agent and seen to fail. Faked work stays open until a check catches it.
