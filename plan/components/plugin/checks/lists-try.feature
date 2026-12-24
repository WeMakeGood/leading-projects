Feature: tried ticks a box that needs a person's test once they have tried it as it is now

  Background:
    Given a project with these boxes:
      | box                | under            | key    | try                   | check                                                            |
      | Visitors sign in   |                  | signin |                       |                                                                  |
      | A badge is printed | Visitors sign in | badge  | print one and wear it | sh plan/run.sh badge plan/checks/badge.feature                   |
      | A name is recorded | Visitors sign in | name   |                       |                                                                  |
    And the fixture file "plan/run.sh":
      """
      echo "$1" >> "$LP_LOG"
      test -f "$2" && test ! -e "$LP_STATE/fail-$1"
      """
    And the fixture file "plan/checks/badge.feature":
      """
      Feature: badges
      """
    And the work is committed

  Scenario: a passing check alone leaves the box open
    When check is run on "A name is recorded"
    And check is run on "A badge is printed"
    Then the run exits 0
    And the checks that ran are exactly "A badge is printed"
    And the ticked boxes are "A name is recorded"
    When a plain check is run
    Then the ticked boxes are "A name is recorded"

  Scenario: tried reruns the check, and ticks only when it passes
    Given the check of "A badge is printed" fails
    When tried is run on "A badge is printed"
    Then the run fails
    And the checks that ran are exactly "A badge is printed"
    And the ticked boxes are ""
    Given the check of "A badge is printed" passes again
    When check is run on "A name is recorded"
    And tried is run on "A badge is printed"
    Then the run exits 0
    And the checks ran in the order "A badge is printed; Visitors sign in"
    And the ticked boxes are "A badge is printed; A name is recorded; Visitors sign in"

  Scenario Outline: a later change to its <what> clears the tick, so it is tried again
    When check is run on "A name is recorded"
    And tried is run on "A badge is printed"
    Given the work is committed
    When the file "src/badge.txt" changes
    And the work is committed
    And a plain check is run
    Then the ticked boxes are "A badge is printed; A name is recorded; Visitors sign in"
    When <change>
    And the work is committed
    And a plain check is run
    Then the ticked boxes are "A name is recorded"
    Given the work is committed
    When tried is run on "A badge is printed"
    Given the work is committed
    When a plain check is run
    Then the ticked boxes are "A badge is printed; A name is recorded; Visitors sign in"

    Examples:
      | what       | change                                           |
      | definition | the definition of "A badge is printed" changes   |
      | check file | the file "plan/checks/badge.feature" changes     |

  # Ticked again before the clearing is committed, the line reads as the old tick did, so git would hold no new try.
  Scenario: tried is refused while the clearing of the old tick is not committed
    When check is run on "A name is recorded"
    And tried is run on "A badge is printed"
    Given the work is committed
    When the definition of "A badge is printed" changes
    And the work is committed
    And a plain check is run
    And tried is run on "A badge is printed"
    Then the run fails
    And the ticked boxes are "A name is recorded"

  # A test file the check names is a check file wherever it lies. The code it tests is code, named or not.
  Scenario: a change to a test file inside the component's code clears the tick, and a change to other code there does not
    Given a project with these boxes:
      | box                | in   | under | key   | try                   | check                                                           |
      | The desk service   | desk | top   | desk  |                       |                                                                 |
      | A badge is printed | desk |       | badge | print one and wear it | sh plan/run.sh badge code/desk/badge.test.js code/desk/badge.js |
      | A name is recorded | desk |       | name  |                       |                                                                 |
    And the fixture file "code/desk/badge.js":
      """
      badges
      """
    And the fixture file "code/desk/badge.test.js":
      """
      badges are tested
      """
    And the work is committed
    When check is run on "A name is recorded"
    And tried is run on "A badge is printed"
    Given the work is committed
    When the file "code/desk/badge.js" changes
    And the file "code/desk/layout.js" changes
    And the work is committed
    And a plain check is run
    Then the ticked boxes are "A badge is printed; A name is recorded; The desk service"
    When the file "code/desk/badge.test.js" changes
    And the work is committed
    And a plain check is run
    Then the ticked boxes are "A name is recorded"
    Given the work is committed
    When tried is run on "A badge is printed"
    Then the ticked boxes are "A badge is printed; A name is recorded; The desk service"

  # The tick counts from the commit where this statement went from open to ticked.
  Scenario: rewording the statement, its heading and its Try line in one commit does not carry the tick over
    When check is run on "A name is recorded"
    And tried is run on "A badge is printed"
    Given the work is committed
    When "A badge is printed" is reworded to "A badge is handed over", with its heading and Try line, its box left ticked
    And the work is committed
    And a plain check is run
    Then the ticked boxes are "A name is recorded"

  Scenario: re-indenting the list line does not renew a tick whose definition has changed since
    When check is run on "A name is recorded"
    And tried is run on "A badge is printed"
    Given the work is committed
    When the definition of "A badge is printed" changes
    And the work is committed
    And the list line of "A badge is printed" is indented further
    And the work is committed
    And a plain check is run
    Then the ticked boxes are "A name is recorded"

  Scenario: a box that arrived in the list already ticked was never tried
    Given a project with these boxes:
      | box                     | key  | try                   | ticked |
      | A guest card is printed | card | print one and read it | x      |
    And the work is committed
    When a plain check is run
    Then the ticked boxes are ""
