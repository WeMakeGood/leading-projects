Feature: The hook asks for a design page to be read where a task links none, and then lets the change through

  # Every event is fed to the commands hooks.json registers for it. A change that is refused is not made.

  Background:
    Given a project with these boxes:
      | box              | in   | under           | key   |
      | The booking desk | desk | top             | desk  |
      | Guests can book  | desk |                 | book  |
      | A table is held  | desk | Guests can book | held  |
      | A menu is shown  | desk | Guests can book | menu  |
    And the design page "bookings" has 10 lines
    And the design page "bookings/refunds" has 10 lines
    And the design page "menus" has 10 lines
    And the Check line of "A table is held" names "plan/components/desk/checks/held.feature"

  Scenario: the agent is asked to read one design page and those above it, part of a page or of the chain not counting
    When "builder" writes "code/desk/held.txt"
    Then the change is refused, asking for one design page and naming none
    When "builder" reads "bookings/refunds" in full
    And "builder" writes "code/desk/held.txt"
    Then the change is refused
    When "builder" reads "bookings" as "1-4"
    And "builder" reads "menus" as "1-4"
    And "builder" writes "code/desk/held.txt"
    Then the change is refused
    When "builder" reads "bookings" as "5-"
    And "builder" writes "code/desk/held.txt"
    Then the hooks let it through

  Scenario Outline: any one page the <who> picks will do: <page>
    When "<who>" writes "<file>"
    Then the change is refused, asking for one design page and naming none
    When "<who>" reads "<page>" in full
    And "<who>" writes "<file>"
    Then the hooks let it through

    Examples:
      | who      | page     | file                                     |
      | builder  | menus    | code/desk/held.txt                       |
      | builder  | bookings | code/desk/held.txt                       |
      | verifier | menus    | plan/components/desk/checks/held.feature |

  # A task that says none speaks for itself alone. It is first on the list in one row and second in the other.
  Scenario Outline: "<none>" says none, and a page is still asked for where "<other>" names the file and says nothing
    Given the definition of "<none>" also has the line "- Design: none, it needs no design"
    And "<other>" has the Where line "`<file>`"
    When "builder" writes "<file>"
    Then the change is refused, asking for one design page and naming none
    When "builder" reads "menus" in full
    And "builder" writes "<file>"
    Then the hooks let it through

    Examples:
      | none            | other           | file               |
      | A table is held | A menu is shown | code/desk/held.txt |
      | A menu is shown | A table is held | code/desk/menu.txt |

  Scenario: a page is asked for too where the task that says nothing is finished and the one that says none is open
    Given the definition of "A table is held" also has the line "- Design: none, a table needs no design"
    And "A menu is shown" has the Where line "`code/desk/held.txt`"
    And the box "A menu is shown" is ticked by hand
    When "builder" writes "code/desk/held.txt"
    Then the change is refused, asking for one design page and naming none

  Scenario: in a worktree too the agent is asked for a page, and either copy of one will do
    Given the project is in git, with a worktree at ".claude/worktrees/agent"
    When "builder" writes ".claude/worktrees/agent/code/desk/held.txt"
    Then the change is refused, asking for one design page and naming none
    When "builder" reads "menus" in full, in the worktree ".claude/worktrees/agent"
    And "builder" writes ".claude/worktrees/agent/code/desk/held.txt"
    Then the hooks let it through
    When "builder 2" reads "menus" in full
    And "builder 2" writes ".claude/worktrees/agent/code/desk/held.txt"
    Then the hooks let it through

  Scenario Outline: a Design line that links no design page is treated as no link: <what>
    Given the definition of "A table is held" also has the line "- Design: <line>"
    When "builder" writes "code/desk/held.txt"
    Then the change is refused, asking for one design page and naming none
    When "builder" reads "menus" in full
    And "builder" writes "code/desk/held.txt"
    Then the hooks let it through

    Examples:
      | what                       | line                              |
      | a page that isn't there    | [Tables](../../design/tables.md)  |
      | a file that is no design   | [The outline](../../outline.md)   |
      | neither a link nor a none  | the page about tables             |
