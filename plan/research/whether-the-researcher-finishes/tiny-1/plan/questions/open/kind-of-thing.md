---
status: open
date: 2026-12-23
decision-makers: product owner
---

# What the organizer uses each Monday

## Context and Problem Statement
What sort of thing should the organizer use each Monday to make the coffee pairs? Choose by trying: each rough version takes about a minute. Use made-up names ([a list to paste](../../research/kind-of-thing/README.md)), and double-click the files in `plan/research/kind-of-thing/`.

## Decision Drivers
* Quick each Monday
* Last week is still known after the laptop has been shut down
* Groups paste into chat one to a line
* As small as the job

## Considered Options
* A page of our own: one file that opens in the browser
* A spreadsheet, which is what is used now
* A ready-made website, so nothing is built

## Decision Outcome
Recommended, until the product owner chooses: **a page of our own**. Of the three, it asks the least on a Monday and is the only one that remembers without the organizer doing something extra to make it. It needs no install or account, and the rough version sends the names nowhere.

What would change this:
* **The team uses Slack or Teams and names may go to an outside company.** Then look at [Donut](https://www.donut.com/pricing) first: it introduces people itself, so there may be no Monday job at all (not tried, see below).
* **The laptop's browser is Safari, or is set to clear its data.** The page's memory has to be tried there before building on it.

### Consequences
* Good, because Monday is paste, two clicks, paste.
* Bad, because last week is kept inside one browser on one laptop, where it can be cleared without anyone noticing. Pasting last week's chat message into the page restores it.

## Pros and Cons of the Options

### A page of our own
**Try it:** open [coffee-pairs-page.html](../../research/kind-of-thing/coffee-pairs-page.html). Paste names, **Make groups**, **Copy and remember**. Close it, open it again, and make groups again.

**Monday:** open, paste names, Make groups, Copy and remember, paste into chat.

**Ran** (Chrome, with the browser restarted between weeks, not the laptop):
* Last week was still there each time, and no pair repeated where one could be avoided. With three names it said which repeated.
* A real click on the button put the groups on the clipboard, one to a line.
* A copy of the file in another folder still remembered.

**What could lose last week:** clearing browsing data, a private window, another browser or computer, or copying the groups by hand instead of with the button. **Read:** browsers [don't promise](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage) how a page opened from a file is remembered, and Safari [deletes a website's saved data](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/) after seven days of Safari use without a visit. Whether that reaches a file like this is unknown; Safari and Firefox were not tried.

* Good, because it has the fewest steps and nothing to remember to do
* Good, because it is one small file
* Bad, because it is ours to build and fix

### A spreadsheet
**Try it:** open [coffee-pairs-spreadsheet.xlsx](../../research/kind-of-thing/coffee-pairs-spreadsheet.xlsx). Made-up names are in it, with groups beside them. Copy the groups in column C, use **Paste Special > Values** on cell E4, and watch column C change to avoid them.

**Monday:** open; copy last week's groups (column C); paste as values into column E; paste the new names into column A, deleting any left over below; copy column C; paste into chat; save.

**Ran** (Excel on a Mac, quit between weeks; the check filled the cells itself): with last week in column E, no pair repeated where one could be avoided. It has no macros.

**What could lose last week:** skipping the copy into column E, doing it after changing the names, or not saving. Each gives wrong or repeated groups with no warning (reasoned).

* Good, because it is familiar, and last week is in plain sight
* Good, because a copy of the file is a full backup
* Bad, because the organizer is the memory: a step done by hand, in the right order, every week
* Bad, because the formulas are hard to read or change, and this one stops at 16 names
* Unknown: Google Sheets and Numbers were not tried

### A ready-made website
**Try it:** open [Classeem's group generator](https://classeem.com/classroom/random-group-generator). Paste names, press **Pairs**, then **Save as class list** and **Save**. Open **Grouping rules**, tick **Avoid repeat partners**, press **Shuffle groups**, then **Show on board**, which is what records the week. Close the tab and come back.

**Monday:** open; paste names; Pairs; open Grouping rules; tick the box; Shuffle groups; Show on board; copy the groups out by hand.

**Ran** (Chrome, restarted between weeks):
* With the box ticked every time, no pair repeated from the week before.
* The box was unticked again on every visit. Left that way, nothing stops a repeat.
* It has no button to copy the groups.

**Read:** the site [says](https://classeem.com/classroom/random-group-generator) names stay in the browser (not checked).

* Good, because there is nothing to build
* Bad, because it has the most steps, and forgetting one brings repeats back
* Bad, because the groups do not copy in one action, which the stories ask for
* Bad, because it is a classroom tool that can change or start charging (reasoned)

Another site, [ETmantra's](https://etmantra.com/tools/group-maker), has a copy button, but after a restart it had kept the names and not the past groups (ran).

### Not tried
* **A chat app such as Donut.** It needs an account, the team's chat and their names. **Read:** its free plan covers [up to 24 people](https://www.donut.com/pricing) in Slack, there is a Teams version, and it [keeps track of past introductions to avoid repeats](https://help.donut.ai/en/articles/648344-what-does-pairing-mean-how-does-donut-pair-people). It replaces "paste names and press a button" rather than doing it.
* **A program installed on the laptop.** What the laptop runs and allows is not known, and it would give the same Monday as the page for more work (reasoned).

## More Information
The sources are linked beside what they support. [What each check does](../../research/kind-of-thing/README.md).
