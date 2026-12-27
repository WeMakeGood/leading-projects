Feature: report names what is wrong with the lists

  Background:
    Given a project with these boxes:
      | box                   | in   | under            | key    | ticked | rests              | code                   | where           |
      | The desk service      | desk | top              | desk   |        |                    | code/desk, code/shared |                 |
      | Visitors sign in      | desk |                  | signin |        |                    |                        |                 |
      | A name is recorded    | desk | Visitors sign in | name   | x      |                    |                        |                 |
      | A badge is printed    | desk | Visitors sign in | badge  |        | A name is recorded |                        | code/shared/ink |
      | A host is told        | desk |                  | host   |        |                    |                        |                 |
      | The wall screen       | wall | top              | wall   |        |                    |                        |                 |
      | A screen shows names  | wall |                  | screen |        |                    |                        |                 |
      | A clock is shown      | wall |                  | clock  |        |                    |                        |                 |

  Scenario: lists with nothing wrong draw no remark
    When report is run
    Then report shows, in this order:
      | box                | tick |
      | The desk service   |      |
      | Visitors sign in   |      |
      | A name is recorded | x    |
      | A badge is printed |      |
      | A host is told     |      |
    And there is no remark on any box
    And the output does not show "To fix in the plan"

  Scenario: a feature with one task
    Given the box "A badge is printed" is taken out of its list
    When report is run
    Then there is a remark on "Visitors sign in"

  Scenario: a component whose one child is a feature
    Given the box "A host is told" is taken out of its list
    When report is run
    Then there is a remark on "The desk service"

  # It is only said: a command that refused such a list would lock its owner out.
  Scenario: a top list that mixes components with other lines is told so once, and its boxes still tick
    Given the plan is thrown away
    And a project with these boxes:
      | box              | in   | under | key    | try           |
      | The desk service | desk | top   | desk   |               |
      | Visitors sign in | desk |       | signin |               |
      | A host is told   | desk |       | host   |               |
      | A lamp is lit    |      |       | lamp   |               |
      | A bell is rung   |      |       | bell   | ring the bell |
    When report is run
    Then the run exits 0
    And report names the top list once, with how to put it right
    When check is run on "A lamp is lit"
    And tried is run on "A bell is rung"
    Then the run exits 0
    And the ticked boxes are "A lamp is lit; A bell is rung"

  Scenario Outline: <box>, whose definition lacks <label>
    Given the definition of "<box>" loses its <label> line
    When report is run
    Then there is a remark on "<box>"
    And there is no remark on "A name is recorded"

    Examples:
      | box              | label |
      | A host is told   | Where |
      | Visitors sign in | Check |

  Scenario: a link that lands on no section
    Given the link of "A host is told" lands on no section
    When report is run
    Then there is a remark on "A host is told"

  Scenario: a Where outside the Code folders
    Given "A host is told" has the Where line "`code/desk-old/host.txt`"
    When report is run
    Then there is a remark on "A host is told"

  Scenario: a Where path without backticks and with more text after it
    Given "A host is told" has the Where line "code/desk/host.txt (new)"
    When report is run
    Then one remark names both "A host is told" and "code/desk/host.txt"

  Scenario Outline: a Where line with <what> draws no remark
    Given "A host is told" has the Where line "<where>"
    When report is run
    Then there is no remark on any box

    Examples:
      | what                             | where                                 |
      | paths without backticks or text  | code/desk/host.txt, code/desk/two.txt |
      | text after a path that has them  | `code/desk/host.txt` (new)            |

  Scenario: a Rests on that names no statement
    Given "A host is told" also rests on a statement no box states
    When report is run
    Then there is a remark on "A host is told"

  Scenario: a ticked box over an open one, across two lists
    Given the box "The desk service" is ticked by hand
    When report is run
    Then there is a remark on "The desk service"
    And no file in the project has changed

  Scenario: a component folder the top list doesn't link
    Given a component folder "annex" that the top list does not link
    When report is run
    Then there is a remark on "annex"

  # Skipped in silence unless it is named, and what it asked for is then never checked.
  Scenario: a line in a definition that is nearly in the form is named
    Given the definition of "A host is told" also has the line "- **Try:** ring the bell"
    When report is run
    Then report names that line with its file

  Scenario: what a closed code fence holds is an example, not a line to fix
    Given a closed code fence in the list and in the definition of "A host is told" holds lines like a box and a Try line
    When report is run
    Then there is no remark on any box
    And report shows no box "A box in an example"
    When check is run on "A host is told"
    Then the ticked boxes are "A host is told; A name is recorded"
