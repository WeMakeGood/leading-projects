Feature: hook.mjs gives each session its start context and holds each agent to its role

  # One project, and every command taken from hooks.json.

  Background:
    Given the hooks have a planned project

  # One walk through: what each hook does in full is its own feature's.
  Scenario: a session and an agent start with their bearings, and each role writes its own and is refused the rest
    When a session starts, from "startup"
    Then it is told the purpose of the project
    And it is told a command that runs report, and the command works
    When the agent "leading-projects:builder" starts
    Then it is told the purpose of the project
    When the hooks see "builder" write "src/app.js"
    Then the hooks let it through
    When the hooks see "builder" write "plan/README.md"
    Then the hooks refuse it, naming the project-manager
    When the hooks see "researcher" write "plan/research/try/probe.mjs"
    Then the hooks let it through
    When the hooks see "researcher" write "plan/README.md"
    Then the hooks refuse it, naming the project-manager
    When the hooks see "verifier" write "checks/a.feature"
    Then the hooks let it through
    When the hooks see "verifier" write "src/app.js"
    Then the hooks refuse it, naming the builder
    When the hooks see "project-manager" write "plan/README.md"
    Then the hooks let it through
    When the hooks see "project-manager" write "src/app.js"
    Then the hooks refuse it, naming the builder
    When the hooks see "project-manager" edit "plan/components/desk/TASKS.md", replacing "[ ] [A badge is printed" with "[x] [A badge is printed"
    Then the hooks refuse the tick, saying that a check ticks a box and how to run one

  # The main session has no agent_id, whatever its agent_type.
  Scenario Outline: <who> is never refused
    When the hooks see "<who>" write "checks/a.feature"
    Then the hooks let it through
    When the hooks see "<who>" write "plan/README.md"
    Then the hooks let it through
    When the hooks see "<who>" write "src/app.js"
    Then the hooks let it through
    When the hooks see "<who>" edit "plan/components/desk/TASKS.md", replacing "[ ] [A badge is printed" with "[x] [A badge is printed"
    Then the hooks let it through

    Examples:
      | who                         |
      | the person                  |
      | the main session as builder |
      | another plugin's builder    |

  Scenario: a compaction is told what to keep, and the lead is reminded of the comparison until it is noted done
    Given the lead's session has a record in which the person said "MINE-greet callers by first name"
    When the lead's session is compacted
    Then the summary was given instructions to keep the person's decisions in their own words
    And it is told the comparison is due and what to do about it, with the command for the brief
    When the lead gets a message, an agent's report and a notice
    Then each comes with the reminder, one short line and then the command for the brief
    When the project manager reads what was said with the reminder's command
    Then it prints "MINE-greet"
    When the project manager notes the comparison done
    And the lead gets a message, an agent's report and a notice
    Then none comes with a reminder

  Scenario: the project manager reads before changing a design page, and a change made through the shell is told of
    Given the design page "arrivals" titled "Receiving a caller", covering "Who is greeted."
    And the definition of "A badge is printed" links the design page "arrivals"
    And the files "code/desk/badge.txt" each hold a line
    When "project-manager" writes "plan/design/arrivals.md"
    Then the change is refused, naming "arrivals" to read
    When "project-manager" reads "arrivals" in full
    And "project-manager" writes "plan/design/arrivals.md"
    Then the hooks let it through
    When "builder" runs "echo two >> code/desk/badge.txt"
    Then the agent is told that "code/desk/badge.txt" changed, to read "arrivals"
    When "builder" hands back in the foreground
    Then the lead is told that "code/desk/badge.txt" changed with its pages still unread, and "" with its pages read since

  Scenario: a lead's session that starts after the plugin's version has gone up is told what is new
    Given a copy of the plugin whose notes have sections for "0.10.0; 0.9.0"
    And the plugin is at version "0.9.0"
    When a new session of the lead starts
    And the plugin is at version "0.10.0"
    And a new session of the lead starts
    Then the lead is told the changes of "0.10.0", newest first, and no others

  # "arrivals" already settles part of what "arrivals/badges" designs: no badge before a host answers.
  Scenario: an agent whose work rests on a page above its own is held until it has read both in full
    Given the design page "arrivals" titled "Receiving a caller", covering "Who is greeted, and that no badge is printed before a host answers."
    And the design page "arrivals/badges" titled "Badges", covering "What a badge shows."
    And the definition of "A badge is printed" links the design page "arrivals/badges"
    When "builder" starts
    Then the tree of design pages, a text of its own, lists:
      | page            | title              | covers                                                              |
      | arrivals        | Receiving a caller | Who is greeted, and that no badge is printed before a host answers. |
      | arrivals/badges | Badges             | What a badge shows.                                                 |
    When "builder" writes "code/desk/badge.txt"
    Then the change is refused, naming "arrivals; arrivals/badges" to read
    When "builder" reads "arrivals/badges" in full
    And "builder" reads "arrivals" as "1-3"
    And "builder" writes "code/desk/badge.txt"
    Then the change is refused, naming "arrivals" to read
    When "builder" reads "arrivals" as "4-"
    And "builder" writes "code/desk/badge.txt"
    Then the hooks let it through
