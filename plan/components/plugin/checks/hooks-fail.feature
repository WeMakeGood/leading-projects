Feature: A hook that fails lets the action through and says so

  Background:
    Given the hooks have a planned project

  Scenario: input a hook can't read
    When every hook in hooks.json is given input that is not JSON
    Then each lets the action through, warning which hook failed and why

  # The same tick is refused first, so that letting it through is the failure's doing.
  Scenario: the list an edit would tick can't be read
    When the hooks see "project-manager" write "plan/components/desk/TASKS.md" with "[ ] [A badge is printed" replaced by "[x] [A badge is printed"
    Then the hooks refuse the tick, saying that a check ticks a box and how to run one
    Given the hooks cannot read "plan/components/desk/TASKS.md"
    When the hooks see "project-manager" write "plan/components/desk/TASKS.md" holding:
      """
      # desk

      - [x] [A badge is printed](README.md#a-badge-is-printed)
      """
    Then the hooks let it through, warning which hook failed and why
