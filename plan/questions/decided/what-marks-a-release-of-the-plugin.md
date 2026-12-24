---
status: accepted
date: 2026-12-22
decision-makers: architect
---

# Raise the plugin's version and tag it first at publishing, and not before

## Context and Problem Statement

An installed copy of a plugin updates when its version changes, so a release needs a mark that says when the version is raised. A check that a release was made can't fail correctly without one: it can't tell "a release is due and wasn't made" from "no release yet".

Three things need settling. What marks a release: a git tag, a release commit form, every change to `plugin/`, or the end of a feature worked out from the plan. What "says what changed" means when the plan keeps no changelog and git holds the history. And what a check can then assert, and how it is shown failing.

Two kinds of release are kept apart here. This page is about the releases of this plugin, the repository the plan lives in. A project that uses the plugin has its own releases: the story "Cover what any product needs" (criterion 3: "Releasing is built and checked as a part of the product like any other, and used again at every release") makes that a part of that product, built from its own stories. Nothing decided here is shipped to such a project or stands in for its release part. The plugin's own release practice may serve as one worked example for a project to look at, and no more.

Two facts from the documentation bear on the question, and the second limits when the version matters. Installs copied into Claude Code's cache update only when the computed version changes: the version is "the `version` field in the plugin's manifest" first, then the marketplace entry, then, when neither is set, the commit SHA of the source, so a pinned version "keeps every user on the cached copy until its author changes the string, however many commits they push" (Plugin loading reference, "Versions and updates"). But a plugin from a marketplace added from a local path "loads in place": edits "take effect at the next session start or `/reload-plugins`, without a version bump" (same page, "In-place and copied plugins"). This repository's marketplace is added from its folder, so installs made that way don't depend on the version at all. The version matters to a copy hosted in git.

## Decision Drivers

* An install added from a local folder loads the plugin in place and sees no version raise
* A check can fail correctly: "release due and not made" and "no release yet" give different results
* The plugin stays small: no new machinery beyond a few lines in what already reports on the plan
* No changelog and no status prose in the tree: git holds what changed
* Commits say why, and nothing is pushed
* A published release is not changed afterwards
* This plugin's releases and a using project's releases stay apart

## Decision Outcome

Chosen option: "The version is first raised, and tagged, at publishing", because an install added from a local folder loads the plugin in place, so a version raise reaches no install while no copy of the plugin is hosted in git. Nothing is released until publishing. Making a release is this repository's own step, not a feature of the plugin, so the list has no task for a later release; its publishing box covers the first.

What holds:

