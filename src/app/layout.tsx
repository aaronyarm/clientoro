import type { Metadata } from "next";
import { Fraunces, Geist } from "next/font/google";
import { SITE } from "@/lib/site";
import "./globals.css";

const sans = Geist({ variable: "--font-sans-family", subsets: ["latin"] });
const display = Fraunces({ variable: "--font-display-family", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: `${SITE.name}: ${SITE.oneLiner}`, template: `%s · ${SITE.name}` },
  description: SITE.oneLiner,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
