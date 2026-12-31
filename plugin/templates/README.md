# Templates

The pages of a project. The lead copies one when it makes a page. What stands between the `---` lines is read by `project status`; the rest is for people.

| Template | Becomes | Between the lines |
| --- | --- | --- |
| `architecture.md` | `docs/architecture.md` | |
| `component.md` | `docs/components/{name}.md` | `status`: proposed, approved. `not-built`: designed, not in this step. `unanswered`: those of `not-built` for which nobody has said what they need now. `takes`, `sends`: contracts. `existing-code`: none, not-run, run |
| `task.md` | `tasks/{n}-{name}.md`, with n of four digits | `type`: task, research. `status`: proposed, approved, running, merged, done, dropped. `delivers`: component/capability. `contracts`: those it changes or relies on; with one, the task gets a branch of the project's own repository too. `rests-on`: numbers of tasks |
| `iteration.md` | `tasks/iterations/{name}.md` | `status`: proposed, open, closed. `tasks`: their numbers. `ends`, added when it is approved: `2027-01-31T17:00-08:00` |
| `research.md` | `docs/research/{n}-{name}/README.md` | `status`: open, decided. `affects`: component/capability |
| `decision.md` | `docs/decisions/{n}-{name}.md` | The same |
| `proposal.md` | `docs/proposals/{n}-{name}.md` | |
| `contract.md` | `contracts/{name}/{version}/README.md` | |
| `stories.md` | `docs/stories.md` | |
| `tools.md` | `tools/README.md` | |
| `CLAUDE.md`, `system.json` | the same, in the project's folder | In `system.json`, `folder` is for a component that shares a repository, and `systemTest` runs all the components together |
