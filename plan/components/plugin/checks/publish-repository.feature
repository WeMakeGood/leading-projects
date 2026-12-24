Feature: The public repository WeMakeGood/leading-projects starts at one commit of this tree, and Claude Code installs the plugin from it

  # For someone who has only the repository's address. What would fail them is a repository they can't read, an
  # install that doesn't work, or a session that isn't the lead. What would fail whoever publishes, and can't be
  # taken back, is history from before the first release going out with it.
  # The repository is read and installed from over https on a made-up computer with a home of its own, no ssh and
  # no credential helper, since a sign-in would also open a private repository. The install commands are taken from
  # the README it serves, under the headings that start "Install", and only "claude plugin", "cd" and
  # "git ls-remote" are run. The release is read from GitHub's API, with no sign-in too.
  # It fails until the repository is published. To see before then that it can pass, and can fail:
  #   node plan/components/plugin/checks/stand-ins/publish-repository.mjs
  # Only that run names a stand-in, by a world parameter. The Check: line passes none, so it reaches only
  # https://github.com/WeMakeGood/leading-projects.

  Scenario: main starts at one commit, tagged as a release, and nothing from before it is there
    Given the public repository, read by a computer with no GitHub sign-in
    Then main has one commit with no parent
    And that commit carries the release tag for the version its plugin.json names
    And neither that commit's message nor its release tag's is a blank left to fill
    And that release tag has a GitHub release holding its message
    And everything there starts from that commit and no other

  # Installing the plugin doesn't by itself make a session the lead: setting a project up does, with the command
  # the installed skill gives.
  Scenario: the README's install commands put the plugin into a clean Claude Code, and a session there starts as the lead
    Given the public repository, read by a computer with no GitHub sign-in
    When the commands under "Install" in the README it serves are pasted into a terminal there
    Then the plugin installed there is the release main holds
    When setup is run in an empty project there
    Then a new session there starts as the lead
