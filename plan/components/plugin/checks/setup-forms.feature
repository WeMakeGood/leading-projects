Feature: templates/ holds a blank form for each page of a plan, in a published format

  # A blank is {a label} in braces. Besides blanks, a form holds only its format: headings of arc42 and MADR
  # and of the plan's pages, line labels, the user story and "Chosen option:" wording, links to the layout's
  # own folders and pages, a box, a Check: command with a blank in it, and the lines of prose listed below.
  # The component's forms are TASKS.md (its list) and README.md (its definitions). README.md may also head
  # the lines about the component with headings of its own wording.

  Scenario: there are six forms and no other, each of labelled blanks and no sample content
    Then templates holds these forms, and no other:
      | outline.md | stories.md | TASKS.md | README.md | question.md | component.feature |
    And every form holds only labelled blanks and its format, and these lines of prose:
      | stories.md   | What people need, as a story map. Activities run in the order the work happens, and each story sits under the activity it belongs to. A story is in the build until the product owner moves it to the backlog: a backlog story keeps its place and gets a `Backlog: {why it can wait}` line under its heading. A story with more than five acceptance criteria is split into smaller stories. |
      | outline.md   | Things said that fit nowhere above, for the person to place. |
      | README.md    | The default Check runs Cucumber and requires at least one scenario, because Cucumber exits 0 for a feature file with no scenarios or a missing one, even with `--strict`. Another runner may replace it. |

  Scenario: each form is in its published format
    Then the outline form has arc42's twelve sections, in order
    And it asks who the product serves and what the organization behind it is trying to do
    And it has a line under "What any product needs" for each of "security; privacy; load; accessibility; backup; releas; broken; stuck"
    And it has a "Left over" section
    And the stories form has each of these lines:
      | an activity     | ^## \{[^}]+\}$                                               |
      | a story         | ^### \{[^}]+\}$                                              |
      | the user story  | ^As an? \{[^}]+\}, I want \{[^}]+\}, so that \{[^}]+\}\.$    |
      | a criterion     | ^\d+\. \{[^}]+\}$                                            |
      | why it can wait | ^Backlog: \{[^}]+\}$                                         |
    And the question form has MADR's front matter and sections
    And it offers two options or more, each with what is good and bad about it
    And its outcome says when the option is only recommended
    And "component.feature" is Gherkin, with a scenario of Given, When and Then steps

  # A label or a heading that speaks of each, with a blank for it, before the first statement's section. These
  # sections have been dropped before.
  Scenario: the component's blanks say what the component is, hold every line of a definition, and ask for what is built
    Then the README form has, at its top, a labelled blank for each of "what it does; inputs; outputs; how it is built; how it is released"
    And the README form has, at its top, a blank "Code" line and a blank "Check" line
    And its definitions have a blank line for each of "Where; In; Out; Check; Try; Questions; Rests on"
    And each task line's blank asks for something to be built
    And the feature line's blank speaks of its tasks

  Scenario: a list and a component's README filled in from the forms are read by report with nothing to fix
    Given a component's TASKS.md and README.md filled in from the forms with made-up words
    And a second component filled in the same way, with one task directly under it
    When report is run
    Then the run exits 0
    And report shows every filled-in box
    And the output does not show "To fix in the plan"

  Scenario Outline: the component form's default check, run on <case>, <result>
    Given a feature file that is <case>
    When each Check line of the README form is run on it
    Then each of those checks <result>

    Examples:
      | case                            | result |
      | a feature whose scenario passes | passes |
      | a feature with no scenario      | fails  |
      | not there                       | fails  |
