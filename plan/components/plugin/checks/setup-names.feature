Feature: Setup names what of the project's own would act, or stop applying, once sessions start as the plugin's lead

  # A project keeps these, as Claude Code's documentation gives them: settings in .claude/settings.json and
  # .claude/settings.local.json (the local file over the shared one), agents in .claude/agents/ and its
  # subfolders, skills in .claude/skills/{name}/SKILL.md, commands, which are skills too, in
  # .claude/commands/, hooks under "hooks" in either settings file, and MCP servers under "mcpServers" in
  # .mcp.json.
  # A setting is named on a line with its key and the value the project has. A hook is named on a line with
  # its event and what it runs. An agent, skill, command or server is named by its name.
  # What setup says of a model, a server or a script is said on the line that names it, or on that line and the
  # unindented line it sits under.

  Scenario: each setting that differs from what the plugin needs is named, in either settings file
    Given a project with its own settings, agents, skills, commands and hooks
    When setup is run in the project
    Then the run exits 0
    And a line of the output names each of these:
      | agent          | desk-helper |
      | agent          | night-clerk |
      | effortLevel    | low         |
      | enabledPlugins | false       |
      | disableAllHooks | true       |

  Scenario: each of the project's own agents, skills, commands and hooks is named, and left as it is
    Given a project with its own settings, agents, skills, commands and hooks
    When setup is run in the project
    Then the run exits 0
    And the output shows "lamp-keeper"
    And the output shows "porter-of-keys"
    And the output shows "tide-tables"
    And the output shows "ring-the-bell"
    And a line of the output names each of these:
      | PreToolUse | count-the-boats.sh      |
      | PreToolUse | sweep-the-quay.sh       |
      | Stop       | close-the-harbour.mjs   |
    And each file the project had under ".claude", but for its shared settings, is byte for byte as it was
    And each setting its shared settings had still has the value it had

  # A server's settings can hold a key, so a server is named and nothing else of it is shown.
  Scenario: each server in .mcp.json is named, with who of the plugin's can call it, and a model that is set
    Given a project with its own settings, agents, skills, commands and hooks
    And its ".claude/settings.json" also sets the model "made-up-small"
    And its ".claude/settings.local.json" also sets the model "made-up-large"
    And its .mcp.json lists the servers "harbour-log" and "bell-rota"
    When setup is run in the project
    Then the run exits 0
    And the output says the plugin's agents use their own model, not "made-up-small"
    And the output says the plugin's agents use their own model, not "made-up-large"
    And the output says the researcher, builder and verifier can call the server "harbour-log", and the lead can't
    And the output says the researcher, builder and verifier can call the server "bell-rota", and the lead can't
    And the output names the permissions.deny rule that blocks one for every session
    And no line says the plugin's agents can't call them
    And the output does not show "made-up-secret"
    And the .mcp.json is as it was

  Scenario: an .mcp.json that can't be read doesn't stop setup, which says it couldn't list the servers
    Given a project with its own settings, agents, skills, commands and hooks
    And the project's .mcp.json is:
      """
      { // a made-up note
      }
      """
    When setup is run in the project
    Then the run exits 0
    And the output shows "lamp-keeper"
    And a line of the output names each of these:
      | Stop | close-the-harbour.mjs |
    And the output says it couldn't list the servers
    And no line says the plugin's agents can't call them
    And the .mcp.json is as it was

  # A person's own settings file that names no agent changes nothing about which sessions start as the lead.
  Scenario: where sessions will start as the lead, it says scripts do too, and what an ordinary one keeps
    Given the project's local settings are:
      """
      { "permissions": { "allow": ["Bash(made-up-build:*)"] } }
      """
    When setup is run in the project
    Then the run exits 0
    And the output says sessions started by scripts start as the lead, and that "--agent claude" gives an ordinary one
    And the output says the effortLevel setup set still applies to a script's session
