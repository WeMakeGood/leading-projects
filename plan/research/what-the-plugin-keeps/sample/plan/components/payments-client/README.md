# payments-client: a piece takes or returns a payment only through the card processor, never twice for one request
- Code: `code/packages/payments-client`
- Check: `grep -q oneUseKey code/packages/payments-client/src/pay.js && grep -q recordOnce code/packages/core/src/record.js`

## What it does
Takes and returns payments through the card processor's API for any piece that needs one. Uses core.

## A payment is taken once per request
- Check: `grep -q oneUseKey code/packages/payments-client/src/pay.js && grep -q retryReuses code/packages/payments-client/src/pay.js`

## A payment request carries a one-use key
- Where: `code/packages/payments-client/src/pay.js`
- In: a payment request
- Out: a key the processor uses to refuse a second charge
- Check: `grep -q oneUseKey code/packages/payments-client/src/pay.js`

## A retried payment reuses its one-use key
- Where: `code/services/bookings/src/hold.js`
- In: a payment retried after a timeout
- Out: the same key, so the card is charged once
- Check: `grep -q retryReuses code/packages/payments-client/src/pay.js`
