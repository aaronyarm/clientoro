import { render } from "@react-email/components";
import { EmailButton, EmailHeading, EmailLayout, EmailText } from "./layout";

type Rendered = { subject: string; html: string; text: string };

async function finish(subject: string, element: React.ReactElement): Promise<Rendered> {
  return { subject, html: await render(element), text: await render(element, { plainText: true }) };
}

const bodyStyle = {
  margin: "0 0 16px",
  fontSize: "15px",
  lineHeight: "1.6",
  whiteSpace: "pre-line",
} as const;

/** The "send an email" workflow step: the studio's own words, as plain text (React escapes them). */
export function workflowEmail(p: { studioName: string; subject: string; body: string }) {
  return finish(
    p.subject,
    <EmailLayout preview={p.body.slice(0, 90)} studioName={p.studioName}>
      <p style={bodyStyle}>{p.body}</p>
    </EmailLayout>,
  );
}

const ASK: Record<
  "proposal" | "contract" | "questionnaire",
  { heading: string; text: string; button: string }
> = {
  proposal: {
    heading: "Your proposal is waiting",
    text: "has a proposal ready for you. Have a look when you have a minute and let them know what you think.",
    button: "See the proposal",
  },
  contract: {
    heading: "Your contract is ready to sign",
    text: "is waiting for your signature on the contract. Signing takes a minute.",
    button: "Review and sign",
  },
  questionnaire: {
    heading: "A few questions are waiting",
    text: "sent you a few questions to help plan your project.",
    button: "Answer the questions",
  },
};

/** A friendly nudge about a proposal, contract or questionnaire that is still open. */
export function documentReminderEmail(p: {
  studioName: string;
  clientName: string;
  kind: "proposal" | "contract" | "questionnaire";
  title: string;
  url: string;
}) {
  const ask = ASK[p.kind];
  return finish(
    `Reminder: ${p.title}`,
    <EmailLayout preview={ask.heading} studioName={p.studioName}>
      <EmailHeading>{ask.heading}</EmailHeading>
      <EmailText>
        Hi {p.clientName}, {p.studioName} {ask.text}
      </EmailText>
      <EmailButton href={p.url}>{ask.button}</EmailButton>
    </EmailLayout>,
  );
}
