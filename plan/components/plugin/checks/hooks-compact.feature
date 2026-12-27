Feature: The hook tells Claude Code, before a compaction, what the summary has to keep

  Scenario Outline: a compaction of the main session <how> is told what to keep
    Given the hooks have a planned project
    And 150 design pages at the top, 0 under each, and 0 under each of those
    When a compaction of the main session starts, its trigger "<trigger>"
    Then the summary is given instructions in plain text of at most 10000 characters
    And they ask to keep the person's decisions and corrections, in their own words
    And they ask to keep what isn't yet written into the plan
    And they ask to keep the piece of work in progress and its brief
    And they ask to keep the names of its design pages, and not to retell them

    Examples:
      | how                  | trigger |
      | that comes by itself | auto    |
      | the person asks for  | manual  |

  Scenario: an agent's compaction is told to keep its brief and its design pages
    Given the hooks have a planned project
    When a compaction of an agent starts
    Then the summary is given instructions in plain text of at most 10000 characters
    And they ask to keep its brief and the names of its design pages

  Scenario: a project with neither a plan nor a design page gets nothing, and one with a design page alone gets the instructions
    Given the hooks have a project with no plan
    And the design page "arrivals" titled "Arrivals", covering "How a caller is received."
    When a compaction of the main session starts, its trigger "auto"
    Then the summary is given instructions in plain text of at most 10000 characters
    Given the design pages are taken away
    When a compaction of the main session starts, its trigger "auto"
    Then the summary is given no instructions

  # Exit 2 would block the compaction, and anything printed would be taken as instructions.
  Scenario: a hook that fails prints nothing for the summary, and the person is told at the next start
    Given the hooks have a planned project
    And every look at the project's plan fails
    When a compaction of the main session starts, its trigger "auto"
    Then nothing is printed for the summary, the reason is on standard error, and the hook exits 1
    When the plan can be read again, and the session starts after that compaction
    Then the person is told that the summary's instructions failed
    And after the next compaction, which works, the person is told of no failure
