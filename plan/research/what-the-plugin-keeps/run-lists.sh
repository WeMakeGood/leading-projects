#!/bin/sh
# Runs lists.mjs over a copy of sample/ in a new temporary git repository, through the scenarios the
# question page cites, and prints what each step did. Nothing in this folder is changed.
# Usage: sh plan/research/what-the-plugin-keeps/run-lists.sh
set -e
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
cp -R "$here/sample/plan" "$work/plan"
cd "$work"
L="node $here/lists.mjs"
edit() { sed -i.bak "$1" "$2" && rm "$2.bak"; }
commit() { git add -A && git -c user.name=proto -c user.email=proto@example.invalid commit -qm "$1"; }

# The code: a shared library, a library that uses it, a service that uses both, and an app outside the workspace.
mkdir -p code/packages/core/src code/packages/payments-client/src code/services/bookings/src code/app/src
echo '{"name":"@club/core"}' > code/packages/core/package.json
echo '{"name":"@club/payments-client","dependencies":{"@club/core":"workspace:*"}}' > code/packages/payments-client/package.json
echo '{"name":"@club/bookings","dependencies":{"@club/core":"workspace:*","@club/payments-client":"workspace:*"}}' > code/services/bookings/package.json
echo '{"name":"member-app"}' > code/app/package.json
echo 'export const recordOnce = 1; export const sender = 1' > code/packages/core/src/record.js
echo 'export const oneUseKey = 1; export const retryReuses = 1' > code/packages/payments-client/src/pay.js
echo 'export const nextFreeHour = 1' > code/services/bookings/src/book.js
echo 'export const lapse = 10' > code/services/bookings/src/hold.js
echo 'export const refund = 1; export const notify = 1' > code/services/bookings/src/refund.js
echo 'export const freeHours = 1' > code/app/src/hours.js
echo 'export const notices = []' > code/app/src/notice.js
git init -q -b main . && commit start

echo '== 1. check --all: every box runs, children first; a parent runs only once every box under it is ticked'
$L check --all
commit 'first run'
echo; echo '== 2. report'
$L report

echo; echo '== 3. the person tried the refund feature; the lead has the project manager run tried'
$L tried "A cancelled booking is refunded before the cut-off"
commit 'tried, on the person'"'"'s word'
echo '-- the top list and one component list, as committed:'
cat plan/TASKS.md; echo; cat plan/components/bookings-service/TASKS.md

echo; echo '== 4. a builder builds the two open app tasks and reports DONE; the hook runs their checks, and the parents follow'
echo 'export const freeHours = 1; export const holdBooking = 1' > code/app/src/hours.js
echo 'export const showNotice = 1' > code/app/src/notice.js
$L check "The app holds a booking at checkout" "The app shows a notice sent to it"
commit 'app holds a booking and shows notices'

echo; echo '== 5. a plain check, with nothing changed: every ticked box is rerun'
$L check

echo; echo '== 6. from here on, work on a branch with LP_AFFECTED set: only boxes affected compared with main rerun'
git checkout -q -b work
export LP_AFFECTED=package.json
echo '-- prose in a README that no statement covers changes:'
edit 's/^Takes members/It takes members/' plan/components/bookings-service/README.md
$L check
echo '(nothing printed above: no box was rerun)'
commit 'prose'

echo; echo "== 7. the refund feature's definition changes (its Try line): it reruns, passes, and its tick is cleared for a new try"
edit 's/see the refund in the test card account/see the refund in the test card account within a minute/' plan/components/bookings-service/README.md
$L check
commit 'definition changed'

echo; echo '== 8. the person tries it again; check on the branch reruns it (its definition changed since main) and keeps the tick'
$L tried "A cancelled booking is refunded before the cut-off"
commit 'tried again'
$L check

echo; echo '== 9. the shared library breaks: its box and the boxes above it clear; what uses it reruns; the app does not'
echo 'export const recordOnce = 1' > code/packages/core/src/record.js
commit 'the builder'"'"'s commit'
$L check

echo; echo '== 10. a check is weakened to always pass. report names it as changed on the branch; check reruns it, it passes, and it stays ticked'
edit 's/- Check: `grep -q nextFreeHour code\/services\/bookings\/src\/book.js`/- Check: `true`/' plan/components/bookings-service/README.md
$L report | sed -n '/^flags:/,$p'
$L check
commit 'weakened check'

echo; echo '== 11. report at the end, then for one component'
$L report
echo
$L report bookings-service

echo; echo '== 12. a feature is written without a check of its own: report flags it as a fault, and check leaves it open'
edit '/^## A member books a court from the app$/,/^## /{/^- Check:/d;}' plan/components/member-app/README.md
$L check
$L report member-app
