# Inquiry forms and questionnaires

## Inquiry forms

An inquiry form brings new clients in from the studio's website. Each reply creates a client and a project in the Inquiry stage, keeps the answers, and emails the studio owners.

- **Build it** in **Forms → New inquiry form**. Questions can be short answers, paragraphs, email, phone, date, number, choose one, or choose several. Every inquiry form asks for a name and an email. These two fill the new client and can't be removed or made optional. Phone, event date and "tell us about your plans" fill the client's phone, the project's event date and a note. If you change one of these to an answer type that doesn't fit, it stops filling that detail and its answer goes into the note.
- **Share it** as a link (`/f/<token>`), or **embed it**: the form page shows an `<iframe>` snippet with a few lines of script that grow the frame to fit. Only `/f/...` pages can be framed by other sites (`Content-Security-Policy: frame-ancestors *`). Every other page sends `X-Frame-Options: DENY` and `frame-ancestors 'none'`.
- **Repeat contacts.** If the email matches an existing client in the studio, that client gets a new project instead of a duplicate client record.
- **Spam.** A hidden field catches simple bots. Replies are limited to 5 per sender per form in 10 minutes. The limit is counted on a SHA-256 hash of the sender's IP and the form; the IP itself isn't stored. Without an IP (no proxy header), replies share one bucket.
- **Deleting** a form that has replies archives it instead. Its link stops working, and the clients and projects it created stay.

## Questionnaires

A questionnaire collects details once a client is booked: timings, names, preferences.

- Write it in **Forms → New questionnaire**, then send it from a project page. The client gets an email with a private link (`/p/questionnaire/<token>`). The client portal (M06) will list it too.
- The questions are copied when it's sent, so editing the questionnaire later doesn't change one a client already has.
- The client can answer once. The studio sees the answers on the project page (status "Answered") and gets an email.

## Conditional questions

Any question can be set to **show only when** an earlier "choose one" or "choose several" question has a given answer. Examples: "Who referred you?" when "How did you hear about us?" is Referral; "Which parts of the day?" when "Second photographer?" is Yes.

- The rule is checked in the browser and again on the server, by the same function (`visibleFields` in `src/lib/forms/fields.ts`). A hidden question is never required, and an answer to it is never stored.
- Conditions can only point at earlier questions, so they can't loop. Moving or deleting the source question clears conditions that no longer make sense.
