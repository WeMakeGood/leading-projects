# What is new in leading-projects

## 0.6.5

A project set up with 0.6.0 or later goes on working without a change. Start a new session in its folder after updating.

- **A task's or research session that waits at a prompt is seen.** Within a minute or two, the lead that started the task is told, also when it is idle: which session waits, what it asks, such as the command, and that you answer it with `claude attach {id}`. The prompt stays for you to decide. Before, the session waited unseen until someone looked, since a session tells its lead only when its turn ends. Each prompt is told once, and one answered within half a minute isn't told. Where the lead that started the task is gone, each lead open in the project is told.
- **`project status` puts a session that waits first under "Needs you",** with what it asks and how to answer: one at a prompt, a background session with no task page, and one that stopped at a question before it began. Its list of sessions says that it waits for an answer.
- A task's and a research session are told not to try a refused command again in another form, which after a few refusals stops the session at a question, and to tell the lead what they need instead. A project with agents of its own, in `.claude/agents/`, keeps their text; the rest works for it all the same.
- **`project start` sees a session that stops at a prompt early on as one that began.** Before, one that met a prompt within start's 15 seconds was taken for one that never began: start refused, and the task stayed approved. `project status` and the lead's notice read the same conversation, and now find its messages however much Claude Code writes after them.
- Known limit: while the lead is in the turn it was woken for, a second session that starts to wait is told only when that turn ends.

## 0.6.4

A project set up with 0.6.0 or later goes on working without a change. Start a new session in its folder after updating.

- **A merge doesn't delete what git ignores,** such as a keys file or a saved database, which is in no branch, except what is plainly rebuilt: `node_modules`, `__pycache__`, `.venv` and `.DS_Store`. A task's folder that holds anything else git ignores is kept, with its branch, and the merge says what is in it and how to remove it once what is needed is moved out. Before, the folder was removed and those files with it.
- **A merge that would write over an ignored file** in a component's own folder or the project's is refused before anything is merged, and names each file. Before, the file was written over, and lost for good if a test then failed and the merge was canceled.
- `project status` shows a folder kept after its task was merged, until it is removed.
- `project merge` says what it didn't test: a component with no test in `system.json`, and that no tests were run, where none were. `project status` shows a component with no test among its gaps.

## 0.6.3

A project set up with 0.6.0 or later goes on working without a change. Start a new session in its folder after updating.

- **The check before a push reacts to what a command runs.** A search, a commit message or a file that only mentions a push goes through without a question. More ways of pushing are recognized, such as `bash -c "git push"` and `gh pr create`.
- **A task's or research session is refused a push,** and told to tell the lead. Before, it stopped at a question that nobody saw. In your own session, you are still asked.
- **A teammate without the plugin is told.** Setup now writes where the plugin comes from in the project's settings, and a line in its `CLAUDE.md` that has Claude say the plugin is missing and give the command to install it. For a project that is set up already, ask the lead to add both, as setup does.
- **Setup ends by saying what it wrote,** what it left as it was, and how to undo each part.
- A hook that fails is now seen. It still lets the action through.
- A task page over 10,000 characters is no longer cut. The session is told to read it.

## 0.6.2

A project set up with 0.6.0 or 0.6.1 needs no change. Start a new session in its folder after updating.

- **The lead uses its judgment.** Its instructions, and a task session's, are now guidance with the reasons behind it. The lead settles small details itself and says what it chose, and brings you what changes direction or design.
- **Research works.** Mark a task `type: research` and it opens a research session, which finds how others have solved the question, tests what reading can't settle, and brings back options and a recommendation. It runs on Sonnet. A project can have its own, in `.claude/agents/research.md`.
- The lead looks a standard up before it recommends one, and says where it is from.

## 0.6.1

A project set up with 0.6.0 needs no change. Start a new session in its folder after updating.

- **A task's session reaches its lead.** `project start` tells it where the lead is, and it asks and reports there. Before, it could stop at a question that nobody saw.
- In a project whose settings name no lead, a new session is told so, and how to set one.
- Setup's advice on auto mode is right. Claude Code ignores `"defaultMode": "auto"` in a project's settings, where setup used to put it. It counts only in your own `~/.claude/settings.json`, and recent versions normally start in auto mode with nothing set.

## 0.6.0

The plugin is new from the ground up, for projects made of several components that each have a repository of their own.

- **It doesn't carry on a project set up with 0.5 or earlier.** Those have a `plan/` folder and a list of boxes, which this version doesn't read. Keep such a project on `leading-projects--v0.5.1`, or set it up again with this one.
- A project is one folder with its design, contracts and tasks, and each component's repository inside it. Every session starts there.
- You design with the lead, which works out what a change reaches before anyone is sent to build it. Each task runs in a session of its own, in every repository it needs.
- `project status` shows where everything stands, from the pages, git and Claude Code's own list of sessions.
- Nothing is pushed without your say.
