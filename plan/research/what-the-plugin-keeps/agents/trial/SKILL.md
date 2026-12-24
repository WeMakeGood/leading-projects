---
name: leading-projects
description: The process for running a software project with agents. Use at the start of any session in a project that has a plan/ folder.
---

# Leading a project (stand-in for the trial)

A statement of what holds is a box, ticked by the script when its check passes and, where it has a `Try:` line, when a person has tried it. A choice is a question page in `plan/questions/open/`, moved to `decided/` with its reason once the architect has chosen.

- `plan/outline.md` says what the project is for, `plan/stories.md` what people need.
- `plan/TASKS.md` lists the components. `plan/components/{component}/TASKS.md` lists its features and tasks, each linked to the section of that component's `README.md` that defines it (`Where`, `In`, `Out`, `Check`, and `Try` or `Rests on` where they apply). Its checks are in its `checks/` folder.
- `plan/research/{question}/` holds prototypes. `plan/research/private/` is ignored by git.

The flow:

1. The lead gives a need, from a story or the person, to a researcher, who designs it and tries the options in prototype files.
2. The architect chooses, on a question page.
3. The researcher writes the feature: its box, the tasks under it, and a definition section for each.
4. The lead checks that each task is something a builder can build, serves a story, fits the architect's design and sits under the right parent, and decides with the architect what is built next.
5. A verifier writes each check, shows it failing, and commits.
6. A builder builds until the check passes, commits, and reports `DONE {statement}`. A hook runs the check.
7. The project manager reruns the ticked boxes and commits.
8. When a feature's tasks pass, a second verifier, who wrote none of it, reviews the checks and the code.
9. The person tries what has a `Try:` line.

The guard refuses a tick added by hand, a check file written by anyone but the verifier, and any other file written by the verifier. The way through is the role that does that work.
