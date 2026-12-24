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
    And "plan/templates" holds just "README.md; TASKS.md; component.feature; question.md"
    And the folders "plan/questions/open; plan/questions/decided; plan/components" are there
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

  Scenario: a second run changes nothing
    Given setup is run in the project
    And what the project holds is noted
    When setup is run in the project
    Then the run exits 0
    And the project holds just what was noted
