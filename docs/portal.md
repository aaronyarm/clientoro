# Client portal

Each client gets a private page with their projects. On a project they see:

- documents the studio has sent (proposals, contracts, invoices, questionnaires), never drafts, each with a status in their words ("To sign", "To pay");
- upcoming bookings;
- a message thread with the studio;
- shared files, both ways.

## Links

- The studio makes a link on the client page ("Email a portal link"). It is emailed when the client has an address, and shown once so it can be sent another way. Only a SHA-256 of the token is stored, so a lost link can't be shown again; make a new one.
- Links work for 14 days and can be opened many times. They are not single-use because mail scanners open links before people do.
- An expired link offers "Email me a new link". The new link goes only to the email the studio has on file, never to an address typed on the page.
- "Turn off links" revokes every link the client has, expired ones included. A turned-off link can't ask for a new one, and studio replies stop carrying links until the studio makes a new one.
- Proposal, contract and invoice links sent separately keep working after the portal is turned off: they are separate private links.
- Every page, action and download checks the token again, and checks that the project belongs to that client.

## Limits

- New links: 5 per client per hour (studio and client together). Links inside message emails don't count and aren't shown in the client page's link count.
- Client messages: 20 per project per hour. Client uploads: 20 per project per hour.
- Files: up to 10 MB. PDF, images (JPEG, PNG, WebP, GIF, HEIC), Office documents, text, CSV and ZIP. The type comes from the file extension; downloads are always attachments and never cached. Removing a file deletes it from storage.
- Server actions accept bodies up to 11 MB (for uploads). This applies to every action, including public forms.

## Emails

- Studio message: emailed to the client, with a fresh portal link while the portal is on, and with the studio member as reply-to.
- Client message or upload: emailed to the studio owners, with the client as reply-to.
