Feature: The hook gives each starting session and agent the tree of design pages

  # plan/design/kitchen/ has no page above it, and its page is listed all the same.
  Scenario: a session and an agent are given the pages in a text of their own, and the reader is not
    Given the hooks have a planned project
    And an empty folder "plan/design"
    When a session starts, from "compact"
    Then no tree of design pages is given
    Given the design page "bookings" titled "Taking bookings", covering "How a table is booked and held."
    And the design page "bookings/refunds" titled "Money back", covering "When a deposit goes back to a guest."
    And the design page "bookings/refunds/late" titled "Late notice", with no line on what it covers
    And the design page "menus" titled "The menu", covering "What is served, and when."
    And the design page "kitchen/stoves" titled "Stove rota", covering "Who lights which stove."
    And the design page "cellar" with no title
    When a session starts, from "compact"
    Then the tree of design pages, a text of its own, lists:
      | page                  | title           | covers                               |
      | bookings              | Taking bookings | How a table is booked and held.      |
      | bookings/refunds      | Money back      | When a deposit goes back to a guest. |
      | bookings/refunds/late | Late notice     |                                      |
      | menus                 | The menu        | What is served, and when.            |
      | kitchen/stoves        | Stove rota      | Who lights which stove.              |
      | cellar                |                 |                                      |
    And the tree opens with lines of its own, ahead of the first page
    And those lines say what to do with the pages
    And "bookings/refunds" is placed under "bookings"
    And "bookings/refunds/late" is placed under "bookings/refunds"
    And "bookings" and "menus" are placed level
    And "kitchen/stoves" and "bookings/refunds" are placed level
    And it is told the purpose of the project
    And it is told a command that runs report, and the command works
    When the agent "leading-projects:builder" starts
    Then it is given the same tree of design pages
    When the agent "leading-projects:reader" starts
    Then it is told nothing

  Scenario: the pages are read from the folders at each start, with no plan/TASKS.md
    Given the design page "bookings" titled "Taking bookings", covering "How a table is booked and held."
    And the design page "bookings/refunds" titled "Money back", covering "When a deposit goes back to a guest."
    And the design page "menus" titled "The menu", covering "What is served, and when."
    When a session starts, from "startup"
    Then the tree of design pages, a text of its own, lists:
      | page             | title           | covers                               |
      | bookings         | Taking bookings | How a table is booked and held.      |
      | bookings/refunds | Money back      | When a deposit goes back to a guest. |
      | menus            | The menu        | What is served, and when.            |
    Given the design page "menus/specials" titled "Specials", covering "What is on for one night."
    And the design page "bookings/refunds" moves to "menus/refunds"
    When a session starts, from "startup"
    Then the tree of design pages, a text of its own, lists:
      | page           | title           | covers                               |
      | bookings       | Taking bookings | How a table is booked and held.      |
      | menus          | The menu        | What is served, and when.            |
      | menus/refunds  | Money back      | When a deposit goes back to a guest. |
      | menus/specials | Specials        | What is on for one night.            |
    And the tree no longer lists "bookings/refunds"
    And "menus/refunds" is placed under "menus"
    And "menus/specials" is placed under "menus"
