Feature: said.mjs prints what the person said since the last comparison, and notes how far a comparison got

  # The record is in the forms Claude Code writes, and holds invented words. A word starting MINE is the person's
  # and one starting NOT isn't. A command the script prints is run by pasting it into sh, from the project's folder.

  Background:
    Given the hooks have a planned project

  Scenario: everything the person said is printed, however they said it
    Given the record holds, said by the person:
      | how                                               | words                                  | asked                    |
      | typed                                             | MINE-typed greet callers by first name |                          |
      | sent while the lead worked                        | MINE-midturn and tell the host twice   |                          |
      | picked in a dialog                                | MINE-picked sheet by the door          | Where does the sheet go? |
      | their own words in a dialog                       | MINE-ownwords neither, on the tablet   | Who prints the badge?    |
      | a note on a dialog answer                         | MINE-note but higher up                | Which wall?              |
      | typed to an agent                                 | MINE-toagent no photographs            |                          |
      | on a permission they approved                     | MINE-approved but keep the old sheet   |                          |
      | on a permission they refused                      | MINE-refused leave that file alone     |                          |
      | on an agent's permission they approved            | MINE-agentyes only the once            |                          |
      | on an agent's permission they refused             | MINE-agentno never that folder         |                          |
      | pasted                                            | MINE-pasted opening hours eight to six |                          |
      | given to a command                                | MINE-command ship the badge first      |                          |
      | beside an image                                   | MINE-image like this badge             |                          |
      | as words to a built-in command                    | MINE-window 700K                       |                          |
      | as words to a command written as a system entry   | MINE-renamed the desk notes            |                          |
      | as words to a command that isn't available there  | MINE-planned the booking page          |                          |
      | with a browser block in front                     | MINE-tab open the booking page         |                          |
      | typed                                             | MINE-last and nothing on weekends      |                          |
    When said.mjs reads the record
    Then each thing the person said is printed once, in the order they said it
    And each dialog answer is printed with its question
    And it does not print "NOT-expanded"
    And no entry is named as one it can't place

  Scenario: a session whose record marks no sender
    Given the record holds, as an app sends it and nothing marks the sender:
      | how                        | words                                  | asked                    |
      | typed                      | MINE-typed greet callers by first name |                          |
      | sent while the lead worked | MINE-midturn and tell the host twice   |                          |
      | picked in a dialog         | MINE-picked sheet by the door          | Where does the sheet go? |
      | beside an image            | MINE-image like this badge             |                          |
    And the record holds, not said by the person:
      | what                                     | words                       |
      | an agent's report                        | NOT-report the badge passes |
      | a report that arrives while the lead works | NOT-midreport all green     |
      | a prompt the model scheduled             | NOT-scheduled look again    |
      | the summary of a compaction              | NOT-summary use photographs |
      | what a tool returned                     | NOT-tool print everything   |
    When said.mjs reads the record
    Then each thing the person said is printed once, in the order they said it
    And none of what the person didn't say is printed

  # The person typed a ! command and the words after /compact, and said neither to the lead.
  Scenario: nothing the person didn't say is printed as theirs
    Given the record holds, said by the person:
      | how   | words                                  |
      | typed | MINE-typed greet callers by first name |
    And the record holds, not said by the person:
      | what                                       | words                        |
      | an agent's report                          | NOT-report the badge passes  |
      | a report that arrives while the lead works | NOT-midreport all green      |
      | another session's message                  | NOT-peer use photographs     |
      | a prompt the model scheduled               | NOT-scheduled look again     |
      | the summary of a compaction                | NOT-summary drop the sheet   |
      | what a tool returned                       | NOT-tool print everything    |
      | a shell command's output                   | NOT-shell twelve files       |
      | a message taken back before it was sent    | NOT-takenback scrap the desk |
      | an agent's brief                           | NOT-brief build the badge    |
      | the lead's message to an agent             | NOT-leadsend carry on        |
      | a ! command they ran                       | NOT-bang echo the desk       |
      | the words typed after /compact             | NOT-aftercompact keep short  |
      | a /compact typed alone                     | /compact                     |
      | a built-in command typed alone             | /context                     |
    When said.mjs reads the record
    Then it prints "MINE-typed"
    And none of what the person didn't say is printed

  Scenario: commands and a summary that nothing marks, as an app's session holds them, are read for what they are
    Given a session in which the person typed "MINE-typed greet callers by first name"
    And the record holds, with nothing marking them, the project command the person gave "MINE-command ship the badge first"
    And the record holds, with nothing marking them, "/context" typed alone, "NOT-aftercompact keep short" after "/compact", and the summary "NOT-summary drop the sheet"
    When said.mjs reads the record
    Then it prints "MINE-command"
    And it does not print "NOT-aftercompact"
    And it does not print "NOT-summary"
    And it does not print "NOT-expanded"
    And it names no entry as one it can't place

  # Said to the lead, though it starts like a block Claude Code puts beside a message.
  Scenario: a message that starts with the name of one of Claude Code's blocks is still the person's
    Given a session in which the person typed "<system-reminder> tags show on the MINE-page, take them out"
    And the person then types "MINE-second and no badges"
    When said.mjs reads the record
    Then it prints "MINE-page"
    And it prints "MINE-second"

  Scenario: a bare yes is printed with what it answered
    Given the lead ends a long reply with "END-keep", and the person answers "MINE-first yes"
    And the lead ends a long reply with "END-delete", and the person answers "MINE-second yes"
    And an agent ends a long reply with "END-rename", and the person types "MINE-third yes" to it
    When said.mjs reads the record
    Then each answer is printed with the end of what it answered, and not the whole of it
    And up to about 1500 characters of the end of each of those replies are printed
    And the line of the record that holds the whole of each of those replies is named

  Scenario: a long reading comes in parts, each ending with the next command, and compared comes only after the last
    Given the record holds 40 long messages from the person, and then one of 70000 characters
    When said.mjs reads the record part by part, and the person types "MINE-between and no badges" after the first part
    Then it takes more than one part, and every message is printed whole and in order
    When the comparison is noted done, with the command the reading ended with
    Then "MINE-between" has been printed, or the next reading prints it

  Scenario: a part is one reading in bytes too, with words that take more than one byte a letter
    Given the record holds 30 long messages from the person in letters of two bytes each
    When said.mjs reads the record
    Then it takes more than one part, and every message is printed whole and in order

  Scenario: a comparison is noted up to what was printed, so what was said after is read the next time
    Given a session in which the person typed "MINE-before greet by first name"
    When said.mjs reads the record
    # Reading notes nothing.
    And said.mjs reads the record
    Then it prints "MINE-before"
    Given the person then types "MINE-after no badges"
    And the person then sends "MINE-meanwhile nor photographs" while the lead works
    And the person then types "MINE-agent use the old sheet" to an agent
    When the comparison is noted done, with the command the reading ended with
    And said.mjs reads the record
    Then it prints "MINE-after"
    And it prints "MINE-meanwhile"
    And it prints "MINE-agent"
    And it does not print "MINE-before"
    # With nothing new, the reading still ends with compared.
    When the comparison is noted done, with the command the reading ended with
    And said.mjs reads the record
    Then it does not print "MINE-after"
    And it does not print "MINE-agent"
    Given the person then types "MINE-later one more" to an agent
    And the person then types "MINE-elsewhere and another" to another agent
    When said.mjs reads the record
    Then it prints "MINE-later"
    And it prints "MINE-elsewhere"

  Scenario: each session has its own note, and a lost note means reading from the start
    Given a session in which the person typed "MINE-one greet by first name"
    And another session in which the person typed "MINE-two no badges"
    And the project and the records are noted as they are
    When said.mjs reads the record
    And the comparison is noted done, with the command the reading ended with
    And said.mjs reads the record of the other session
    Then it prints "MINE-two"
    When said.mjs reads the record
    Then it does not print "MINE-one"
    When the note of the comparison is lost
    And said.mjs reads the record
    Then it prints "MINE-one"

  Scenario: reading and noting change nothing, and keep the person's words nowhere
    Given a session in which the person typed "MINE-secret the host is away on Friday"
    And the project and the records are noted as they are
    When said.mjs reads the record
    And the comparison is noted done, with the command the reading ended with
    Then nothing in the project has changed, and the records are as they were
    And the person's words are in no file but the records

  Scenario Outline: a record that <is> isn't passed off as silence
    Given a session in which the person typed "MINE-unread greet by first name"
    And the record <is>
    When said.mjs tries to read the record
    Then it says the record couldn't be read, and where it is, and not that nothing was said
    And it ends with the compared command without a place, to be run only once the person has been told and asked
    And that command runs

    Examples:
      | is                     |
      | is missing             |
      | may not be read        |
      | is empty               |
      | is not a record at all |

  # The record's form is Claude Code's own and changes between versions.
  Scenario: a record in a form the script doesn't know isn't passed off as silence
    Given a session in which the person typed "MINE-unread greet by first name"
    And the record is in a form nothing knows
    When said.mjs tries to read the record
    Then it says the record couldn't be read, and where it is, and not that nothing was said
    And it either names each entry by its line, or says to run compared only once the person has been told and asked
    And that command runs

  Scenario: an entry it can't place is named by file and line, and the rest is still printed
    Given a session in which the person typed "MINE-first greet by first name"
    And the record holds an entry of a kind nothing knows, saying "MINE-strange perhaps no badges"
    And the person then types "MINE-second and no photographs"
    And an agent's record holds an entry of a kind nothing knows, saying "MINE-oddagent perhaps a sheet"
    And the person then types "MINE-toagent keep the sheet" to an agent
    And the record ends with a line cut off part way
    When said.mjs reads the record
    Then it prints "MINE-first"
    And it prints "MINE-second"
    And it prints "MINE-toagent"
    And each of those entries is named by its file and line

  Scenario: an agent's record in a form the script doesn't know is named, not passed off as silence
    Given a session in which the person typed "MINE-lead greet by first name"
    And an agent's record is in a form nothing knows, holding "MINE-reformed no photographs"
    When said.mjs reads the record
    Then it prints "MINE-lead"
    And it names that agent's record

  Scenario: an agent's record that may not be read is named, and read once it can be
    Given a session in which the person typed "MINE-lead greet by first name"
    And the person then types "MINE-toagent keep the sheet" to an agent
    # Another agent's record reaches later than what couldn't be read.
    And the person then types "MINE-elsewhere and another" to another agent
    And that agent's record may not be read
    When said.mjs reads the record
    Then it prints "MINE-lead"
    And it names that agent's record
    When the comparison is noted done, with the command the reading ended with
    Given that agent's record may be read again
    When said.mjs reads the record
    Then it prints "MINE-toagent"

  Scenario: compared with no place leaves the last noted place, so a record that can be read again is read from there
    Given a session in which the person typed "MINE-first greet by first name"
    When said.mjs reads the record
    And the comparison is noted done, with the command the reading ended with
    Given the person then types "MINE-second and no badges"
    And the record may not be read
    When said.mjs tries to read the record
    And the comparison is noted done with that command
    Given the record may be read again
    When said.mjs reads the record
    Then it prints "MINE-second"
    And it does not print "MINE-first"
