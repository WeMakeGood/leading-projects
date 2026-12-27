Feature: The hook tells a starting session or agent what the project is for and how to see what is done

  Scenario: a session that resumes after compaction is given its bearings
    Given the hooks have a planned project
    When a session starts, from "compact"
    Then it is told the purpose of the project
    And it is told a command that runs report, and the command works

  Scenario: the reader is given nothing
    Given the hooks have a planned project
    When the agent "leading-projects:builder" starts
    Then it is told the purpose of the project
    When the agent "leading-projects:reader" starts
    Then it is told nothing

  Scenario: design pages without a plan/TASKS.md bring nothing of the purpose or of report
    Given the hooks have a project with an outline and a design page, and no plan/TASKS.md
    When a session starts, from "startup"
    Then it is told nothing of the purpose or of report
    When the agent "leading-projects:builder" starts
    Then it is told nothing of the purpose or of report

  Scenario: a project with no plan is told nothing
    Given the hooks have a project with no plan
    When a session starts, from "startup"
    Then it is told nothing
    When the agent "leading-projects:builder" starts
    Then it is told nothing
