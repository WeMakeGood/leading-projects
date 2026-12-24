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
