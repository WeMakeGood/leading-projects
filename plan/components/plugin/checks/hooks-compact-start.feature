Feature: The hook tells the lead, after a compaction, where the person's own words are kept and that the comparison with the plan is due

  # The long purpose is shortened to fit Claude Code's limit, and nothing of the comparison may be cut with it.
  Scenario: the lead is told where the words are, how to look them up, and what to do, with a command that works
    Given the hooks have a planned project
    And the text with the purpose is 30000 characters in full
    And the lead's session has a record in which the person said "MINE-greet callers by first name"
    When the lead's session is compacted
    Then the lead is told where the person's own words are kept, to search them with Grep and never open the record whole
    And it is told the comparison is due and what to do about it, with the command for the brief
    And each text given at that start is within 10000 characters
    And that command, pasted and run, prints "MINE-greet"

  Scenario: a project with neither a plan nor a design page is told nothing, and one with a design page alone is told
    Given the hooks have a project with no plan
    And the lead's session has a record in which the person said "MINE-greet callers by first name"
    When the lead's session is compacted
    Then the start after the compaction gives no word of the record or of a comparison
    Given the design page "arrivals" titled "Arrivals", covering "How a caller is received."
    When the lead's session is compacted
    Then it is told the comparison is due and what to do about it, with the command for the brief

  Scenario Outline: it is the lead's session after a compaction that is told: not when <other>
    Given the hooks have a planned project
    And the lead's session has a record in which the person said "MINE-greet callers by first name"
    When <other>
    Then that start says nothing of the record or of a comparison
    When the lead's session is compacted
    Then it is told the comparison is due and what to do about it, with the command for the brief

    Examples:
      | other                                         |
      | an agent of the lead's session is compacted   |
      | a session run as another agent is compacted   |
      | a session run as no agent is compacted        |
      | the lead's session starts for the first time  |
