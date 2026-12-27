Feature: The hook reminds the lead that the comparison is due until it has been done

  Scenario: each message, report and notice comes with the reminder until the comparison is noted done
    Given the hooks have a planned project
    And the lead's session has a record in which the person said "MINE-greet callers by first name"
    And the project and the records are noted as they are
    When the lead gets a message, an agent's report and a notice
    Then none comes with a reminder
    When the lead's session is compacted
    And the lead gets a message, an agent's report and a notice
    Then each comes with the reminder, one short line and then the command for the brief
    # Having been printed the words is not having compared them.
    When the project manager reads what was said with the reminder's command
    And the lead gets a message, an agent's report and a notice
    Then each comes with the reminder, one short line and then the command for the brief
    When the project manager notes the comparison done
    And the lead gets a message, an agent's report and a notice
    Then none comes with a reminder
    And the person's words are in no file but the records

  Scenario: a second compaction before the comparison is done leaves it due, and one reading covers both stretches
    Given the hooks have a planned project
    And the lead's session has a record in which the person said "MINE-before greet by first name"
    When the lead's session is compacted
    Given the person then types "MINE-between no badges"
    When the lead's session is compacted
    Given the person then types "MINE-since nor photographs"
    When the lead gets a message, an agent's report and a notice
    Then each comes with the reminder, one short line and then the command for the brief
    When the project manager reads what was said with the reminder's command
    Then it prints "MINE-before"
    And it prints "MINE-between"
    And it prints "MINE-since"
    When the project manager notes the comparison done
    And the lead gets a message, an agent's report and a notice
    Then none comes with a reminder
    When the lead's session is compacted
    And the lead gets a message, an agent's report and a notice
    Then each comes with the reminder, one short line and then the command for the brief

  # Noted up to what was printed, which is short of the last compaction.
  Scenario: a compaction between the reading and compared leaves the comparison due, and the next reading has the rest
    Given the hooks have a planned project
    And the lead's session has a record in which the person said "MINE-before greet by first name"
    When the lead's session is compacted
    And the lead gets a message, an agent's report and a notice
    Then each comes with the reminder, one short line and then the command for the brief
    When the project manager reads what was said with the reminder's command
    Given the person then types "MINE-between no badges"
    When the lead's session is compacted
    And the project manager notes the comparison done
    And the lead gets a message, an agent's report and a notice
    Then each comes with the reminder, one short line and then the command for the brief
    When the project manager reads what was said with the reminder's command
    Then it prints "MINE-between"
    And it does not print "MINE-before"
    When the project manager notes the comparison done
    And the lead gets a message, an agent's report and a notice
    Then none comes with a reminder

  # An earlier place is noted, and stays short of the last compaction.
  Scenario: compared with no place ends the reminder, after an earlier comparison too
    Given the hooks have a planned project
    And the lead's session has a record in which the person said "MINE-before greet by first name"
    When the lead's session is compacted
    And the lead gets a message, an agent's report and a notice
    Then each comes with the reminder, one short line and then the command for the brief
    When the project manager reads what was said with the reminder's command
    And the project manager notes the comparison done
    And the lead's session is compacted
    Given the record may not be read
    When the lead gets a message, an agent's report and a notice
    Then each comes with the reminder, one short line and then the command for the brief
    When the project manager finds no record and notes the comparison done as told
    And the lead gets a message, an agent's report and a notice
    Then none comes with a reminder

  Scenario: a lost note makes the comparison due again, from the start of the session
    Given the hooks have a planned project
    And the lead's session has a record in which the person said "MINE-before greet by first name"
    When the lead's session is compacted
    Given the project and the records are noted as they are
    When the lead gets a message, an agent's report and a notice
    Then each comes with the reminder, one short line and then the command for the brief
    When the project manager reads what was said with the reminder's command
    And the project manager notes the comparison done
    And the lead gets a message, an agent's report and a notice
    Then none comes with a reminder
    When the note of the comparison is lost
    And the lead gets a message, an agent's report and a notice
    Then each comes with the reminder, one short line and then the command for the brief
    When the project manager reads what was said with the reminder's command
    Then it prints "MINE-before"

  Scenario: where there is no record, noting the comparison as the script says ends the reminder
    Given the hooks have a planned project
    And the lead's session has a record in which the person said "MINE-before greet by first name"
    And the session keeps no record
    When the lead's session is compacted
    And the lead gets a message, an agent's report and a notice
    Then each comes with the reminder, one short line and then the command for the brief
    When the project manager finds no record and notes the comparison done as told
    And the lead gets a message, an agent's report and a notice
    Then none comes with a reminder

  Scenario: one session's comparison leaves another's due
    Given the hooks have a planned project
    And the lead's session has a record in which the person said "MINE-one greet by first name"
    And a second session of the lead has a record in which the person said "MINE-two no badges"
    When the lead's session is compacted
    And the second session is compacted
    And the lead gets a message, an agent's report and a notice
    Then each comes with the reminder, one short line and then the command for the brief
    When the comparison of the first session is made and noted done
    And the second session gets a message, an agent's report and a notice
    Then each of the second session's comes with the reminder

  Scenario: a project with neither a plan nor a design page is not reminded, and one with a design page alone is
    Given the hooks have a project with no plan
    And the lead's session has a record in which the person said "MINE-greet callers by first name"
    When the lead's session is compacted
    And the lead gets a message, an agent's report and a notice
    Then none comes with a reminder
    Given the design page "arrivals" titled "Arrivals", covering "How a caller is received."
    When the lead's session is compacted
    And the lead gets a message, an agent's report and a notice
    Then each comes with the reminder, one short line and then the command for the brief

  Scenario Outline: nobody else is reminded: <who>
    Given the hooks have a planned project
    And the lead's session has a record in which the person said "MINE-greet callers by first name"
    When <other>
    And <next>
    Then none comes with a reminder
    When the lead's session is compacted
    And the lead gets a message, an agent's report and a notice
    Then each comes with the reminder, one short line and then the command for the brief

    Examples:
      | who                               | other                                       | next                                       |
      | the lead, when an agent compacted | an agent of the lead's session is compacted | the lead gets a message, an agent's report and a notice |
      | a session run as another agent    | a session run as another agent is compacted | a session run as another agent gets a message |
      | a session run as no agent         | a session run as no agent is compacted      | a session run as no agent gets a message   |
