---
status: accepted
date: 2026-12-27
decision-makers: architect
---

# Release when the person says so, in one go by one agent

## Context and Problem Statement

An installed copy of a plugin updates when its version changes, so a release needs a mark that says when the version is raised. What makes a release due, what marks it, and where does someone read what changed, when the plan keeps no changelog and git holds the history?

Two kinds of release are kept apart here. This page is about the releases of this plugin, the repository the plan lives in. A project that uses the plugin has its own releases: the story "Cover what any product needs" (criterion 3: "Releasing is built and checked as a part of the product like any other, and used again at every release") makes that a part of that product, built from its own stories. Nothing decided here is shipped to such a project or stands in for its release part. The plugin's own release practice may serve as one worked example for a project to look at, and no more.

Two facts from the documentation bear on the question, and the second limits when the version matters. Installs copied into Claude Code's cache update only when the computed version changes: the version is "the `version` field in the plugin's manifest" first, then the marketplace entry, then, when neither is set, the commit SHA of the source, so a pinned version "keeps every user on the cached copy until its author changes the string, however many commits they push" (Plugin loading reference, "Versions and updates"). But a plugin from a marketplace added from a local path "loads in place": edits "take effect at the next session start or `/reload-plugins`, without a version bump" (same page, "In-place and copied plugins"). This repository's marketplace is added from its folder, so installs made that way don't depend on the version at all. The version matters to a copy hosted in git.

## Decision Drivers

* At least one developer relies on the fixes, so work has to be easy to review and quick to use, or nobody can iterate
* The plugin stays small: no release machinery to build and keep running
* No changelog and no status prose in the tree: git holds what changed
* Commits say why
* A published release is not changed afterwards
* This plugin's releases and a using project's releases stay apart

## Decision Outcome

What holds:

* Work goes on `main` as normal. Each finished piece is a commit of its own, so that it can be reviewed by itself.
* A release goes out when the person says "release it". One agent then does all of it in one go:
  1. raises `version` in `plugin/.claude-plugin/plugin.json` and commits it, with a message that says why
  2. `git tag -a leading-projects--v{version} -m "{what installs now get, and why}"`
  3. `git push --atomic origin main leading-projects--v{version}`, so that `main` and the tag go together or not at all
  4. [`gh release create leading-projects--v{version} --verify-tag --notes-from-tag`](https://cli.github.com/manual/gh_release_create), in a clone whose `origin` is the public repository
* A developer reads what changed in the GitHub release, on the repository's releases page; in a clone, `git tag -n` shows the same note.
* The person's "release it" is their asking for that push.
* The number follows [Semantic Versioning](https://semver.org/): while major is 0, "Anything MAY change at any time". The architect sets the rule for which number rises.

Chosen option: "A release when the person says so, done in one go by one agent", because someone relying on the fixes can get and review them as soon as the person wants them out, with nothing to build. Making a release is this repository's own step, not a feature of the plugin, so the list has no task for it.

`claude plugin tag` isn't used: `claude plugin validate --strict` already fails when the manifest and marketplace versions differ, and its `--push` sends the tag without `main`. Neither the tag's note nor the GitHub release is a file in the tree, so CLAUDE.md's rule against a changelog holds.

### Consequences

* Good, because a release takes one instruction from the person
* Good, because the mark is plain git (`git tag -n`, `git describe`, `git show {tag}:plugin/.claude-plugin/plugin.json`)
* Good, because a released version can be found again by its tag, which putting back an earlier release needs
* Good, because this plugin's releases and a using project's releases stay apart
* Bad, because nothing checks that the tag's name matches the version or that nothing is left uncommitted; both rest on the agent that releases
* Bad, because nothing says that a release is due: fixes reach an installed copy only once the person asks for one

## Considered Options

* Every change to `plugin/` raises the version
* A release commit form: a commit whose message starts "Release {version}" and touches only `plugin.json`
* An annotated tag `leading-projects--v{version}` made at the end of each feature, its message saying what changed, with the end of a feature worked out from the plan and a release that is due and not made named by `tasks.mjs report`
* No version at all, so installs follow the commits
* A release when the person says so, done in one go by one agent (chosen)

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

### A release when the person says so, done in one go by one agent (chosen)

* Good, because the version and tag form of the annotated-tag option apply: git treats the tag as the release, and a pinned version "keeps every user on the cached copy until its author changes the string"
* Good, because no script, report line or instruction is added to the plugin for a step only this repository takes
* Good, because work reaches `main` as it always does, a commit for each piece
* Bad, because of the costs listed under Consequences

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

Decided 2026-12-27 by the architect. [The outline](../../outline.md#7-deployment-view) and [publish once, then develop in the open](publish-once-then-develop-in-the-open.md) say what holds.
