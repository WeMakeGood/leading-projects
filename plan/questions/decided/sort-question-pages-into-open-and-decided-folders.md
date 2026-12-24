---
status: accepted
date: 2026-12-17
decision-makers: architect
---

# Sort a project's question pages into open and decided folders

## Context and Problem Statement

Each project keeps its choices as pages in `plan/questions/`, and each page's `status` says whether it is `accepted` or still `open`. With every page in one folder, a person who browses the files, as the product owner and architect do, can't tell from the file tree which pages still wait on them. They have to open every page and read its status. Should a project's `plan/questions/` be split into `decided/` and `open/`, with a page moving when its status changes, or stay in one folder with an index?

## Decision Drivers

* A person sees in the file tree which pages wait on them, without opening any
* The status in a page and where the page is can't disagree
* Nothing is kept that has to be updated by hand: a second copy of the status goes stale
* A link to a page keeps working when its status changes
* Agents find a page by its name without knowing its status
* Git history of a page survives a status change

## Considered Options

* One folder, the status in each page, nothing else
* One folder, with an index page of open and decided pages kept up to date
* Two folders, `decided/` and `open/`, and a page moves when its status changes

## Decision Outcome

Chosen option: "Two folders, `decided/` and `open/`, and a page moves when its status changes", because it is the only one that answers the person's need in the place they look, the file tree, and the two things that could go wrong, a status that disagrees with a folder and a link that breaks on a move, are both ones a check can catch.

It holds for every project. A project starts with both folders. A new page is made in `open/`, so a page that isn't decided never sits in `decided/`. A page that no longer waits on a person is in `decided/`: one that's `accepted`, or closed as superseded.

The project manager, recording the choice, changes the page's status, moves it with `git mv` and corrects the links to it. No command or report does it.

### Consequences

* Good, because the file tree is the list of what waits on the person
* Good, because the page's folder is a second signal of its status, so a page that reads as decided but sits in `open/` stands out
* Bad, because a status change touches every file that links to the page, and a move is a larger change to review than one line of front matter
* Bad, because the status is now written twice, in the page and in its folder, and only the project manager's care keeps them the same
* Bad, because every check and instruction that names a question page's path has to name the folder
* Bad, because a page is only open while it waits on a person. An `open` page can be waiting for research, not for an answer, and still sits in `open/`.

## Pros and Cons of the Options

### One folder, the status in each page, nothing else

* Good, because nothing moves and no link ever breaks
* Good, because it is what MADR and Python's [PEPs](https://peps.python.org/pep-0001/) do: the status is a field in the page, and the PEPs are kept as files in one repository
* Bad, because the person can't see which pages wait on them without opening each

### One folder, with an index page of open and decided pages kept up to date

* Good, because the list can be read in one place
* Bad, because it is a second copy of every status, kept by something that has to run each time a status changes, and a person who browses files still sees the full folder
* Bad, because this plan keeps nothing that has to be updated whenever anything changes, as in [A check marks the one line it's for as passed](../decided/check-marks-its-line-passed.md)
* Not tried, because of that

### Two folders, `decided/` and `open/`, and a page moves when its status changes

* Good, because it is close to how the [Rust RFCs](https://github.com/rust-lang/rfcs/blob/master/README.md) are kept: a proposal is a pull request, and only a merged one is in `text/`, so the files that stand as decided are told apart from what is still being discussed
* Good, because it was tried: a plan's pages were moved with `git mv` by one script that rewrote every link to and from them, and a check of all links found none broken afterwards. Git shows the moves as renames, so each page's history follows it.
* Bad, because of the costs above

## More Information

The path of a page changes when its status does, so any link from outside the plan, such as one in an issue, breaks. A project that links to its pages from outside has a reason to choose one folder.

The architect decided on 2026-12-17 that a project's question pages are sorted this way for every project.
