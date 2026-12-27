Feature: report names a task with no Design: line and a design folder with no page above it

  Scenario: what is named without a design page, with one, and for one component
    Given a project with these boxes:
      | box                   | in   | under           | key   |
      | The booking desk      | desk | top             | desk  |
      | Guests can book       | desk |                 | book  |
      | A table is held       | desk | Guests can book | held  |
      | A deposit is returned | desk | Guests can book | back  |
      | A menu is shown       | desk | Guests can book | menu  |
      | A clock is shown      | desk | Guests can book | clock |
      | A guest is greeted    | desk |                 | greet |
      | A bill is printed     | desk |                 | bill  |
      | The wall screen       | wall | top             | wall  |
      | A special is posted   | wall |                 | post  |
    And the definition of "A clock is shown" also has the line "- Design: none, a clock needs no design, as [the outline](../../outline.md) says"
    And the definition of "A menu is shown" also has the line "- Design: [Menus](../../design/menus.md)"
    And the definition of "A bill is printed" also has the line "- **Design:** [Bookings](../../design/bookings.md)"
    And an empty folder "plan/design/kitchen"
    When report is run
    Then the run exits 0
    And report names "menus.md" as a Design page of "A menu is shown" that is not there
    And there is no remark on any box but "A menu is shown"
    And report does not name the folder "plan/design/kitchen"
    Given the design page "bookings" titled "Taking bookings", covering "How a table is booked and held."
    And the design page "bookings/refunds" titled "Money back", covering "When a deposit goes back."
    And the design page "bookings/holds/late" titled "Late notice", covering "What a late guest loses."
    And the design page "kitchen/stoves" titled "Stove rota", covering "Who lights which stove."
    # A folder of images holds no design page, so there is nothing in it to file under a page.
    And the fixture file "plan/design/pictures/floor.png":
      """
      an image
      """
    And the definition of "A table is held" also has the line "- Design: [Bookings](../../design/bookings.md)"
    And the definition of "A deposit is returned" also has the line "- Design: [Refunds](../../design/bookings/refunds.md#how-it-works)"
    When report is run
    Then the run exits 0
    And report says that "A guest is greeted" has no Design line
    And report says that "A bill is printed" has no Design line
    And report says that "A special is posted" has no Design line
    And report names "menus.md" as a Design page of "A menu is shown" that is not there
    And there is no remark on "The booking desk"
    And there is no remark on "Guests can book"
    And there is no remark on "A table is held"
    And there is no remark on "A deposit is returned"
    And there is no remark on "A clock is shown"
    And report names the folder "plan/design/kitchen"
    And report names the folder "plan/design/bookings/holds"
    And report does not name the folder "plan/design/bookings"
    And report does not name the folder "plan/design"
    And report does not name the folder "plan/design/pictures"
    When report is run for "desk"
    Then report says that "A guest is greeted" has no Design line
    And report names "menus.md" as a Design page of "A menu is shown" that is not there
    And there is no remark on "A special is posted"
    And report does not name the folder "plan/design/kitchen"
    And report does not name the folder "plan/design/bookings/holds"
    # None of these stops a tick.
    When check is run on "A guest is greeted"
    Then the run exits 0
    When check is run on "A bill is printed"
    Then the run exits 0
    When check is run on "A menu is shown"
    Then the run exits 0
    And the ticked boxes are "A guest is greeted; A bill is printed; A menu is shown"
