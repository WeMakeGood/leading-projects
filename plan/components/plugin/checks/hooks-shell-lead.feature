Feature: The hook tells the lead, when an agent hands back, of files that changed during its shell commands before it had read their design pages

  # The lead is told what the main session's hooks add to its context as a hand-back reaches it: in the foreground
  # with the Agent tool's result, in the background with the report's message. No hook may refuse or block any of it.
  # back.txt and the files in back/ rest on "bookings/refunds" and the page above it; chart.txt on "menus".

  Background:
    Given a project with these boxes:
      | box                   | in   | under           | key   |
      | The booking desk      | desk | top             | desk  |
      | Guests can book       | desk |                 | book  |
      | A deposit is returned | desk | Guests can book | back  |
      | A chart is drawn      | desk | Guests can book | chart |
    And the design page "bookings" has 10 lines
    And the design page "bookings/refunds" has 10 lines
    And the design page "menus" has 10 lines
    And "A deposit is returned" has the Where line "`code/desk/back.txt`, `code/desk/back/`"
    And the definition of "A deposit is returned" links the design page "bookings/refunds"
    And the Check line of "A deposit is returned" names "plan/components/desk/checks/back.feature"
    And the definition of "A chart is drawn" links the design page "menus"
    And the files "code/desk/back.txt; code/desk/back/fee.txt; code/desk/chart.txt; plan/components/desk/checks/back.feature" each hold a line

  Scenario Outline: at a hand-back in the <route>, the lead is told which files changed and whether their pages have been read since
    When "builder" runs "echo two >> code/desk/back.txt && echo two >> code/desk/chart.txt"
    And "builder" reads "<read>" in full
    And "builder" hands back in the <route>
    Then the lead is told that "<unread file>" changed with its pages still unread, and "<read file>" with its pages read since

    Examples:
      | route      | read                       | unread file         | read file           |
      | foreground | menus                      | code/desk/back.txt  | code/desk/chart.txt |
      | background | bookings; bookings/refunds | code/desk/chart.txt | code/desk/back.txt  |

  # Such an agent ends with no SubagentStop, and what it changed is still there.
  Scenario Outline: an agent reported <status> has handed back too
    When "builder" runs "echo two >> code/desk/back.txt"
    And "builder" is reported <status>
    Then the lead is told that "code/desk/back.txt" changed with its pages still unread, and "" with its pages read since

    Examples:
      | status |
      | failed |
      | killed |

  # A call in the foreground that fails gives the main session no agent's id.
  Scenario: an agent whose call fails in the foreground has handed back too
    When "builder" runs "echo two >> code/desk/back.txt"
    And "builder" fails in the foreground
    Then the lead is told that "code/desk/back.txt" changed with its pages still unread, and "" with its pages read since

  Scenario: a page that came back without line counts counts as read, as the lock lets it off
    When "builder" runs "echo two >> code/desk/back.txt"
    And "builder" reads "bookings" in full
    And "builder" reads "bookings/refunds" as "no line counts"
    And "builder" hands back in the foreground
    Then the lead is told that "" changed with its pages still unread, and "code/desk/back.txt" with its pages read since

  Scenario: a file changed in a worktree is given by a path that leads to that copy
    Given the project is in git, with a worktree at ".claude/worktrees/agent"
    When "builder" runs "echo two >> code/desk/back.txt" in the worktree ".claude/worktrees/agent"
    And "builder" hands back in the background
    Then the lead is told that ".claude/worktrees/agent/code/desk/back.txt" changed with its pages still unread, and "" with its pages read since

  # The command changes a page the agent had read whole, so its notice asks only for the other, "bookings". What the
  # lead is told goes by what the notice asked for: the lock would count the changed page as unread, and work that
  # did all it was asked would be sent back. The "2" agent reads nothing it was asked for.
  Scenario Outline: what the lead is told goes by the pages the <role>'s notice asked for
    When "<role> 2" reads "bookings/refunds" in full
    And "<role> 2" runs "<command>"
    Then the agent is told that "<file>" changed, to read "bookings"
    When "<role> 2" hands back in the foreground
    Then the lead is told that "<file>" changed with its pages still unread, and "" with its pages read since
    When "<role>" reads "bookings/refunds" in full
    And "<role>" runs "<command>"
    Then the agent is told that "<file>" changed, to read "bookings"
    When "<role>" reads "bookings" in full
    And "<role>" hands back in the foreground
    Then the lead is told that "" changed with its pages still unread, and "<file>" with its pages read since

    Examples:
      | role            | command                                                                       | file                            |
      | builder         | echo two >> code/desk/back.txt && echo More. >> plan/design/bookings/refunds.md | code/desk/back.txt              |
      | project-manager | echo More. >> plan/design/bookings/refunds.md                                 | plan/design/bookings/refunds.md |

  # A message to an agent forgets its reads, so what was told as read must not come back as unread.
  Scenario: work sent back is told again only of files still unread, and of files changed since
    When "builder" is launched in the background
    Then the lead is told nothing
    When "builder" runs "echo two >> code/desk/back.txt && echo two >> code/desk/chart.txt"
    And "builder" reads "menus" in full
    And "builder" hands back in the background
    Then the lead is told that "code/desk/back.txt" changed with its pages still unread, and "code/desk/chart.txt" with its pages read since
    When the lead sends "builder" a message by id
    And "builder" is resumed
    And "builder" hands back in the background
    Then the lead is told that "code/desk/back.txt" changed with its pages still unread, and "" with its pages read since
    When the lead sends "builder" a message by id
    And "builder" is resumed
    And "builder" runs "echo two >> code/desk/back/fee.txt"
    And "builder" reads "bookings; bookings/refunds" in full
    And "builder" hands back in the background
    Then the lead is told that "" changed with its pages still unread, and "code/desk/back/fee.txt" with its pages read since
    When the lead sends "builder" a message by id
    And "builder" is resumed
    And "builder" hands back in the background
    Then the lead is told nothing
    # A new change to a file already dealt with is news again.
    When the lead sends "builder" a message by id
    And "builder" is resumed
    And "builder" runs "echo three >> code/desk/chart.txt"
    And "builder" hands back in the background
    Then the lead is told that "code/desk/chart.txt" changed with its pages still unread, and "" with its pages read since

  Scenario: the lead is told of an agent's files when that agent hands back, and not before
    When "builder" runs "echo two >> code/desk/back.txt"
    And "verifier" runs "echo two >> plan/components/desk/checks/back.feature"
    And the person sends the lead a message
    Then the lead is told nothing
    When the lead reads "code/desk/back.txt"
    Then the lead is told nothing
    When a background command of the lead's session ends
    Then the lead is told nothing
    When the lead of another session gets a message
    Then the lead is told nothing
    # The same agent_id in another session is another agent, which changed nothing.
    When "builder in another session" hands back in the background
    Then the lead is told nothing
    When "verifier" hands back in the background
    Then the lead is told that "plan/components/desk/checks/back.feature" changed with its pages still unread, and "" with its pages read since
    When "builder" hands back in the foreground
    Then the lead is told that "code/desk/back.txt" changed with its pages still unread, and "" with its pages read since

  # What it read is forgotten then, so it is noted as it is forgotten. chart.txt, which it read nothing for, stays unread.
  Scenario Outline: pages read since the notice still count as read where the agent is then <then>
    When "builder" runs "echo two >> code/desk/back.txt && echo two >> code/desk/chart.txt"
    And "builder" reads "bookings; bookings/refunds" in full
    And <what happens>
    And "builder" hands back in the foreground
    Then the lead is told that "code/desk/chart.txt" changed with its pages still unread, and "code/desk/back.txt" with its pages read since

    Examples:
      | then           | what happens                         |
      | compacted      | "builder" is compacted               |
      | sent a message | the lead sends "builder" a message by id |

  # The agent was told to carry on if the change wasn't its own, so the lead must not send that work back.
  Scenario: the lead is told to send work with unread pages back, unless the agent has said the change wasn't its own
    When "builder" runs "echo two >> code/desk/back.txt"
    And "builder" hands back in the background
    Then the lead is told that "code/desk/back.txt" changed with its pages still unread, and "" with its pages read since
    And the lead is told to send the work back unless the agent has said that the change wasn't its own

  # The page above those in "menus/" is "menus", so the notice's lists are all of the 130 changed pages.
  Scenario: an agent's notice too long to give whole is cut to fit, and says how many more there are and where
    Given the folder "plan/design/menus" holds 130 design pages with long names
    When "project-manager" runs "for f in plan/design/menus/*.md; do echo More. >> $f; done"
    Then the agent is told, within 10,000 characters, what fits of the 130 changed pages in "plan/design/menus", how many more there are and where

  Scenario: what the lead is told of too many files to list is cut to fit too
    Given the folder "plan/design/menus" holds 130 design pages with long names
    When "project-manager" runs "for f in plan/design/menus/*.md; do echo More. >> $f; done"
    And "project-manager" hands back in the foreground
    Then the lead is told, within 10,000 characters, what fits of the 130 changed pages in "plan/design/menus", how many more there are and where

  Scenario: with no file that changed before its pages were read, the lead is told nothing
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" runs "echo two >> code/desk/back.txt"
    And "builder" hands back in the foreground
    Then the lead is told nothing
    When "builder 2" runs "true"
    And "builder 2" hands back in the background
    Then the lead is told nothing
    # One that did, so that the silence above is not for want of a hook.
    When "builder 3" runs "echo three >> code/desk/back.txt"
    And "builder 3" hands back in the foreground
    Then the lead is told that "code/desk/back.txt" changed with its pages still unread, and "" with its pages read since

  Scenario: a hook that fails says so, and the hand-back reaches the lead all the same
    When "builder" runs "echo two >> code/desk/back.txt"
    And "builder" hands back in the foreground
    Then the lead is told that "code/desk/back.txt" changed with its pages still unread, and "" with its pages read since
    When "builder 2" runs "echo three >> code/desk/back.txt"
    Given what the hooks have kept cannot be read
    When "builder 2" hands back in the foreground
    Then the hand-back reaches the lead, with a warning that says which hook failed and why
