Feature: The hook tells an agent, after a shell command, of a change to a file whose design pages it hasn't read

  # Each command is run with sh on real files, between the hooks Claude Code fires before it and after it. No hook
  # may refuse, block or change anything about it. What the agent is told is what those hooks add to its context.
  # "bookings/refunds" sits under "bookings". A builder's change to code/desk/back.txt rests on both.

  Background:
    Given a project with these boxes:
      | box                   | in   | under           | key   |
      | The booking desk      | desk | top             | desk  |
      | Guests can book       | desk |                 | book  |
      | A deposit is returned | desk | Guests can book | back  |
      | A table is held       | desk | Guests can book | held  |
      | A menu is shown       | desk | Guests can book | menu  |
      | A chart is drawn      | desk | Guests can book | chart |
      | A total is shown      | desk | Guests can book | total |
      | A total is printed    | desk | Guests can book | print |
    And the design page "bookings" has 10 lines
    And the design page "bookings/refunds" has 10 lines
    And the design page "menus" has 10 lines
    And "A deposit is returned" has the Where line "`code/desk/back.txt`, `code/desk/back/`, `CLAUDE.md`"
    And the definition of "A deposit is returned" links the design page "bookings/refunds"
    And the Check line of "A deposit is returned" names "plan/components/desk/checks/back.feature"
    And the definition of "A menu is shown" also has the line "- Design: none, a menu needs no design"
    And "A chart is drawn" has the Where line "`code/desk/chart.txt`, `code/desk/chart.ipynb`"
    And the definition of "A chart is drawn" links the design page "menus"
    And the definition of "A total is shown" links the design page "menus"
    And "A total is printed" has the Where line "`code/desk/total.txt`"
    And the definition of "A total is printed" links the design page "bookings/refunds"
    And the definition of "Guests can book" links the design page "menus"
    And the Check line of "Guests can book" names "plan/components/desk/checks/book.feature"
    And the Check line of "The booking desk" names "plan/components/desk/checks/desk.feature"
    And the files "code/desk/back.txt; code/desk/back/rules.txt; code/desk/held.txt; code/desk/menu.txt; code/desk/chart.txt; code/desk/total.txt; code/desk/other.txt" each hold a line
    And the files "CLAUDE.md; plan/stories.md; plan/components/desk/checks/back.feature; plan/components/desk/checks/book.feature; plan/components/desk/checks/desk.feature" each hold a line

  Scenario Outline: a builder is told of a covered file that a command <did>
    When "builder" runs "<command>"
    Then the agent is told that "<changed>" changed, to read "bookings; bookings/refunds"

    Examples:
      | did                                      | command                                                                                                         | changed                                     |
      | wrote to                                 | echo two >> code/desk/back.txt                                                                                  | code/desk/back.txt                          |
      | made                                     | echo fee > code/desk/back/fee.txt                                                                               | code/desk/back/fee.txt                      |
      | made in a new folder                     | mkdir -p code/desk/back/late && echo fee > code/desk/back/late/fee.txt                                          | code/desk/back/late/fee.txt                 |
      | deleted                                  | rm code/desk/back/rules.txt                                                                                     | code/desk/back/rules.txt                    |
      | moved                                    | mv code/desk/back/rules.txt code/desk/back/terms.txt                                                            | code/desk/back/rules.txt; code/desk/back/terms.txt |
      | moved out of what any task names         | mv code/desk/back.txt code/desk/spare.txt                                                                       | code/desk/back.txt                          |
      | rewrote at its length, its old time kept | touch -r code/desk/back.txt ../stamp && echo two > code/desk/back.txt && touch -r ../stamp code/desk/back.txt | code/desk/back.txt                          |
      | changed and then failed                  | echo two >> code/desk/back.txt; exit 1                                                                          | code/desk/back.txt                          |

  # What git would call no change, or would not look at.
  Scenario Outline: in a project in git, a builder is told of <what>
    Given the fixture file ".gitignore":
      """
      code/desk/back/built/
      """
    And the files "code/desk/back/built/fee.txt" each hold a line
    And the work is committed
    And the person changes "code/desk/back.txt" by hand
    And the files "code/desk/back/new.txt" each hold a line
    When "builder" runs "<command>"
    Then the agent is told that "<changed>" changed, to read "bookings; bookings/refunds"

    Examples:
      | what                                          | command                                                                  | changed                      |
      | a file already changed that is changed again  | echo two >> code/desk/back.txt                                           | code/desk/back.txt           |
      | a file not yet added that is changed again    | echo two >> code/desk/back/new.txt                                       | code/desk/back/new.txt       |
      | a file git ignores                            | echo two >> code/desk/back/built/fee.txt                                 | code/desk/back/built/fee.txt |
      | a file changed and committed in one command   | echo two >> code/desk/back/rules.txt && git commit -qm w code/desk/back/rules.txt | code/desk/back/rules.txt     |

  # "no page at all" is a task with no Design line, for which any one page and those above it will do.
  Scenario: a task that links no page asks for any one design page
    When "builder" runs "echo two >> code/desk/held.txt"
    Then the agent is told that "code/desk/held.txt" changed, to read any one design page and those above it
    When "builder 2" reads "menus" in full
    And "builder 2" runs "echo two >> code/desk/held.txt"
    Then the agent is told nothing

  Scenario: an agent is told only of pages it has not read, as the lock counts reading
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" runs "echo two >> code/desk/back.txt"
    Then the agent is told nothing
    When "builder 2" reads "bookings" in full
    And "builder 2" reads "bookings/refunds" as "1-5, 6-"
    And "builder 2" runs "echo two >> code/desk/back.txt"
    Then the agent is told nothing
    # Several tasks name total.txt, and the pages of any one will do.
    When "builder 3" reads "menus" in full
    And "builder 3" runs "echo two >> code/desk/total.txt"
    Then the agent is told nothing
    When "builder 4" reads "bookings" in full
    And "builder 4" reads "bookings/refunds" as "1-9"
    And "builder 4" runs "echo two >> code/desk/back.txt"
    Then the agent is told that "code/desk/back.txt" changed, to read "bookings/refunds"
    # Where Read gave no line counts, the lock lets the page off, and so does the notice.
    When "builder 5" reads "bookings" in full
    And "builder 5" reads "bookings/refunds" as "no line counts"
    And "builder 5" runs "echo two >> code/desk/back.txt"
    Then the agent is told nothing

  Scenario Outline: an agent that is <what> has read nothing
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" runs "echo two >> code/desk/back.txt"
    Then the agent is told nothing
    When <what happens>
    And "builder" runs "echo three >> code/desk/back.txt"
    Then the agent is told that "code/desk/back.txt" changed, to read "bookings; bookings/refunds"

    Examples:
      | what           | what happens                           |
      | resumed        | "builder" is resumed                   |
      | compacted      | "builder" is compacted                 |
      | sent a message | the lead sends "builder" a message by id |

  Scenario: a page changed by someone else is asked for again, and one that changed during the command is not
    When "builder" reads "bookings; bookings/refunds" in full
    And someone else changes the design page "bookings"
    And "builder" runs "echo two >> code/desk/back.txt"
    Then the agent is told that "code/desk/back.txt" changed, to read "bookings"
    # It had read bookings/refunds whole, and its command rewrites that page along with its file.
    When "builder 2" reads "bookings/refunds" in full
    And "builder 2" runs "echo two >> code/desk/back.txt && echo More. >> plan/design/bookings/refunds.md"
    Then the agent is told that "code/desk/back.txt" changed, to read "bookings"

  Scenario Outline: a verifier is told of a check file its lock holds: <which>
    When "verifier" runs "echo two >> plan/components/desk/checks/<file>"
    Then the agent is told that "plan/components/desk/checks/<file>" changed, to read "<pages>"

    Examples:
      | which                              | file         | pages                      |
      | one a task names                   | back.feature | bookings; bookings/refunds |
      | one of a feature that links a page | book.feature | menus                      |

  # The work is committed for the row that moves a page with git, which the lock doesn't see.
  Scenario Outline: a project manager is told of a design page its command <did>
    Given the work is committed
    When "project-manager" runs "<command>"
    Then the agent is told that "<changed>" changed, to read "<pages>"

    Examples:
      | did                        | command                                                        | changed                                                         | pages                      |
      | wrote to                   | echo More. >> plan/design/bookings/refunds.md                  | plan/design/bookings/refunds.md                                 | bookings; bookings/refunds |
      | made                       | echo Deposits > plan/design/bookings/deposits.md               | plan/design/bookings/deposits.md                                | bookings; bookings/refunds |
      | made with no page above it | echo Cellar > plan/design/cellar.md                            | plan/design/cellar.md                                           | bookings; menus            |
      | moved with git             | git mv plan/design/bookings/refunds.md plan/design/bookings/returns.md | plan/design/bookings/refunds.md; plan/design/bookings/returns.md | bookings                   |

  # bookings/holds is beside the first page deleted, and isn't asked for. menus has no page above it.
  Scenario: a deleted design page asks for the pages above it, and with none above, for those at the top
    Given the design page "bookings/holds" has 10 lines
    And the design page "kitchen" has 10 lines
    When "project-manager" runs "rm plan/design/bookings/refunds.md"
    Then the agent is told that "plan/design/bookings/refunds.md" changed, to read "bookings"
    When "project-manager 2" runs "rm plan/design/menus.md"
    Then the agent is told that "plan/design/menus.md" changed, to read "bookings; kitchen"

  Scenario: a new page asks for the pages beside it and not for itself, and a page read whole is left to the lock
    When "project-manager" reads "bookings" in full
    And "project-manager" runs "echo Deposits > plan/design/bookings/deposits.md"
    Then the agent is told that "plan/design/bookings/deposits.md" changed, to read "bookings/refunds"
    # deposits.md, made above, is beside the next new page too.
    When "project-manager 2" reads "bookings; bookings/refunds; bookings/deposits" in full
    And "project-manager 2" runs "echo Holds > plan/design/bookings/holds.md && echo More. >> plan/design/bookings/refunds.md"
    Then the agent is told nothing
    When "project-manager 2" edits "plan/design/bookings/refunds.md"
    Then the change is refused, naming "bookings/refunds" to read
    And the refusal says the page has changed since it was read

  # Each row changes, in one command, files the role's lock doesn't hold, and then one that it does.
  Scenario Outline: a <role> is told nothing of a file its lock doesn't cover
    When "<role>" runs "<uncovered>"
    Then the agent is told nothing
    When "<role>" runs "echo two >> <covered>"
    Then the agent is told that "<covered>" changed, to read "<pages>"

    Examples:
      | role            | uncovered                                                                                                                                                                            | covered                                  | pages                      |
      | builder         | echo x >> plan/components/desk/checks/back.feature && echo x >> plan/design/menus.md && echo x >> code/desk/other.txt && echo x >> code/desk/menu.txt && echo x >> plan/components/desk/README.md | code/desk/back.txt                       | bookings; bookings/refunds |
      | verifier        | echo x >> code/desk/back.txt && echo x >> code/desk/held.txt && echo x >> plan/design/menus.md && echo x >> plan/components/desk/checks/desk.feature                                  | plan/components/desk/checks/back.feature | bookings; bookings/refunds |
      | project-manager | echo x >> code/desk/back.txt && echo x >> CLAUDE.md && echo x >> plan/stories.md && echo x >> plan/components/desk/checks/back.feature                                                | plan/design/menus.md                     | menus                      |

  Scenario: the person, the main session and other agents are told nothing, and PowerShell is a shell too
    When "the person" runs "echo one >> code/desk/back.txt"
    Then the agent is told nothing
    When "the main session as lead" runs "echo two >> code/desk/back.txt"
    Then the agent is told nothing
    When "the main session as builder" runs "echo three >> code/desk/back.txt"
    Then the agent is told nothing
    When "researcher" runs "echo four >> code/desk/back.txt"
    Then the agent is told nothing
    When "another plugin's builder" runs "echo five >> code/desk/back.txt"
    Then the agent is told nothing
    When "builder" runs "echo six >> code/desk/back.txt" with PowerShell
    Then the agent is told that "code/desk/back.txt" changed, to read "bookings; bookings/refunds"

  Scenario: only what changed while the command ran is told, and only once
    When "builder" runs "true"
    Then the agent is told nothing
    Given the person changes "code/desk/back.txt" by hand
    When "builder" runs "true"
    Then the agent is told nothing
    # Written again with what it already held, and only its times set: the content is as before.
    When "builder" runs "cp code/desk/back.txt ../kept && cp ../kept code/desk/back.txt && touch code/desk/back/rules.txt"
    Then the agent is told nothing
    When "builder" runs "echo two >> code/desk/back.txt"
    Then the agent is told that "code/desk/back.txt" changed, to read "bookings; bookings/refunds"
    When "builder" runs "true"
    Then the agent is told nothing

  Scenario: a command that returns after others ran is still told of its own change
    When "builder" starts "echo two >> code/desk/back.txt"
    And "builder" runs "true"
    And "builder 2" runs "true"
    And the command of "builder" returns
    Then the agent is told that "code/desk/back.txt" changed, to read "bookings; bookings/refunds"

  # Each writer has read "menus", which lets it write total.txt and the notebook and leaves back.txt's pages unread.
  Scenario Outline: a file <who> <how> with a file tool while the command ran is left out
    When "<who>" reads "menus" in full
    And "builder" starts "echo two >> code/desk/back.txt"
    And "<who>" <how> "<file>"
    And the command of "builder" returns
    Then the agent is told that "code/desk/back.txt" changed, to read "bookings; bookings/refunds"

    Examples:
      | who                           | how            | file                  |
      | builder 2                     | writes         | code/desk/total.txt   |
      | builder 2                     | edits          | code/desk/total.txt   |
      | builder 2                     | notebook-edits | code/desk/chart.ipynb |
      | the person                    | writes         | code/desk/total.txt   |
      | the person in another session | edits          | code/desk/total.txt   |
      | builder 2 in another session  | writes         | code/desk/total.txt   |

  Scenario: a file tool's change made before a command doesn't excuse what the command does to the file
    When "builder" runs "true"
    And "builder 2" reads "menus" in full
    And "builder 2" writes "code/desk/chart.txt"
    And "builder" runs "echo two >> code/desk/chart.txt"
    Then the agent is told that "code/desk/chart.txt" changed, to read "menus"

  # ".claude/worktrees/agent" is where Claude Code puts an agent's own worktree; "../beside" is outside the project.
  Scenario: the copy the command ran in and the main folder are looked at, and no other
    Given the project is in git, with a worktree at ".claude/worktrees/agent"
    And the project is in git, with a worktree at "../beside"
    When "builder" runs "echo x >> .claude/worktrees/agent/code/desk/back.txt && echo x >> ../beside/code/desk/back.txt"
    Then the agent is told nothing
    When "builder" runs "echo two >> code/desk/back.txt"
    Then the agent is told that "code/desk/back.txt" changed, to read "bookings; bookings/refunds"
    When "builder 2" runs "echo y >> $MAIN/../beside/code/desk/back.txt" in the worktree ".claude/worktrees/agent"
    Then the agent is told nothing
    When "builder 2" runs "echo two >> code/desk/back.txt" in the worktree ".claude/worktrees/agent"
    Then the agent is told, in the worktree ".claude/worktrees/agent", that "code/desk/back.txt" changed, to read "bookings; bookings/refunds"
    When "builder 3" runs "echo three >> $MAIN/code/desk/back.txt" in the worktree ".claude/worktrees/agent"
    Then the agent is told that "code/desk/back.txt" changed in the main folder, to read "bookings; bookings/refunds" there

  Scenario: each file is held by the plan of the working copy that holds it
    Given the project is in git, with a worktree at ".claude/worktrees/agent"
    And in the worktree ".claude/worktrees/agent", every Design link to "bookings/refunds" now links "menus"
    When "builder" runs "echo two >> code/desk/back.txt" in the worktree ".claude/worktrees/agent"
    Then the agent is told, in the worktree ".claude/worktrees/agent", that "code/desk/back.txt" changed, to read "menus"
    When "builder" runs "echo two >> $MAIN/code/desk/back.txt" in the worktree ".claude/worktrees/agent"
    Then the agent is told that "code/desk/back.txt" changed in the main folder, to read "bookings; bookings/refunds" there

  # A command in a project with no design page must not pay for a look: no covered file is so much as opened.
  Scenario: with no design page nothing is looked at or told
    Given the design pages are taken away
    And the files the hooks open are noted
    When "builder" runs "echo two >> code/desk/back.txt"
    Then the agent is told nothing
    And the hooks opened none of "code/desk/back.txt; code/desk/back/rules.txt; code/desk/held.txt; code/desk/chart.txt; code/desk/total.txt"
    # The same session once there is a page, so that the silence above is for want of one.
    Given the design page "menus" has 10 lines
    When "builder" runs "echo two >> code/desk/held.txt"
    Then the agent is told that "code/desk/held.txt" changed, to read any one design page and those above it

  Scenario: a session with no look before the command is told nothing, rather than that everything changed
    When "builder" runs "echo two >> code/desk/back.txt"
    Then the agent is told that "code/desk/back.txt" changed, to read "bookings; bookings/refunds"
    Given the session loaded its hooks with no look before a shell command
    When "builder 2" runs "true"
    Then the agent is told nothing
    When "builder 2" runs "echo three >> code/desk/back.txt"
    Then the agent is told nothing

  # The first look reads each covered file. A command after it opens none that has not changed.
  Scenario: a file that hasn't changed isn't read again at the next command
    Given the files the hooks open are noted
    When "builder" runs "true"
    Then the hooks opened each of "code/desk/back.txt; code/desk/back/rules.txt"
    When what has been noted is cleared
    And "builder" runs "echo x >> code/desk/other.txt"
    Then the hooks opened none of "code/desk/back.txt; code/desk/back/rules.txt; code/desk/held.txt; code/desk/chart.txt; code/desk/total.txt"
    When "builder" runs "echo two >> code/desk/back.txt"
    Then the agent is told that "code/desk/back.txt" changed, to read "bookings; bookings/refunds"

  # The same command is told first, so that the silence or the warning after it is the failure's doing.
  Scenario Outline: a hook that fails lets the command and its result through, and says so: <failure>
    When "builder" runs "echo two >> code/desk/back.txt"
    Then the agent is told that "code/desk/back.txt" changed, to read "bookings; bookings/refunds"
    Given <failure>
    When "builder" runs "echo three >> code/desk/back.txt"
    Then the command goes through, with a warning that says which hook failed and why

    Examples:
      | failure                                                   |
      | the hooks cannot read "plan/components/desk/README.md"    |
      | nothing the hooks keep can be written                     |
