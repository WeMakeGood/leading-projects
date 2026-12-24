Feature: Setup writes a rules file that has a session without the plugin offer to install it, and says when git won't share it or the settings

  # The note is .claude/rules/leading-projects.md. It is held to what a newcomer's session needs from it, not to
  # its sentences: the statement's own words, the install command and the names of the files it goes by.
  # A warning names the file and says teammates won't get it.
  # Not covered here: that a model acts on the note, or that the note claims nothing false about the lead. A
  # person tries the first. The second is wording that a command can't judge.
  # Nor SKILL.md's wording, which the architect reads and a real session tries after the build. A check that an
  # instruction file holds a sentence is cut by the design.
  # That a session is given the note is shown with real sessions in setup.feature.

  Scenario: the note has a newcomer's session say the plugin is missing and offer the command
    Given the plugin's plugin.json names the repository "https://git.example.invalid/made-up/leading-projects"
    When that plugin's setup is run in the project
    Then the run exits 0
    And the note holds "claude plugin install leading-projects --marketplace https://git.example.invalid/made-up/leading-projects --scope project"
    And the note has a session without the plugin say it isn't installed, offer to install it and ask for a new session
    And the note has only a session that can start agents, none of them the plugin's, take the plugin to be missing
    And the note has that session do what was asked as usual, and open the message that ends its first turn with the notice
    And the note says it is for Claude Code, where the plan is, and which agents show the plugin is there
    And the note heeds the shared settings, or a person's own, that turn the plugin off
    And the note has no paths front matter
    And nothing in the project says where the plugin was installed from
    And no CLAUDE.md or AGENTS.md has been made
    And each of these is named on a line that says how to undo it:
      | .claude/rules/leading-projects.md |

  Scenario: a note that is there is left as it is
    Given the plugin's plugin.json names the repository "https://git.example.invalid/made-up/leading-projects"
    And the project already has these files, none of them like its form:
      | .claude/rules/leading-projects.md |
    When that plugin's setup is run in the project
    Then the run exits 0
    And those files are byte for byte as they were

  Scenario: where a link takes .claude/rules out of the project, no note is written there, and setup says so
    Given the plugin's plugin.json names the repository "https://git.example.invalid/made-up/leading-projects"
    And a link takes ".claude/rules" out of the project, to a folder shared with others
    When that plugin's setup is run in the project
    Then the run exits 0
    And the shared folder is as it was
    And a line of the output says the note was not written, because of the link
    And the plan has been written

  Scenario: where git ignores .claude/, setup says teammates get neither file, and leaves the ignore file
    Given the plugin's plugin.json names the repository "https://git.example.invalid/made-up/leading-projects"
    And the project is a git repository that ignores:
      """
      .claude/
      """
    When that plugin's setup is run in the project
    Then the run exits 0
    And a line of the output says teammates won't get ".claude/settings.json"
    And a line of the output says teammates won't get ".claude/rules/leading-projects.md"
    And the ignore file is as it was
