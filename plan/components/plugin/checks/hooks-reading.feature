Feature: The hook refuses a builder or verifier a change to a task's files until it has read its design pages in full

  # Every event is fed to the commands hooks.json registers for it. A change that is refused is not made.
  # "bookings/refunds" sits under "bookings", which already settles part of what it designs.

  Background:
    Given a project with these boxes:
      | box                   | in   | under             | key   |
      | The booking desk      | desk | top               | desk  |
      | Guests can book       | desk |                   | book  |
      | A table is held       | desk | Guests can book   | held  |
      | A lamp is lit         | desk | Guests can book   | lamp  |
      | A deposit is returned | desk | Guests can book   | back  |
      | A menu is shown       | desk | Guests can book   | menu  |
      | A chart is drawn      | desk | Guests can book   | chart |
      | Staff see the day     | desk |                   | day   |
      | A total is shown      | desk | Staff see the day | total |
      | A total is printed    | desk | Staff see the day | print |
    And the design page "bookings" has 10 lines
    And the design page "bookings/refunds" has 10 lines
    And the design page "menus" has 10 lines
    And "A deposit is returned" has the Where line "`code/desk/back.txt`, `code/desk/notice.txt`"
    And the definition of "A deposit is returned" links the design page "bookings/refunds"
    And the Check line of "A deposit is returned" names "plan/components/desk/checks/back.feature:3"
    And the definition of "A table is held" links the design page "bookings#how-it-works"
    And "A table is held" has the Where line "`code/desk/held.txt`, `CLAUDE.md`"
    And the definition of "A menu is shown" also has the line "- Design: none, a menu needs no design"
    And "A chart is drawn" has the Where line "`code/desk/chart.ipynb`"
    And the definition of "A chart is drawn" links the design page "bookings/refunds"
    And "A total is shown" has the Where line "`code/desk/total.txt`"
    And the definition of "A total is shown" links the design page "menus"
    And "A total is printed" has the Where line "`code/desk/total.txt`"
    And the definition of "A total is printed" links the design page "bookings/refunds"
    And the definition of "Guests can book" links the design page "menus"
    And the Check line of "Guests can book" names "plan/components/desk/checks/book.feature"
    And the Check line of "Staff see the day" names "plan/components/desk/checks/day.feature"
    And the definition of "The booking desk" links the design page "bookings"
    And the Check line of "The booking desk" names "plan/components/desk/checks/desk.feature"

  Scenario: a builder is refused a task's file until every line of its page, and of the page above it, has come back to it
    When "builder" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" reads "bookings/refunds" in full
    And "builder" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings" to read
    When "builder" reads "bookings" as "1-4"
    And "builder" edits "code/desk/notice.txt"
    Then the change is refused, naming "bookings" to read
    When "builder" reads "bookings" as "5-"
    And "builder" writes "code/desk/back.txt"
    Then the hooks let it through
    When "builder" edits "code/desk/notice.txt"
    Then the hooks let it through

  Scenario: a notebook is held like any other file of the task
    When "builder" notebook-edits "code/desk/chart.ipynb"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" notebook-edits "code/desk/chart.ipynb"
    Then the hooks let it through

  Scenario Outline: what came back is not the whole page: <reads>
    When "builder" reads "bookings" in full
    And "builder" reads "bookings/refunds" as "<reads>"
    And "builder" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings/refunds" to read

    Examples:
      | reads        |
      | all cut at 4 |
      | 1-5, 1-5     |
      | 1-4, 6-10    |
      | 1-9          |
      | 2-10         |
      | failed       |
      | 1-4, failed  |
      | 50-          |

  # A page of 10 lines of text is reported as 11, the last empty. "from 0" is what an older Claude Code reports.
  Scenario Outline: what came back is the whole page: <reads>
    When "builder" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" reads "bookings" in full
    And "builder" reads "bookings/refunds" as "<reads>"
    And "builder" writes "code/desk/back.txt"
    Then the hooks let it through

    Examples:
      | reads              |
      | 1-10               |
      | 6-10, 1-5          |
      | 1-7, 4-10          |
      | all cut at 4, 5-   |
      | from 0: 10         |
      | from 0: 5, 6-10    |

  Scenario: a page with no newline at its end is read to its last line
    Given the design page "bookings/refunds" has 10 lines and no newline at the end
    When "builder" reads "bookings" in full
    And "builder" reads "bookings/refunds" as "1-9"
    And "builder" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings/refunds" to read
    When "builder" reads "bookings/refunds" as "10-"
    And "builder" writes "code/desk/back.txt"
    Then the hooks let it through

  Scenario: parts of a page read at the same moment are all counted
    Given the design page "bookings/refunds" has 200 lines
    When "builder" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" reads "bookings" in full
    And "builder" reads "bookings/refunds" in 100 parts, all at the same moment
    And "builder" writes "code/desk/back.txt"
    Then the hooks let it through

  Scenario: a page read by another path to the same file counts
    Given the project is opened by its real path and files are given by their symlink path
    When "builder" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" writes "code/desk/back.txt"
    Then the hooks let it through

  Scenario: a page someone else changes after it was read is read again, and the refusal says why
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" writes "code/desk/back.txt"
    Then the hooks let it through
    When someone else changes the design page "bookings"
    And "builder" edits "code/desk/back.txt"
    Then the change is refused, naming "bookings" to read
    And the refusal says the page has changed since it was read
    When "builder" reads "bookings" in full
    And "builder" edits "code/desk/back.txt"
    Then the hooks let it through
    # Changed between two parts of a read, so that neither version has been read whole.
    When "builder 2" reads "bookings" in full
    And "builder 2" reads "bookings/refunds" as "1-5"
    And someone else changes the design page "bookings/refunds"
    And "builder 2" reads "bookings/refunds" as "6-"
    And "builder 2" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings/refunds" to read
    When "builder 2" reads "bookings/refunds" in full
    And "builder 2" writes "code/desk/back.txt"
    Then the hooks let it through

  Scenario: a read that comes back without line counts doesn't hold the change back for that page, and the person is warned
    When "builder" reads "bookings/refunds" as "no line counts"
    And "builder" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings" to read
    When "builder" reads "bookings" in full
    And "builder" writes "code/desk/back.txt"
    Then the change goes through, warning the person that "bookings/refunds" is not held

  Scenario: the page a task links is the one asked for, not any page
    When "builder" reads "menus" in full
    And "builder" writes "code/desk/held.txt"
    Then the change is refused, naming "bookings" to read

  Scenario: a file several tasks name needs the pages of one still open, and with none open, of any one of them
    When "builder" writes "code/desk/total.txt"
    Then the change is refused
    When "builder" reads "menus" in full
    And "builder" writes "code/desk/total.txt"
    Then the hooks let it through
    When "builder 2" reads "bookings; bookings/refunds" in full
    And "builder 2" writes "code/desk/total.txt"
    Then the hooks let it through
    Given the box "A total is shown" is ticked by hand
    When "builder 3" reads "menus" in full
    And "builder 3" writes "code/desk/total.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    Given the box "A total is printed" is ticked by hand
    When "builder 4" writes "code/desk/total.txt"
    Then the change is refused
    When "builder 4" reads "menus" in full
    And "builder 4" writes "code/desk/total.txt"
    Then the hooks let it through

  # "A lamp is lit" has no Design line and "A menu is shown" says none. Both come before "A chart is drawn" on the
  # list, so going by the first task that names the file would let it off.
  Scenario Outline: a task <without> lets no file off the pages an open task links
    Given "<other>" has the Where line "`code/desk/chart.ipynb`"
    When "builder" reads "menus" in full
    And "builder" writes "code/desk/chart.ipynb"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" writes "code/desk/chart.ipynb"
    Then the hooks let it through

    Examples:
      | other           | without                |
      | A menu is shown | that says Design: none |
      | A lamp is lit   | with no Design line    |

  Scenario Outline: a task <without> lets no file off the pages a finished task links
    Given "<other>" has the Where line "`code/desk/chart.ipynb`"
    And the box "A chart is drawn" is ticked by hand
    When "builder" reads "menus" in full
    And "builder" writes "code/desk/chart.ipynb"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" writes "code/desk/chart.ipynb"
    Then the hooks let it through

    Examples:
      | other           | without                |
      | A menu is shown | that says Design: none |
      | A lamp is lit   | with no Design line    |

  Scenario: a Where: line that goes on to indented lines is read whole
    Given the definition of "A lamp is lit" also has the lines:
      """
      - Where: `code/desk/first.txt`,
        `code/desk/second.txt`,
        `code/desk/third.txt`
      - Design: [Refunds](../../design/bookings/refunds.md)
      """
    When "builder" writes "code/desk/third.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" writes "code/desk/second.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read

  Scenario: a Design: line that goes on to an indented line is read whole
    Given the definition of "A lamp is lit" also has the lines:
      """
      - Design: the pages on money back,
        [Refunds](../../design/bookings/refunds.md)
      """
    When "builder" writes "code/desk/lamp.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" writes "code/desk/lamp.txt"
    Then the hooks let it through

  # The form a link takes when its path has spaces or brackets in it.
  Scenario: a link in angle brackets is a link
    Given the design page "bookings/money back (late)" has 10 lines
    And the definition of "A lamp is lit" also has the line "- Design: [Refunds](<../../design/bookings/money back (late).md>)"
    When "builder" writes "code/desk/lamp.txt"
    Then the change is refused, naming "bookings; bookings/money back (late)" to read
    When "builder" reads "bookings; bookings/money back (late)" in full
    And "builder" writes "code/desk/lamp.txt"
    Then the hooks let it through

  # None of these files is there yet: a verifier writes a check before anything is built.
  Scenario Outline: the verifier is refused <file> until it has read <pages>
    When "verifier" writes "plan/components/desk/checks/<file>"
    Then the change is refused, naming "<pages>" to read
    When "verifier" reads "<pages>" in full
    And "verifier" writes "plan/components/desk/checks/<file>"
    Then the hooks let it through

    Examples:
      | file         | pages                      |
      | back.feature | bookings; bookings/refunds |
      | book.feature | menus                      |
      | desk.feature | bookings                   |

  # One folder linked to another, as in a repository of several packages: the task names the link.
  Scenario: a file of a linked folder in a task's Where is held by its real path too
    Given "code/desk/shared" is a link to the folder "code/common"
    And "A deposit is returned" has the Where line "`code/desk/shared/`"
    When "builder" writes "code/desk/shared/fee.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" writes "code/common/fee.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read

  Scenario Outline: having read nothing, <who> writes <file>
    When "<who>" writes "<file>"
    Then the hooks let it through

    Examples:
      | who                         | file                                      |
      | builder                     | code/desk/menu.txt                        |
      | builder                     | code/desk/other.txt                       |
      | verifier                    | plan/components/desk/checks/day.feature   |
      | verifier                    | plan/components/desk/checks/steps/day.mjs |
      | project-manager             | CLAUDE.md                                 |
      | the person                  | code/desk/back.txt                        |
      | the main session as builder | code/desk/back.txt                        |
      | another plugin's builder    | code/desk/back.txt                        |

  # code/desk/back/ is not there yet, and code/desk/notices is a folder named without a slash.
  Scenario: a folder in a task's Where holds every file in it, at any depth, and nothing beside it
    Given "A deposit is returned" has the Where line "`code/desk/back/`, `code/desk/notices`"
    And the fixture file "code/desk/notices/first.txt":
      """
      a notice
      """
    When "builder" writes "code/desk/back/rules/late/fee.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" edits "code/desk/notices/first.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" writes "code/desk/back/rules/late/fee.txt"
    Then the hooks let it through
    When "builder" edits "code/desk/notices/first.txt"
    Then the hooks let it through
    When "builder 2" writes "code/desk/backup/fee.txt"
    Then the hooks let it through

  # .claude/worktrees/ is where Claude Code puts an agent's own; "../beside" is outside the project's folder.
  Scenario: the lock holds in every worktree, and a page read in one working copy counts in another
    Given the project is in git, with a worktree at ".claude/worktrees/agent"
    And the project is in git, with a worktree at "../beside"
    When "builder" writes ".claude/worktrees/agent/code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" writes "../beside/code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" reads "bookings; bookings/refunds" in full, in the worktree ".claude/worktrees/agent"
    And "builder" writes ".claude/worktrees/agent/code/desk/back.txt"
    Then the hooks let it through
    When "builder" writes "../beside/code/desk/back.txt"
    Then the hooks let it through
    When "builder" writes "code/desk/back.txt"
    Then the hooks let it through
    When "builder 2" reads "bookings; bookings/refunds" in full
    And "builder 2" writes ".claude/worktrees/agent/code/desk/back.txt"
    Then the hooks let it through

  Scenario: a page that differs between two working copies counts only for the one it was read in
    Given the project is in git, with a worktree at ".claude/worktrees/agent"
    And someone else changes the design page "bookings/refunds" in the worktree ".claude/worktrees/agent"
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" writes ".claude/worktrees/agent/code/desk/back.txt"
    Then the change is refused, naming "bookings/refunds" to read, "bookings/refunds" by its path in the worktree ".claude/worktrees/agent"
    When "builder" reads "bookings/refunds" in full, in the worktree ".claude/worktrees/agent"
    And "builder" writes ".claude/worktrees/agent/code/desk/back.txt"
    Then the hooks let it through
    # Reading the worktree's copy undoes nothing of the project's.
    When "builder" writes "code/desk/back.txt"
    Then the hooks let it through
    When "builder 2" reads "bookings" in full
    And "builder 2" reads "bookings/refunds" in full, in the worktree ".claude/worktrees/agent"
    And "builder 2" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings/refunds" to read

  Scenario: the plan that governs a change is the one in the working copy that holds the file
    Given the project is in git, with a worktree at ".claude/worktrees/agent"
    And in the worktree ".claude/worktrees/agent", every Design link to "bookings/refunds" now links "menus"
    When "builder" writes ".claude/worktrees/agent/code/desk/back.txt"
    Then the change is refused, naming "menus" to read
    When "builder" reads "menus" in full
    And "builder" writes ".claude/worktrees/agent/code/desk/back.txt"
    Then the hooks let it through
    When "builder" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read

  # "Staff see the day" has no Design line; "Guests can book" links another page than its task does.
  Scenario: a check file a task names is held by the task's definition, whatever its feature's says
    Given the Check line of "A total is shown" names "plan/components/desk/checks/day.feature:12"
    And the Check line of "Guests can book" names "plan/components/desk/checks/back.feature"
    When "verifier" writes "plan/components/desk/checks/day.feature"
    Then the change is refused, naming "menus" to read
    When "verifier" reads "menus" in full
    And "verifier" writes "plan/components/desk/checks/day.feature"
    Then the hooks let it through
    When "verifier" writes "plan/components/desk/checks/back.feature"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "verifier" reads "bookings; bookings/refunds" in full
    And "verifier" writes "plan/components/desk/checks/back.feature"
    Then the hooks let it through

  # Nothing records such a session's reads, so a lock that ran in it could never be satisfied.
  Scenario: a session whose hooks were loaded before the lock is never held by it, and the other rules still hold
    Given the session loaded its hooks before the reading lock existed
    When "builder" writes "code/desk/back.txt"
    Then the hooks let it through
    When "project-manager" writes "plan/design/bookings/refunds.md"
    Then the hooks let it through
    When the hooks see "builder" write "plan/design/menus.md"
    Then the hooks refuse it, naming the project-manager
    When the hooks see "project-manager" edit "plan/components/desk/TASKS.md", replacing "[ ] [A deposit is returned]" with "[x] [A deposit is returned]"
    Then the hooks refuse the tick, saying that a check ticks a box and how to run one

  Scenario: with no design page, nothing is asked
    Given the design pages are taken away
    When "builder" writes "code/desk/back.txt"
    Then the hooks let it through
    Given an empty folder "plan/design"
    When "builder" writes "code/desk/held.txt"
    Then the hooks let it through

  # A read that can't be recorded never counts, so no reading would answer a refusal. The same change is refused
  # first, so that letting it through is for want of a place to record.
  Scenario: where the reads can't be recorded, the change goes through with a warning
    When "builder" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    Given nothing the hooks keep can be written
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" writes "code/desk/back.txt"
    Then the change goes through with a warning to the person

  # The same change is refused first, so that letting it through is the failure's doing.
  Scenario: a hook that fails lets the change through and says so
    When "builder" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    Given the hooks cannot read "plan/components/desk/README.md"
    When "builder" writes "code/desk/back.txt"
    Then the hooks let it through, warning which hook failed and why
