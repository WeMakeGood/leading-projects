# What each line on the list means

## Catalogue pages that list the shed's tools
- Check: `npx cucumber-js --strict plan/checks/catalogue.feature`

## Tool list page with each tool's photo and whether it is in
- Where: `src/catalogue/`
- In: the tools and the open loans
- Out: a page with each tool's name, photo, and "in" or "out, back on {date}"
- Check: `npx cucumber-js --strict plan/checks/catalogue-list.feature`

## A member finds out before walking down whether a tool is there
- Where: `src/catalogue/`
- In: a member with a phone
- Out: they know whether to come
- Check: `npx cucumber-js --strict plan/checks/catalogue-know.feature`

## A tool someone booked is there when they come on Saturday
- Check: `npx cucumber-js --strict plan/checks/booking.feature`

## Booking form that holds a tool for one member for a Saturday
- Where: `src/booking/`
- In: a signed-in member, a tool and a Saturday
- Out: the tool held for them; a second member asking for the same week is refused
- Check: `npx cucumber-js --strict plan/checks/booking-form.feature`

## Confirmation email naming the tool and the Saturday
- Where: `src/mailer/`
- In: a booking made
- Out: an email to the member through the relay
- Check: `npx cucumber-js --strict plan/checks/booking-email.feature`

## Tools come back on time without anyone chasing
- Check: `npx cucumber-js --strict plan/checks/returns.feature`

## Daily job that emails members whose loan is due tomorrow or overdue
- Where: `src/reminders/`
- In: the open loans, once a day
- Out: one email for each loan due tomorrow or overdue
- Check: `npx cucumber-js --strict plan/checks/returns-reminder.feature`

## The volunteers spend Saturday with people and not with the book
- Where: `src/desk/`
- In: a Saturday morning
- Out: tools handed out and taken back quickly
- Check: `npx cucumber-js --strict plan/checks/returns-desk.feature`

## Backup and restore commands for the database
- Check: `npx cucumber-js --strict plan/checks/backup.feature`

## Nightly job that copies the database to the second disk
- Where: `src/backup/`
- In: the database file, each night
- Out: a dated copy on the second disk
- Check: `npx cucumber-js --strict plan/checks/backup-nightly.feature`

## The shed goes from the paper book to running on the new system
- Where: `src/`
- In: the paper book
- Out: a shed that runs on the new system
- Check: `npx cucumber-js --strict plan/checks/backup-move.feature`
