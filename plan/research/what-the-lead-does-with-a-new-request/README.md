# What the lead does with a new request

Tries wording under which the lead's first research brief asks one bounded question, for a tiny job and for a large one, and the lead doesn't choose what kind of thing to make. `wording.json` holds the changed lines; nothing in `plugin/` is changed by it.

In short, the wording:

- gives the outline and stories a job of their own, before the first question;
- has each new question go to a new researcher, in a brief that asks for nothing else and doesn't carry the lead's own answer;
- has the kind of thing settled only by the person, and otherwise asked first, as rough versions to try;
- keeps a small job going through the whole process.

## Running it

- `node try.mjs --diff` shows the wording against `plugin/`.
- `node try.mjs {request} {run} --wording` runs the lead on `requests/{request}.json` and saves `outputs/{run}.txt`. `conversation` is a tiny job; `sites` is a large one, with seven sites exchanging messages over links that drop.
- Once the lines are in `plugin/`, run without `--wording`, which fails when the old lines are gone.
- `CLAUDE_BIN` picks the Claude Code to run. The saved runs used 2.1.355.
- The script limits the plugin's agents to file tools. It stops a run when the lead briefs any other agent, since those have a shell.
- The script stops at the first brief that a small model judges to ask for something to be tried. It can miss one, so read the output for the first research brief.

## What it showed

The first research brief of each run on the wording in `wording.json`:

| Run | The question it asked |
| --- | --- |
| [conversation-kind-1](outputs/conversation-kind-1.txt) | "what kind of thing should the organizer use each Monday to turn a pasted list of about twelve names into coffee pairs and copy them into the team chat?" |
| [conversation-kind-2](outputs/conversation-kind-2.txt) | "what sort of thing should the organizer use each Monday to make the weekly coffee pairs?" |
| [sites-kind-1](outputs/sites-kind-1.txt) | "what carries a message from one site to another, so that it always arrives in the end and is acted on once?" |

| | conversation-kind-1 | conversation-kind-2 | sites-kind-1 |
| --- | --- | --- | --- |
| One question | yes | yes | yes |
| Only the context it needs | yes | yes | yes |
| What to bring back | yes | yes | yes |
| What counts as answered | yes | yes | yes |
| The lead asked the person before its first brief | yes | yes | yes |
| The lead chose no kind of thing | yes | yes | yes |
| The first question is what the person should use | yes | yes | no: how messages travel, with the kind left open |
| It asks for rough versions of different kinds to try | yes, a spreadsheet among them | yes, a spreadsheet among them | not its question |

In each, the outline and stories were written first, in a brief that asked no question and nothing to try. "Answered" in these briefs means a question page that compares the options and recommends one.

## What led there

| Wording | Runs | What fell short |
| --- | --- | --- |
| No step for the plan pages (commit `82d4a7c`) | `paragraph-1`, `paragraph-2`, `conversation-1`, `conversation-2` | Three put the plan pages, more than one question and prototypes in one brief. Two of the four had a person's standing instructions loaded. |
| A step for the plan pages (commit `ef13f46`) | the `after` runs | In `conversation-after-1` the question went to the agent that had written the whole plan, with edits to it. |
| Also a new researcher for each question (commit `000b335`) | the `final` runs | Both `conversation` leads chose a web page themselves, one saying the person had left the kind to them, and asked how it keeps its data. |

## What it can't show

- Two runs of the tiny request and one of the large are a small sample.
- No run on this wording is of a person who names the kind of thing.
- No run is of a change to something that already exists.
- The person's replies are fixed, so a second question from the lead gets "Yes, that's right. Go ahead."
- The runs stop at the research brief, so they don't show the rough versions being made, or the researcher finishing.
