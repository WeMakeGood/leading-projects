Feature: report names a start text near or over Claude Code's limit

  # Each length is that of the text the hook sends, or would send if nothing were shortened.
  Scenario: the text with the purpose, from just under 8,000 characters to past the limit
    Given the hooks have a planned project
    And the text with the purpose is 7999 characters in full
    When report is run
    Then report remarks on no start text
    Given the text with the purpose is 8000 characters in full
    When report is run
    Then report names the purpose text, of 8000 characters, as near the limit
    Given the text with the purpose is 10000 characters in full
    When report is run
    Then report names the purpose text, of 10000 characters, as near the limit
    Given the text with the purpose is 10001 characters in full
    When report is run
    Then report names the purpose text, of 10001 characters, as over the limit
    When report is run for "desk"
    Then report remarks on no start text

  Scenario: the tree of design pages, measured on its own
    Given the hooks have a planned project
    And the design page "bookings" titled "Taking bookings", covering "How a table is booked and held."
    And the design page "bookings/refunds" titled "Money back", covering "When money goes back."
    And the text with the purpose is 5000 characters in full
    And the tree of design pages is 5000 characters in full
    When report is run
    Then report remarks on no start text
    Given the tree of design pages is 8000 characters in full
    When report is run
    Then report names the tree text, of 8000 characters, as near the limit
    # Past the limit the hook shortens the tree, so the length in full is set from a tree that still fits.
    Given the tree of design pages is 9000 characters in full
    And the line on what "bookings/refunds" covers grows by 5000 characters
    When report is run
    Then report names the tree text, of 14000 characters, as over the limit
