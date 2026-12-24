---
status: accepted
date: 2026-12-23
decision-makers: architect
---

# Publish without an icon, and add one only if the plugin is submitted to Anthropic's directory

## Context and Problem Statement

`claude plugin validate` warns that the plugin has no icon. Does the plugin need one before it is published in its own public repository?

An icon isn't needed to pass `--strict`. With the README, license, author and marketplace description in place and no icon, `claude plugin validate --strict` exits 0. Only `--strict --profile directory`, the check for a plugin submitted to [Anthropic's directory](https://code.claude.com/docs/en/plugins/publish#submit-to-anthropics-directory), fails without one. Both were tried on scratch copies of `plugin/` with Claude Code 2.1.325, and both pass with a plain 512-pixel PNG at `.claude-plugin/icon.png`.

## Considered Options

* A. Publish with no icon, and validate with `--strict`
* B. Supply an icon before publishing

## Decision Outcome

Chosen option: "A", chosen by the architect, because people install from the public repository whether or not there is an icon, and nothing decided so far submits the plugin to the directory.

## Pros and Cons of the Options

### A. Publish with no icon, and validate with `--strict`

* Good, because nothing waits on artwork, and unknown fields and missing details still fail the check
* Bad, because an icon must be supplied before any later submission to the directory. The validator says the file is taken as the listing's icon only the first time the plugin is saved or submitted there.

### B. Supply an icon before publishing

* Good, because the plugin could be submitted to the directory with no further work on this point
* Bad, because someone has to make or approve a square PNG or JPEG of 512 to 2048 pixels, under 2 MB, that no one installing from the repository needs
