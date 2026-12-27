---
status: accepted
date: 2026-12-27
decision-makers: architect, product owner
---

# Can a hook tell what a shell command changed?

## Context and Problem Statement

The reading lock sees only Claude Code's own file edits, and agents write through the shell against their instructions. The architect and product owner approved catching such a change right afterward, on condition that it is a reasonable check. Can a hook tell, after a shell command, which files changed, well enough for that?

## Decision Drivers

* It tells reliably what the command changed.
* It adds little delay.
* It seldom blames one agent for another's change.

## Considered Options

* A. Claude Code's own list of the files a command changed.
* B. Compare `git status`, with or without sizes, times and `HEAD`, before and after.
* C. Write a git tree through a copy of the index before and after.
* D. The hook's own look at every file in the project.
* E. The hook's own look at only the files the reading lock covers, contents included.
* F. No look: the agents' instructions alone.

## Decision Outcome

Chosen option: "E", because it listed what changed rightly in every case tried but a command that goes on in the background, and its cost follows the number of covered files and not the size of the project. The lead judged that the research meets the condition, and told the person the numbers and that the work goes ahead. [What the plugin keeps](what-the-plugin-keeps.md), "After a shell command", gives the design.

### Consequences

* Good, because a shell change to a covered file is told to the agent with the command's result.
* Bad, because every shell command in a session, whoever runs it, takes about 165 to 185 ms longer, about 160 of it to start Node twice. Each look takes 1 to 11 ms where the tasks' `Where` lines cover a few hundred files, even in a project of 80,000. Where one names all of a large source folder, reading every file at every look took 1.5 seconds a look. Keeping each file's hash and reading it again only when its size or times change should bring that near 210 ms (inferred, not built).
* Bad, because telling the lead takes a note kept until one of the main session's hooks hands it over, which is one more Node start each time that hook runs.
* Bad, because the hook can't know who changed a file, only that it changed while the command ran. In this project's records over ten days, another agent wrote with a file tool a file the role would be looked at for during 1.2% of builders' commands, 3.0% of verifiers' and none of project managers'. The hook leaves those out. It can't leave out another's shell write or the person's edit, which weren't counted: another agent's shell command ran meanwhile during about a third of commands, and may have written nothing. How often a notice would be false isn't known.
* Bad, because it doesn't see what a background command writes after its call returns, a file changed and put back, or a change in a worktree other than the one the command ran in and the project's main folder.
* Bad, because the timings and counts are from macOS and one project. Linux and Windows weren't tried.

## Pros and Cons of the Options

### A. Claude Code's own list

* Bad, because a plugin can't turn it on, and Claude Code's documentation says it is best effort and not to enforce a policy with it.
* Bad, because it lists nothing for a command that fails, a background command, a file git ignores or a change in another worktree.

### B. `git status`

* Good, because it takes about 10 ms a look in a project of 300 files.
* Bad, because `git status` alone misses a file already changed that is changed again, a change committed in the same command, a merge and a checkout. With sizes, times and `HEAD` it catches those, and takes about 100 ms a look in a project of 50,000 files.
* Bad, because either way it misses a file git ignores.

### C. A git tree through a copy of the index

* Good, because it listed changed, committed and merged files.
* Bad, because it misses a file git ignores, adds objects to the repository, and takes about 100 to 140 ms a look in a large project.

### D. A look at every file

* Good, because it sees ignored files.
* Bad, because it takes about 200 ms a look in a project of 50,000 files, and blames more: a write of any file fell inside 4.9% of agents' commands.

### E. A look at the covered files

* Good, because it was right about changed, new, deleted, moved, committed, merged and ignored files, a file of the same length with its old time put back, and a command that failed.
* Bad, because a merge or checkout the agent runs is listed as its change, as in every option that compares.

### F. Instructions alone

* Good, because it adds no delay and blames no one.
* Bad, because an instruction alone gets skipped, and a command's text can't show beforehand what it will change.

## More Information

[The research](../../research/shell-changes/README.md) has each case, the timings, the counts, who each way of telling reaches, and how to repeat them.
