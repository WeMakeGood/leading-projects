Feature: plugin: a Claude Code plugin that runs a software project with agents, from setting it up to a list whose ticks can be relied on

  # The whole plugin as it ships: its folder alone, with no packages installed. Setup, the hook and the script
  # are run as a project runs them. No model and no network. What each part does in full is its own feature's.

  Scenario: a project is set up, its one task is built, and its ticks can be relied on
    Given a copy of the plugin on its own, with no packages in reach
    When setup is run in the project
    Then the run exits 0
    And the folders "plan/components" are there
    And there is no file "plan/TASKS.md"
    Given a project with these boxes:
      | box                | in   | under | key  |
      | The desk service   | desk | top   | desk |
      | A name is recorded | desk |       | name |
    And nothing is built yet
    When check is run on "A name is recorded"
    Then the run fails
    And the ticked boxes are ""
    When the hooks see "project-manager" edit "plan/components/desk/TASKS.md", replacing "[ ] [A name is recorded]" with "[x] [A name is recorded]"
    Then the hooks refuse the tick, saying that a check ticks a box and how to run one
    Given the check of "A name is recorded" passes again
    And the check of "The desk service" passes again
    When check is run on "A name is recorded"
    Then the run exits 0
    And the ticked boxes are "A name is recorded; The desk service"
    When report is run
    Then the run exits 0
    And report shows, in this order:
      | box                | tick |
      | The desk service   | x    |
      | A name is recorded | x    |
    And the output does not show "To fix in the plan"
