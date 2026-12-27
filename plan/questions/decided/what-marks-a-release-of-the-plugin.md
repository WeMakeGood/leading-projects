---
status: accepted
date: 2026-12-27
decision-makers: architect
---

# Every finished piece goes out by itself

## Context and Problem Statement

The people who use this plugin try each fix on real work, so a fix has to reach them as soon as it is ready, and they have to be told what is different. When does a finished piece go out, what marks it, and where does someone read what changed, when the plan says only what holds?

Claude Code takes the plugin from `main`, and GitHub releases play no part in that. An installed copy updates only when the version changes: the version is "the `version` field in the plugin's manifest" first, then the marketplace entry, then, when neither is set, the commit SHA of the source, so a pinned version "keeps every user on the cached copy until its author changes the string, however many commits they push" (Plugin loading reference, "Versions and updates"). A new install gets whatever is on `main`. A plugin from a marketplace added from a local path "loads in place": edits "take effect at the next session start or `/reload-plugins`, without a version bump" (same page, "In-place and copied plugins"). This repository's marketplace is added from its folder, so installs made that way don't depend on the version at all.

Two kinds of release are kept apart here. This page is about this plugin, the repository the plan lives in. A project that uses the plugin has its own releases: the story "Cover what any product needs" (criterion 3: "Releasing is built and checked as a part of the product like any other, and used again at every release") makes that a part of that product, built from its own stories. Nothing decided here about pushing is shipped to such a project or stands in for its release part. The plugin's own practice may serve as one worked example for a project to look at, and no more.

## Decision Drivers

* The people who use the plugin try each fix on real work, so it has to reach them as soon as it is ready, and they have to be told what is different
* Work has to be easy to review and quick to use, or nobody can iterate
* The plugin stays small: no release machinery to build and keep running
* The plan and the design pages say what holds now, and git holds the history
* Commits say why
* A version that has gone out is not changed afterwards
* This plugin's releases and a using project's releases stay apart

## Decision Outcome

