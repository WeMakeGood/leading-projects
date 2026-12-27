Feature: The hook shortens a start text that is over Claude Code's limit and says what it left out

  Scenario: the purpose is given whole at 10,000 characters and shortened past it, keeping the report command
    Given the hooks have a planned project
    And the text with the purpose is 10000 characters in full
    When a session starts, from "startup"
    Then the purpose is given whole, in a text of 10000 characters
    Given the text with the purpose is 10001 characters in full
    When a session starts, from "startup"
    Then the purpose is shortened to fit, saying what was left out and where it is
    And it is told a command that runs report, and the command works
    Given the text with the purpose is 30000 characters in full
    When a session starts, from "startup"
    Then the purpose is shortened to fit, saying what was left out and where it is
    And it is told a command that runs report, and the command works
    Given the purpose is an opening and 4 subsections of 3000 characters each
    When a session starts, from "startup"
    Then the purpose is shortened to fit, saying what was left out and where it is
    And the subsections that are given are whole, and those left out are the last

  # Together the two texts pass 10,000 and each is still given whole.
  Scenario: the tree is measured on its own, and first drops the lines on what pages cover
    Given the hooks have a planned project
    And the design page "bookings" titled "Taking bookings", covering "How a table is booked and held."
    And the design page "bookings/refunds" titled "Money back", covering "When money goes back."
    And the design page "bookings/refunds/late" titled "Late notice", covering "What a late guest loses."
    And the text with the purpose is 7000 characters in full
    And the tree of design pages is 7000 characters in full
    When a session starts, from "startup"
    Then the purpose is given whole, in a text of 7000 characters
    And the tree is given whole, in a text of 7000 characters
    Given the tree of design pages is 10000 characters in full
    When a session starts, from "startup"
    Then the tree is given whole, in a text of 10000 characters
    Given the tree of design pages is 10001 characters in full
    When a session starts, from "startup"
    Then the tree is shortened to fit, listing every page and title, and saying what each covers was left out

  # Each title is about 70 characters, so the level named is the first that can't all fit.
  Scenario Outline: when the covers lines aren't enough, the deepest levels go: <pages>
    Given the hooks have a planned project
    And <top> design pages at the top, <second> under each, and <third> under each of those
    When a session starts, from "startup"
    Then the tree is shortened to fit, saying what was left out and where it is
    And every page above level <cut> is listed, not every page of level <cut>, and none below it

    Examples:
      | pages                | top | second | third | cut |
      | the third level      | 3   | 4      | 10    | 3   |
      | the second and third | 3   | 50     | 1     | 2   |

  Scenario: one level too long by itself
    Given the hooks have a planned project
    And 200 design pages at the top, 0 under each, and 0 under each of those
    When a session starts, from "startup"
    Then the tree is shortened to fit, keeping the first pages in the order listed and saying how many were left out
