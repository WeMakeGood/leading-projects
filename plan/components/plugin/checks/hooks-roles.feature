Feature: The hook refuses an agent a file its role doesn't write, and leaves files outside the project alone

  # A check file is one in a folder named checks, test, tests or __tests__ at any depth, or named *.feature,
  # *.test.*, *.spec.* or *_test.*.
  # The project manager writes the plan, which is all of plan/ but check files and plan/research/, and the files
  # that instruct agents: CLAUDE.md, CLAUDE.local.md and AGENTS.md in any folder, and .md files under a .claude/
  # folder at any depth. One of these inside a check folder or plan/research/ is still that folder's owner's.
  # The researcher writes under plan/research/ and nowhere else, its prototypes' check files included.
  # A git worktree of the project is the project, each file placed from that worktree's top.
  # A refusal names the role that does the work.

  Background:
    Given the hooks have a planned project

  # One row for each way a file is a check file, and for each role and whose work it is refused.
  Scenario Outline: the <role> is refused <file>, and told of the <names>
    When the hooks see "<role>" <tool> "<file>"
    Then the hooks refuse it, naming the <names>

    Examples:
      | role            | tool          | file                                    | names           |
      | builder         | edit          | plan/components/desk/checks/steps/a.mjs | verifier        |
      | builder         | write         | test/a.js                               | verifier        |
      | builder         | write         | src/__tests__/a.js                      | verifier        |
      | builder         | write         | features/a.feature                      | verifier        |
      | builder         | edit          | src/a.test.js                           | verifier        |
      | builder         | write         | pkg/a_test.go                           | verifier        |
      | builder         | notebook-edit | checks/a.ipynb                          | verifier        |
      | builder         | write         | plan/README.md                          | project-manager |
      | builder         | write         | plan/research/try/probe.test.mjs        | researcher      |
      | researcher      | write         | plan/README.md                          | project-manager |
      | researcher      | write         | src/app.js                              | builder         |
      | researcher      | write         | src/a.spec.ts                           | verifier        |
      | project-manager | write         | .claude/settings.json                   | builder         |
      | project-manager | write         | tests/CLAUDE.md                         | verifier        |
      | project-manager | write         | plan/research/try/CLAUDE.md             | researcher      |
      | verifier        | write         | src/check/rules.js                      | builder         |
      | verifier        | edit          | plan/components/desk/README.md          | project-manager |

  Scenario Outline: the <role> writes <file>
    When the hooks see "<role>" write "<file>"
    Then the hooks let it through

    Examples:
      | role            | file                             |
      | builder         | src/app.js                       |
      | builder         | src/checker.js                   |
      | project-manager | plan/README.md                   |
      | project-manager | src/CLAUDE.md                    |
      | project-manager | CLAUDE.local.md                  |
      | project-manager | AGENTS.md                        |
      | project-manager | packages/x/.claude/rules/a.md    |
      | researcher      | plan/research/try/probe.test.mjs |
      | verifier        | checks/a.feature                 |
      | verifier        | src/a.test.js                    |

  # A sibling folder whose name begins with the project's is outside it too.
  Scenario Outline: a file outside the project is left alone: the <role> writes <file>
    When the hooks see "<role>" write "<file>"
    Then the hooks let it through

    Examples:
      | role     | file                        |
      | builder  | ../elsewhere/plan/README.md |
      | verifier | ../project-copy/src/app.js  |

  Scenario Outline: the builder is refused <file> by another path: opened by its <opened> path, given by its <given> path
    Given the project is opened by its <opened> path and files are given by their <given> path
    When the hooks see "builder" write "<file>"
    Then the hooks refuse it, naming the <names>

    Examples:
      | opened  | given   | file             | names           |
      | symlink | real    | checks/a.feature | verifier        |
      | real    | symlink | plan/README.md   | project-manager |

  # One worktree is where Claude Code puts an isolated agent's, and one is named as a folder of check files is,
  # which says nothing about the files in it.
  Scenario Outline: in a git worktree of the project, the <role> is refused <file>
    Given the project is in git, with a worktree at ".claude/worktrees/agent"
    And the project is in git, with a worktree at ".claude/worktrees/tests"
    When the hooks see "<role>" write "<file>"
    Then the hooks refuse it, naming the <names>

    Examples:
      | role     | file                                   | names           |
      | builder  | .claude/worktrees/agent/plan/README.md | project-manager |
      | verifier | .claude/worktrees/tests/src/app.js     | builder         |

  Scenario Outline: in a git worktree of the project, the <role> writes <file>
    Given the project is in git, with a worktree at ".claude/worktrees/agent"
    And the project is in git, with a worktree at ".claude/worktrees/tests"
    When the hooks see "<role>" write "<file>"
    Then the hooks let it through

    Examples:
      | role       | file                                                     |
      | builder    | .claude/worktrees/tests/src/app.js                       |
      | researcher | .claude/worktrees/agent/plan/research/try/probe.test.mjs |

  # A folder that can't be opened stands for a drive that has gone, or a folder this user may not read. The one
  # that can't be reached comes first among git's records, so the other is looked at after it.
  Scenario: a listed worktree that can't be reached is skipped, and the builder is still refused in another
    Given the project is in git, with a worktree at "../away/agent-a"
    And the project is in git, with a worktree at "../beside"
    And the folder above the worktree at "../away/agent-a" cannot be reached, and git still lists it
    When the hooks see "builder" write "../beside/plan/README.md"
    Then the hooks refuse it, naming the project-manager
