import { render } from "@react-email/components";
import { EmailButton, EmailHeading, EmailLayout, EmailNote, EmailText } from "./layout";

type Rendered = { subject: string; html: string; text: string };

async function finish(subject: string, element: React.ReactElement): Promise<Rendered> {
  return { subject, html: await render(element), text: await render(element, { plainText: true }) };
}

const lineStyle = { margin: "0 0 12px", fontSize: "14px", lineHeight: "1.5" } as const;

/** To the studio: someone sent the lead form. Answers are rendered as text (React escapes them). */
export function newInquiryEmail(p: {
  studioName: string;
  clientName: string;
  formName: string;
  lines: { label: string; value: string }[];
  url: string;
}) {
  return finish(
    `New inquiry from ${p.clientName}`,
    <EmailLayout preview={`${p.clientName} sent your ${p.formName}`} studioName={p.studioName}>
      <EmailHeading>New inquiry</EmailHeading>
      <EmailText>
        {p.clientName} sent your {p.formName}. A project is waiting in the Inquiry stage.
      </EmailText>
      {p.lines.slice(0, 20).map((line, i) => (
        <p key={i} style={lineStyle}>
          <strong>{line.label}</strong>
          <br />
          {line.value.slice(0, 1000)}
        </p>
      ))}
      <EmailButton href={p.url}>Open the project</EmailButton>
    </EmailLayout>,
  );
}

export function questionnaireRequestEmail(p: {
  studioName: string;
  clientName: string;
  title: string;
  url: string;
}) {
  return finish(
    `${p.studioName} sent you a questionnaire`,
    <EmailLayout preview={p.title} studioName={p.studioName}>
      <EmailHeading>{p.title}</EmailHeading>
      <EmailText>
        Hi {p.clientName}, {p.studioName} has a few questions to help plan your project. It only
        takes a few minutes.
      </EmailText>
      <EmailButton href={p.url}>Answer the questions</EmailButton>
      <EmailNote>This link is private to you. Please don&apos;t forward it.</EmailNote>
    </EmailLayout>,
  );
}

export function questionnaireAnsweredEmail(p: {
  studioName: string;
  clientName: string;
  title: string;
  url: string;
}) {
  return finish(
    `${p.clientName} answered your questionnaire`,
    <EmailLayout preview={p.title} studioName={p.studioName}>
      <EmailHeading>Questionnaire answered</EmailHeading>
      <EmailText>
        {p.clientName} answered “{p.title}”.
      </EmailText>
      <EmailButton href={p.url}>Read the answers</EmailButton>
    </EmailLayout>,
  );
}

export function bookingConfirmedEmail(p: {
  studioName: string;
  name: string;
  title: string;
  when: string;
  location: string | null;
}) {
  return finish(
    `Booked: ${p.title} on ${p.when}`,
    <EmailLayout preview={p.when} studioName={p.studioName}>
      <EmailHeading>You&apos;re booked</EmailHeading>
      <EmailText>
        Hi {p.name}, your {p.title.toLowerCase()} with {p.studioName} is on {p.when}.
        {p.location ? ` Where: ${p.location}.` : ""}
      </EmailText>
      <EmailNote>
        The calendar invite is attached. To change the time, reply to this email.
      </EmailNote>
    </EmailLayout>,
  );
}

export function newBookingEmail(p: {
  studioName: string;
  name: string;
  email: string;
  title: string;
  when: string;
  notes: string | null;
  url: string;
}) {
  return finish(
    `New booking: ${p.name}, ${p.when}`,
    <EmailLayout preview={`${p.title} with ${p.name}`} studioName={p.studioName}>
      <EmailHeading>New booking</EmailHeading>
      <EmailText>
        {p.name} ({p.email}) booked {p.title.toLowerCase()} for {p.when}.
      </EmailText>
      {p.notes && <p style={lineStyle}>{p.notes.slice(0, 2000)}</p>}
      <EmailButton href={p.url}>See your bookings</EmailButton>
    </EmailLayout>,
  );
}
