Feature: The hook refuses an agent's edit that ticks a box, and names the way through

  # The project manager may write these lists, so only the rule about ticks is in play. Those under
  # plan/research/ are the researcher's.
  # The rule holds for the project's own lists: plan/TASKS.md and those under plan/components/,
  # in the project and in every git worktree of it.
  # In the component's list "A name is recorded" is ticked and every other box is open.

  Background:
    Given the hooks have a planned project

  Scenario Outline: an edit of a list that <does> is refused
    When the hooks see "project-manager" edit "plan/components/desk/TASKS.md", replacing "<from>" with "<to>"
    Then the hooks refuse the tick, saying that a check ticks a box and how to run one

    Examples:
      | does                       | from                    | to                                                                             |
      | ticks an open box          | [ ] [A badge is printed | [x] [A badge is printed                                                        |
      | adds a line already ticked | - [ ] [Visitors sign in | - [x] [A clock is shown](README.md#a-clock-is-shown)\n- [ ] [Visitors sign in |

  # PowerShell reads a backtick in double quotes as its own escape, so the command names the statement without
  # them, as tasks.mjs does. No PowerShell runs here.
  Scenario: the command the refusal gives names the statement without its backticks, and sh runs nothing in it
    Given a project with these boxes:
      | box                                        | key |
      | The desk's `log.csv` keeps each name       | log |
      | A badge says "$(touch injected-one)" aloud | odd |
    When the hooks see "project-manager" edit "plan/TASKS.md", replacing "[ ] [The desk's" with "[x] [The desk's"
    Then the refusal gives the command check with the statement "The desk's log.csv keeps each name"
    When the command the refusal gives is run in sh from the project's folder
    Then only the check keyed "log" ran
    And the ticked boxes are "The desk's `log.csv` keeps each name; A name is recorded"
    When the hooks see "project-manager" edit "plan/TASKS.md", replacing "[ ] [A badge says" with "[x] [A badge says"
    And the command the refusal gives is run in sh from the project's folder
    Then nothing inside the statement was run by the shell
    And only the check keyed "odd" ran

  Scenario: a Write that ticks one box and unticks another, so the count is the same, is refused
    When the hooks see "project-manager" write "plan/components/desk/TASKS.md" holding:
      """
      # desk

      - [ ] [Visitors sign in](README.md#visitors-sign-in)
        - [ ] [A name is recorded](README.md#a-name-is-recorded)
        - [x] [A badge is printed](README.md#a-badge-is-printed)
        - [ ] [A host is told](README.md#a-host-is-told)
      """
    Then the hooks refuse the tick, saying that a check ticks a box and how to run one

  Scenario: a Write of a new list with a ticked box is refused
    When the hooks see "project-manager" write "plan/components/wall/TASKS.md" holding:
      """
      # wall

      - [ ] [A screen shows it](README.md#a-screen-shows-it)
      - [x] [A clock is shown](README.md#a-clock-is-shown)
      """
    Then the hooks refuse the tick, saying that a check ticks a box and how to run one

  Scenario: an edit that rewords a ticked line is allowed
    When the hooks see "project-manager" edit "plan/components/desk/TASKS.md", replacing "[x] [A name is recorded" with "[x] [A visitor's name is recorded"
    Then the hooks let it through

  # A prototype's sample plan ticks no box on the project's list.
  Scenario: a sample list with ticked boxes under plan/research/ is allowed
    When the hooks see "researcher" write "plan/research/try/sample/plan/components/a/TASKS.md" holding:
      """
      # sample

      - [x] [A clock is shown](README.md#a-clock-is-shown)
      """
    Then the hooks let it through

  # A tick made in a worktree comes into the project with the merge.
  Scenario: a tick in a git worktree of the project is refused
    Given the project is in git, with a worktree at ".claude/worktrees/agent"
    When the hooks see "project-manager" edit ".claude/worktrees/agent/plan/components/desk/TASKS.md", replacing "[ ] [A badge is printed" with "[x] [A badge is printed"
    Then the hooks refuse the tick, saying that a check ticks a box and how to run one

  Scenario: in a project that is a folder of its repository, a tick in a worktree is refused
    Given the project is the folder "app" of its repository
    And the project is in git, with a worktree at "../../tree"
    When the hooks see "project-manager" edit "../../tree/app/plan/components/desk/TASKS.md", replacing "[ ] [A badge is printed" with "[x] [A badge is printed"
    Then the hooks refuse the tick, saying that a check ticks a box and how to run one

  # An edit spanning two lines names them without the carriage returns the file holds.
  Scenario: a tick in a list with Windows line endings is refused
    Given the project is checked out with Windows line endings
    When the hooks see "project-manager" edit "plan/components/desk/TASKS.md", replacing "badge-is-printed)\n  - [ ] [A host" with "badge-is-printed)\n  - [x] [A host"
    Then the hooks refuse the tick, saying that a check ticks a box and how to run one

  # How a person meets it: the Agent tool gives the builder a worktree of its own.
  Scenario: in a real session, a builder in a worktree of its own is refused a tick and a plan page, and writes code
    When a session's builder, in a git worktree of its own, ticks a box, rewrites a plan page and writes a source file
    Then in its worktree the box is still open, and the refusal says that a check ticks a box
    And the plan page there is as it was, and the refusal names the project manager
    And the source file is written there
