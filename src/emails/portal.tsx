import { render } from "@react-email/components";
import { EmailButton, EmailHeading, EmailLayout, EmailNote, EmailText } from "./layout";

type Rendered = { subject: string; html: string; text: string };

async function finish(subject: string, element: React.ReactElement): Promise<Rendered> {
  return { subject, html: await render(element), text: await render(element, { plainText: true }) };
}

const quoteStyle = {
  margin: "0 0 16px",
  padding: "8px 0 8px 14px",
  borderLeft: "2px solid #C0B7BE",
  fontSize: "14px",
  lineHeight: "1.5",
  whiteSpace: "pre-line",
} as const;

const formatDay = (d: Date) =>
  new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" }).format(d);

/** To the client: a link into their portal. */
export function portalLinkEmail(p: {
  studioName: string;
  clientName: string;
  url: string;
  expiresAt: Date;
}) {
  return finish(
    `Your client portal with ${p.studioName}`,
    <EmailLayout
      preview="Your documents, invoices, files and messages in one place"
      studioName={p.studioName}
    >
      <EmailHeading>Your client portal</EmailHeading>
      <EmailText>
        Hi {p.clientName}, everything for your project with {p.studioName} is in one place:
        proposals, contracts, invoices, files and messages.
      </EmailText>
      <EmailButton href={p.url}>Open your portal</EmailButton>
      <EmailNote>
        This link is private to you and works until {formatDay(p.expiresAt)}. After that, open it to
        get a new one by email.
      </EmailNote>
    </EmailLayout>,
  );
}

/** To the client: the studio wrote in the project thread. */
export function studioMessageEmail(p: {
  studioName: string;
  clientName: string;
  projectTitle: string;
  body: string;
  url: string | null;
}) {
  return finish(
    `New message from ${p.studioName}`,
    <EmailLayout preview={p.body.slice(0, 90)} studioName={p.studioName}>
      <EmailHeading>New message</EmailHeading>
      <EmailText>
        Hi {p.clientName}, {p.studioName} wrote about {p.projectTitle}:
      </EmailText>
      <p style={quoteStyle}>{p.body.slice(0, 3000)}</p>
      {p.url ? (
        <>
          <EmailButton href={p.url}>Reply in your portal</EmailButton>
          <EmailNote>This link is private to you. Please don&apos;t forward it.</EmailNote>
        </>
      ) : (
        <EmailNote>To reply, answer this email or contact the studio directly.</EmailNote>
      )}
    </EmailLayout>,
  );
}

/** To the studio: the client wrote or shared a file in the portal. */
export function clientActivityEmail(p: {
  studioName: string;
  clientName: string;
  projectTitle: string;
  body: string | null;
  fileName: string | null;
  url: string;
}) {
  const subject = p.fileName
    ? `${p.clientName} shared ${p.fileName}`
    : `New message from ${p.clientName}`;
  return finish(
    subject,
    <EmailLayout preview={p.projectTitle} studioName={p.studioName}>
      <EmailHeading>{p.fileName ? "New file" : "New message"}</EmailHeading>
      <EmailText>
        {p.fileName
          ? `${p.clientName} shared ${p.fileName} on ${p.projectTitle}.`
          : `${p.clientName} wrote about ${p.projectTitle}:`}
      </EmailText>
      {p.body && <p style={quoteStyle}>{p.body.slice(0, 3000)}</p>}
      <EmailButton href={p.url}>Open the project</EmailButton>
    </EmailLayout>,
  );
}
