# bookings-service: members book courts, cancel and are refunded through a service released on its own
- Code: `code/services/bookings`
- Check: `grep -q nextFreeHour code/services/bookings/src/book.js && grep -q refund code/services/bookings/src/refund.js`

## What it does
Takes members' bookings of courts by the hour, holds a booking while it is paid for, and refunds a cancellation made in time. Uses core and payments-client; deployed on its own.

## A court can't be booked twice for the same hour
- Check: `grep -q nextFreeHour code/services/bookings/src/book.js && grep -q lapse code/services/bookings/src/hold.js`

## A second request for a booked hour is refused with the next free hour
- Where: `code/services/bookings/src/book.js`
- In: two requests for the same court and hour
- Out: the first is booked; the second is refused, naming the next free hour
- Check: `grep -q nextFreeHour code/services/bookings/src/book.js`

## A booking held at checkout lapses after 10 minutes
- Where: `code/services/bookings/src/hold.js`
- In: a held booking, and 11 minutes passing on a clock the test moves
- Out: the hour free again
- Check: `grep -q lapse code/services/bookings/src/hold.js`

## A cancelled booking is refunded before the cut-off
- Check: `grep -q refund code/services/bookings/src/refund.js && grep -q notify code/services/bookings/src/refund.js`
- Try: book a court at the test club, cancel it a day ahead, and see the refund in the test card account

## A refund is made only for a cancellation 24 hours ahead
- Where: `code/services/bookings/src/refund.js`
- In: cancellations 25 and 23 hours ahead
- Out: the first refunded in full; the second refused with the reason
- Check: `grep -q refund code/services/bookings/src/refund.js`

## The member is told of the refund in the app
- Where: `code/services/bookings/src/refund.js`
- In: a refund made
- Out: a notice sent to the member's app with the amount
- Rests on: [The app shows a notice sent to it](../member-app/README.md#the-app-shows-a-notice-sent-to-it)
- Check: `grep -q notify code/services/bookings/src/refund.js`
