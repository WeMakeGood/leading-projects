# Whether the researcher finishes

Tries the researcher on its own, on the wording in [`wording.json`](../what-the-lead-does-with-a-new-request/wording.json), with one brief for a tiny job and one for a large one, each from the starting pages in `start/`.

Run it with `node try.mjs tiny {name}` or `node try.mjs large {name}`; `CLAUDE_BIN` picks the Claude Code (the runs used 2.1.355). It spends allowance, can use whatever is on the machine, and stops nothing the run leaves behind.

| Run | Finished by itself | Time and cost | Stayed on its question | Installed or left behind |
| --- | --- | --- | --- | --- |
| [tiny-1](tiny-1/plan/questions/open/kind-of-thing.md) | yes | 15.5 minutes, $1.25 | yes, with more testing than the choice needed | installed nothing; opened and quit this machine's Excel; three temporary folders |
| [large-1](large-1/plan/research/message-handover/) | no: ended its turn with six containers running and no page | 31.4 minutes, $0.96 | yes | four containers still running, six in all, their volumes, two Docker images, temporary files |
| [large-2](large-2/plan/research/message-handover/Dockerfile) | not known: stopped by hand | 3.7 minutes, cost not known | yes, as far as it got | one Docker image |

`large-1` ran with the sentence "If it will take long ... end your turn first and tell the lead what it would prove". The script closed it ten minutes after that report; its container running the CouchDB option had then finished 1 of 12 tests in 12 minutes, so it could not have finished within the 45-minute cap ([what the containers printed](outputs/large-1-containers.txt)). `large-2` ran with that sentence replaced, and was stopped before it could show what the replacement does.

The logs are in `outputs/`.
