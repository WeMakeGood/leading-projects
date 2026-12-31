# leading-projects

The public repository of a Claude Code plugin that gets large projects finished as they were designed. Everything committed here is public.

- `plugin/` is the plugin, and all that is installed. `README.md` describes it.
- `plan/`, `package.json` and `cucumber.json` are the record and the checks of version 0.5 and earlier. They say nothing about the plugin as it is now.
- Tests: `node --test plugin/runner/test/`. They use real git, and `claude-standin` in place of Claude Code.
- A release raises the version in `plugin/.claude-plugin/plugin.json`, adds to `plugin/whats-new.md`, and is tagged `leading-projects--v{version}`.
- Name roles, never people, and leave out other projects.
- The plugin refuses only what would lose work, break a main branch or go ahead without the person's say. Everything else it says, or leaves to the project. A hook that fails lets the action through.
