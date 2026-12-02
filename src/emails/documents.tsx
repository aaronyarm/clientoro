import { render } from "@react-email/components";
import { EmailButton, EmailHeading, EmailLayout, EmailNote, EmailText } from "./layout";

type Rendered = { subject: string; html: string; text: string };

async function finish(subject: string, element: React.ReactElement): Promise<Rendered> {
  return { subject, html: await render(element), text: await render(element, { plainText: true }) };
}

export function proposalSentEmail(p: {
  studioName: string;
  clientName: string;
  title: string;
  total: string;
  url: string;
}) {
  return finish(
    `${p.studioName} sent you a proposal: ${p.title}`,
    <EmailLayout preview={`Proposal for ${p.title}, ${p.total}`} studioName={p.studioName}>
      <EmailHeading>Your proposal is ready</EmailHeading>
      <EmailText>
        Hi {p.clientName}, here is the proposal for {p.title}. The total is {p.total}. You can
        review it and accept or decline online.
      </EmailText>
      <EmailButton href={p.url}>Review the proposal</EmailButton>
      <EmailNote>This link is private to you. Please don&apos;t forward it.</EmailNote>
    </EmailLayout>,
  );
}

export function contractSentEmail(p: {
  studioName: string;
  clientName: string;
  title: string;
  url: string;
}) {
  return finish(
    `${p.studioName} sent you a contract to sign: ${p.title}`,
    <EmailLayout preview={`Please review and sign ${p.title}`} studioName={p.studioName}>
      <EmailHeading>A contract is ready to sign</EmailHeading>
      <EmailText>
        Hi {p.clientName}, please read {p.title} and sign it online. It takes a minute, and you can
        sign with your typed name or by drawing your signature.
      </EmailText>
      <EmailButton href={p.url}>Read and sign</EmailButton>
      <EmailNote>This link is private to you. Please don&apos;t forward it.</EmailNote>
    </EmailLayout>,
  );
}

export function contractSignedEmail(p: {
  studioName: string;
  signerName: string;
  title: string;
  documentHash: string;
  forStudio: boolean;
}) {
  const subject = p.forStudio ? `${p.signerName} signed ${p.title}` : `Signed: ${p.title}`;
  return finish(
    subject,
    <EmailLayout preview={subject} studioName={p.studioName}>
      <EmailHeading>{p.forStudio ? "Contract signed" : "Thanks, it's signed"}</EmailHeading>
      <EmailText>
        {p.forStudio
          ? `${p.signerName} signed ${p.title}. The signed PDF with its audit trail is attached and saved in Clientoro.`
          : `You signed ${p.title}. A copy of the signed PDF with its audit trail is attached. Keep it for your records.`}
      </EmailText>
      <EmailNote>Document SHA-256: {p.documentHash}</EmailNote>
    </EmailLayout>,
  );
}
