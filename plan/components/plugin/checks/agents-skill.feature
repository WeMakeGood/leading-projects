Feature: SKILL.md gives the lead the process that crosses roles

  # Whether the process is right, and how it is worded, is judged by a person and a cold reader, not here.
  # Here: the lead can load the skill, and what the skill and the six agent files name is there.
  # The names are read from code marks, code blocks and paths.
  # One `claude` session against a stand-in server on this machine, at no cost.
  # Time limit: a session answers in seconds, and is stopped after 60 s so that a hung one can't block the run.

  Background:
    # Where a path they name may be, besides the plugin's own files. {…} stands for any one name,
    # and **/ for any folders, or none. A row ending in / is a folder, so a name with an extension isn't one.
    Given a project's files are laid out so:
      | plan/                                  |
      | plan/outline.md                        |
      | plan/stories.md                        |
      | plan/design/                           |
      | plan/design/**/{page}.md               |
      | plan/design/**/{page}/                 |
      | plan/TASKS.md                          |
      | plan/questions/open/                   |
      | plan/questions/open/{page}             |
      | plan/questions/decided/                |
      | plan/questions/decided/{page}          |
      | plan/research/                         |
      | plan/research/{question}/              |
      | plan/research/{question}/{file}        |
      | plan/research/private/                 |
      | plan/research/.gitignore               |
      | plan/components/                       |
      | plan/components/{component}/           |
      | plan/components/{component}/TASKS.md   |
      | plan/components/{component}/README.md  |
      | plan/components/{component}/checks/    |
      | plan/templates/                        |
      | TASKS.md                               |
      | README.md                              |
      | CLAUDE.md                              |
      | CLAUDE.local.md                        |
      | AGENTS.md                              |
      | outline.md                             |
      | stories.md                             |
      | .claude/settings.json                  |
      | .claude/rules/leading-projects.md      |
    And these words in code marks are not commands of the script: "sleep, timeout, agent, main, node, claude, git, cucumber-js"

  Scenario: the lead can load the skill
    When the lead loads the skill "leading-projects:leading-projects"
    Then it is given what SKILL.md holds

  Scenario: every agent, file and script command they name is there
    When the skill and the six agent files are read
    Then agents, files and commands were each found named in them
    And each agent or skill they name by the plugin's name exists
    And each file they name is one of the plugin's, or has a place in a project's layout
    And tasks.mjs accepts each command they give it
    And said.mjs accepts each command they give it
