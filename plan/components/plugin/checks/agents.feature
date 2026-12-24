Feature: The six agents and the skill give each role its job and the lead its process

  # The parent's check, end to end: one session started as this repository starts them, in a copy of it,
  # against a stand-in server on this machine, at no cost.
  # Time limit: a session answers in seconds, and is stopped after 60 s so that a hung one can't block the run.

  Scenario: the session here is the lead, and each agent it starts is given its own
    Given a trusted copy of this repository, past its first session
    When one new session starts there and its lead starts each of the other five agents
    Then each is given its own file, with this model, effort and tools:
      | agent           | model  | effort | tools                                                     |
      | lead            | Opus   | high   | Read, Grep, Glob, Agent, SendMessage, Skill               |
      | researcher      | Sonnet | high   | all but Agent, SendMessage, CronCreate, RemoteTrigger     |
      | verifier        | Sonnet | high   | all but Agent, SendMessage, CronCreate, RemoteTrigger     |
      | builder         | Sonnet | high   | all but Agent, SendMessage, CronCreate, RemoteTrigger     |
      | project-manager | Sonnet | medium | Read, Grep, Glob, Write, Edit, Bash                       |
      | reader          | Sonnet | medium | Read, Grep, Glob                                          |
    And only the reader is given no CLAUDE.md
