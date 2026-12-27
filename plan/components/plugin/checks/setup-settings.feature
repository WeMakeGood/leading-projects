Feature: Setup enables the plugin and starts sessions as the lead, each only where it isn't set

  # Setup is run from a copy of the plugin in a folder of its own, which the settings folder records as added
  # from another address than its plugin.json names: neither may reach the project.
  # A printed line that says the lead or the plugin is set, or that sessions start as the lead, when that isn't
  # so, has to say the value that stops it, or "not".
  # The note setup writes for a session without the plugin is another statement's, in setup-note.feature.
  # Claude Code reads a github.com address given to --marketplace as ending in .git, so settings without it
  # refuse a clone's install command; publish-package.feature holds that. Another host's address is written as
  # plugin.json has it, which the scenarios naming git.example.invalid hold.
  # Not covered here: SKILL.md's wording, which the architect reads and a real session tries after the build. A
  # check that an instruction file holds a sentence is cut by the design.
  # The compaction size reaches every session in the folder, so the line that adds it has to say what it affects
  # and how a person gets their own back. That Claude Code reads the key setup writes is in setup.feature.

  Scenario: an empty project gets every setting, with the address plugin.json names
    Given the plugin's plugin.json names the repository "https://git.example.invalid/made-up/leading-projects"
    When that plugin's setup is run in the project
    Then the run exits 0
    And the shared settings are exactly:
      """
      {
        "enabledPlugins": { "leading-projects@leading-projects": true },
        "extraKnownMarketplaces": { "leading-projects": { "source": { "source": "git", "url": "https://git.example.invalid/made-up/leading-projects" } } },
        "agent": "leading-projects:lead",
        "effortLevel": "high",
        "autoCompactWindow": 700000
      }
      """
    And nothing in the project says where the plugin was installed from
    And each of these is named on a line that says how to undo it:
      | enabledPlugins         |
      | extraKnownMarketplaces |
      | agent                  |
      | effortLevel            |
      | autoCompactWindow      |
    And the line that adds autoCompactWindow says what it affects and how a person gets their own back

  Scenario: a project with its own value for each keeps them, and is told what they are
    Given the plugin's plugin.json names the repository "https://git.example.invalid/made-up/leading-projects"
    And the project's shared settings are:
      """
      {
          "agent": "desk-helper",
          "effortLevel": "low",
          "enabledPlugins": { "leading-projects@leading-projects": false, "harbour-tools@made-up-market": true },
          "extraKnownMarketplaces": { "leading-projects": { "source": { "source": "git", "url": "https://git.example.invalid/their-own-copy" } } }
      }
      """
    When that plugin's setup is run in the project
    Then the run exits 0
    And the shared settings are byte for byte as they were
    And no line says the lead is set, as the project has another agent
    And no line says the plugin is set, as the project has it set to false
    And a line of the output names each of these:
      | agent                  | desk-helper                                 |
      | effortLevel            | low                                         |
      | enabledPlugins         | false                                       |
      | extraKnownMarketplaces | https://git.example.invalid/their-own-copy  |

  # A size in any of the three forms is the project's own choice. A second one beside it would change what
  # some session uses, or say the plugin set a size that isn't the one in use.
  Scenario Outline: a compaction size the project set as <form> stays, is reported, and none is added
    Given the plugin's plugin.json names the repository "https://git.example.invalid/made-up/leading-projects"
    And the project's shared settings are:
      """
      { <own> }
      """
    When that plugin's setup is run in the project
    Then the run exits 0
    And the shared settings are exactly:
      """
      {
        <own>,
        "enabledPlugins": { "leading-projects@leading-projects": true },
        "extraKnownMarketplaces": { "leading-projects": { "source": { "source": "git", "url": "https://git.example.invalid/made-up/leading-projects" } } },
        "agent": "leading-projects:lead",
        "effortLevel": "high"
      }
      """
    And a line of the output names each of these:
      | <key> | <size> |
    And no line says autoCompactWindow was added

    Examples:
      | form             | key                             | size   | own                                                                                                                             |
      | the top key      | autoCompactWindow               | 250000 | "autoCompactWindow": 250000                                                                                                     |
      | one model's key  | autoCompactWindow               | 350000 | "modelSettings": { "claude-made-up-one": { "madeUp": true }, "claude-made-up-two": { "autoCompactWindow": 350000 } }           |
      | the env variable | CLAUDE_CODE_AUTO_COMPACT_WINDOW | 300000 | "env": { "CLAUDE_CODE_AUTO_COMPACT_WINDOW": "300000" }                                                                          |

  Scenario: a size in the person's own settings is theirs alone, so the project still gets one
    Given the plugin's plugin.json names the repository "https://git.example.invalid/made-up/leading-projects"
    And the project's local settings are:
      """
      { "autoCompactWindow": 500000, "env": { "CLAUDE_CODE_AUTO_COMPACT_WINDOW": "500000" } }
      """
    When that plugin's setup is run in the project
    Then the run exits 0
    And the shared settings have an autoCompactWindow of 700000
    And the local settings are as they were

  Scenario: a project set up before there was a compaction size gets that, and nothing else
    Given the plugin's plugin.json names the repository "https://git.example.invalid/made-up/leading-projects"
    And the project's shared settings are:
      """
      {
        "enabledPlugins": { "leading-projects@leading-projects": true },
        "extraKnownMarketplaces": { "leading-projects": { "source": { "source": "git", "url": "https://git.example.invalid/made-up/leading-projects" } } },
        "agent": "leading-projects:lead",
        "effortLevel": "high"
      }
      """
    When that plugin's setup is run in the project
    Then the run exits 0
    And the shared settings are exactly:
      """
      {
        "enabledPlugins": { "leading-projects@leading-projects": true },
        "extraKnownMarketplaces": { "leading-projects": { "source": { "source": "git", "url": "https://git.example.invalid/made-up/leading-projects" } } },
        "agent": "leading-projects:lead",
        "effortLevel": "high",
        "autoCompactWindow": 700000
      }
      """

  # Its effortLevel is its own, and no agent of its own stands in the way of setup adding one. Its env and
  # modelSettings hold no compaction size, so it gets one.
  Scenario: a project with other settings keeps them all, and gets only the entries it lacks
    Given the plugin's plugin.json names the repository "https://git.example.invalid/made-up/leading-projects"
    And the project's shared settings are:
      """
      {
        "effortLevel": "low",
        "env": { "MADE_UP_PORT": "4100" },
        "modelSettings": { "claude-made-up-one": { "madeUp": true } },
        "permissions": { "allow": ["Bash(made-up-build:*)"] },
        "enabledPlugins": { "harbour-tools@made-up-market": true },
        "extraKnownMarketplaces": { "made-up-market": { "source": { "source": "git", "url": "https://git.example.invalid/harbour" } } }
      }
      """
    When that plugin's setup is run in the project
    Then the run exits 0
    And the shared settings are exactly:
      """
      {
        "effortLevel": "low",
        "env": { "MADE_UP_PORT": "4100" },
        "modelSettings": { "claude-made-up-one": { "madeUp": true } },
        "permissions": { "allow": ["Bash(made-up-build:*)"] },
        "enabledPlugins": { "harbour-tools@made-up-market": true, "leading-projects@leading-projects": true },
        "extraKnownMarketplaces": {
          "made-up-market": { "source": { "source": "git", "url": "https://git.example.invalid/harbour" } },
          "leading-projects": { "source": { "source": "git", "url": "https://git.example.invalid/made-up/leading-projects" } }
        },
        "agent": "leading-projects:lead",
        "autoCompactWindow": 700000
      }
      """

  # effortLevel is there for the lead's sake: another agent would run at it, and cost more, for nothing. The
  # compaction size goes with it. Where the shared settings name the other agent, the second scenario holds them
  # byte for byte.
  Scenario: where the person's own settings name another agent, no effortLevel or autoCompactWindow is added
    Given the plugin's plugin.json names the repository "https://git.example.invalid/made-up/leading-projects"
    And the project's local settings are:
      """
      { "agent": "desk-helper" }
      """
    When that plugin's setup is run in the project
    Then the run exits 0
    And the shared settings have no effortLevel, and no line says one was added
    And the shared settings have no autoCompactWindow, and no line says one was added

  Scenario: shared settings that aren't plain JSON are left untouched, and setup says so and does the rest
    Given the plugin's plugin.json names the repository "https://git.example.invalid/made-up/leading-projects"
    And the project's shared settings are:
      """
      {
        // a made-up note
        "agent": "desk-helper",
      }
      """
    When that plugin's setup is run in the project
    Then the run exits 0
    And the shared settings are byte for byte as they were
    And a line of the output says ".claude/settings.json" isn't plain JSON and was left as it was
    And no line says the lead is set, as the project has another agent
    And the plan has been written
    And the note holds "leading-projects:"

  # The shared folder's path begins with the project's own, so that telling them apart takes more than that.
  Scenario: where a link takes .claude out of the project, no settings are written there, and setup says so
    Given the plugin's plugin.json names the repository "https://git.example.invalid/made-up/leading-projects"
    And a link takes ".claude" out of the project, to a folder shared with others
    When that plugin's setup is run in the project
    Then the run exits 0
    And the shared folder is as it was
    And a line of the output says the settings were not written, because of the link
    And the plan has been written
