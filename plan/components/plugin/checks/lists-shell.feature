Feature: tasks.mjs runs checks on Windows in Git for Windows' sh, and setup says when there is none

  # THERE IS NO WINDOWS MACHINE BEHIND THESE CHECKS. The script is told from outside it that it is on Windows,
  # and finds only stand-ins on a made-up machine (steps/windows.mjs). A pass means the script does what we think
  # Windows needs, not that it works there: the probe in plan/research/checks-on-windows/ is for that.
  # A stand-in shell is this machine's sh, and tells a check which one it runs in. "Git" is a default install,
  # with git on PATH and sh off it. lp-grep stands for grep: a tool found only in Git's own folders.

  Scenario Outline: a check runs in the first shell there is: <machine>
    Given a project with these boxes:
      | box          | key  | check                                        |
      | A bell rings | bell | <needs> && echo "$STAND_IN_SHELL" >> "$LP_LOG" |
    And a stand-in Windows machine with "<machine>"
    When check is run on "A bell rings"
    Then the run exits 0
    And the checks ran in the shell "<shell>"
    And the ticked boxes are "A bell rings"

    Examples:
      | machine                                                   | shell       | needs   |
      | Git; sh on PATH; the shell setting                        | the setting | true    |
      | Git                                                       | Git         | lp-grep |
      | Git; the shell setting naming a program that runs nothing | Git         | lp-grep |

  # The machine has a bash on PATH, as Windows has one that starts WSL, and nothing else. "Visitors sign in" is
  # ticked over an open box, which a run with a shell would clear.
  Scenario: with no shell, nothing is run, ticked or cleared, and it says what to install
    Given a project with these boxes:
      | box                | under            | key    | ticked | try               |
      | Visitors sign in   |                  | signin | x      |                   |
      | A name is recorded | Visitors sign in | name   |        |                   |
      | A badge is printed |                  | badge  | x      |                   |
      | A host is told     |                  | host   |        | wait for the note |
    And a stand-in Windows machine with "bash on PATH"
    When a plain check is run
    Then no check ran
    And no file in the project has changed
    And the output says to install Git for Windows
    And the run fails

  Scenario: with no shell, report still shows the boxes, and says what to install
    Given a project with these boxes:
      | box                | key   | ticked | try               |
      | A badge is printed | badge | x      |                   |
      | A host is told     | host  |        | wait for the note |
    And a stand-in Windows machine with "bash on PATH"
    When report is run
    Then the run exits 0
    And report shows, in this order:
      | box                | tick |
      | A badge is printed | x    |
      | A host is told     |      |
    And no check ran
    And no file in the project has changed
    And the output says to install Git for Windows

  Scenario: with no shell, setup says what to install, and does the rest of its work
    Given a stand-in Windows machine with "bash on PATH; the shell setting naming a program that runs nothing"
    When setup is run on that machine
    Then the run exits 0
    And setup has done the rest of its work
    And the output says to install Git for Windows
