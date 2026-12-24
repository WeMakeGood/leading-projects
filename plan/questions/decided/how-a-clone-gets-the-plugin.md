---
status: accepted
date: 2026-12-22
decision-makers: architect
---

# Name the plugin's public marketplace in a set-up project, and have a newcomer's session offer to install it

## Context and Problem Statement

Someone clones a project that was set up with the plugin onto a computer where the plugin was never installed. How does the plugin get there, so that their session starts as the lead, and what should setup write?

No settings file in a repository installs a plugin from a public address: Claude Code [leaves that to each person](https://code.claude.com/docs/en/plugins/org#require-plugins-per-repository). With the plugin only enabled and the lead named, their session is ordinary Claude with every tool, nothing says so, and in a terminal the start-up header still reads `@leading-projects:lead` ([tried](../../research/how-a-clone-gets-the-plugin/README.md), case A).

## Decision Drivers

* The person who cloned ends up with the lead, or is told how to
* They are [never asked to type a command](../../stories.md#leave-the-work-to-the-agents)
* Each thing added to a file the team shares earns its place
* No local path reaches a shared file, and nothing already set is overwritten

## Considered Options

* A. Name the public marketplace in the project's settings, and leave a note for the session saying how to install the plugin
* B. The note only
* C. Commit a copy of the plugin into the project

## Decision Outcome

Chosen option: "A", chosen by the architect, because it makes sure things work: a missing plugin is noticed and put right instead of passing in silence.

The note is in [setup's own rules file](where-setups-note-goes.md). It tells a main session that isn't the lead, and can start agents but no `leading-projects:` one, to do what the person asks as usual and to open the message that ends its first turn by saying the plugin isn't installed, showing this command and offering to run it in the project folder, and, on a yes, to run it and ask the person to start a new session:

```
claude plugin install leading-projects --marketplace {address} --scope project
```

The offer follows from the story that the person is never asked to type a command; the command is shown for someone who would rather run it.

The work isn't held for an answer. This follows from the story [Set up beside what is there](../../stories.md#set-up-beside-what-is-there): a project that already runs Claude unattended, on a computer without the plugin, must still get its work done. The notice is tied to the message the person reads because a session told only to speak before anything else [did the work and never said it](../../research/what-a-real-session-does/README.md). With the notice worded so, three sessions given a small request and one given an unattended job's prompt did the work and opened with the notice. A session whose main agent can't start agents says nothing: it is told of no `leading-projects:` agent even where the plugin is installed. A session whose own local settings set the plugin to `false` made no offer. The command run by a session's own Bash tool installs the plugin, so that the next session is the lead (case H).

The command is needed once in each clone. It works before the folder has ever been opened, asks nothing of its own and adds the marketplace to the person's own settings (cases C, D). It changes no value in the shared settings, though it can lay the file out again in its own order.

`{address}` is the `repository` field of the plugin's own `plugin.json`, which publishing sets. In the shared settings, setup adds `.git` to a github.com address that lacks it and writes any other address as it is: Claude Code reads a github.com address given to `--marketplace` as ending in `.git`, and in a trusted clone on a computer without the marketplace the command fails where the two differ. Setup doesn't read where the plugin was installed from, which for a local folder is its path (case G). Setup adds only what is missing, entry by entry: a marketplace or plugin entry of the same name stays as it is, and so does an agent already set, in which case sessions start as that agent and the note doesn't claim they start as the lead. Where the shared settings, or a person's own `.claude/settings.local.json`, set the plugin to `false`, the note has no session offer to install it, which would undo that choice. With no `repository`, the note names no command and has that opening say the plugin isn't installed and to ask whoever set the project up where to get it.

### Consequences

* Good, because a newcomer only has to agree and start a new session, and no path or existing setting is touched
* Bad, because their first session is ordinary Claude until the plugin is installed
* Bad, because the offer rests on the model following the note
* Bad, because a job that reads the output of an unattended run gets the notice at its start. It is taken: the job is still done, and someone finds out
* Bad, because a newcomer whose project's own main agent can't start agents isn't told
* Bad, because pressing Enter on the not-installed line in `/plugin` offers "uninstall for everyone", which would take the plugin out of the team's settings. Seen with Claude Code 2.1.325; it isn't in the saved output
* Bad, because a fork or private copy of the plugin must change `repository`, or its projects send teammates to the public one
* Bad, because a project set up before the plugin moves keeps the old address

## Pros and Cons of the Options

### A. Name the marketplace, and leave a note saying how to install

Tried, case B. When the newcomer trusts the folder, Claude Code adds the marketplace to their computer. The trust question doesn't mention plugins and nothing else is asked. Nothing is installed and the start screen says nothing, but `/plugin`'s Errors tab and `claude -p` name the command that installs it. Someone who has a marketplace of the same name from elsewhere keeps theirs (case E).

* Good, because it is [how Claude Code documents sharing a plugin with a repository](https://code.claude.com/docs/en/plugins/org#require-plugins-per-repository), and the shared settings say where the plugin comes from
* Good, because it adds the one notice that doesn't depend on a model following an instruction
* Bad, because each teammate's computer fetches the plugin's repository on trusting the folder, without being asked about it

### B. The note only

Tried, cases A and D.

* Good, because the shared file holds one entry fewer, and trusting the folder fetches nothing
* Bad, because if the model doesn't say it, nothing does: `/plugin` reports no errors

### C. Commit a copy of the plugin into the project

Tried, case F: a copy under `.claude/skills/` [loads after trust](https://code.claude.com/docs/en/plugins/loading#plugins-shared-through-a-repository), and the second session is the lead.

* Good, because the newcomer is asked nothing and needs no address
* Bad, because their first session is silently ordinary
* Bad, because every project holds the plugin's files, an update means copying them over what is there, and the project's own agents can edit the plugin's guards

## More Information

[Prototype and saved output](../../research/how-a-clone-gets-the-plugin/README.md). The work is on the list, for [the settings](../../components/plugin/README.md#setup-enables-the-plugin-and-starts-sessions-as-the-lead-each-only-where-it-isnt-set) and for [the note](../../components/plugin/README.md#setup-writes-a-rules-file-that-has-a-session-without-the-plugin-offer-to-install-it-and-says-when-git-wont-share-it-or-the-settings). Claude Code documentation: [enabled in project settings but not installed](https://code.claude.com/docs/en/plugins/loading#enabled-in-project-settings-but-not-installed), [`extraKnownMarketplaces`](https://code.claude.com/docs/en/settings-reference#extraknownmarketplaces), [adding a marketplace and installing in one command](https://code.claude.com/docs/en/plugins/install#add-a-marketplace-and-install-in-one-command).
