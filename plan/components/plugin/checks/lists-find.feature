Feature: tasks.mjs finds the project from the current folder, a parent folder or LP_ROOT

  Background:
    Given a project with these boxes:
      | box                | key  |
      | A name is recorded | name |

  Scenario: the project is found from a folder under it
    When "check | A name is recorded" is run from the folder "project/src/deep"
    Then the run exits 0
    And the ticked boxes are "A name is recorded"

  Scenario: LP_ROOT names the project from outside it
    When "check | A name is recorded" is run from the folder "elsewhere" with LP_ROOT naming "project"
    Then the run exits 0
    And the ticked boxes are "A name is recorded"

  # A worktree holds another branch's code, so the plan of a checkout around it isn't its own.
  Scenario: in a worktree whose branch has no plan, the search stops at its top
    Given the project is in git, with a branch that has no plan in a worktree at ".claude/worktrees/agent"
    When "check | A name is recorded" is run from the folder "project/.claude/worktrees/agent/src/deep"
    Then nothing has been written anywhere
    And the run fails
    And the output names the folder it looked in
    And the output says the search stopped at a git worktree

  Scenario: a worktree whose branch has the plan has its own box ticked
    Given the project is in git, with a worktree at ".claude/worktrees/agent"
    When "check | A name is recorded" is run from the folder "project/.claude/worktrees/agent/src/deep"
    Then the run exits 0
    And the box "A name is recorded" is ticked in "project/.claude/worktrees/agent" and open in "project"

  # Only a linked worktree ends the search: a submodule is a folder of the project around it.
  Scenario: the search climbs on from a submodule
    Given the project has a submodule at "library", with no plan in it
    When "check | A name is recorded" is run from the folder "project/library/src"
    Then the run exits 0
    And the ticked boxes are "A name is recorded"

  Scenario: with no project, nothing is written, and it says where it looked and what to do
    When "check | A name is recorded" is run from the folder "elsewhere"
    Then the run fails
    And nothing has been written anywhere
    And the output names the folder it looked in
    And the output shows "LP_ROOT"

  Scenario: LP_ROOT naming a folder with no project is not replaced by the project one stands in
    When "check | A name is recorded" is run from the folder "project" with LP_ROOT naming "elsewhere"
    Then the run fails
    And nothing has been written anywhere
    And the output names the folder it looked in
    And the output shows "LP_ROOT"