* The version in `plugin/.claude-plugin/plugin.json` stays as it is until publishing. This repository reads the plugin in place and needs no raise.
* At publishing, the version is raised in `plugin.json` with a commit whose message says why, before the public repository's first commit is made, and that commit is tagged with `git tag -a leading-projects--v{version} -m "{what installs now get, and why}"` ([the steps](../../components/plugin/README.md#the-public-repository-wemakegoodleading-projects-starts-at-one-commit-of-this-tree-and-claude-code-installs-the-plugin-from-it)).
* Each later release is the same: a raise, an annotated tag, and `main` and the tag pushed together or not at all (`git push --atomic`). `claude plugin tag` isn't used: `claude plugin validate --strict` already fails when the manifest and marketplace versions differ, and its `--push` sends the tag without `main`.
* "Says what changed" is the tag's annotation, readable with `git tag -n` in a clone and, for someone with only the address, on the releases page: each tag gets a GitHub release made from its message ([`gh release create {tag} --verify-tag --notes-from-tag`](https://cli.github.com/manual/gh_release_create), run in a clone whose `origin` is the public repository). Neither is a file in the tree, so nothing accumulates there and CLAUDE.md's rule against a changelog holds.
* The number follows [Semantic Versioning](https://semver.org/): while major is 0, "Anything MAY change at any time". The architect sets the rule for which number rises.
* A tag is pushed only when the person asks, as with any push.

### Consequences

* Good, because no version is raised for an install that would not see it, and no task or check is kept for a step with no effect here
* Good, because the mark is plain git (`git tag -n`, `git describe`, `git show {tag}:plugin/.claude-plugin/plugin.json`)
* Good, because a released version can be found again by its tag, which putting back an earlier release needs
* Good, because this plugin's releases and a using project's releases stay apart: the story "Cover what any product needs" (criterion 3) makes a project's release a part of that product, and nothing decided here is shipped to it
* Bad, because the first tag is made at publishing, so no earlier state of the plugin has a release to go back to, only a commit hash
* Bad, because at a release after the first nothing checks that the tag's name matches the version or that nothing is left uncommitted; both rest on whoever publishes

## Considered Options

* Every change to `plugin/` raises the version
* A release commit form: a commit whose message starts "Release {version}" and touches only `plugin.json`
* An annotated tag `leading-projects--v{version}` made at the end of each feature, its message saying what changed, with the end of a feature worked out from the plan and a release that is due and not made named by `tasks.mjs report`
* No version at all, so installs follow the commits
* The version is first raised, and tagged, at publishing (chosen)

## Pros and Cons of the Options

### Every change to `plugin/` raises the version

* Good, because a check is easy to write and fails correctly: a commit that touches `plugin/` and not the version is a fault
* Good, because every install gets every change
* Bad, because every builder's commit to `plugin/` carries a raise
* Bad, because a version then names a half-built state, so it can't say "the feature is finished" and has no meaning for a person choosing which release to go back to
* Bad, because [Semantic Versioning](https://semver.org/) says "Once a versioned package has been released, the contents of that version MUST NOT be modified", which treats a version as a release, not a build number

### A release commit form

* Good, because it needs nothing but git log, and `npm version` is an established small-tool form of the same thing: "it will also create a version commit and tag", with a message option
* Bad, because a commit message is the mark, so "due" still has no source: the check can see that a release commit has the right form, and can't see that one is missing
* Bad, because a commit message can't be told from a similar message, and a release found by searching messages can't be moved to, as a tag can
* Bad, because the message holds what changed only as a convention, with nothing that git itself treats as a release

### An annotated tag at the end of each feature, with a due release named by the report

* Good, because git itself treats it as the release: "Annotated tags are meant for release while lightweight tags are meant for private or temporary object labels" ([git-tag](https://git-scm.com/docs/git-tag)), and `git describe` ignores lightweight tags by default
* Good, because the tag name `<plugin-name>--v<version>` is what a plugin depending on this one would resolve a version range against ([Plugin dependencies](https://code.claude.com/docs/en/plugins/dependencies.md), "Create a release tag")
* Good, because a tag, once pushed, is not changed ([git-tag](https://git-scm.com/docs/git-tag): "people MUST be able to trust their tag-names"), which matches a released version being fixed
* Neutral, because naming a feature in the annotation is this page's device for connecting a tag to the plan. Established practice has no equivalent, since released software has no plan.
* Bad, because the report gains git calls, the recurring duty sits in the report and not in a box, and a tag stays local until pushed

### No version at all, so installs follow the commits

* Good, because the question goes away. Claude Code's documentation says to "leave `version` out of both the manifest and the entry" "to let users track commits instead", and then "users track your commits" ([Host and maintain a marketplace](https://code.claude.com/docs/en/plugins/host-marketplace.md), "Release a new version"); what changed is then each commit's message, which CLAUDE.md already says gives the why
* Good, because there is no number to keep in step with anything
* Bad, because installs then receive every half-built state
* Bad, because nothing names a release, so putting back an earlier one has only a commit hash to give, and a release is not something a check can mark or a person can ask for by name
* Bad, because this plugin is then no example of a built, checked release

### The version is first raised, and tagged, at publishing (chosen)

* Good, because the documentation says a local-path marketplace "loads in place" and edits take effect "without a version bump" (Plugin loading reference, "In-place and copied plugins"), so a raise before publishing reaches no install
* Good, because the version and tag form of the annotated-tag option apply unchanged once a copy is hosted in git, where a pinned version "keeps every user on the cached copy until its author changes the string"
* Good, because no script, report line or instruction is added to the plugin for a step only this repository takes
* Bad, because of the costs listed under Consequences: no earlier release to go back to, and nothing checks a release after the first

## More Information

Sources read for this page:

* Claude Code documentation, "Plugin loading reference", "Versions and updates", "How Claude Code computes the version" and "In-place and copied plugins": https://code.claude.com/docs/en/plugins/loading.md
* Claude Code documentation, "Plugin manifest reference", `version`: "A version string, not checked against semver. Setting it pins the plugin to that version until you change it": https://code.claude.com/docs/en/plugins-reference
* Claude Code documentation, "Host and maintain a marketplace", "Release a new version" and "Hold users on one version": https://code.claude.com/docs/en/plugins/host-marketplace.md
* Claude Code documentation, "Plugin dependencies", "Create a release tag": https://code.claude.com/docs/en/plugins/dependencies.md
* Semantic Versioning 2.0.0: https://semver.org/
* git documentation, `git tag`: https://git-scm.com/docs/git-tag
* npm documentation, `npm version`: https://docs.npmjs.com/cli/v10/commands/npm-version
* Tried on Claude Code 2.1.325, in a throwaway repository with its own home folder: `claude plugin validate --strict` failed on a marketplace entry whose version differed from the manifest's.

The public repository's first commit has no history behind it ([publish once, then develop in the open](publish-once-then-develop-in-the-open.md)), so no earlier tag goes with it.

Decided 2026-12-22 by the architect. [The outline](../../outline.md#7-deployment-view) and [publish once, then develop in the open](publish-once-then-develop-in-the-open.md) say what holds.
