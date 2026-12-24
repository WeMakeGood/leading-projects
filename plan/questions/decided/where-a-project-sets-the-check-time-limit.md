---
status: accepted
date: 2026-12-22
decision-makers: architect
---

# A project sets the check time limit with one environment variable, in seconds, with a default

## Context and Problem Statement

A check that takes longer than the project's time limit is stopped, and the slowest are named. A check killed with no stated limit gives only `could not run: spawnSync sh ETIMEDOUT`, with no way through. Where does a project set the limit, if anywhere (per project, per task, or a fixed default with an override), what is it called and in what unit, what does "stopped" mean, and where is the slowest named?

## Decision Drivers

* The plugin stays small, each feature in the lightest place; no new config file if a lighter place works
* Nothing locks anyone out: a refusal says why and has a documented way through
* A check stopped for time is a failed check with a reason an agent can act on, and never a silent pass or a silent nothing
* The setting must not be easy to weaken from inside the work: the agent whose check is slow should not be the one who can quietly raise the limit
* A slow check is named where the person or agent who must act on it reads it

## Considered Options

* A fixed limit with no setting; only the reporting is added
* One environment variable for the project, `LP_CHECK_SECONDS`, in seconds, with a default
* A line in the outline that the scripts read
* A `Limit:` field on each task's entry

## Decision Outcome

Chosen option: "One environment variable for the project, `LP_CHECK_SECONDS`, in seconds, with a default", because it is the lightest place that lets a project set the limit: it adds no file and no entry field, it follows how the plugin already takes `LP_ROOT`, a project sets it for every session and subagent in the `env` block of its committed `.claude/settings.json`, and it can be overridden for one run from the shell.

What holds:

* **Name, unit, default.** `LP_CHECK_SECONDS`, a whole number of seconds, default 120. The 120 is the recommendation's own figure, not a measured one. The architect can change the default without changing anything else here.
* **What "stopped" means.** The check is killed and counts as failed: `tasks.mjs check` exits 1, clears the box, and prints `stopped: "{task}" ran {n} s, over the limit of {limit} s (LP_CHECK_SECONDS). Way through: make the check quicker, or raise LP_CHECK_SECONDS in the project's settings env.`
* **The Bash tool's own limit.** A `check` an agent runs is also under the Bash tool's timeout, 2 minutes by default and at most 10 on one call unless the project's settings raise it, after which the command may move to the background or, with background tasks off, stops ([tools reference](https://code.claude.com/docs/en/tools-reference#timeout-and-output-limits)), so the builder and the project manager are told to give each call a `timeout` of 600000 ms and to wait for a run that moves to the background.
* **A value that is not a whole number above zero** is ignored with a line saying so, and the default is used. There is no value that turns the limit off; the way through for a check that really needs longer is a higher number.
* **Where the slowest is named.** In the output of `tasks.mjs check`, which is the one place that runs checks. After a run of more than one check it ends with `slowest: "{task}" {n} s, then "{task}" {n} s` for the slowest three of every check that ran, failed ones included, and a stopped check is named in its own line.
* **A killed check's own children.** In a trial, `spawnSync` with `timeout` killed `sh` and left the command it had started running (`sleep 8` was still running after the call returned). A stopped Cucumber run could be left behind in the same way, so a check starts in its own process group and the group is killed.

### Consequences

* Good, because no file, field or format is added; a project that never sets it gets the default
* Good, because the check, the limit and the report stay in one place, `tasks.mjs check`
* Good, because a stopped check always names its limit and the way through
* Bad, because a limit in `.claude/settings.json` is invisible on the plan pages; the outline's line has to say where it is set, so a reader of the outline can find it
* Bad, because one project-wide limit fits all checks badly when most are fast and one (for example a full end-to-end run) is legitimately slow; that check must be split, or the whole project's limit raised
* Bad, because the setting is read from the environment, so a builder, which runs the script itself, can set it on its command line, and a shell that exports it differently from the project's settings gives different results for the same check; the stopped message prints the value used so the difference shows
* Bad, because that the script reads the value from the `env` block is inferred, not tried: the settings page says the `env` setting sets variables "for every session and its subprocesses". If it does not, the way through is a shell export.

