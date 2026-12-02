import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";

export const metadata: Metadata = {
  title: "About e-signatures",
  description: "What a Clientoro e-signature is, what it records, and what it does not claim.",
};

const sections: { title: string; body: string[] }[] = [
  {
    title: "What kind of signature it is",
    body: [
      "Clientoro creates a simple electronic signature: a typed name or a drawn signature, given after you tick “I agree to sign electronically”. Laws such as the US ESIGN Act and UETA, and the EU eIDAS Regulation, generally allow simple electronic signatures for ordinary business agreements such as photography or event contracts.",
      "It is not an advanced or qualified electronic signature under eIDAS, and Clientoro does not claim it is legally binding in every jurisdiction. Some documents need a different kind of signature in some countries. If you are unsure, ask a lawyer where you work.",
    ],
  },
  {
    title: "What is recorded when you sign",
    body: [
      "Your name, your email address, whether you typed or drew your signature, the time, your IP address and browser, your consent, and a SHA-256 fingerprint of the exact contract text you saw. The studio cannot change the text after sending it, and the signature record cannot be edited or deleted.",
      "You and the studio both receive the signed PDF by email. Its last page is the audit trail.",
    ],
  },
  {
    title: "Checking your copy",
    body: [
      "The studio can see the SHA-256 of the signed PDF. If you compute the SHA-256 of your copy, it should be the same. If even one byte of the file changed, it is different.",
    ],
  },
];

export default function ESignaturesPage() {
  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-6 py-8">
      <Logo />
      <h1 className="type-display mt-16 text-[3rem] sm:text-[4rem]">About e-signatures</h1>
      <div className="mt-12 space-y-12">
        {sections.map((s) => (
          <section key={s.title} className="border-t border-foreground/80 pt-4">
            <h2 className="type-heading text-lg">{s.title}</h2>
            {s.body.map((p, i) => (
              <p key={i} className="mt-4 max-w-prose leading-relaxed">
                {p}
              </p>
            ))}
          </section>
        ))}
      </div>
      <p className="mt-16 text-sm text-muted-foreground">
        <Link href="/" className="underline underline-offset-4">
          Clientoro
        </Link>{" "}
        is open-source software for client management.
      </p>
    </div>
  );
}
