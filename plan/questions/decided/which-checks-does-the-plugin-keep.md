---
status: accepted
date: 2026-12-23
decision-makers: architect
---

# Keep only the checks that would fail someone, each once

## Context and Problem Statement

Which checks does the plugin keep, and when is one added?

## Considered Options

* A. Keep every check written
* B. Keep a scenario only where it would fail someone and no other catches it
* C. Keep one scenario for each statement

## Decision Outcome

Chosen option: "B", because a person can't review a large set of checks, and each design change means updating more of them. "C" would leave a statement that can break in several ways, such as "never overwrites", proved in one.

**The test for keeping or adding a scenario:** who would be failed if it broke, and does another scenario already catch it?

Each statement keeps a check.
