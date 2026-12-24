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
        "effortLevel": "high"
      }
      """
    And nothing in the project says where the plugin was installed from
    And each of these is named on a line that says how to undo it:
      | enabledPlugins         |
      | extraKnownMarketplaces |
      | agent                  |
      | effortLevel            |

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

  # Its effortLevel is its own, and no agent of its own stands in the way of setup adding one.
  Scenario: a project with other settings keeps them all, and gets only the entries it lacks
    Given the plugin's plugin.json names the repository "https://git.example.invalid/made-up/leading-projects"
    And the project's shared settings are:
      """
      {
        "effortLevel": "low",
        "env": { "MADE_UP_PORT": "4100" },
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
        "permissions": { "allow": ["Bash(made-up-build:*)"] },
        "enabledPlugins": { "harbour-tools@made-up-market": true, "leading-projects@leading-projects": true },
        "extraKnownMarketplaces": {
          "made-up-market": { "source": { "source": "git", "url": "https://git.example.invalid/harbour" } },
          "leading-projects": { "source": { "source": "git", "url": "https://git.example.invalid/made-up/leading-projects" } }
        },
        "agent": "leading-projects:lead"
      }
      """

  # effortLevel is there for the lead's sake: another agent would run at it, and cost more, for nothing.
  Scenario: where the person's own settings name another agent, no effortLevel is added
    Given the plugin's plugin.json names the repository "https://git.example.invalid/made-up/leading-projects"
    And the project's local settings are:
      """
      { "agent": "desk-helper" }
      """
    When that plugin's setup is run in the project
    Then the run exits 0
    And the shared settings have no effortLevel, and no line says one was added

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
