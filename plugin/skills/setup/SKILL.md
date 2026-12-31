---
name: setup
description: Makes a folder ready to be led as a project, new or with code that exists already. Use when the person asks to set up, start or adopt a project with leading-projects.
---
# Set up a project

Find out what is there, show the person the whole of what you would write, and write it when they have approved it. Never overwrite a file, and never move a repository without asking first: say what else points at where it is now.

The templates are in `${CLAUDE_PLUGIN_ROOT}/templates/`; its README says what each becomes.

## 1. Look

- Is this folder empty, a project already, or one with code? List every git repository in it, with its branches, what isn't committed and what isn't pushed.
- Ask what the components are, if it can't be seen, and which repository each is in. Several can share one.

## 2. Show

Show the tree as it would be, and the text of each settings file:

```
{project}/                  a git repository of its own
  CLAUDE.md
  system.json               the components
  .gitignore                /components/  /worktrees/  /tasks/OVERVIEW.md
  .claude/settings.json
  .vscode/settings.json
  docs/                     architecture.md, stories.md, components/, research/, decisions/, proposals/
  contracts/
  tasks/iterations/
  system-tests/
  tools/README.md
  components/{name}/        each component's own repository
```

`.claude/settings.json`, added to what is there:

```json
{
  "agent": "leading-projects:lead",
  "worktree": { "bgIsolation": "none" },
  "permissions": { "allow": ["Bash(project *)"] },
  "enabledPlugins": { "leading-projects@leading-projects": true },
  "extraKnownMarketplaces": {
    "leading-projects": { "source": { "source": "git", "url": "https://github.com/WeMakeGood/leading-projects.git" } }
  }
}
```

The last two turn the plugin on for the project and say where it comes from. In an ordinary session they don't install it: each person does that. A `claude -p` run, as in automation, installs it by itself in a folder that is trusted. Tell the person both. With them, a teammate who opens the project without the plugin is told by the project's `CLAUDE.md` how to install it. Where the folder has a `CLAUDE.md` already, show the line of `templates/CLAUDE.md` that begins "This project is led with the `leading-projects` plugin", and add it once approved, leaving the rest as it is.

`.vscode/settings.json`, added to what is there:

```json
{
  "git.repositoryScanMaxDepth": 3,
  "git.detectWorktrees": true,
  "scm.alwaysShowRepositories": true
}
```

## 3. Settle what would stop a session

A task's session runs in the background, where nobody sees a question. Ask the person, one at a time:

- **Permissions:** which mode task sessions run in. With nothing set, Claude Code 2.1.283 or later normally opens them in auto mode: they work without stopping, with Claude Code's own checks. Where the person's `~/.claude/settings.json` sets another mode, they can stop at commands that aren't allowed. Auto can be set only there, as `"defaultMode": "auto"` under `permissions`; in the project's own settings Claude Code ignores it. A session keeps the mode it was first opened with.
- **Tool servers:** for each server in this folder's `.mcp.json`, and in those of the folders above it, whether to use it: `enabledMcpjsonServers` or `disabledMcpjsonServers` in `.claude/settings.json`.
- **Trust:** Claude Code opens no background session in a folder the person hasn't trusted. Opening `claude` in the project's folder once, and accepting, settles it.

## 4. Write, and check

- Write what was approved, commit it in the project's own repository, and run `project status`. It should name no page it can't read.
- Tell the person to reload the editor's window, and to start a new session in the folder. That one is the lead.

## 5. Where there is code already

Give each component a page with `existing-code: not-run`. What comes first is to run what is there, and write down what worked and what didn't, before anything is designed again. Propose that as the first task.

## 6. Say what was done

End with a list the person can check and undo by, in one message:

- **Each file and setting written,** with its path, and for a setting the file and key it is in.
- **What was there already and left as it was:** files, settings, repositories, and work not committed or pushed.
- **How to undo each:** a file setup made is deleted; a setting it added to a file that was there is removed by its key, and the rest of the file stays; the line added to a `CLAUDE.md` is deleted; a repository that was moved is moved back to where it was, with what pointed at it; the commit in the project's repository is reverted with `git revert`, or, where that repository is new, its `.git` folder is deleted.
