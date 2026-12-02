# Scheduling

Booking links let clients pick a time. Each booking emails both sides (the client gets a calendar invite) and can open a project in the Inquiry stage.

## Booking links

In **Bookings → New booking link**, set:

- the meeting's name, length and location;
- the time zone and weekly working hours;
- free time before and after each meeting;
- minimum notice and how far ahead clients can book;
- whether each booking opens a project.

The public page is `/b/<token>`. Slots start every 30 minutes (every 15 for meetings of 15 minutes or less) inside the working hours. Times are shown in the link's time zone, and the page says which.

## No double bookings

- Bookings never overlap, across all of a studio's booking links, free time included. Free time doesn't stack: with 15 minutes after one meeting and 15 before the next, the gap is 15 minutes, not 30.
- The server never trusts the time the browser sends. It recomputes the open slots and books only one of them.
- Booking happens in a transaction that first locks the studio's workspace row, so two people booking at once can't both get overlapping times. A unique index on the start time backs this up.
- Abuse: a hidden field catches simple bots, and one sender can make at most 3 bookings per studio per hour (counted on a hash of the IP, never the IP itself).
- Cancelled bookings free their time. The studio cancels from the Bookings page. Clients reply to the confirmation email to change a time; client self-service arrives with the portal.

## Google Calendar (optional)

When a studio connects Google Calendar, busy times on its main calendar hide booking slots. A booking is also checked against them before it's saved. Clientoro asks only for the `calendar.freebusy` scope, plus `openid email` to show which account is connected. It never sees event titles and never writes to the calendar. The refresh token is stored encrypted with `ENCRYPTION_KEY`.

To enable it on a self-hosted server:

1. In Google Cloud, create a project. Configure the OAuth consent screen and add the scope `https://www.googleapis.com/auth/calendar.freebusy`.
2. Create an OAuth client of type "Web application". Add `APP_URL/api/google/callback` as an authorised redirect URI.
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `ENCRYPTION_KEY` in `.env`, then restart.
4. In **Bookings**, choose **Connect Google Calendar**.

If Google can't be reached, the booking page shows slots based on Clientoro's own bookings, and a booking still goes through. A Google outage doesn't close the studio's booking page, but a time that is busy only in Google could be booked during it. Disconnecting revokes the token and goes back to Clientoro's own bookings only.

The Google flow has unit tests with a fake Google server. It has not been run against real Google.
