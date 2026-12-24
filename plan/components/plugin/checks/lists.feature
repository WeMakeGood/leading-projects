Feature: tasks.mjs ticks a box when its check passes and reports what is done

  Scenario: a project with components goes through a build, a break, a repair and a person's try
    Given a project with these boxes:
      | box                  | in   | under                | key    | try                             |
      | The desk service     | desk | top                  | comp   |                                 |
      | Visitors sign in     | desk |                      | signin | sign in at the desk, see a badge |
      | A name is recorded   | desk | Visitors sign in     | name   |                                 |
      | A badge is printed   | desk | Visitors sign in     | badge  |                                 |
      | The wall screen      | wall | top                  | wall   |                                 |
      | A screen shows names | wall |                      | screen |                                 |
    And nothing is built yet
    And the work is committed
    When a plain check is run
    Then the ticked boxes are ""
    Given the check of "A name is recorded" passes again
    When check is run on "A name is recorded"
    Then the ticked boxes are "A name is recorded"
    Given the check of "A badge is printed" passes again
    And the check of "Visitors sign in" passes again
    And the check of "The desk service" passes again
    When check is run on "A badge is printed"
    Then the ticked boxes are "A name is recorded; A badge is printed"
    When report is run
    Then report shows, in this order:
      | box                | tick |
      | The desk service   |      |
      | Visitors sign in   |      |
      | A name is recorded | x    |
      | A badge is printed | x    |
    And the output shows "sign in at the desk, see a badge"
    When tried is run on "Visitors sign in"
    Then the run exits 0
    And the ticked boxes are "A name is recorded; A badge is printed; Visitors sign in; The desk service"
    Given the check of "A screen shows names" passes again
    And the check of "The wall screen" passes again
    When check is run on "A screen shows names"
    Then the ticked boxes are "A name is recorded; A badge is printed; Visitors sign in; The desk service; A screen shows names; The wall screen"
    Given the work is committed
    And the check of "A badge is printed" fails
    When a plain check is run
    Then the run fails
    And the ticked boxes are "A name is recorded; A screen shows names; The wall screen"
    Given the check of "A badge is printed" passes again
    When check is run on "A badge is printed"
    And tried is run on "Visitors sign in"
    Then the ticked boxes are "A name is recorded; A badge is printed; Visitors sign in; The desk service; A screen shows names; The wall screen"
    When report is run
    Then report shows, in this order:
      | box                | tick |
      | The desk service   | x    |
      | Visitors sign in   | x    |
      | A name is recorded | x    |
      | A badge is printed | x    |
    And the output does not show "sign in at the desk, see a badge"

  # The smallest project: one component, and its one task directly under it, which is nothing to fix.
  Scenario: a project with one component and a single task goes through the same
    Given a project with these boxes:
      | box                | in   | under | key  | try                              |
      | The desk service   | desk | top   | comp |                                  |
      | A name is recorded | desk |       | name | sign in at the desk, see a badge |
    And nothing is built yet
    And the work is committed
    When a plain check is run
    Then the ticked boxes are ""
    Given the check of "A name is recorded" passes again
    And the check of "The desk service" passes again
    When check is run on "A name is recorded"
    Then the ticked boxes are ""
    When report is run
    Then report shows, in this order:
      | box                | tick |
      | The desk service   |      |
      | A name is recorded |      |
    And the output shows "sign in at the desk, see a badge"
    And the output does not show "To fix in the plan"
    When tried is run on "A name is recorded"
    Then the run exits 0
    And the ticked boxes are "A name is recorded; The desk service"
    Given the work is committed
    And the check of "A name is recorded" fails
    When a plain check is run
    Then the run fails
    And the ticked boxes are ""
    Given the check of "A name is recorded" passes again
    When check is run on "A name is recorded"
    And tried is run on "A name is recorded"
    Then the ticked boxes are "A name is recorded; The desk service"
    When report is run
    Then report shows, in this order:
      | box                | tick |
      | The desk service   | x    |
      | A name is recorded | x    |
    And the output does not show "sign in at the desk, see a badge"
    And the output does not show "To fix in the plan"
