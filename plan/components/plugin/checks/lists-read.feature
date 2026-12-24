Feature: tasks.mjs reads each list by its links and each definition by its heading

  Scenario: each link lands on its own section, however the statement is punctuated
    Given the fixture file "plan/TASKS.md":
      """
      # Tasks

      A line of prose that is not a box.

      - [ ] [`log.mjs` keeps a visitor's `.csv` file, once](README.md#logmjs-keeps-a-visitors-csv-file-once)
      - [ ] [A badge is printed (or shown) 2 minutes ahead](README.md#a-badge-is-printed-or-shown-2-minutes-ahead)
      - [ ] [The desk's `_draft` notes aren't kept](README.md#the-desks-_draft-notes-arent-kept)
      - [ ] [A box whose section has no check](README.md#a-box-whose-section-has-no-check)
      """
    And the fixture file "plan/README.md":
      """
      # The project
      - Code: `src`

      ## `log.mjs` keeps a visitor's `.csv` file, once
      - Where: `src/a`
      - In: a
      - Out: b
      - Check: `true`

      ### A badge is printed (or shown) 2 minutes ahead
      - Where: `src/a`
      - In: a
      - Out: b
      - Check: `false`

      ## A box whose section has no check
      - Where: `src/a`
      - In: a
      - Out: b

      ## The desk's `_draft` notes aren't kept
      - Where: `src/a`
      - In: a
      - Out: b
      - Check: true
      """
    When check is run on "`log.mjs` keeps a visitor's `.csv` file, once"
    Then the run exits 0
    When check is run on "The desk's `_draft` notes aren't kept"
    Then the run exits 0
    When check is run on "A badge is printed (or shown) 2 minutes ahead"
    Then the run fails
    When check is run on "A box whose section has no check"
    Then the ticked boxes are "`log.mjs` keeps a visitor's `.csv` file, once; The desk's `_draft` notes aren't kept"
