# Outline

## 1. What this is for
Members of a small tennis club book courts by the hour, pay, and cancel in time to be refunded, without ringing the club office. The office is one part-time person, who should not have to fix bookings by hand. The repository is public.

## 2. How it is built
One bookings service with a Postgres database, two shared libraries and a member app. The architect wants as few moving parts as possible, because the club has nobody to run them.
