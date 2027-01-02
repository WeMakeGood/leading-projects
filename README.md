# leading-projects

A Claude Code plugin that keeps a large software project, made of several components, on course until it is finished as it was designed.

**Version 0.6 is new from the ground up, and hasn't been used on a large project yet.** It doesn't carry on a project set up with 0.5 or earlier: keep those on [0.5.1](#use-a-particular-version).

## What it is for

Agents build small things well. On a large project they lose the thread: parts you approved are dropped, code that exists is built again, and one component is changed in a way that breaks another. This plugin gives the project one folder, one design and one lead, and gives each piece of work a session of its own that knows its place in the whole.

- **You decide** direction and design, and approve work before it starts.
- **The lead** is the session you talk with. It works out the design with you. Before anyone builds, it works out which components a change reaches and what they expect of each other.
- **Task sessions** do the building, each in the background with subagents of its own, on branches of every repository its task needs.
- **Research sessions** answer one question each, with options, what they cost and a recommendation. You decide.
- **One page** says where everything stands. A script writes it from the pages, git and Claude Code's list of sessions.

Nothing is pushed without your say.

## What it needs

Node 18 or later, git, and a recent Claude Code. It was built and tried on Claude Code 2.1.325 and macOS, with Node 26. It hasn't been tried on Linux or Windows. Task sessions use Claude Code's background sessions, which are a preview feature.

## Install

```sh
claude plugin install leading-projects --marketplace https://github.com/WeMakeGood/leading-projects
```

Add `--scope project` to install it only for the project you are in.

## Set up a project

In the folder that is to hold the project, new or with code in it, ask Claude:

```text
Set this project up with leading-projects.
```

It looks at what is there and shows you every folder and setting it would write. It writes them when you approve them, and moves no repository without asking. It ends by saying what it wrote and how to undo each part. Then start a new session in the folder. That one is the lead. A teammate who opens the project without the plugin is told how to install it.

```
{project}/                   a git repository of its own; every session starts here
  CLAUDE.md
  system.json                the components: repository, main branch, test command
  docs/                      architecture, a page for each component, research, decisions, proposals
  contracts/                 what components agree on between them
  tasks/                     a page for each task, iterations, the overview and the log
  system-tests/              run all the components together
  tools/                     research code worth using again
  components/{name}/         each component's own repository
  worktrees/{task}/{repo}/   a running task's branches
```

Tell the lead what you want built, or what you have already.

## How work goes

1. You and the lead work out the design. What isn't known becomes a research question, and you approve what a good answer must do before anything is tested.
2. The lead shows you what the next piece of work changes and which components it reaches. You approve it.
3. The lead starts its tasks. Each opens in Claude Code's list of sessions, and its branches show in your editor.
4. A session that finds its work would change what another component expects stops, and tells the lead.
5. The lead reads and tries what comes back, and merges it. In each repository the task changed, the merge is made but not committed. Your project's own tests run on all of them together, and then every merge is committed or every one is canceled.

Files git ignores, such as keys or a saved database, are in no branch, so a merge doesn't delete them, except what is plainly rebuilt: `node_modules`, `__pycache__`, `.venv` and `.DS_Store`. A task's folder that holds anything else git ignores is kept, with its branch, and the merge says what is in it and how to remove it once what you need is moved out; `project status` shows it until then. A merge that would write over an ignored file in your own folders is refused before anything is merged, and names the file to move away.

The lead runs these for you. They also work in any session's shell in the project:

| Command | What it does |
| --- | --- |
| `project status` | Writes `tasks/OVERVIEW.md` and prints the short of it. `project status 3` shows one task, `project status store` one component |
| `project start 3 4` | Makes the tasks' branch folders and opens their sessions, or resumes them |
| `project add 3 store` | Gives a running task one more repository |
| `project stop 3` | Stops a session and keeps its work |
| `project merge 3 --does "…" --unchecked "…"` | Merges a task in every repository it changed |
| `project save "why"` | Commits the design and task pages, and says which moved and which links broke |

The plugin's hooks ask you before a push from your own session, and refuse one from a task's or research session, where nobody would see the question. They also refuse a branch folder made outside the project, where its work would be lost sight of. How you test, version and deploy is your project's own.

A task's or research session can still stop at a permission prompt, where nobody sees it and no message gets past it. Within a minute or two the lead that started it is told, even while it is idle: which session waits, what it asks, and that you answer it with `claude attach {id}`, with the session's id, which the message gives. The prompt is yours to decide. Each prompt is told once, and where that lead has been closed, each lead open in the project is told. `project status` shows a session that waits first of all. A lead doesn't watch while it is woken for one: a second session that starts to wait meanwhile is told when that turn ends.

## Update

Your version stays until you update it:

```sh
claude plugin marketplace update leading-projects
claude plugin update leading-projects@leading-projects
```

Then start a new session. [What is new](plugin/whats-new.md) says what changed.

## Use a particular version

Each release has a tag, `leading-projects--v{version}`. To install one, start in your home folder, since removing the marketplace inside a project changes that project's settings:

```sh
cd ~
claude plugin marketplace remove leading-projects
claude plugin install leading-projects --marketplace https://github.com/WeMakeGood/leading-projects#leading-projects--v0.5.1
```

Removing the marketplace also uninstalls the plugin wherever it came from that marketplace.

## Remove

`claude plugin marketplace remove leading-projects`, from your home folder, uninstalls the plugin too.

In a project, delete what setup added to `.claude/settings.json`: `"agent": "leading-projects:lead"`, `"Bash(project *)"` under `permissions.allow`, `"leading-projects@leading-projects"` under `enabledPlugins`, and `"leading-projects"` under `extraKnownMarketplaces`. Keep `worktree.bgIsolation` if anything else uses Claude Code's background sessions there. Delete the line in `CLAUDE.md` that begins "This project is led with the `leading-projects` plugin", which otherwise tells each session to offer to install it. The project's pages are yours to keep.

## License

[Apache-2.0](LICENSE).
