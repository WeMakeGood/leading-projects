# Rehearsing the publishing steps

**Against stand-ins, the steps under "Before publishing" in [the plugin component's README](../../components/plugin/README.md#the-public-repository-wemakegoodleading-projects-starts-at-one-commit-of-this-tree-and-claude-code-installs-the-plugin-from-it) work in order, and each prints what it says.** That takes every `Try:` on the list being recorded before step 1: the rehearsal makes those up.

`rehearse.mjs` takes the command blocks from that page and runs them on a throwaway computer: a clone of this repository, bare repositories standing in for the archive and the public one, and a stand-in for GitHub's API that `gh` reaches through a unix socket. Nothing is sent to GitHub. `npm ci` fetches from the npm registry.

```sh
node plan/research/publishing-steps/rehearse.mjs
```

It takes a few minutes, needs what the checks need and `gh`, and `--keep` leaves the folders behind. It rehearses what is committed.

## What it shows

- On `main`, step 1 names the wrong branch and step 2 fails. Step 3's comparisons all pass there, so only the first two steps catch a wrong branch.
- At step 2, `check` names no failure, and `report` shows open only the public repository's box and the component's line above it.
- After a fix is committed, step 3's `git tag` fails because the tag exists, and the two hashes differ: a push then would publish the tree without the fix. Clearing the tag and repeating the step passes.
- A tag made on `HEAD` by mistake counts more than one commit.
- A refused push leaves the public repository empty, and the same push run again lands `main` and the tag.
- `gh release create … --verify-tag --notes-from-tag` in the clone asks for a release whose text is the tag's message. In this folder, whose `origin` is the archive, it finds no such tag and stops.
- In the clone, `check` opens each ticked box with a `Try:`. Recorded again with `tried`, they stay ticked in a later clone, and `report` shows no box open.
- The public repository's check passes on what those steps made, reading the release as `gh` asked for it.
- Both pushes of step 6 go through to the stand-in archive.

## What it can't show

- GitHub itself: that `gh repo create` is allowed and makes the repository, that the push is accepted, that the release appears, and that the public repository's check passes on the real one. That check is pointed at the stand-in by a world parameter, as [its stand-in run](../../components/plugin/checks/stand-ins/publish-repository.mjs) does.
- The redirect from the public name to the archive, which the steps warn of. [GitHub's page on renaming](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository) says `git push` to a former name reaches the renamed repository, and that creating a repository under that name ends the redirect.
- Whether the real tries are recorded. It makes up a try for every open box with one, so it passes step 2 where the real `report` could show more boxes open than the step allows.
- Step 2 with a version `plugin.json` already reads, which leaves out the `git commit`: it names a made-up one.
- Step 5's `gh release create` in a terminal. [`gh` 2.105.0](https://raw.githubusercontent.com/cli/cli/v2.105.0/pkg/cmd/release/create/create.go) prompts for nothing with `--notes-from-tag`, by its code.
- Step 6 against the archive's real branches and tags.
