Feature: The skill's setup step stops without Node 18 or later and says how to install it

  # The setup step is run as SKILL.md gives it: the one code span, or fenced block, under "## Set up" that
  # names ${CLAUDE_SKILL_DIR}, run in the project's folder. It has to work on native Windows without Git
  # Bash, so it is a plain node command with no shell around it: with no node it only fails.
  # Not covered here: what SKILL.md has the session tell the person when the command fails for want of
  # node. No command can show that; a person tries it in a real session.
  # "How to install it" is where to get it (nodejs.org) or a package manager's command.
  # The stand-in for an old node answers --version with its version, and runs a script with
  # process.version and process.versions.node saying that version.

  Scenario Outline: with node <version>, setup <result>
    Given a machine whose node is version "<version>"
    When setup is run as SKILL.md gives it
    Then <what happens>
    And the setup command is node, the quoted path of setup.mjs and a dot, and nothing else

    Examples:
      | version | result                                             | what happens                                              |
      | 17.9.1  | writes nothing, and says how to install Node 18    | setup stops, saying how to install Node 18 or later       |
      | 18.0.0  | goes ahead                                         | setup goes ahead                                          |
