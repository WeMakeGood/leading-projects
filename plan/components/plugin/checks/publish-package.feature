Feature: The plugin's README.md, LICENSE and manifests say what it does, what it needs and how it is licensed

  # For someone who has never heard of the plugin, and someone who cloned a project set up with it. What would
  # fail them is a command in the README that doesn't work, a plugin that doesn't install from its own
  # marketplace, or no licence. So the README's commands are taken out of it and pasted, as they stand, on a
  # made-up computer with nothing installed. Only where git goes is changed: the public address,
  # https://github.com/WeMakeGood/leading-projects, is answered by a made-up repository on this machine, holding
  # this plugin and marketplace file as made-up releases, tagged as publishing tags them. Nothing else can be
  # reached, so a command that names any other address fails.
  # A set-up project holds what setup really writes there. Its folder is trusted, as it is once the person has
  # opened Claude Code in it, and Claude Code then reads the project's marketplace when it installs.
  # The README gives the commands in code blocks under headings that start "Install", "Update", "Go back" and
  # "Remove" (or "Uninstall"). The command for a clone and the one that turns the plugin off for one person are
  # as the definition words them, under any heading. A go-back command writes the release as
  # leading-projects--v{version}.
  # The plugin looked at is plugin/, or the one LP_PLUGIN_UNDER_TEST names; the README, LICENSE and the
  # marketplace file are looked for in the folder that holds it.
  # How the README reads, and what else it says, is a person's to judge: the statement's Try.

  Scenario: the README's install commands put the plugin on a computer that never had it
    Given release 0.0.1 is published
    And a computer without the plugin
    When the commands under "Install" in the README are pasted into a terminal there
    Then the plugin installed there is release 0.0.1
    And a session in another folder there has the plugin's lead to start

  # A teammate may run it after opening Claude Code in the folder, which then reads the project's marketplace.
  Scenario: the command for a clone makes a session there the lead, and leaves the team's settings alone
    Given release 0.0.1 is published
    And a computer without the plugin, holding a clone of a set-up project, its folder trusted
    When the README's command for a clone is run in the project folder
    Then the plugin installed there is release 0.0.1
    And the project's shared settings hold what they held
    And a new session in the project folder starts as the lead, on release 0.0.1

  Scenario: the README's update commands bring the new release to someone who installed by the command for a clone
    Given release 0.0.1 is published
    And a computer with the plugin installed by the command for a clone
    And release 0.0.2 is published
    When the commands under "Update" in the README are pasted into a terminal there
    Then the plugin installed there is release 0.0.2

  # Pasted where the person is when a release lets them down: in the project. `claude plugin marketplace remove`
  # run there takes the plugin out of the team's shared settings.
  Scenario: the README's go-back commands, pasted in a set-up project, put the earlier release there
    Given release 0.0.1 is published
    And release 0.0.2 is published
    And a computer with the plugin installed by the command for a clone
    When the commands under "Go back" in the README are pasted into a terminal there, naming release 0.0.1
    Then they listed releases 0.0.1 and 0.0.2
    And the plugin installed there is release 0.0.1
    And the project's shared settings hold what they held
    And a new session in the project folder starts as the lead, on release 0.0.1
    And the README says under "Go back" how to return to the latest
    When the way back to the latest that the README gives is taken
    Then the plugin installed there is release 0.0.2
    And the project's shared settings hold what they held

  # Pasted in the project too, for the same reason as going back.
  Scenario: the README's removal commands, pasted in a set-up project, take the plugin off the computer alone
    Given release 0.0.1 is published
    And a computer with the plugin installed by the command for a clone
    When the commands under "Remove" in the README are pasted into a terminal there
    Then the plugin is no longer installed there
    And the project's shared settings hold what they held

  Scenario: the README's command turns it off for one person in a team's project
    Given release 0.0.1 is published
    And a computer with the plugin installed by the command for a clone
    When the README's command for turning it off for yourself is run in the project folder
    Then a new session in the project folder is an ordinary one
    And the project's shared settings hold what they held

  Scenario: there is one README, and it gives no command that is not tried above
    Then the one README is at the top of the repository, with none in plugin/
    And every claude command in the README is one the scenarios above run

  # An install gets only the plugin folder, and GitHub reads a licence at the top, so the text is in both. A link
  # in place of either would reach a Windows install as the words of its target.
  Scenario: the manifests say what it is, who by and where from, and the whole licence is at the top and in the plugin
    Then plugin.json's description is not left blank
    And its author is "Make Good" at "https://wemakegood.org"
    And its homepage and its repository are "https://github.com/WeMakeGood/leading-projects"
    And its license is "Apache-2.0"
    And the marketplace's owner is named "Make Good", with no email
    And the one marketplace file is at the top and lists "./plugin"
    And the marketplace's own description and the plugin's entry there say "Needs Node 18 or later and git on `PATH` (on Windows, Git for Windows)"
    And LICENSE at the top and in the plugin both hold the full terms of Apache-2.0
    And the two are the same, byte for byte, and neither is a link

  Scenario Outline: claude plugin validate --strict passes on <what>
    Then "claude plugin validate --strict" passes on <what>

    Examples:
      | what           |
      | the repository |
      | the plugin     |
