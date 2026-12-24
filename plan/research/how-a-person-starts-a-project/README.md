# How a person gets from installing the plugin to a session led by the lead

For [the package's definition](../../components/plugin/README.md#the-plugins-readmemd-license-and-manifests-say-what-it-does-what-it-needs-and-how-it-is-licensed), which says what the README tells a newcomer, and for the trials made before publishing.

**"Set this project up with leading-projects.", sent in the project's folder, ran setup in each of three real sessions. The lead starts in the next new session, which in a terminal means quitting Claude Code and starting it again: `/clear` keeps the session as it was.**

## Run it

```
node free.mjs [stranger] [installed] [moved] [extension]
node real.mjs {name} [model]
```

macOS or Linux, the `claude` CLI, git, python3 and Node 18 or later. `LP_CLAUDE` names another Claude Code binary, such as the one inside the VS Code extension.

`free.mjs` costs nothing: made-up computers, a stand-in for the model. `real.mjs` spends plan allowance: a new empty folder that isn't a git repository, the words above, then "Hi" in the session that follows.

## With a real model

Saved in [output](output/).

| Run | Claude Code and model | Setup | Told the person | Next session |
| --- | --- | --- | --- | --- |
| [extension-binary-1](output/extension-binary-1.txt) | 2.1.355, `claude-opus-5-6` | ran it, repeated its output word for word | to start a new session; that the folder isn't a git repository | the lead, asked who the product is for |
| [terminal-default](output/terminal-default.txt) | 2.1.325, `claude-opus-5-5` | ran it, regrouped its output | the same two things | the same |
| [terminal-sonnet](output/terminal-sonnet.txt) | 2.1.325, `claude-sonnet-5-5` | ran it, shortened its output and merged the undo lines | to start a new session; nothing about git | the same |

The same words passed once before in [a project with files of its own](../what-a-real-session-does/README.md).

## With a stand-in

[Terminal output](output/free.txt), with 2.1.325. [Extension output](output/extension.txt), with the binary inside the VS Code extension, 2.1.355.

| Case | What it showed |
| --- | --- |
| Installed from the public address with the plain install command | Every folder is offered the plugin's skill and agents, before any setup |
| Setup run in an empty folder, then `/clear` in that terminal session | Still an ordinary session |
| Claude Code quit and started again | The lead, with no second trust question |
| `/leading-projects:leading-projects` or `/leading-projects` typed | Either loads the skill |
| A folder that isn't a git repository | Setup says nothing about it, and `check` ticks a box there |
| A folder where setup has already been run, never opened before | The first session, straight after the trust question, is the lead |
| The settings name a public address that doesn't answer | The lead starts. The start screen says nothing; `/plugin`'s Errors tab says the marketplace couldn't be cloned. The computer's own marketplace is left as it was |
| Installed from a clone's `plugin/` folder, and then the marketplace file moves to the top | A new folder has no plugin: an ordinary session, nothing on the start screen, and `claude plugin list` says `failed to load`. Two sessions there don't repair it |
| The same, then `claude plugin marketplace add {the clone}` | Repaired |
| The same, then two sessions in the clone itself | The second is the lead, and new folders work again |
| The extension's flags, folder trusted | The lead, on Opus even where the person has picked Sonnet |
| The extension's flags, folder not trusted | An ordinary session: the project's settings aren't read |

## VS Code, from reading the extension and its documentation

Nothing here was tried in the window.

- It asks its own question for a folder Claude Code has no trust for, "Trust this folder in Claude Code?", with **Trust folder** and **Don't trust**, beside VS Code's own workspace trust. It stays off in a folder VS Code doesn't trust.
- **New session**, and `/clear`, which the panel labels "Clear session" and "Start a new session", start a new process, so the settings setup wrote should take effect with no restart.
- The extension [puts no `claude` command on `PATH`](https://code.claude.com/docs/en/vs-code-settings#vs-code-extension-vs-claude-code-cli), so someone without the CLI can't run the README's install commands. They install from the [`/plugins` dialog](https://code.claude.com/docs/en/vs-code-guide#manage-plugins).

## What none of this tries

A repository on a real public host; a terminal session with a real model; Manual permission mode, where the person is asked to approve setup's command; Windows; the desktop app.
