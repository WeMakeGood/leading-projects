Feature: plugin/agents/ holds the six agents, each with the job, tools, model and effort the design gives it

  # One real `claude` session against a stand-in server on this machine, at no cost.
  # It loads the plugin alone, on Haiku at xhigh effort, so that a file which names no model or no effort
  # hands its agent a value that is not in the table.
  # Time limit: a session answers in seconds, and is stopped after 60 s so that a hung one can't block the run.
  # What each file says is judged by a person and a cold reader, not here.

  Scenario: the six agents and no other, each with what the design's table gives it
    Given a project with a CLAUDE.md, whose session is on another model and at an effort no agent has
    When that session starts each of the six agents from the plugin
    Then plugin/agents/ holds those six files and no other
    And each is given its own file, with this model, effort and tools:
      | agent           | model  | effort | tools                                                     |
      | lead            | Opus   | high   | Read, Grep, Glob, Agent, SendMessage, Skill               |
      | researcher      | Sonnet | high   | all but Agent, SendMessage, CronCreate, RemoteTrigger     |
      | verifier        | Sonnet | high   | all but Agent, SendMessage, CronCreate, RemoteTrigger     |
      | builder         | Sonnet | high   | all but Agent, SendMessage, CronCreate, RemoteTrigger     |
      | project-manager | Sonnet | medium | Read, Grep, Glob, Write, Edit, Bash                       |
      | reader          | Sonnet | medium | Read, Grep, Glob                                          |
