# member-app: a member books a court and sees notices in an app released on its own
- Code: `code/app`
- Check: `grep -q freeHours code/app/src/hours.js && grep -q showNotice code/app/src/notice.js`

## What it does
The members' app: lists free hours, books and pays through the bookings service, and shows the notices it is sent. Released through the app stores from its own repository.

## A member books a court from the app
- Check: `grep -q freeHours code/app/src/hours.js && grep -q holdBooking code/app/src/hours.js`

## The app lists the free hours
- Where: `code/app/src/hours.js`
- In: a court with two hours booked
- Out: the other hours listed as free
- Check: `grep -q freeHours code/app/src/hours.js`

## The app holds a booking at checkout
- Where: `code/app/src/hours.js`
- In: a member choosing a free hour
- Out: the hour held while the member pays
- Check: `grep -q holdBooking code/app/src/hours.js`

## The app shows a notice sent to it
- Where: `code/app/src/notice.js`
- In: a notice sent by the bookings service
- Out: the notice shown, with its amount
- Check: `grep -q showNotice code/app/src/notice.js`
