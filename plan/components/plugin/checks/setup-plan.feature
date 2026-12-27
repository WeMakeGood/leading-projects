Feature: Setup writes the plan's files from the blank forms and never overwrites a file

  # plan/TASKS.md comes with the first feature, as SKILL.md says, so setup writes none.
  # What setup does in .claude/ is other statements', and is looked at here
  # only in that a second run changes nothing anywhere.

  Scenario: in an empty project it writes the plan from the blank forms, saying how to undo each change
    When setup is run in the project
    Then the run exits 0
    And these files are copies of these forms:
      | plan/outline.md                  | outline.md        |
      | plan/stories.md                  | stories.md        |
      | plan/templates/TASKS.md          | TASKS.md          |
      | plan/templates/README.md         | README.md         |
      | plan/templates/question.md       | question.md       |
      | plan/templates/component.feature | component.feature |
      | plan/templates/design.md         | design.md         |
    And "plan/templates" holds just "README.md; TASKS.md; component.feature; design.md; question.md"
    And the folders "plan/design; plan/questions/open; plan/questions/decided; plan/components" are there
    And git keeps each of the folders "plan/design; plan/questions/open; plan/questions/decided; plan/components"
    And there is no design page in "plan/design"
    And "plan/research/.gitignore" has the line "private/"
    And there is no file "plan/TASKS.md"
    And each file and folder it made under "plan" is named on a line that says how to undo it

  Scenario: a file that is there is left as it is
    Given the project already has these files, none of them like its form:
      | plan/outline.md                          |
      | plan/stories.md                          |
      | plan/templates/TASKS.md                  |
      | plan/templates/README.md                 |
      | plan/templates/question.md               |
      | plan/templates/design.md                 |
      | plan/design/a-made-up-one.md             |
      | plan/research/.gitignore                 |
      | plan/questions/decided/a-made-up-one.md  |
    When setup is run in the project
    Then the run exits 0
    And those files are byte for byte as they were
    And these files are copies of these forms:
      | plan/templates/component.feature | component.feature |

  Scenario: a research .gitignore without private/ is left as it is, and setup says so
    Given the project has a "plan/research/.gitignore" that does not list "private/"
    When setup is run in the project
    Then the run exits 0
    And those files are byte for byte as they were
    And a line of the output says "plan/research/.gitignore" lacks "private/", and that it keeps something out of git

  # A form an earlier version wrote stays, so someone has to be told. plan/outline.md is filled in by then and
  # is no form; design.md is written by this run, TASKS.md is its form already, and component.feature is its
  # form as git may check it out on Windows.
  Scenario: each form in plan/templates/ that differs from the plugin's own is named, and no other file
    Given the project already has these files, none of them like its form:
      | plan/outline.md            |
      | plan/templates/README.md   |
      | plan/templates/question.md |
    And the project has "plan/templates/TASKS.md" just like the form "TASKS.md"
    And the project has "plan/templates/component.feature" just like the form "component.feature", with Windows line endings
    When setup is run in the project
    Then the run exits 0
    And those files are byte for byte as they were
    And the output says the forms "README.md; question.md" differ from the plugin's own
    And no line says "outline.md; TASKS.md; component.feature; design.md" differs

  # One place for each way setup writes: the forms, an empty folder, the .gitignore, and Claude Code's files.
  Scenario Outline: a file at <place>, where setup makes a folder, is left and named, and the rest is done
    Given the project already has these files, none of them like its form:
      | <place> |
    When setup is run in the project
    Then the run exits 0
    And those files are byte for byte as they were
    And a line of the output says "<place>" is in the way
    And the output holds no stack trace
    And no line says anything was made under "<place>"
    And all else setup writes is there, but for what goes under "<place>":
      | plan/outline.md                  |
      | plan/stories.md                  |
      | plan/templates/TASKS.md          |
      | plan/templates/README.md         |
      | plan/templates/question.md       |
      | plan/templates/component.feature |
      | plan/templates/design.md         |
      | plan/design                      |
      | plan/components                  |
      | plan/questions/open              |
      | plan/questions/decided           |
      | plan/research/.gitignore         |
      | .claude/rules/leading-projects.md |
      | .claude/settings.json            |

    Examples:
      | place          |
      | plan/design    |
      | plan/templates |
      | plan/research  |
      | .claude        |

  Scenario: a second run changes nothing
    Given setup is run in the project
    And what the project holds is noted
    When setup is run in the project
    Then the run exits 0
    And the project holds just what was noted
