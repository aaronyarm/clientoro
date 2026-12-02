import { render } from "@react-email/components";
import { EmailButton, EmailHeading, EmailLayout, EmailNote, EmailText } from "./layout";

type Rendered = { subject: string; html: string; text: string };

async function finish(subject: string, element: React.ReactElement): Promise<Rendered> {
  return { subject, html: await render(element), text: await render(element, { plainText: true }) };
}

export function invoiceSentEmail(p: {
  studioName: string;
  clientName: string;
  number: string;
  title: string;
  total: string;
  firstDue: { label: string; amount: string; date: string };
  url: string;
}) {
  return finish(
    `${p.studioName} sent you invoice ${p.number}`,
    <EmailLayout
      preview={`${p.firstDue.label} of ${p.firstDue.amount} due ${p.firstDue.date}`}
      studioName={p.studioName}
    >
      <EmailHeading>Invoice {p.number}</EmailHeading>
      <EmailText>
        Hi {p.clientName}, here is the invoice for {p.title}. The total is {p.total}. The{" "}
        {p.firstDue.label.toLowerCase()} of {p.firstDue.amount} is due {p.firstDue.date}, and you
        can pay it online by card.
      </EmailText>
      <EmailButton href={p.url}>View and pay</EmailButton>
      <EmailNote>This link is private to you. Please don&apos;t forward it.</EmailNote>
    </EmailLayout>,
  );
}

export function paymentReceiptEmail(p: {
  studioName: string;
  clientName: string;
  number: string;
  label: string;
  amount: string;
  remaining: string | null;
  url: string;
}) {
  return finish(
    `Payment received: ${p.number}`,
    <EmailLayout preview={`${p.amount} received, thank you`} studioName={p.studioName}>
      <EmailHeading>Thank you, payment received</EmailHeading>
      <EmailText>
        Hi {p.clientName}, {p.studioName} received your {p.label.toLowerCase()} of {p.amount} for
        invoice {p.number}.{" "}
        {p.remaining ? `${p.remaining} is left to pay.` : "The invoice is now paid in full."}
      </EmailText>
      <EmailButton href={p.url}>View the invoice</EmailButton>
      <EmailNote>Stripe also sends a card receipt for this payment.</EmailNote>
    </EmailLayout>,
  );
}

export function paymentReceivedEmail(p: {
  studioName: string;
  clientName: string;
  number: string;
  label: string;
  amount: string;
  paidInFull: boolean;
}) {
  return finish(
    `${p.clientName} paid ${p.amount} on ${p.number}`,
    <EmailLayout preview={`${p.label} received`} studioName={p.studioName}>
      <EmailHeading>{p.paidInFull ? "Invoice paid in full" : "Payment received"}</EmailHeading>
      <EmailText>
        {p.clientName} paid the {p.label.toLowerCase()} of {p.amount} on invoice {p.number}. The
        money goes to your Stripe account on its usual payout schedule.
      </EmailText>
    </EmailLayout>,
  );
}

export function invoiceReminderEmail(p: {
  studioName: string;
  clientName: string;
  number: string;
  label: string;
  amount: string;
  date: string;
  overdue: boolean;
  url: string;
}) {
  return finish(
    p.overdue
      ? `Overdue: ${p.number} from ${p.studioName}`
      : `Reminder: ${p.number} is due ${p.date}`,
    <EmailLayout preview={`${p.label} of ${p.amount}`} studioName={p.studioName}>
      <EmailHeading>{p.overdue ? "A payment is overdue" : "A payment is due soon"}</EmailHeading>
      <EmailText>
        Hi {p.clientName}, the {p.label.toLowerCase()} of {p.amount} on invoice {p.number}{" "}
        {p.overdue ? `was due ${p.date}` : `is due ${p.date}`}. You can pay it online in a minute.
      </EmailText>
      <EmailButton href={p.url}>Pay now</EmailButton>
      <EmailNote>If you have already paid, thank you, and please ignore this email.</EmailNote>
    </EmailLayout>,
  );
}
