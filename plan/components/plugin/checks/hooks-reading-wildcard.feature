Feature: The hook holds the files a wildcard in a task's Where names to its design pages

  # Every event is fed to the commands hooks.json registers for it. A change that is refused is not made.
  # "*" stays within one folder, and "**" goes across folders, or through none. A folder a wildcard matches holds
  # everything in it, at any depth, as a plain folder does. "?" is one character, and "{a,b}" is either of them.
  # Braces with no comma and names in square brackets are plain text: some frameworks name folders that way.

  Background:
    Given a project with these boxes:
      | box                   | in   | under           | key  |
      | The booking desk      | desk | top             | desk |
      | Guests can book       | desk |                 | book |
      | A deposit is returned | desk | Guests can book | back |
    And the design page "bookings" has 10 lines
    And the design page "bookings/refunds" has 10 lines
    And the definition of "A deposit is returned" links the design page "bookings/refunds"

  # None of these files is there yet. The one the wildcard doesn't match is written with nothing read.
  Scenario Outline: <pattern> holds <held>, and not <free>
    Given "A deposit is returned" has the Where line "`<pattern>`"
    When "builder" writes "<held>"
    Then the change is refused, naming "bookings; bookings/refunds" to read
    When "builder" writes "<free>"
    Then the hooks let it through
    When "builder" reads "bookings; bookings/refunds" in full
    And "builder" writes "<held>"
    Then the hooks let it through

    Examples:
      | pattern            | held                         | free                        |
      | code/desk/**/*.txt | code/desk/rules/late/fee.txt | code/desk/rules/late/fee.js |
      | code/desk/**/*.txt | code/desk/fee.txt            | code/front/fee.txt          |
      | code/desk/*.txt    | code/desk/fee.txt            | code/desk/rules/fee.txt     |
      | *.md               | NOTES.md                     | docs/guide.md               |
      | code/desk/*        | code/desk/rules/late/fee.txt | code/front/fee.txt          |
      | code/*/rules       | code/desk/rules/late/fee.txt | code/desk/fee.txt           |
      | code/desk/*.{txt,md}    | code/desk/fee.md         | code/desk/fee.js       |
      | code/desk/{fee,tax}.txt | code/desk/tax.txt        | code/desk/due.txt      |
      | code/desk/fee?.txt      | code/desk/fee1.txt       | code/desk/fee10.txt    |
      | code/desk/{id}/*.txt    | code/desk/{id}/fee.txt   | code/desk/id/fee.txt   |
      | code/desk/[id]/*.txt    | code/desk/[id]/fee.txt   | code/desk/i/fee.txt    |