## Pros and Cons of the Options

### A fixed limit with no setting; only the reporting is added

* Good, because nothing to configure and nothing to read; the smallest change, one constant and the new messages
* Good, because the limit cannot be raised from inside the work
* Bad, because the story and the outline say "the project's time limit", which a fixed number is not; a project with one slow, legitimate check can only edit the plugin

### One environment variable for the project, `LP_CHECK_SECONDS`, in seconds, with a default

* Good, because it is a default with one override, the pattern that pytest-timeout (a config value, overridden by the `PYTEST_TIMEOUT` environment variable, then by `--timeout`) and Jest (`testTimeout` with a default of 5000 ms, set once in config) use for a project-wide limit
* Good, because it follows `LP_ROOT`, an environment variable the scripts already read, so no new kind of setting
* Good, because naming the slowest separately from stopping follows Jest, whose `slowTestThreshold` reports slow tests and fails nothing; here the stop is the limit and the naming is of the slowest whether or not any was stopped
* Bad, because of the costs above
* Not tried in Claude Code itself. The `spawnSync` kill and the orphaned child were tried in Node with a stand-in command.

### A line in the outline that the scripts read

* Good, because the limit would sit where the quality line already says "checks take minutes", visible to every reader of the plan
* Bad, because the scripts would read a number out of prose
* Bad, because it makes the outline a configuration file, which it is not for anything else

### A `Limit:` field on each task's entry

* Good, because it is the most exact: a slow task states its own limit, as `timeout-minutes` on a GitHub Actions step, `@pytest.mark.timeout(...)` on one test, and a `timeout` option on one Cucumber step do
* Bad, because it adds a field to the definition format, the template and the script that reads definitions, for a need nobody has yet
* Bad, because a limit that sits on each task invites raising it for the slow check instead of making the check quicker
* Bad, because it still needs a default, so it is the previous option plus a field; it can be added later on top of the chosen option without change to it

## More Information

Sources read, and what each shows:

* Claude Code settings, [code.claude.com/docs/en/settings](https://code.claude.com/docs/en/settings) and [settings-reference](https://code.claude.com/docs/en/settings-reference): `.claude/settings.json` is the committed project file; the `env` setting sets "environment variables for every session and its subprocesses"; most `env` values in a project file wait until each person trusts the folder (read in the settings page), so a limit set there applies after trust.
* GitHub Actions, [workflow syntax](https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions): a step's `timeout-minutes` is "the maximum number of minutes to run the step before killing the process", a positive integer, maximum 360; the job-level section and the default were not in the part read.
* pytest-timeout, [github.com/pytest-dev/pytest-timeout](https://github.com/pytest-dev/pytest-timeout): seconds; config file lowest, then `PYTEST_TIMEOUT`, then `--timeout`, then a per-test marker; 0 disables; on timeout the `signal` method fails the test and the `thread` method ends the whole process, skipping teardown and JUnit XML output.
* Jest, [jestjs.io/docs/configuration](https://jestjs.io/docs/configuration): `testTimeout`, default 5000 ms; `slowTestThreshold`, default 5 s, "reported as such in the results" and does not fail the test.
* Cucumber-JS, [timeouts](https://github.com/cucumber/cucumber-js/blob/main/docs/support_files/timeouts.md): steps and hooks time out after 5000 ms by default; `setDefaultTimeout(...)` once, or a `timeout` option on one step. What is reported on a timeout was not on the page.

What the practice shows, and where it stops applying: every tool has a default, one global way to set it, and often a per-item override; none of them needs a separate file for the limit. They differ from this case in that their limits are on a test or a step inside one run, while here the limit is on a whole check command that the plugin starts. Which of these a person would find least surprising is a judgement, not something the sources settle.

Tried: in Node, `spawnSync('sh', ['-c', 'sleep 8; echo hi'], { timeout: 1000 })` returned after about 1 s with `status` null, `signal` SIGTERM and `error.message` `spawnSync sh ETIMEDOUT`; the `sleep 8` it had started was still running afterwards.

If it is changed later, the name and default change in `tasks.mjs` and the one line in the outline; a per-task field can be added over it without undoing it.
