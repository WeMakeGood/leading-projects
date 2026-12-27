Feature: The hook tells a starting lead what is new in the plugin since the version last seen in the project

  # A copy of the plugin is run, with a made-up version and made-up notes, so that raising the real version or
  # changing the real notes breaks nothing. The section for a version holds "[news {version}]" and
  # "[do {version}]", and the notes have no section newer than the version the copy is at. The projects are made
  # by setup and have no plan/TASKS.md, so that any text at a start is what this hook gives. Each start of a
  # session is a session of its own.

  Background:
    Given a copy of the plugin whose notes have sections for "0.11.0; 0.10.0; 0.9.0; 0.8.0; 0.2.0"

  # 0.10.0 is newer than 0.9.0 as a number and older as a word.
  Scenario: someone who skipped a version is told of every change since theirs, once
    Given a project set up with every form
    And the plugin is at version "0.8.0"
    When a new session of the lead starts
    Then it is told nothing
    When the plugin is at version "0.10.0"
    And a new session of the lead starts
    Then the lead is told the changes of "0.10.0; 0.9.0", newest first, and no others
    And it is told to tell the person in its opening
    And nothing is said of running setup again
    When a new session of the lead starts
    Then it is told nothing
    # A fix that needs no telling has no section.
    When the plugin is at version "0.10.1"
    And a new session of the lead starts
    Then it is told nothing
    When the plugin is at version "0.11.0"
    And a new session of the lead starts
    Then the lead is told the changes of "0.11.0", newest first, and no others
    When the plugin is at version "0.9.0"
    And a new session of the lead starts
    Then it is told nothing

  Scenario Outline: a project an earlier version set up, without <form>, is given every section and told to run setup again
    Given a project set up by an earlier version, without the form "<form>"
    And the plugin is at version "0.10.0"
    When a new session of the lead starts, from "clear"
    Then the lead is told the changes of "0.10.0; 0.9.0; 0.8.0; 0.2.0", newest first, and no others
    And it is told to tell the person in its opening
    And it is told that the project needs setup run again, and to offer to have it done
    When a new session of the lead starts
    Then it is told nothing
    When the plugin is at version "0.11.0"
    And a new session of the lead starts
    Then the lead is told the changes of "0.11.0", newest first, and no others
    And it is told that the project needs setup run again, and to offer to have it done

    Examples:
      | form        |
      | design.md   |
      | question.md |

  Scenario Outline: someone new is told nothing, and is told of the next change: <project>
    Given <project>
    And the plugin is at version "0.9.0"
    When a new session of the lead starts
    Then it is told nothing
    When a new session of the lead starts
    Then it is told nothing
    When the plugin is at version "0.10.0"
    And a new session of the lead starts
    Then the lead is told the changes of "0.10.0", newest first, and no others
    And nothing is said of running setup again

    Examples:
      | project                                                              |
      | a project set up with every form, one of them changed by the project |
      | a project with a plan folder and no folder of forms                  |

  Scenario: a project with no plan folder is told nothing
    Given the hooks have a project with no plan
    And the plugin is at version "0.9.0"
    When a new session of the lead starts
    Then it is told nothing
    When the plugin is at version "0.10.0"
    And a new session of the lead starts
    Then it is told nothing

  Scenario: only the start of the lead's own session is told, and no other start uses the news up
    Given a project set up with every form
    And the plugin is at version "0.9.0"
    When a new session of the lead starts
    And the plugin is at version "0.10.0"
    And the agent "leading-projects:builder" starts
    Then it is told nothing
    When a session run as another agent starts
    Then it is told nothing
    When a session run as no agent starts
    Then it is told nothing
    When the lead's session starts again after a compaction
    Then it is told nothing
    When an agent of the lead's session starts again after a compaction
    Then it is told nothing
    When a new session of the lead starts, from "resume"
    Then the lead is told the changes of "0.10.0", newest first, and no others

  Scenario: what was last seen is kept for each project in a small file of the plugin's data folder, and stays there
    Given two projects, each set up with every form
    And the plugin is at version "0.9.0"
    When a new session of the lead starts in each project
    Then the plugin's data folder holds a small file for each project, with "0.9.0" and nothing that names the project
    And no file of either project has changed
    # What the hooks keep of a session is dropped after a week, when an agent starts.
    When everything in the plugin's data folder is 100 days old
    And the agent "leading-projects:builder" starts
    And the plugin is at version "0.10.0"
    Then a new session of the lead in each project is told the changes of "0.10.0", and the next one nothing
    And the plugin's data folder holds a small file for each project, with "0.10.0" and nothing that names the project

  Scenario Outline: notes too long for Claude Code's limit are cut, saying where the rest is: <notes>
    Given the notes are instead <notes>
    And a project set up by an earlier version, without the form "design.md"
    And the plugin is at version "0.12.0"
    When a new session of the lead starts
    Then every text given at that start is within 10000 characters
    And the newest section is given, at least <least> in all, newest first, with none passed over
    And it names whats-new.md for the rest
    And it is told to tell the person in its opening
    And it is told that the project needs setup run again, and to offer to have it done

    Examples:
      | notes                                | least |
      | twelve sections of 1500 characters   | 4     |
      | a newest section of 30000 characters | 1     |

  Scenario: a hook that can't read the notes says so, lets the session start and tells them once it can
    Given a project set up with every form
    And the plugin is at version "0.9.0"
    When a new session of the lead starts
    And the plugin is at version "0.10.0"
    And the plugin's notes cannot be read
    And a new session of the lead starts
    Then the hooks let it through, warning which hook failed and why
    When the plugin's notes can be read again
    And a new session of the lead starts
    Then the lead is told the changes of "0.10.0", newest first, and no others

  # hooks-before-news.json is what a session loaded before this was built, and it can run the new script.
  Scenario: a session with a hooks.json older than the script has no failure, and the news is told once
    Given a project set up with every form
    And the plugin is at version "0.9.0"
    When a new session of the lead starts
    And the plugin is at version "0.10.0"
    And a session that has the hooks.json from before starts, is cleared and is resumed
    And a new session of the lead starts
    Then in all of those starts the lead was told the changes of "0.10.0" just once, and nothing failed

  Scenario: the plugin's own notes head each section with a version alone, newest first, none newer than the plugin
    Then each "##" heading of the plugin's own whats-new.md is a version alone, newest first
    And none of them is newer than the version of the plugin's own plugin.json
    And among them are "0.5.0; 0.4.0"
