# E-signatures in Clientoro

Clientoro lets a client sign a contract online with a typed name or a drawn signature. This page explains what that signature is, what Clientoro records, and what it does not claim.

## What kind of signature it is

It is a simple electronic signature. Laws such as the US ESIGN Act and the Uniform Electronic Transactions Act (UETA), and the EU eIDAS Regulation, generally allow simple electronic signatures for ordinary business agreements such as photography or event contracts.

Clientoro does not create advanced (AdES) or qualified (QES) electronic signatures under eIDAS, and it does not use certificates issued by a trust service provider. Some documents need those, or a wet signature, in some countries: for example wills, property deeds, and some consumer or employment documents. Clientoro does not claim that its signatures are legally binding in every jurisdiction. If you are unsure whether an e-signature fits a document, ask a lawyer where you work.

## What happens when you send a contract

1. Clientoro fills in the merge fields (client name, event date, package, total).
2. It freezes the resulting title and text. From then on the text cannot change; a database rule enforces this.
3. It records a SHA-256 fingerprint of that frozen text, called the document hash.
4. The client gets a private link by email.

To change the terms after sending, void the contract and send a new one.

## What happens when the client signs

The client must tick "I agree to sign electronically" before the Sign button works. Then, in one database transaction, Clientoro:

1. Checks the frozen text still matches its document hash.
2. Builds a signed PDF with the contract text, the signature and an audit page.
3. Stores the PDF privately and records the SHA-256 of the PDF bytes.
4. Writes a signature event: signer name and email, typed or drawn, the drawn image, IP address, browser (user agent), time, consent, document hash and PDF hash.
5. Marks the contract signed, and moves the project to Booked if it was still at Inquiry or Proposal.

Signature events can't be edited or deleted, and a signed contract can't be changed or deleted. Database triggers enforce both rules.

Both the studio and the client then get an email with the signed PDF attached.

## Checking a signed PDF

The SHA-256 of the signed PDF is shown on the contract page in the studio and stored in the signature event. To check a copy, compute its SHA-256 and compare:

```sh
sha256sum "contract (signed).pdf"        # Linux
shasum -a 256 "contract (signed).pdf"    # macOS
certutil -hashfile "contract (signed).pdf" SHA256   # Windows
```

If even one byte of the file changed, the value is different. The stored value never changes when a file is altered later.

## IP addresses behind a proxy

Clientoro reads the signer's IP address from the first `X-Forwarded-For` entry, which a reverse proxy (Caddy, Traefik, nginx) sets. If you expose the app directly without a proxy, clients could set that header themselves. Run it behind a proxy that overwrites the header.

## Known limits

- Right-to-left text (Hebrew, Arabic) appears in the PDF with its letters, but the PDF library does not reorder right-to-left text. Check the PDF before relying on it for right-to-left contracts.
- Clientoro does not verify the signer's identity beyond possession of the private link sent to their email address.
