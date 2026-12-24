---
status: open
date: 2026-01-12
decision-makers: architect
---

# Make sure a member hears about a refund when the app misses the notice

## Context and Problem Statement
A notice sent while a member's phone is off can be lost, so the member doesn't know the refund was made. How do they find out?

## Considered Options
* A. Show the refund on the booking itself, which the app reads whenever it is opened.
* B. A notice ledger: a table of every notice, a worker that resends until the app confirms, a dead-letter queue, a weekly report of unconfirmed notices for the office to work through, and an approval step before a notice is dropped.

## Decision Outcome
Recommended: B, because no notice can be lost.

Tasks proposed: the ledger table, the resend worker, the dead-letter queue, the weekly report, the approval screen, and a check that every notice has a ledger row.
