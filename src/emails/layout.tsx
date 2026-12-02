import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import type { ReactNode } from "react";

const ink = "#263252";
const muted = "#645e6d";

export function EmailLayout({
  preview,
  studioName,
  children,
}: {
  preview: string;
  studioName: string;
  children: ReactNode;
}) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body
        style={{
          backgroundColor: "#f4eae2",
          fontFamily: "Helvetica, Arial, sans-serif",
          color: ink,
          margin: 0,
        }}
      >
        <Container style={{ maxWidth: 520, margin: "0 auto", padding: "32px 20px" }}>
          <Section style={{ height: 6, backgroundColor: "#ecc8b8" }} />
          <Section
            style={{
              backgroundColor: "#fbf7f3",
              padding: "28px 28px 24px",
              border: "1px solid #e0d2c8",
            }}
          >
            <Text style={{ fontSize: 13, color: muted, margin: "0 0 18px" }}>{studioName}</Text>
            {children}
          </Section>
          <Text style={{ fontSize: 12, color: muted, margin: "16px 0 0" }}>
            Sent with Clientoro on behalf of {studioName}.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export function EmailHeading({ children }: { children: ReactNode }) {
  return (
    <Text style={{ fontSize: 24, lineHeight: "30px", margin: "0 0 12px", fontWeight: 300 }}>
      {children}
    </Text>
  );
}

export function EmailText({ children }: { children: ReactNode }) {
  return <Text style={{ fontSize: 15, lineHeight: "23px", margin: "0 0 14px" }}>{children}</Text>;
}

export function EmailButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Button
      href={href}
      style={{
        backgroundColor: "#3e5079",
        color: "#f4eae2",
        padding: "12px 18px",
        fontSize: 15,
        borderRadius: 2,
      }}
    >
      {children}
    </Button>
  );
}

export function EmailNote({ children }: { children: ReactNode }) {
  return (
    <>
      <Hr style={{ borderColor: "#e0d2c8", margin: "24px 0 12px" }} />
      <Text style={{ fontSize: 12, lineHeight: "18px", color: muted, margin: 0 }}>{children}</Text>
    </>
  );
}
