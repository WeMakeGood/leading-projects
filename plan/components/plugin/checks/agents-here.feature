Feature: This repository's settings and CLAUDE.md start its sessions as the plugin's lead, with no agent copies

  # Real `claude` sessions against a stand-in server on this machine, at no cost, in a copy of this repository
  # that holds what a clone holds of .claude/, CLAUDE.md, plugin/ and the plan's lists and checks.
  # The copy has its own HOME and Claude settings folder. It is trusted and has one session first,
  # because a clone starts as the lead from the second session.
  # Time limit: a session answers in seconds, and is stopped after 60 s so that a hung one can't block the run.

  Scenario: a new session starts as the plugin's lead, and a researcher it starts is refused a change to a check file
    Given a trusted copy of this repository, past its first session, on a machine where the person has an agent of their own named lead
    When a new session starts there, and its lead starts a researcher that writes a prototype's note and then a check file
    Then the session is the plugin's lead, on Opus at high effort
    And the repository has no .claude/agents/
    And the researcher's note is written
    And its change to the check file is refused, naming the verifier
