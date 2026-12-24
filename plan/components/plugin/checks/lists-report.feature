Feature: report prints each box with its state, what waits for a try and what rests on an open box

  Background:
    Given a project with these boxes:
      | box                  | in    | under | key    | ticked | try                      | rests              |
      | The desk service     | desk  | top   | desk   |        |                          |                    |
      | A name is recorded   | desk  |       | name   | x      |                          |                    |
      | A badge is printed   | desk  |       | badge  |        | print one and wear it    |                    |
      | A host is told       | desk  |       | host   |        | wait for the host's note |                    |
      | A visit is announced | desk  |       | call   |        |                          | A screen shows it  |
      | The wall screen      | wall  | top   | wall   |        |                          |                    |
      | A screen shows it    | wall  |       | screen |        |                          |                    |
      | A clock is shown     | wall  |       | clock  |        |                          |                    |
    And the check of "A host is told" fails
    And the check of "A name is recorded" fails

  Scenario: each box, what waits for a try and what rests on an open box, changing nothing
    When report is run
    Then the run exits 0
    And report shows, in this order:
      | box                  | tick |
      | The desk service     |      |
      | A name is recorded   | x    |
      | A badge is printed   |      |
      | A host is told       |      |
      | A visit is announced |      |
      | The wall screen      |      |
      | A screen shows it    |      |
      | A clock is shown     |      |
    And the output shows "print one and wear it"
    And the output does not show "wait for the host's note"
    And one remark names both "A visit is announced" and "A screen shows it"
    And no file in the project has changed
    # A box that rests on a ticked box is not remarked on.
    Given the box "A screen shows it" is ticked by hand
    When report is run
    Then there is no remark on "A visit is announced"

  Scenario: one component
    When report is run for "wall"
    Then report shows, in this order:
      | box               | tick |
      | The wall screen   |      |
      | A screen shows it |      |
    And report shows no box "A name is recorded"

  Scenario: on a branch, each ticked box that something changed under
    Given the box "A screen shows it" is ticked by hand
    And the work is committed
    And work moves to a new branch
    And LP_AFFECTED names a command that reports "" as affected
    When the definition of "A name is recorded" changes
    And report is run
    Then there is a remark on "A name is recorded"
    And there is no remark on "A screen shows it"
    And no file in the project has changed
