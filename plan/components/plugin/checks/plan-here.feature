Feature: This repository's plan has one component, plugin, which holds its list, its definitions and its checks

  # This repository as it stands. LP_REPO_UNDER_TEST names a copy, so a broken one can be tried.

  # With no shell, report runs none of this repository's checks from inside a check, one of which reads GitHub.
  Scenario: report shows one component, plugin, and names nothing to fix
    Given there is no shell to start
    When report is run on this repository
    Then the run exits 0
    And the only component it shows is "plugin: a Claude Code plugin that runs a software project with agents, from setting it up to a list whose ticks can be relied on"
    And the output does not show "To fix in the plan"
    And the folders under this repository's "plan/components" are "plugin"
    And this repository has these:
      | plan/components/plugin/TASKS.md  |
      | plan/components/plugin/README.md |
      | plan/components/plugin/checks    |
    And each of "CLAUDE.md; cucumber.json; package.json" names "plan/components/plugin/"
