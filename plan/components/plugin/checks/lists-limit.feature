Feature: check stops a check that runs too long and names the slowest

  Scenario: a check over the limit is stopped with everything it started, and counts as failed
    Given a project with these boxes:
      | box                | under            | key    | ticked | check                                                      |
      | Visitors sign in   |                  | signin | x      |                                                            |
      | A badge is printed | Visitors sign in | badge  | x      | ( sleep 2; echo late > "$LP_STATE/late" ) & sleep 8        |
      | A name is recorded | Visitors sign in | name   | x      |                                                            |
    And LP_CHECK_SECONDS is set to "1"
    When check is run on "A badge is printed"
    Then the run fails
    And the ticked boxes are "A name is recorded"
    And the run ended within 6 seconds
    And there is a remark on "A badge is printed"
    And the output shows "LP_CHECK_SECONDS"
    And 3.0 seconds after the run started, nothing has written "late"

  Scenario: a run of several checks ends by naming the slowest three
    Given a project with these boxes:
      | box                | key     | ticked | check     |
      | A name is recorded | name    | x      | sleep 0.6 |
      | A badge is printed | badge   | x      | sleep 1.5 |
      | A host is told     | host    | x      | true      |
      | A visit is logged  | visit   | x      | sleep 1.0 |
    And LP_CHECK_SECONDS is set to "5"
    When a plain check is run
    Then the run exits 0
    And the ticked boxes are "A name is recorded; A badge is printed; A host is told; A visit is logged"
    And the output ends by naming "A badge is printed; A visit is logged; A name is recorded", in that order, and not "A host is told"

  Scenario: a limit that is not a whole number of seconds is ignored with a line saying so
    Given a project with these boxes:
      | box                | key  | check   |
      | A name is recorded | name | sleep 1 |
    And LP_CHECK_SECONDS is set to "2s"
    When check is run on "A name is recorded"
    Then the run exits 0
    And the ticked boxes are "A name is recorded"
    And the output shows "LP_CHECK_SECONDS"
