Feature: The hook refuses the project manager a change to a design page until it has read that page and those above it in full

  # Every event is fed to the commands hooks.json registers for it. A change that is refused is not made.

  Background:
    Given the hooks have a planned project
    And the design page "bookings" has 10 lines
    And the design page "bookings/refunds" has 10 lines
    And the design page "bookings/refunds/late" has 10 lines
    And the design page "menus" has 10 lines
    And the design page "kitchen/stoves" has 10 lines

  Scenario: a page is changed only once it and every page above it have been read in full
    When "project-manager" edits "plan/design/bookings/refunds/late.md"
    Then the change is refused, naming "bookings; bookings/refunds; bookings/refunds/late" to read
    When "project-manager" reads "bookings/refunds/late" in full
    And "project-manager" writes "plan/design/bookings/refunds/late.md"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "project-manager" reads "bookings/refunds" in full
    And "project-manager" reads "bookings" as "1-4"
    And "project-manager" edits "plan/design/bookings/refunds/late.md"
    Then the change is refused, naming "bookings" to read
    When "project-manager" reads "bookings" as "5-"
    And "project-manager" edits "plan/design/bookings/refunds/late.md"
    Then the hooks let it through
    # The pages above are not the page itself.
    When "project-manager 2" reads "bookings; bookings/refunds" in full
    And "project-manager 2" writes "plan/design/bookings/refunds/late.md"
    Then the change is refused, naming "bookings/refunds/late" to read

  Scenario Outline: a page there is, with no page above it, needs only itself: <page>
    When "project-manager" edits "plan/design/<page>.md"
    Then the change is refused, naming "<page>" to read
    When "project-manager" reads "<page>" in full
    And "project-manager" edits "plan/design/<page>.md"
    Then the hooks let it through

    Examples:
      | page           |
      | menus          |
      | kitchen/stoves |

  # Two designs were built on one page, and the second was written without knowing of the first.
  # bookings/refunds/late.md is in a folder below the page beside, and isn't asked for.
  Scenario: a new page waits for the pages beside it as well as those above
    When "project-manager" reads "bookings" in full
    And "project-manager" writes "plan/design/bookings/deposits.md"
    Then the change is refused, naming "bookings/refunds" to read
    When "project-manager" reads "bookings/refunds" in full
    And "project-manager" writes "plan/design/bookings/deposits.md"
    Then the hooks let it through
    # The one it has just added counts as read when it adds the next beside it.
    When "project-manager" writes "plan/design/bookings/vouchers.md"
    Then the hooks let it through

  # menus/ has no page in it, so there is none beside the new one.
  Scenario: a new page under a page needs the pages above it
    When "project-manager" writes "plan/design/menus/specials.md"
    Then the change is refused, naming "menus" to read
    When "project-manager" reads "menus" in full
    And "project-manager" writes "plan/design/menus/specials.md"
    Then the hooks let it through

  # plan/design/bookings/holds.md is not there. A page filed in that folder would otherwise be written without the one
  # in bookings/, which would have been beside it one folder up.
  Scenario: a new page in a folder with no page of its own needs the pages in the folders up to the page above
    When "project-manager" reads "bookings" in full
    And "project-manager" writes "plan/design/bookings/holds/late.md"
    Then the change is refused, naming "bookings/refunds" to read
    When "project-manager" reads "bookings/refunds" in full
    And "project-manager" writes "plan/design/bookings/holds/late.md"
    Then the hooks let it through

  # bookings/holds/old.md is in a folder with no page, and group/ under it has nothing at all.
  Scenario: every folder between counts, and a page that is there still needs only itself and those above
    Given the design page "bookings/holds/old" has 10 lines
    When "project-manager 2" reads "bookings; bookings/holds/old" in full
    And "project-manager 2" edits "plan/design/bookings/holds/old.md"
    Then the hooks let it through
    When "project-manager" reads "bookings" in full
    And "project-manager" writes "plan/design/bookings/holds/group/early.md"
    Then the change is refused, naming "bookings/refunds; bookings/holds/old" to read
    When "project-manager" reads "bookings/refunds; bookings/holds/old" in full
    And "project-manager" writes "plan/design/bookings/holds/group/early.md"
    Then the hooks let it through

  # kitchen/stoves.md is beside what goes in kitchen/, which has no page above it, and is between the top and what
  # goes in kitchen/pans/.
  Scenario Outline: a new page with nothing above it needs every page at the top, and those beside it: <new>
    When "project-manager" writes "plan/design/<new>.md"
    Then the change is refused, naming "<needed>" to read
    And the refusal says to file the page under the one it depends on
    When "project-manager" reads "<first>" in full
    And "project-manager" writes "plan/design/<new>.md"
    Then the change is refused, naming "<left>" to read
    When "project-manager" reads "<left>" in full
    And "project-manager" writes "plan/design/<new>.md"
    Then the hooks let it through

    Examples:
      | new           | needed                         | first           | left           |
      | cellar        | bookings; menus                | bookings        | menus          |
      | garden/tables | bookings; menus                | bookings        | menus          |
      | kitchen/rota  | bookings; menus; kitchen/stoves | bookings; menus | kitchen/stoves |
      | kitchen/pans/rota | bookings; menus; kitchen/stoves | bookings; menus | kitchen/stoves |

  Scenario: what it wrote whole, or edited after reading, counts as read as it now stands
    When "project-manager" writes "plan/design/menus/specials.md"
    Then the change is refused, naming "menus" to read
    When "project-manager" reads "menus" in full
    And "project-manager" writes "plan/design/menus/specials.md"
    Then the hooks let it through
    When "project-manager" edits "plan/design/menus/specials.md"
    Then the hooks let it through
    When "project-manager" writes "plan/design/menus/specials/late.md"
    Then the hooks let it through
    When "project-manager" edits "plan/design/menus.md"
    Then the hooks let it through
    When "project-manager" writes "plan/design/menus.md"
    Then the hooks let it through
    When "project-manager" edits "plan/design/menus.md"
    Then the hooks let it through

  Scenario: what it wrote is forgotten with the rest of what it has read
    When "project-manager" reads "menus" in full
    And "project-manager" writes "plan/design/menus/specials.md"
    Then the hooks let it through
    When "project-manager" is compacted
    And "project-manager" edits "plan/design/menus/specials.md"
    Then the change is refused, naming "menus; menus/specials" to read

  Scenario: a page someone else changes is read again, its own edit before that or not
    When "project-manager" reads "menus" in full
    And "project-manager" edits "plan/design/menus.md"
    Then the hooks let it through
    When someone else changes the design page "menus"
    And "project-manager" edits "plan/design/menus.md"
    Then the change is refused, naming "menus" to read
    And the refusal says the page has changed since it was read
    When "project-manager" reads "menus" in full
    And "project-manager" edits "plan/design/menus.md"
    Then the hooks let it through

  # menus/specials.md is in the worktree alone, so only its plan puts that page beside one new page and above another.
  Scenario: a design page in a worktree is held there, by the pages that working copy has above it
    Given the project is in git, with a worktree at ".claude/worktrees/agent"
    When "project-manager" edits ".claude/worktrees/agent/plan/design/bookings/refunds.md"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "project-manager" reads "bookings; bookings/refunds" in full
    And "project-manager" edits ".claude/worktrees/agent/plan/design/bookings/refunds.md"
    Then the hooks let it through
    # Its own change there, and the project's copy as it read it, both still count.
    When "project-manager" edits ".claude/worktrees/agent/plan/design/bookings/refunds.md"
    Then the hooks let it through
    When "project-manager" edits "plan/design/bookings/refunds.md"
    Then the hooks let it through
    Given in the worktree ".claude/worktrees/agent", the design page "menus/specials" has 10 lines
    When "project-manager 2" writes ".claude/worktrees/agent/plan/design/menus/drinks.md"
    Then the change is refused, naming "menus; menus/specials" to read, "menus/specials" by its path in the worktree ".claude/worktrees/agent"
    When "project-manager 2" writes ".claude/worktrees/agent/plan/design/menus/specials/late.md"
    Then the change is refused, naming "menus; menus/specials" to read, "menus/specials" by its path in the worktree ".claude/worktrees/agent"
    When "project-manager 2" reads "menus" in full
    And "project-manager 2" reads "menus/specials" in full, in the worktree ".claude/worktrees/agent"
    And "project-manager 2" writes ".claude/worktrees/agent/plan/design/menus/specials/late.md"
    Then the hooks let it through
    When "project-manager 2" writes ".claude/worktrees/agent/plan/design/menus/drinks.md"
    Then the hooks let it through

  Scenario Outline: having read nothing, <who> writes <file>
    When "<who>" writes "<file>"
    Then the hooks let it through

    Examples:
      | who                                 | file                           |
      | project-manager                     | plan/stories.md                |
      | project-manager                     | plan/components/desk/README.md |
      | project-manager                     | CLAUDE.md                      |
      | the person                          | plan/design/bookings.md        |
      | the main session as project-manager | plan/design/bookings.md        |

  Scenario: the first design page goes through
    Given the design pages are taken away
    When "project-manager" writes "plan/design/bookings.md"
    Then the hooks let it through

  # A new page at the top needs the hook to list the pages there, which it is stopped from doing.
  Scenario: a hook that fails lets the change through and says so
    When "project-manager" writes "plan/design/cellar.md"
    Then the change is refused, naming "bookings; menus" to read
    Given the hooks cannot list the folder "plan/design"
    When "project-manager" writes "plan/design/cellar.md"
    Then the hooks let it through, warning which hook failed and why
