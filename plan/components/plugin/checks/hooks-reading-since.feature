Feature: The hook counts a read only since the agent last started, was resumed, was compacted or was sent a message

  # Every event is fed to the commands hooks.json registers for it, as Claude Code orders them: a resume is a
  # SubagentStart with the same agent_id, and a message is seen in the sender's PreToolUse before it can arrive.

  Background:
    Given a project with these boxes:
      | box                   | in   | under           | key   |
      | The booking desk      | desk | top             | desk  |
      | Guests can book       | desk |                 | book  |
      | A table is held       | desk | Guests can book | held  |
      | A deposit is returned | desk | Guests can book | back  |
    And the design page "bookings" has 10 lines
    And the design page "bookings/refunds" has 10 lines
    And the definition of "A deposit is returned" links the design page "bookings/refunds"
    And the Check line of "A deposit is returned" names "plan/components/desk/checks/back.feature"
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" writes "code/desk/back.txt"
    Then the hooks let it through

  Scenario Outline: an agent that is <what> reads again before it goes on
    When "builder" is <what>
    And "builder" edits "code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" edits "code/desk/back.txt"
    Then the hooks let it through

    Examples:
      | what      |
      | resumed   |
      | compacted |

  # The send's PostToolUse can still be running when the agent has read for its new work.
  Scenario Outline: an agent sent a message by <how> reads again, and no other agent has to
    When "builder 2" reads "bookings; bookings/refunds" in full
    And the lead sends "builder" a message by <how>
    And "builder" edits "code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder 2" writes "code/desk/back.txt"
    Then the hooks let it through
    When "builder" reads "bookings; bookings/refunds" in full
    And the send to "builder" returns
    And "builder" edits "code/desk/back.txt"
    Then the hooks let it through

    Examples:
      | how  |
      | id   |
      | name |

  Scenario: a message to someone the hook can't place makes every agent of that session read again
    When "builder 2" reads "bookings; bookings/refunds" in full
    And "verifier" reads "bookings; bookings/refunds" in full
    And "builder in another session" reads "bookings; bookings/refunds" in full
    And the lead sends a message to "nobody", a name the hook can't place
    And "builder" edits "code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder 2" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "verifier" writes "plan/components/desk/checks/back.feature"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder in another session" writes "code/desk/back.txt"
    Then the hooks let it through
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" edits "code/desk/back.txt"
    Then the hooks let it through

  Scenario: what one agent has read counts for no other
    When "builder 2" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "verifier" writes "plan/components/desk/checks/back.feature"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder in another session" writes "code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read

  Scenario: what happens to the session and to other agents forgets nothing of this one's reading
    When "builder 2" reads "bookings; bookings/refunds" in full
    And "builder 2" is compacted
    And "builder 2" is resumed
    And the lead sends "builder 2" a message by name
    And the lead sends "builder 2" a message by id
    And the session is compacted
    And "verifier" is resumed
    And "builder" edits "code/desk/back.txt"
    Then the hooks let it through

  Scenario: a record that is lost counts as nothing read
    When what the hooks have kept is lost
    And "builder" edits "code/desk/back.txt"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" edits "code/desk/back.txt"
    Then the hooks let it through
