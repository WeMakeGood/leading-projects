# Checks on Windows: what was tried, and the probe to run there

Behind [which shell runs a check on Windows](../../questions/decided/which-shell-runs-a-check-on-windows.md). **Nothing here has run on Windows.**

## The trial that needs Windows

Anyone with a Windows machine can run it, from the top folder of a copy of this repository, cloned or unzipped:

```
node plan/research/checks-on-windows/windows-probe.mjs
```

It needs Node 18 or later and Git for Windows, and installs nothing. **Send back the block between "copy from here" and "to here".** The block is built to hold no user name, user folder or machine name.

To see what Claude Code's own shell tools pass on as well, open Claude Code in that folder and ask:

> Run `node plan/research/checks-on-windows/windows-probe.mjs` with your PowerShell tool, then with your Bash tool, and show me both result blocks.

The probe runs the plugin's scripts unchanged, from a copy inside a temporary folder that it makes and removes, with `sh` taken off `PATH` as a default Git install leaves it. Each line of the result is one thing the scripts have to do, and a failed line shows what they said. It exits 1 if any failed. A plugin folder given as an argument is tried instead of this one.

It takes about 11 seconds on macOS; the time on Windows isn't known. On macOS, and in a Linux container with Node 18 and PowerShell 7.5, every line that can run there passes, and each fails on a plugin broken for it. The Windows PowerShell 5.1 line, the second setup line and the Windows forms of the others have never run.

A pass doesn't show:

- what a real session does: the commands agents write, and what Claude Code sends the hooks (the probe makes up that input)
- a real test runner as a check, beyond `npx` starting
- a machine with no Git for Windows at all, since the probe only takes Git off `PATH`
- a list held open by another program, or two ticks at once
- installing the plugin from its marketplace

A GitHub-hosted Windows runner can run it once the repository is public. Such a runner has Git's `sh` on `PATH`, unlike a default install ([Install-Git.ps1](https://github.com/actions/runner-images/blob/main/images/windows/scripts/build/Install-Git.ps1)); the probe takes it off for its own trials. A runner can't show anything about Claude Code's shell tools.

## Pasting into PowerShell

`node plan/research/checks-on-windows/paste.mjs` (Docker; uses `copy.mjs`) pastes the printed `run:` command into `sh` and into PowerShell 7.5: the statement arrives the same in both. The blank form's check, pasted the same way, fails to parse outside `sh`.

## Read, not tried

- Git for Windows' installer defaults to `Git\cmd` on `PATH` only; `usr\bin`, where `sh.exe` lives, is added by another choice ([install.iss](https://github.com/git-for-windows/build-extra/blob/main/installer/install.iss), `PathOption`).
- `Git\bin\sh.exe` is a wrapper that puts Git's tools on `PATH` before it starts the shell ([compat-bash.rc](https://github.com/git-for-windows/MINGW-packages/blob/main/mingw-w64-git/compat-bash.rc), [git-wrapper.c](https://github.com/git-for-windows/MINGW-packages/blob/main/mingw-w64-git/git-wrapper.c)).
- With Git for Windows, Claude Code has both a Bash tool (Git Bash) and, by default for claude.ai and Console accounts, a PowerShell tool that "Claude treats ... as the primary shell"; without it, PowerShell only ([tools reference](https://code.claude.com/docs/en/tools-reference#powershell-tool), [setup](https://code.claude.com/docs/en/setup#set-up-on-windows)). The pages don't say what `PATH` either tool gives a script.
- A hook in exec form is `command` found on `PATH` and spawned with no shell ([hooks](https://code.claude.com/docs/en/hooks#exec-form-and-shell-form)). The plugin's hooks start no shell.
- Node on Windows throws for a process group ([process.kill](https://nodejs.org/api/process.html#processkillpid-signal)), and `detached` gives the child its own console window ([options.detached](https://nodejs.org/api/child_process.html#optionsdetached)). `taskkill /t /f` ends a process and those it started ([taskkill](https://learn.microsoft.com/windows-server/administration/windows-commands/taskkill)); [tree-kill](https://github.com/pkrumins/node-tree-kill/blob/master/index.js) uses it.

## Inferred, not tried

- From the Bash tool, a script inherits Git Bash's `PATH`, so `sh` is on it; from the PowerShell tool it is not.
- `taskkill /t` follows parent links, so it can miss a process whose parent `sh` has already gone. MSYS starts processes in a way that can break those links.
- Renaming a list over itself, as `setTick` does, can fail on Windows while another program holds the file; [graceful-fs](https://github.com/isaacs/node-graceful-fs/blob/main/polyfills.js) retries for this. The write lock also goes on unlocked on any `mkdir` error but "exists".
- A path in a check command that starts with `/` may be rewritten by MSYS before a Windows program gets it.
