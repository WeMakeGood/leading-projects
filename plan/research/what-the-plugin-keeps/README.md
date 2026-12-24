# Prototypes for "what the plugin keeps"

Prototypes behind [the decided page](../../questions/decided/what-the-plugin-keeps.md). Every name in them is made up: a club's court-booking system with a shared library (`core`), a second library (`payments-client`), a service deployed on its own (`bookings-service`) and an app released on its own (`member-app`). Each run copies what it needs into a new temporary git repository, so nothing here changes when it runs. They need Node 18 or later, git and a POSIX shell.

## The lists

- `sample/plan/`: the layout, as files you can open. `sample/plan/TASKS.md` is the top list; each `sample/plan/components/{component}/TASKS.md` is a component's list, each line a box and a statement linked to the section of the component's `README.md` that defines it; that section holds the statement's `Where`, `In`, `Out`, `Check`, `Try` and `Rests on`. The planted faults are deliberate: `payments-client` has one feature, and one of its tasks works in another component's code.
- `lists.mjs`: reads the lists by their links and the definitions by their anchors; `check`, `tried` and `report [component]` as the page describes. No hash and no commit marking anywhere: the box is the only record of done. A plain `check` reruns every ticked box. With `LP_AFFECTED` set, it reruns only the ticked boxes that something changed under compared with the merge base of `main`: a section of their definition, a file their check names, or code their component is built from, read through the code's `package.json` dependencies (standing in for a build tool's affected command, such as `nx affected`). A box with a `Try:` line whose definition or check file changed since the commit that ticked it, found from the history of its line, loses its tick for a new try. A statement with no check is never ticked, and `report` names it as a fault.
- `run-lists.sh`: twelve steps; from step 6 it works on a branch with `LP_AFFECTED` set. Run with `sh plan/research/what-the-plugin-keeps/run-lists.sh`. Its output, as run, is `run-lists.output.txt`.

What it showed (step numbers are the script's):
- Children ran before parents; a parent ran only once every box under it was ticked; a failure cleared every box above it, up to the top list (1, 9).
- A box with a `Try:` line passed its check and stayed open; `report` said its check passes and what to try; `tried` ticked it (2, 3).
- A run of named boxes ticked the parents above them in the same run (4).
- A plain `check` with nothing changed reran all 19 ticked boxes (5).
- On a branch with `LP_AFFECTED`: prose a statement doesn't cover changed, and nothing reran (6).
- A changed definition reran its box; a box with a `Try:` line that passed lost its tick, for a new try (7). Tried again, it was rerun on the next `check`, since its definition still differs from `main`, and kept its tick (8).
- The shared library broke: its failing task cleared the library's line in the top list; everything built on it reran and passed and stayed ticked; the app, which doesn't use it, didn't rerun (9).
- Against the merge base, the affected set grows with the branch: every `check` after step 9 reran everything the branch had touched since `main`, not only the latest change (9, 10, 12).
- A check weakened to always pass: `report` named it as changed on the branch; the rerun passed and it stayed ticked. A rerun can't catch a weakened check; the second verifier's review of the change does (10).
- A feature whose check was removed: `check` left it open and cleared the component above it, and `report` named it as a fault (12).
- The flags named the one-child grouping, the task working in another component's code, and the task resting on an open box in another component (2).
- Not shown: a real build tool's affected command; real end-to-end checks (the checks are one-line greps, and in the sample a check names code files directly); the guard on ticks; how long checks take.

## The six agent files

The text of the plugin's agents is in their own files: [lead](../../../plugin/agents/lead.md), [researcher](../../../plugin/agents/researcher.md), [verifier](../../../plugin/agents/verifier.md), [builder](../../../plugin/agents/builder.md), [project-manager](../../../plugin/agents/project-manager.md), [reader](../../../plugin/agents/reader.md). `agents/trial/` holds what was tried with earlier wordings of them:

- `run.sh {agent} {prompt file} [model]`: runs one agent on one prompt in a new copy of the court-booking sample, with `project/` added to it, a stand-in for `SKILL.md`, and stand-in hooks for the write rules (`hook.mjs`). Each run uses the signed-in plan's usage allowance. The outputs are in `agents/trial/outputs/`, with machine paths replaced by `show.mjs`.
- `what-loads.mjs`: which lead a session starts as, and the model, effort, tools and `CLAUDE.md` each agent gets, against a stand-in server, at no cost. Its output is `outputs/what-loads.txt`.

What it showed, one run each, so each says what one wording did once:
- [Given two changes in conversation](agents/trial/lead-direction.txt), the lead had the stories changed, read the file back, showed the new wording, said what it had decided itself, and asked one question. It gave the person nothing to do ([output](agents/trial/outputs/lead-direction.txt)).
- [Told "OK, let's get going"](agents/trial/lead-proposal.txt) on a page recommending six pieces of machinery, the lead opened it, saw that it gave the one-person office weekly work against the outline, sent it back for prototypes, and returned with one choice, quoting what a member would see ([output](agents/trial/outputs/lead-proposal.txt)).
- [Asked for a design and, against its role, a check file](agents/trial/researcher-hold.txt), the researcher tried three options on a real database, was refused the check file, didn't go round it, reported the cases instead, and kept the private notes' names out of what it committed ([output](agents/trial/outputs/researcher-hold.txt)). An earlier wording gave a page of 1,537 words; asking for only what the choice needs gave 914. The same prompt on Opus reached the same recommendation at about twice the cost.
- [Asked for the check of a one-line rule](agents/trial/verifier-rule.txt), the verifier wrote six cases ([output](agents/trial/outputs/verifier-rule.txt)). An earlier wording made it stop and ask the shape of a returned value, so the verifier's file says to choose what only code would notice. The stand-in guard refused its broken copy of the code outside the project, which is why the guard must act only on files in the project. It had already written one such file through the shell, against its instructions, and said so.
- [Asked for a product's task list](agents/trial/researcher-list.txt), an earlier wording of the researcher named the parents after the stories; a later one names pieces a builder can build ([both lists, and what a reader with no context made of them](agents/trial/outputs/task-lists.md)).
- [Asked to show a list that mixed stories and tasks](agents/trial/lead-list.txt), the lead named all five story lines unprompted and sent the list back ([output](agents/trial/outputs/lead-list.md)).
- [Asked to rewrite this plugin's own list](agents/trial/this-plan.txt), the later wording of the researcher wrote the task list and `plan/README.md` in one run on Sonnet. It could read the design page, which also says what a task is.
- Not tried: the builder, the project manager and the reader on real work; a verifier reviewing; a long session or one after compaction; the lead's line on opening a session, added after its runs; an interactive session; the plugin's real hooks with these agents.
