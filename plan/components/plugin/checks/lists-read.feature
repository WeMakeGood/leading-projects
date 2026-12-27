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

  # What is read of a Design: line shows only in what report says.
  Scenario: a Design: line is read from the section its link lands on, and not from an example in it
    Given the fixture file "plan/design/bookings.md":
      """
      # Taking bookings

      How a table is booked and held.
      """
    And the fixture file "plan/TASKS.md":
      """
      # Tasks

      - [ ] [A table is held](README.md#a-table-is-held)
      - [ ] [A deposit is returned](README.md#a-deposit-is-returned)
      """
    And the fixture file "plan/README.md":
      """
      # The project
      - Code: `src`

      ## A table is held
      - Where: `src/a`
      - In: a
      - Out: b
      - Check: `true`

      ```
      - Design: [Bookings](design/bookings.md)
      ```

      ## A deposit is returned
      - Where: `src/b`
      - In: a
      - Out: b
      - Design: [Bookings](design/bookings.md)
      - Check: `true`
      """
    When report is run
    Then report says that "A table is held" has no Design line
    And there is no remark on "A deposit is returned"

  # `elsewhere/a` is outside the Code folder, so report can name it only if it read the second line.
  Scenario: Design: and Where: lines that go on to an indented line are read whole, and a link in angle brackets is one
    Given the fixture file "plan/design/bookings.md":
      """
      # Taking bookings

      How a table is booked and held.
      """
    And the fixture file "plan/design/money back (late).md":
      """
      # Money back

      When a deposit goes back to a late guest.
      """
    And the fixture file "plan/TASKS.md":
      """
      # Tasks

      - [ ] [A table is held](README.md#a-table-is-held)
      - [ ] [A deposit is returned](README.md#a-deposit-is-returned)
      - [ ] [A bill is printed](README.md#a-bill-is-printed)
      """
    And the fixture file "plan/README.md":
      """
      # The project
      - Code: `src`

      ## A table is held
      - Where: `src/a`,
        `elsewhere/a`
      - In: a
      - Out: b
      - Design: the page on taking bookings,
        [Bookings](design/bookings.md)
      - Check: `true`

      ## A deposit is returned
      - Where: `src/b`
      - In: a
      - Out: b
      - Design: [Bookings](design/bookings.md),
        [Tables](design/tables.md)
      - Check: `true`

      ## A bill is printed
      - Where: `src/c`
      - In: a
      - Out: b
      - Design: [Money back](<design/money back (late).md>)
      - Check: `true`
      """
    When report is run
    Then one remark names both "A table is held" and "elsewhere/a"
    And report does not say that "A table is held" has no Design line
    And report names "tables.md" as a Design page of "A deposit is returned" that is not there
    And there is no remark on "A bill is printed"

  # Line 18 of the component's page is the Check: that is nearly in the form.
  Scenario: a component's list is read with its parents, and what can't be followed or read is named
    Given the fixture file "plan/TASKS.md":
      """
      # Tasks

      - [ ] [The desk](components/desk/TASKS.md)
      """
    And the fixture file "plan/components/desk/TASKS.md":
      """
      # desk

      - [ ] [Visitors sign in](README.md#visitors-sign-in)
        - [ ] [A name is recorded](README.md#a-name-is-recorded)
      - [ ] [A lamp is lit](README.md#no-such-heading)
      - [ ] [A bell is rung](README.md#a-bell-is-rung)
      """
    And the fixture file "plan/components/desk/README.md":
      """
      # The desk
      - Code: `src`
      - Check: `true`

      ## Visitors sign in
      - Check: `true`

      ## A name is recorded
      - Where: `src/a`
      - In: a
      - Out: b
      - Check: `false`

      ## A bell is rung
      - Where: `src/b`
      - In: a
      - Out: b
      **Check:** true
      """
    When check is run on "Visitors sign in"
    Then the run fails
    And one remark names both "Visitors sign in" and "A name is recorded"
    When report is run
    Then report shows, in this order:
      | box                | tick |
      | The desk           |      |
      | Visitors sign in   |      |
      | A name is recorded |      |
      | A lamp is lit      |      |
      | A bell is rung     |      |
    And there is a remark on "A lamp is lit"
    And the output shows "plan/components/desk/README.md:18"
