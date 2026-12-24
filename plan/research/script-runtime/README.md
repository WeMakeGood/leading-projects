# Prototypes for "what the plugin's scripts are written in"

Prototypes behind [the question page](../../questions/decided/what-the-plugins-scripts-are-written-in.md). They run in a Docker container, so nothing on the machine that runs them changes. They need Docker and a network connection to download Claude Code.

## A machine with only Claude Code's native install

- `Dockerfile`: a `debian:bookworm-slim` machine (no Node, no Python), with `curl` and `ca-certificates` added only because the documented install command needs them, then `curl -fsSL https://claude.ai/install.sh | bash` as an ordinary user.
- `probe.sh`: run inside it. Prints the Claude Code version and binary, which runtimes are on `PATH`, the markers of the runtime the binary is built with, whether the binary will run a plain JavaScript file when asked to act as that runtime (`BUN_BE_BUN=1`), and then starts a session with `probe-plugin` loaded and reads what its hooks did and the debug log.
- `probe-plugin/`: a plugin with three `SessionStart` hooks in exec form (`command` plus `args`, the form the plugin's own `hooks.json` uses): `sh probe.sh`, `node probe.mjs`, `python3 probe.py`. Each writes a file when it runs. `probe.sh` also records the hook's environment (minus any token) and tries to run `probe.mjs` with the Claude Code binary itself.

Run, from the repository root:

```
docker build -q -t lp-runtime-probe plan/research/script-runtime
docker run --rm lp-runtime-probe > plan/research/script-runtime/probe.output.txt 2>&1
```

Its output, as run on 2026-12-22 with Claude Code 2.1.356 on linux-arm64, is `probe.output.txt`.

What it showed:
- On `PATH`: `sh`, `bash`, `dash` and `perl`, which the Debian image has. No `node`, `nodejs`, `python3`, `python`, `bun`, `deno`, `jq` or `git`. The native install added only the `claude` binary, a 335 MB executable.
- The binary carries `Bun v1.5.0`, `/$bunfs/root` and `BUN_BE_BUN`, the markers of a Bun single-file executable. Asked to run a JavaScript file with `BUN_BE_BUN=1`, it answered as Claude Code (`Not logged in · Please run /login`) and ran nothing, in the shell and from inside a hook. The runtime it is built on is not offered to plugins this way.
- Hooks ran with no sign-in: the `sh` hook ran and wrote its file before the session stopped for the missing login.
- The `node` and `python3` hooks did not run. The debug log says, for each, `Hook command failed to spawn (SessionStart:startup): Executable not found in $PATH: "node"` (and `"python3"`), then `failed to start` and `status code 1`. Exit code 1 is the non-blocking kind in the hooks reference. The person sees nothing outside the debug log.
- Not shown: what a missing runtime does to a `PreToolUse` hook in a signed-in session, since the container has no login. The hooks reference says a hook that fails to start lets the action through unless `onFailure` is `"block"`; on Windows without Git Bash, a shell-form `PreToolUse` hook that fails can block instead.

## A guard written as a mod, tested with nothing installed

- `probe-mod/`: the shape of the plugin's write guard as a mod: JavaScript that Claude Code runs in its own process. `hooks/register.js` refuses a subagent's write to `plan/TASKS.md`, with the reason and the way through, and lets every other write go on. `tests/guard.test.ts` holds three tests: a subagent's write to the list is refused; the main session's write to it goes on; a subagent's write to another file goes on.

Run, from the repository root, after building the image above:

```
docker run --rm -v "$PWD/plan/research/script-runtime/probe-mod:/home/user/probe-mod:ro" lp-runtime-probe \
  sh -c 'cp -r ~/probe-mod /tmp/m && cd /tmp/m && command -v node python3; claude plugin test; echo "exit $?"; claude plugin validate .; echo "exit $?"'
```

Its output, as run, is `mod-test.output.txt`.

What it showed:
- On the same machine with no Node and no Python, `claude plugin test` ran the three tests and all passed, in 0.07 s. A mod's code, and its tests, need nothing besides Claude Code.
- `claude plugin validate` passed, listing the hook (`tool.call{tool=Edit|Write}`) and warning that the gating hook has no `.catch`, which is what keeps it failing open: a mod hook that throws is skipped.
- `validate` also notes that Anthropic's plugin directory has rules of its own for a plugin that ships a mod, which these checks don't apply.
- Not shown: the mod in a live session; the plugin's other hook (context at start) as a mod event; anything run from a terminal or CI, which a mod can't be.
