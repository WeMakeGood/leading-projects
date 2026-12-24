Feature: check on a branch reruns only the ticked boxes the branch affects

  # LP_AFFECTED's command prints one affected folder or package name to a line. Which components a change
  # reaches is the build tool's to say, so a stand-in command says it here.

  Background:
    Given a project with these boxes:
      | box                  | in   | under | key    | ticked | rests             | check                                                                        |
      | The desk service     | desk | top   | desk   | x      |                   |                                                                              |
      | A name is recorded   | desk |       | name   | x      |                   | sh plan/run.sh name plan/components/desk/checks/name.feature:2               |
      | A badge is printed   | desk |       | badge  | x      |                   |                                                                              |
      | A visit is announced | desk |       | call   | x      | A screen shows it |                                                                              |
      | The wall screen      | wall | top   | wall   |        |                   |                                                                              |
      | A screen shows it    | wall |       | screen | x      |                   |                                                                              |
      | A clock is shown     | wall |       | clock  |        |                   |                                                                              |
    And the fixture file "plan/run.sh":
      """
      echo "$1" >> "$LP_LOG"
      test -f "${2%:*}"
      """
    And the fixture file "plan/components/desk/checks/name.feature":
      """
      Feature: names
      """
    And the fixture file "code/desk/name.txt":
      """
      names
      """
    And the fixture file "code/desk/package.json":
      """
      {"name": "@hall/front-desk"}
      """
    And the fixture file "code/wall/package.json":
      """
      {"name": "@hall/screens"}
      """
    And the work is committed
    And work moves to a new branch
    And LP_AFFECTED names a command that reports "" as affected

  Scenario: nothing changed, nothing rerun
    When a plain check is run
    Then the run exits 0
    And the checks that ran are exactly ""
    When check is run on "A badge is printed"
    Then the checks that ran are exactly "A badge is printed"

  Scenario: a committed change to one box's definition reruns that box
    When the definition of "A badge is printed" changes
    And the work is committed
    And a plain check is run
    Then the checks that ran are exactly "A badge is printed"

  Scenario: a change to a file a check names reruns that box
    When the file "plan/components/desk/checks/name.feature" changes
    And the work is committed
    And a plain check is run
    Then the checks that ran are exactly "A name is recorded"

  Scenario: a change in a component's code reruns its ticked boxes, not the other component's
    Given LP_AFFECTED names a command that reports "desk" as affected
    When the file "code/desk/name.txt" changes
    And a plain check is run
    Then the checks that ran are exactly "A name is recorded; A badge is printed; A visit is announced; The desk service"

  Scenario Outline: a shared component's change reaches a box in another, reported by its <form>
    Given LP_AFFECTED names a command that reports each of "desk; wall" by its "<form>"
    When the file "code/desk/name.txt" changes
    And a plain check is run
    Then the checks that ran are exactly "A name is recorded; A badge is printed; A visit is announced; The desk service; A screen shows it"

    Examples:
      | form         |
      | folder       |
      | full path    |
      | package name |

  Scenario: a box resting on one cleared in the same run is rerun
    Given the check of "A screen shows it" fails
    When the definition of "A screen shows it" changes
    And a plain check is run
    Then the run fails
    And the checks that ran are exactly "A screen shows it; A visit is announced"
    And the ticked boxes are "A name is recorded; A badge is printed; A visit is announced; The desk service"

  Scenario: on main every ticked box is rerun
    Given work moves back to "main"
    When a plain check is run
    Then the checks that ran are exactly "A name is recorded; A badge is printed; A visit is announced; The desk service; A screen shows it"

  Scenario: a ticked box over an open one is cleared, though the branch affects nothing under it
    Given the box "A badge is printed" is unticked by hand
    And the work is committed
    When a plain check is run
    Then the ticked boxes are "A name is recorded; A visit is announced; A screen shows it"

  Scenario: when the LP_AFFECTED command fails, every ticked box is rerun
    Given LP_AFFECTED is set to "exit 1"
    When a plain check is run
    Then the checks that ran are exactly "A name is recorded; A badge is printed; A visit is announced; The desk service; A screen shows it"
