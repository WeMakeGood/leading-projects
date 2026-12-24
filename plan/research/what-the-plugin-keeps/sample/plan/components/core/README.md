# core: the library every piece uses records each change once, whichever piece sends it
- Code: `code/packages/core`
- Check: `grep -q recordOnce code/packages/core/src/record.js && grep -q sender code/packages/core/src/record.js`

## What it does
Records each change a piece sends, once, with the piece that sent it. Every other package uses it.

## A change is recorded once when sent twice
- Where: `code/packages/core/src/record.js`
- In: the same change sent twice
- Out: one record
- Check: `grep -q recordOnce code/packages/core/src/record.js`

## A change names the piece that sent it
- Where: `code/packages/core/src/record.js`
- In: a change sent by the bookings service
- Out: a record naming the bookings service
- Check: `grep -q sender code/packages/core/src/record.js`
