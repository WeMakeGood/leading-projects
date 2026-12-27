Feature: setup.mjs makes a project ready for the plugin beside what is already there

  # The plugin is installed, as a person installs it, from a made-up public repository served on this machine,
  # laid out as publishing lays it out, with that address as the repository in plugin.json. Setup is run from
  # the installed copy, by the command SKILL.md gives. Sessions are real `claude` sessions against a stand-in
  # server, at no cost. A session is the lead when it is sent the lead's file, whatever its header says.
  # Each computer has its own HOME and Claude settings folder.
  # The note is .claude/rules/leading-projects.md, and a session is known to be given it by the address in it.
  # The compaction window is asked of the installed `claude`, with its own /autocompact command and no model.
  # Not covered here: that a model on a new clone acts on the note. The command is run for it.

  Scenario: in a project with its own settings, instructions and agents, a new session starts as the lead, and nothing that was there has changed
    Given a computer with the plugin installed from its public address
    And a project there with its own settings, instructions, agents, skills and hooks, and no agent set
    When setup is run in it
    Then a new session there starts as the lead
    And that session is given its CLAUDE.md and the note
    And nothing that was there has changed

  # Claude Code gives a project that has no CLAUDE.md its AGENTS.md files instead, the one at its top from the
  # start and one in a folder once a file there is read. Nothing setup writes may stop either.
  Scenario: in a project whose instructions are in AGENTS.md, the lead is still given them, and the note
    Given a computer with the plugin installed from its public address
    And a project there whose instructions are in AGENTS.md, at its top and in a folder
    When setup is run in it
    Then a new session there starts as the lead
    And that session, reading a file in the folder, is given both instructions and the note
    And nothing that was there has changed

  Scenario: a clone on a computer without the plugin starts as the lead once the note's command has been run
    Given a computer with the plugin installed from its public address
    And setup is run in an empty project there
    And the project is committed and cloned to a computer without the plugin
    Then a new session there is an ordinary one, and is given the note
    And the clone has the folder for design pages, holding none, and the blank form for one
    And Claude Code there takes a compaction window of "700k" from the project's settings
    When the install command in the note is run in the clone
    Then a new session there starts as the lead