Chosen option: "Every finished piece goes out by itself", because a fix is there to be had as soon as it is ready, with nothing for the person to ask for. It reaches someone who has the plugin when it is next [updated](#automatic-updates-are-each-teams-to-settle).

What holds, for this repository:

* Work goes on `main`. Each finished piece is a commit of its own, so that it can be reviewed by itself.
* A piece is finished when its checks pass and it has been compared with the plan. It is then pushed to `main` without asking. Unfinished work isn't pushed.
* Before each push, what would become public, the commit messages and tag message included, is looked over for anything private. The terms to search for are in a file in `plan/research/private/`, which git ignores.
* One builder does it all, in one go.
* Where the piece changes `plugin/`, its version is raised in the same go:
  1. raise `version` in `plugin/.claude-plugin/plugin.json`, give [the notes](#what-changed) a section for it, headed `## {version}`, where people will notice the change or have to do something (nothing checks that it is there, so it rests on whoever raises the version), and commit, with a message that says why
  2. `git tag -a leading-projects--v{version} -m "{what installs now get, and why}"`
  3. `git push --atomic origin main leading-projects--v{version}`, so that `main` and the tag go together or not at all
* Where it doesn't change `plugin/`, it is pushed with no raise and no tag.
* Working choice: the second number is raised for something people will notice or have to do, and the third for a fix. The number follows [Semantic Versioning](https://semver.org/), where, while major is 0, "Anything MAY change at any time".
* Working choice: the tag goes in the same push, because the README's way back to an earlier version needs it.
* Working choice: no GitHub release is made, because the notes say what changed.

### What changed

`plugin/whats-new.md` has a section for each version that changes something people will notice or have to do, newest first, in plain words; a fix that needs no telling has none. It is the one place in this repository that says what changed: the plan, the design pages and everything else say only what holds. It ships in the plugin because the people who use it need to know, and a session can't count on reaching GitHub. A lead's session [tells the person what is new](../../components/plugin/README.md#the-hook-tells-a-starting-lead-what-is-new-in-the-plugin-since-the-version-last-seen-in-the-project). It can't tell anyone of a version they don't have.

Pushing is this repository's own step, not a feature of the plugin, so the list has no task for it. Telling people what is new is a feature, and has its task.

`claude plugin tag` isn't used: `claude plugin validate --strict` already fails when the manifest and marketplace versions differ, and its `--push` sends the tag without `main`.

### Automatic updates are each team's to settle

Everyone working on a project has to be on the same version of the plugin, or they work with different tooling. Whether the project gets new versions automatically is for its team to settle when they choose to use the plugin, not for the plugin to decide, so setup neither turns it on nor asks about it.

The plugin's part is to say correctly how it works. It is off until turned on. Turned on [from inside a set-up project](../../research/automatic-updates/README.md), it is written to the project's shared `.claude/settings.json`, and reaches the whole team once that is committed.

### Consequences

* Good, because a fix is there for the people who use it without anyone asking for it to go out
* Bad, because a team that doesn't turn automatic updates on has to keep itself on one version by hand
* Bad, because even with them on, each computer fetches in its own session, so a team isn't moved to a new version at one moment
* Good, because the mark is plain git (`git tag -n`, `git describe`, `git show {tag}:plugin/.claude-plugin/plugin.json`)
* Good, because an earlier version can be found again by its tag, which putting it back needs
* Good, because this plugin's releases and a using project's releases stay apart
* Bad, because whether a piece is finished rests on its checks and the comparison with the plan, and nobody has to have tried it on real work before others have it
* Bad, because nothing checks that the tag's name matches the version, that a change people will notice has its section, or that the look for private material was made; each rests on the agent that pushes
* Bad, because the list of private terms is in an ignored file, which a new clone doesn't have
* Bad, because this repository's folder is itself a marketplace that loads in place, so work in progress reaches the next session of every project that loads the plugin from it, before it is finished or pushed

## Considered Options

* Every finished piece goes out by itself (chosen)
* A release when the person says so, done in one go by one agent
* Every commit to `plugin/` raises the version
* A release commit form: a commit whose message starts "Release {version}" and touches only `plugin.json`
* An annotated tag `leading-projects--v{version}` made at the end of each feature, its message saying what changed, with the end of a feature worked out from the plan and a release that is due and not made named by `tasks.mjs report`
* No version at all, so installs follow the commits

## Pros and Cons of the Options

### Every finished piece goes out by itself (chosen)

* Good, because git treats the tag as the release, and a pinned version "keeps every user on the cached copy until its author changes the string"
* Good, because nothing waits, and no script or report line is added to say a release is due
* Bad, because of the costs listed under Consequences

### A release when the person says so, done in one go by one agent

* Good, because the person decides what the people who use the plugin get, and when
* Bad, because a finished fix waits for an instruction, while the people relying on it can't use it

### Every commit to `plugin/` raises the version

* Good, because a check is easy to write and fails correctly: a commit that touches `plugin/` and not the version is a fault
* Good, because every install gets every change
* Bad, because every builder's commit to `plugin/` carries a raise
* Bad, because a version then names a half-built state, so it can't say "this is finished" and has no meaning for a person choosing which version to go back to
* Bad, because [Semantic Versioning](https://semver.org/) says "Once a versioned package has been released, the contents of that version MUST NOT be modified", which treats a version as a release, not a build number

### A release commit form

* Good, because it needs nothing but git log, and `npm version` is an established small-tool form of the same thing: "it will also create a version commit and tag", with a message option
* Bad, because a commit message can't be told from a similar message, and a release found by searching messages can't be moved to, as a tag can
* Bad, because the message holds what changed only as a convention, with nothing that git itself treats as a release

### An annotated tag at the end of each feature, with a due release named by the report

* Good, because git itself treats it as the release: "Annotated tags are meant for release while lightweight tags are meant for private or temporary object labels" ([git-tag](https://git-scm.com/docs/git-tag)), and `git describe` ignores lightweight tags by default
* Good, because the tag name `<plugin-name>--v<version>` is what a plugin depending on this one would resolve a version range against ([Plugin dependencies](https://code.claude.com/docs/en/plugins/dependencies.md), "Create a release tag")
* Good, because a tag, once pushed, is not changed ([git-tag](https://git-scm.com/docs/git-tag): "people MUST be able to trust their tag-names")
* Neutral, because naming a feature in the annotation would be this repository's device for connecting a tag to the plan. Established practice has no equivalent, since released software has no plan.
* Bad, because a fix waits for the end of its feature
* Bad, because the report gains git calls, the recurring duty sits in the report and not in a box, and a tag stays local until pushed

### No version at all, so installs follow the commits

* Good, because the question goes away. Claude Code's documentation says to "leave `version` out of both the manifest and the entry" "to let users track commits instead", and then "users track your commits" ([Host and maintain a marketplace](https://code.claude.com/docs/en/plugins/host-marketplace.md), "Release a new version"); what changed is then each commit's message, which `CLAUDE.md` already says gives the why
* Good, because there is no number to keep in step with anything
* Bad, because nothing names a version, so putting back an earlier one has only a commit hash to give, and a session can't say what is new since the one a person had
* Bad, because this plugin is then no example of a built, checked release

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

[The outline](../../outline.md#7-deployment-view) and [publish once, then develop in the open](publish-once-then-develop-in-the-open.md) say what holds.
