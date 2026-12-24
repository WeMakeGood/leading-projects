# Task lists the researcher wrote for the tool library

The same brief ([researcher-list.txt](../researcher-list.txt)) and the same made-up product, on Sonnet, one run each. Only the lines are kept here, without their links. A reader with no context was then given only the list and asked, for each line, what it would build ([reader-list.txt](../reader-list.txt)).

## Before: [the earlier draft](../before/researcher.md)

- Find a tool
  - Search tools by name or kind
  - Show whether each tool is in and when a tool that is out is due back
  - Serve catalogue pages that read well on a phone
- Sign in without a password
  - Email a sign-in link
  - Sign the member in when they open the link
- Book a tool
  - Book an available tool for a Saturday
  - Refuse a second booking of the same tool for the same week
  - Email the booking confirmation
- Keep a tool longer
  - Extend a loan by a week
  - Refuse an extension when the tool is booked or already extended
  - Offer the extension on the member's loans page
- Run the desk on Saturday
  - Keep the desk page behind the shared passphrase
  - Show who is coming and what they booked
  - Hand out a booked tool
  - Take a tool back
  - Show what is out and who has it
  - Mark a returned tool broken and block booking until it is mended
- Send email
  - Send an email through the relay from a template
  - Retry a failed email three times over an hour
  - Show emails that still failed on the desk page
- Get tools back
  - Find loans due tomorrow or overdue
  - Email each member a reminder once a day
  - Run the reminder job every day
- Leave the paper book behind
  - Read the CSV into tools and loans
  - Refuse a CSV with a bad row and make a second run harmless
  - Show carried-over loans as out
- Not lose everything
  - Copy the database to the second disk each night
  - Restore the database from a copy with one command
- Hand it to someone new
  - Start the server from one command and one settings file
  - Change the passphrase and relay settings without touching code
  - Write the runbook for a new volunteer

Eight of the ten parents are the titles of the eight stories, word for word. The tasks under them can be built. So this brief shows the fault in the parents only.

## After: the later wording

- Foundation
  - Database schema for tools, members, bookings, loans, emails and login links
  - Web server with a phone-sized page layout and a health page
  - Daily job scheduler that runs named jobs once a day and catches up after a restart
  - Cucumber test harness with a fresh app, fake mail relay and fixed clock
- Catalogue pages
  - Tool list page showing each tool with its photo and whether it is in
  - Search box that filters the tool list by name or kind
  - Due-back date shown on every tool that is out
  - Tool photo display with a placeholder for tools without one
  - Tool page with name, kind, photo and status
- Sign-in by email link
  - Sign-in form that emails a one-time link
  - Link page that signs the member in for 30 days, and a sign-out button
  - Name prompt shown once to a member signing in for the first time
- Booking
  - List of Saturdays a tool can be booked for
  - Book form on the tool page that holds a tool for a member for a Saturday
  - One-member-per-tool-per-Saturday rule that refuses a second booking
  - Refusal to book a tool that is being mended
  - Booking confirmation email naming the tool, the Saturday and the opening time
  - My bookings page listing a member's bookings and loans, with cancel
- Extending a loan
  - Extend button that moves a loan's due date on by a week, once only
  - Refusal to extend a loan while anyone has booked the tool
- Desk page
  - Shared passphrase gate on every desk page
  - Arrivals list of who is coming this Saturday and what they booked
  - Out list of every tool that is out, who has it and when it is due
  - Hand-out button that turns a booking into a loan due in a week
  - Broken and mended buttons with a list of tools being mended
  - Take-back button that closes a loan and can mark the tool broken
- Mailer
  - SMTP sender that delivers one queued email through the relay
  - Email templates for sign-in link, booking confirmation, due-tomorrow and overdue
  - Outbox that retries a failed email three times over an hour
  - Failed-emails list on the desk page
- Reminder job
  - Due-tomorrow reminder email for each loan due the next day
  - Overdue reminder email each day for each loan past its due date
  - Daily reminder run registered with the scheduler and safe to run twice
- Importer
  - CSV reader that checks the typed-up paper book and reports bad lines
  - Import command that loads tools, members and open loans from the CSV
  - Paper-book CSV template and typing guide for volunteers
- Backup and restore
  - Nightly backup job that copies a checked snapshot of the database to the second disk
  - Restore command that puts the newest or a chosen backup back in place
  - Last-backup status on the desk page with a warning when it is stale
- Handing over
  - Example settings file and a start-up check that names any missing setting
  - Setup and restart guide in the repository README
  - Volunteer runbook for restarting, changing the passphrase, restoring and failed emails

It added pieces no story asks for, such as the last-backup status, and named most of them in its report.

A first wording of the fix said only that "a builder knows what they would make" from a line. It gave labels such as "Saturdays" and kept some parents as goals, such as "Find a tool" and "Keep a tool longer". The current wording adds that a line names a piece and says what it does, and that a parent isn't the title of a story.

## What the reader said

- **Before:** it could say what to build for most tasks, and took each parent as a group, guessing "Reminders" for "Get tools back". It didn't call the parents stories.
- **After:** it could name what to build for every line. What it lacked were details that belong in the definitions, such as the CSV's columns.
- **The plugin's own list as first written:** "The lines are outcomes, not build instructions." Of the two trial projects: "They are outcomes rather than things to build."
- **The plugin's own list as rewritten:** it named something to build for every line except "Everything the design cuts is removed from the plugin and its checks", which needs the design. For about ten lines it said the wording alone wasn't enough to build from: it had only the list and not the definitions.
