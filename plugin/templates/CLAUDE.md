# {Project}

- Every session starts in this folder. It holds the design, the contracts and the tasks, and is a repository of its own.
- Read `docs/architecture.md` first.
- Each component has its own repository in `components/`, with its own CLAUDE.md.
- `tasks/OVERVIEW.md` says where everything stands. `project status` writes it.
- Push nothing until the architect has said so.
- This project is led with the `leading-projects` plugin. If you are the person's own session, not a subagent, and no agent whose name starts with `leading-projects:` is available to you, it isn't installed here. Do what the person asks as usual, and open the message that ends your first turn by saying so. Show this command, and offer to run it in this folder: `claude plugin install leading-projects --marketplace https://github.com/WeMakeGood/leading-projects --scope project`. After it, they start a new session. If the project's settings turn the plugin off, say nothing.
