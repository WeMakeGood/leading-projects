Feature: check ticks a box when its check passes, and clears it and every box above it when it fails

  Background:
    Given a project with these boxes:
      | box                | in   | under            | key    |
      | The desk service   | desk | top              | desk   |
      | Visitors sign in   | desk |                  | signin |
      | A name is recorded | desk | Visitors sign in | name   |
      | A badge is printed | desk | Visitors sign in | badge  |

  Scenario: a passing check ticks its own box; the last one under a parent runs the parents, in turn
    When check is run on "A name is recorded"
    Then the run exits 0
    And the ticked boxes are "A name is recorded"
    And the checks that ran are exactly "A name is recorded"
    When check is run on "A badge is printed"
    Then the run exits 0
    And the checks ran in the order "A badge is printed; Visitors sign in; The desk service"
    And the ticked boxes are "A name is recorded; A badge is printed; Visitors sign in; The desk service"
    And nothing but the boxes in the lists has changed

  Scenario: a parent whose own check fails stays open over its ticked children
    Given the check of "Visitors sign in" fails
    When check is run on "A name is recorded"
    And check is run on "A badge is printed"
    Then the run fails
    And there is a remark on "Visitors sign in"
    And the ticked boxes are "A name is recorded; A badge is printed"
    And the checks that ran are exactly "A badge is printed; Visitors sign in"

  Scenario: a parent is not ticked while a box under it is open
    When check is run on "A name is recorded"
    And check is run on "Visitors sign in"
    Then the run fails
    And the checks that ran are exactly ""
    And the ticked boxes are "A name is recorded"

  Scenario: a plain check reruns every ticked box, children first, and a failure clears upwards only
    When check is run on "A name is recorded"
    And check is run on "A badge is printed"
    And a plain check is run
    Then the run exits 0
    And the checks ran in the order "A name is recorded; A badge is printed; Visitors sign in; The desk service"
    Given the check of "A badge is printed" fails
    When a plain check is run
    Then the run fails
    And the ticked boxes are "A name is recorded"
    And nothing but the boxes in the lists has changed

  Scenario: a box with no check is never ticked
    Given the definition of "Visitors sign in" loses its Check line
    When check is run on "A name is recorded"
    And check is run on "A badge is printed"
    Then the ticked boxes are "A name is recorded; A badge is printed"
    When check is run on "Visitors sign in"
    Then the ticked boxes are "A name is recorded; A badge is printed"

  Scenario: a check that breaks, here one killed before it ends, ticks nothing
    Given a project with these boxes:
      | box          | key    | check      |
      | A broken box | broken | kill -9 $$ |
      | A sound box  | sound  |            |
    When check is run on "A broken box"
    Then the run fails
    And the ticked boxes are ""
    When check is run on "A sound box"
    Then the ticked boxes are "A sound box"

  Scenario: a statement that is in no list
    When check is run on "A name is recorded"
    And check is run on "A statement nobody listed"
    Then the run fails
    And the ticked boxes are "A name is recorded"

  Scenario Outline: a box whose definition has a line nearly in the form is not ticked, and is cleared: <fault>
    When check is run on "A name is recorded"
    Given <step> "<line>"
    When check is run on "A badge is printed"
    Then the ticked boxes are "A name is recorded"
    And the output says how to fix "A badge is printed" in "plan/components/desk/README.md"
    Given the box "A badge is printed" is ticked by hand
    And the box "Visitors sign in" is ticked by hand
    And the box "The desk service" is ticked by hand
    When a plain check is run
    Then the ticked boxes are "A name is recorded"
    And the output says how to fix "A badge is printed" in "plan/components/desk/README.md"

    Examples:
      | fault                          | step                                                                          | line                        |
      | a bold Try                     | the definition of "A badge is printed" also has the line                      | - **Try:** wear it          |
      | a Try under a smaller heading  | the definition of "A badge is printed" has, under a smaller heading, the line | - Try: wear it              |
      | a Check that is only a comment | the Check line of "A badge is printed" reads                                  | - Check: `# to be written`  |
      | two commands in one Check      | the Check line of "A badge is printed" reads                                  | - Check: `echo a`, `false`  |

  Scenario: a ticked list line that is nearly in the form is cleared
    Given the box "A badge is printed" is ticked by hand
    And the box "Visitors sign in" is ticked by hand
    And the box "The desk service" is ticked by hand
    And the list line of "A badge is printed" starts with "*" in place of the dash
    When a plain check is run
    Then no list line shows "A badge is printed" ticked
    And no list line shows "Visitors sign in" ticked
    And no list line shows "The desk service" ticked
    And the output says how to fix "A badge is printed" in "plan/components/desk/TASKS.md"

  Scenario: an open list line that is nearly in the form is not ticked, and keeps the boxes above it open
    Given a code fence that never closes is opened above the list line of "A badge is printed"
    When check is run on "A name is recorded"
    Then the ticked boxes are "A name is recorded"
    When check is run on "A badge is printed"
    Then no list line shows "A badge is printed" ticked
    And the output says how to fix "A badge is printed" in "plan/components/desk/TASKS.md"

  # Without this the component's first heading is missed, and it takes a task's section for its own.
  Scenario: a README.md that starts with a byte-order mark is read as if it had none
    Given the file "plan/components/desk/README.md" starts with a byte-order mark
    When check is run on "A name is recorded"
    And check is run on "A badge is printed"
    Then the checks ran in the order "A badge is printed; Visitors sign in; The desk service"
    And the ticked boxes are "A name is recorded; A badge is printed; Visitors sign in; The desk service"

  # Git checks a file out with Windows line endings where core.autocrlf is set, and stores it without them.
  Scenario: lists and definitions with Windows line endings are read and ticked as any other
    Given the plan is thrown away
    And a project with these boxes:
      | box                | key   | try     |
      | A name is recorded | name  |         |
      | A badge is printed | badge | wear it |
    And the project is checked out with Windows line endings
    When check is run on "A name is recorded"
    Then the run exits 0
    And nothing but the boxes in the lists has changed
    When tried is run on "A badge is printed"
    Then the run exits 0
    And the ticked boxes are "A name is recorded; A badge is printed"
    Given the work is committed
    When a plain check is run
    Then the run exits 0
    And the ticked boxes are "A name is recorded; A badge is printed"

  # The script locks a list while it writes it. A run stopped dead there leaves its lock behind.
  Scenario: a run killed as it writes a list locks nobody out
    Given a run of check on "A name is recorded" was killed as it was writing its list
    When check is run on "A name is recorded"
    Then the run exits 0
    And the ticked boxes are "A name is recorded"
    And the run ended within 15 seconds

  Scenario Outline: the command printed for a failed check can be pasted: <holds>
    Given a project with these boxes:
      | box         | key   |
      | <statement> | odd |
    And the check keyed "odd" is set to fail
    When check is run on the box keyed "odd"
    And the command the output says to run is run in sh from the project's folder
    Then nothing inside the statement was run by the shell
    And only the check keyed "odd" ran

    Examples:
      | holds                      | statement                                                           |
      | backticks, $( ) and quotes | A badge says "hi" to $(touch injected-one) and `touch injected-two` |
      | backslashes                | A badge is read from \\\\desk\\badges                               |

  Scenario: check and tried take a statement without its backticks, as the commands they print give it
    Given a project with these boxes:
      | box                                  | key   | try     |
      | The desk's `log.csv` keeps each name | log   |         |
      | A `badge` is printed                 | badge | wear it |
    And the check keyed "log" is set to fail
    When check is run on "The desk's `log.csv` keeps each name"
    Then the command the output gives is check with the statement "The desk's log.csv keeps each name"
    Given the check of "The desk's `log.csv` keeps each name" passes again
    When check is run on "The desk's log.csv keeps each name"
    Then the run exits 0
    And the checks that ran are exactly "The desk's `log.csv` keeps each name"
    When check is run on "A badge is printed"
    Then the command the output gives is tried with the statement "A badge is printed"
    When tried is run on "A badge is printed"
    Then the run exits 0
    And the ticked boxes are "The desk's `log.csv` keeps each name; A `badge` is printed"

  Scenario: every Check line of a box has to pass, not only the first
    Given the definition of "A badge is printed" also has the line "- Check: `test -e src/second.txt`"
    When check is run on "A badge is printed"
    Then the run fails
    And the ticked boxes are ""
    When the file "src/second.txt" changes
    And check is run on "A badge is printed"
    Then the ticked boxes are "A badge is printed"

  # Each check waits for all the others to start, so the script writes all the ticks to the one list together.
  Scenario: checks that end at the same moment each keep their tick
    Given 20 boxes in one list, whose checks all end together
    When each of them is checked, all at once
    Then every one of them is ticked
    And nothing but the boxes in the lists has changed

  # The check itself adds the line, so the list has changed by the time the box is ticked.
  Scenario: a line added above a box while its check runs does not move the tick to another box
    Given a project with these boxes:
      | box                | key   | check          |
      | A door is opened | name  |                |
      | A lamp turns green | green | sh plan/add.sh |
      | A bell is rung     | host  |                |
    And the fixture file "plan/add.sh":
      """
      { sed -n '1,2p' plan/TASKS.md; echo '- [ ] [A lamp is lit](README.md#a-lamp-is-lit)'; sed -n '3,$p' plan/TASKS.md; } > plan/new
      mv plan/new plan/TASKS.md
      """
    When check is run on "A lamp turns green"
    Then the run exits 0
    And the ticked boxes are "A lamp turns green"

  Scenario: ordinary text in a definition leaves a sound box ticked
    When check is run on "A name is recorded"
    And check is run on "A badge is printed"
    Given the definition of "A badge is printed" also has the line "- Check digit: the last one"
    When a plain check is run
    Then the ticked boxes are "A name is recorded; A badge is printed; Visitors sign in; The desk service"
    And the run exits 0
