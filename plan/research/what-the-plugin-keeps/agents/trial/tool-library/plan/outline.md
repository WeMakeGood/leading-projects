# Outline

## 1. What this is for
People in a village borrow tools from a shared shed instead of each buying their own. Two volunteers run the shed on Saturday mornings, and today everything is in a paper book that only one of them can read. The product lets people see what is in the shed and book it, and lets the volunteers know what is out and who has it.

## 2. Constraints
- One small server that a volunteer can restart. No paid services except the email relay.
- People use it on their phones.

## 3. Building blocks
The product is one deployable unit: a Node server with a SQLite file.

| Block | What it does |
| --- | --- |
| Catalogue pages | server-rendered pages listing tools with a photo and whether each is in |
| Booking | holds a tool for a member for a Saturday; one member per tool per week |
| Desk page | the volunteers' page, behind a shared passphrase, for handing out and taking back |
| Mailer | sends email through the relay over SMTP, from templates |
| Reminder job | runs daily and finds loans due tomorrow or overdue |
| Importer | a command that reads the paper book, typed into a CSV file, into the database |
| Backup | copies the SQLite file each night to a second disk, with a command to restore it |

## 4. Decisions
- Members sign in with a link sent by email, with no passwords.
- A loan lasts one week. It can be extended once if nobody has booked the tool.
- A failed email is retried three times over an hour, then shown on the desk page.
