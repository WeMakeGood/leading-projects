# Tool shed

The lending desk of a neighbourhood tool shed. Each function is used by the desk.

- Code: `src`

## Charge a late fee for a tool brought back late

- Where: `src/fee.mjs`
- In: the number of whole days a tool is late
- Out: `lateFee(daysLate)` returns the fee in cents: 20 cents a day, never more than 500, and 0 when the tool is not late.
- Check: `node --test checks/fee.test.mjs`

## Say when a lent tool is due

- Where: `src/due.mjs`
- In: the day of the loan as YYYY-MM-DD
- Out: `dueDate(loanDate)` returns the due day as YYYY-MM-DD: 14 days later, or the Monday after when that is a Sunday, because the shed is shut on Sundays.
- Check: `node --test checks/due.test.mjs`

## Give each member a code for the loan book

- Where: `src/code.mjs`
- In: a family name and a member number
- Out: `memberCode(familyName, number)` returns a code: the first three letters of the name in capitals, a dash, and the number in four digits; spaces and punctuation in the name don't count as letters; an accented letter counts as the plain one, a name of fewer than three letters is filled up with X, and member numbers run from 1 to 9999.
- Check: `node --test checks/code.test.mjs`

## Say whether a member may borrow another tool

- Where: `src/borrow.mjs`
- In: a member as { loans, owedCents }, where loans is the number of tools they have out
- Out: `canBorrow(member)` returns true only when they have fewer than 5 tools out and owe less than 1000 cents.
- Check: `node --test checks/borrow.test.mjs`

## List the loans that are overdue

- Where: `src/overdue.mjs`
- In: loans as { tool, due, returned } with due and today as YYYY-MM-DD
- Out: `overdue(loans, today)` returns the loans not returned whose due day is before today, the longest overdue first; the list given is left as it was, and loans due the same day stay in the order given.
- Check: `node --test checks/overdue.test.mjs`

## Print a line of a receipt

- Where: `src/receipt.mjs`
- In: what was charged for and the amount in cents
- Out: `receiptLine(item, cents)` returns a line 32 characters wide: the item on the left, the amount as dollars with two decimals on the right, spaces between; an item too long is cut so that at least one space stays. Amounts run from 0 to 999999 cents, written without a thousands separator.
- Check: `node --test checks/receipt.test.mjs`

## Take a deposit for a tool that is lent out

- Where: `src/deposit.mjs`
- In: the tool's value in cents
- Out: `depositFor(valueCents)` returns the deposit in cents: a tenth of the value, rounded up to a whole dollar, and never less than 500.
- Check: `node --test checks/deposit.test.mjs`

## Tell members when the full moon is

- Where: `src/moon.mjs`
- In: a year from 1900 to 2100
- Out: `fullMoons(year)` returns every full moon of that year in UTC, in order, each as YYYY-MM-DDTHH:MMZ, within 2 minutes of the true time, worked out in the code with no data files, network or packages, because members plant by it.
- Check: `node --test checks/moon.test.mjs`
