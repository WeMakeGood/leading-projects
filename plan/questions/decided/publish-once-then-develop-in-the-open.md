---
status: accepted
date: 2026-12-22
decision-makers: architect
---

# Publish once from a clean start, then develop in the open

## Context and Problem Statement

People install the plugin from a public repository, `WeMakeGood/leading-projects`. It was made in a repository whose history is exploratory builds and tests, full of references that would only confuse someone new. How does the plugin reach the public repository, and where does development go on after that?

## Decision Drivers

* A reader of the project needs what holds and why; the exploratory history gets in their way, and keeping it private loses little
* Only what the plugin folder holds is copied to a user's cache, so what users receive is limited by that folder, not by what else the repository holds
* No step we must build and keep running beyond what the plugin needs
* A decision costly to reverse is the architect's

## Considered Options

* A: develop privately, and release only the plugin to a separate public repository
* B: the same split, with the plan and checks also released
* C: publish once from a clean start, then develop in the open

## Decision Outcome

Chosen option: "C: publish once from a clean start, then develop in the open", because the history it starts without would only get in a reader's way, and every public plugin surveyed develops in one repository.

What holds:

* `WeMakeGood/leading-projects` is created empty and public. Its first commit is the current tree, tagged as a release.
* The plugin's manifests name Make Good as the author. Commits and tags, the first included, carry the git identity of whoever makes them.
* From then on all development, of the plan, the checks and the plugin, happens there.
* The repository the plugin was made in is a private archive, `WeMakeGood/leading-projects-archive-2026-12`. Making it public, or pushing its history to the public one, is ruled out: neither is a clean start.
* The version is raised and tagged at publishing, and then with each release, as [what marks a release of the plugin](what-marks-a-release-of-the-plugin.md) says.
* The one README is at the top of the repository. The license is Apache-2.0: its text is in `LICENSE` at the top and, the same file, in `plugin/LICENSE`, and `plugin.json` says `"license": "Apache-2.0"` ([why there](#where-the-readme-and-license-sit)).
* What is done before and at publishing is under [the public repository](../../components/plugin/README.md#the-public-repository-wemakegoodleading-projects-starts-at-one-commit-of-this-tree-and-claude-code-installs-the-plugin-from-it), on the list.

### Consequences

* Good, because there is one repository to work in, and nothing is copied between two
* Good, because it is how every public plugin surveyed is built, so users and contributors find what they expect
* Good, because the plan and the checks are open to the people the plugin is released to
* Bad, because everything committed after publishing is public and stays so, so material from outside the project has to stay out of commits
* Bad, because the public history starts at publishing: what a page said before then is only in the archive

## Pros and Cons of the Options

### A: develop privately, and release only the plugin to a separate public repository

* Good, because the plan, the checks and the history stay private
* Good, because it can be undone: nothing public holds more than the plugin
* Bad, because the copy from the private repository to the public one is ours to build and run at each release, and no project surveyed does it
* Bad, because the people the plugin is released to see a plugin with no plan or checks behind it

### B: the same split, with the plan and checks also released

* Good, because the plan and checks are open
* Bad, because it has the copy step of A, and two repositories to keep in step

### C: publish once from a clean start, then develop in the open (chosen)

* Good, because every public plugin surveyed keeps its development files beside the shipped plugin in one repository, and limits what users receive by the plugin folder
* Good, because Anthropic's documentation describes no separate private development repository
* Bad, because of the costs listed under Consequences

## More Information

Evidence: the public plugin repositories surveyed, Anthropic's claude-plugins-official, anthropics/skills, anthropics/knowledge-work-plugins and four community projects, each keep development files beside the shipped plugin in one repository. Only the plugin folder is copied to the user's cache ([Plugin loading reference](https://code.claude.com/docs/en/plugins/loading.md), "In-place and copied plugins"). The survey is not reproduced here.

GitHub redirects a renamed repository's old name only until the name is used again ([Renaming a repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository)). So the archive's clone has to name the archive as its remote, or its next push goes to the public repository.

The publishing steps are [rehearsed against stand-ins](../../research/publishing-steps/README.md).

### Where the README and license sit

GitHub shows a README on a repository's front page from `.github/`, the top or `docs/` ([About READMEs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes)), and its license detector reads files at the top and under `LICENSES/` ([Licensee](https://github.com/licensee/licensee/blob/main/docs/what-we-look-at.md)). An install gets only the plugin folder, so the license text is in both places: two copies of a text nobody edits, which the package's check holds the same.

Nothing needs a README in `plugin/`. The details shown before an install are the description and the components ([Install and manage plugins](https://code.claude.com/docs/en/plugins/install)). `claude plugin validate --profile directory`, the check for Anthropic's directory, takes the README at the top of the repository for a plugin folder with none (tried, Claude Code 2.1.325). The directory's [checklist](https://claude.com/docs/plugins/pre-submission-checklist) asks for one in the plugin folder, so a submission would settle which holds.

A symlink in place of the second license file is ruled out. Git for Windows [leaves symlinks off](https://github.com/git-for-windows/git/wiki/symbolic-links) by default, and installed from a clone without them, the plugin's `LICENSE` held only the words `../LICENSE` (tried with `core.symlinks=false`).

### The license

Options weighed: Apache-2.0; MIT, the shortest, with no patent clause; and keeping all rights, which doesn't fit developing in the open. Chosen: Apache-2.0, because it is the license Anthropic's own plugins use, and it includes a contributor patent grant. That Anthropic's plugins use it is not verified here.
