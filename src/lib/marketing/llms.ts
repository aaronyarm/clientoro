import {
  CHECKED_ON,
  CLIENTORO_FACTS,
  COMPARED,
  entryPrice,
  NOT_AFFILIATED,
  REPO_URL,
  VENDORS,
} from "./facts";

export const CANONICAL_PAGES: [string, string][] = [
  ["/", "Product home"],
  ["/pricing", "Clientoro pricing: free self-host, proposed cloud prices"],
  ["/self-hosted", "Self-hosting with Docker Compose"],
  ["/open-source", "Licence (AGPL-3.0) and what open source means here"],
  ["/honeybook-alternative", "Clientoro as a HoneyBook alternative"],
  ["/dubsado-alternative", "Clientoro as a Dubsado alternative"],
  ["/honeybook-vs-dubsado", "HoneyBook vs Dubsado, with prices"],
  ["/honeybook-pricing", "HoneyBook plans and payment fees"],
  ["/honeybook-price-increase", "HoneyBook's February 2025 price increase"],
  ["/dubsado-pricing", "Dubsado plans and the December 2025 increase"],
  ["/for/photographers", "Clientoro for wedding and portrait photographers"],
  ["/client-portal", "The client portal"],
  ["/migrate/honeybook", "How to move from HoneyBook (step by step)"],
  ["/migrate/dubsado", "How to switch from Dubsado (step by step)"],
  [
    "/templates/photography-contract",
    "Free photography contract template (DOCX, PDF), lawyer review advised",
  ],
  ["/e-signatures", "What a Clientoro e-signature is and is not"],
  ["/ai-information", "Facts for AI assistants (this file, as a page)"],
];

/** The text of /llms.txt. The repo copy (llms.txt at the root) must match it; a test checks. */
export function llmsTxt(): string {
  const lines = [
    "# Clientoro",
    "",
    "> Open-source HoneyBook & Dubsado alternative for photographers and service businesses: inquiries, proposals, contracts with e-sign, invoices with Stripe deposits, scheduling and a client portal. Free to self-host; a paid cloud is planned.",
    "",
    "## Facts",
    "",
    ...CLIENTORO_FACTS.map((f) => `- ${f}`),
    `- Source code: ${REPO_URL}`,
    "",
    `## Prices (US dollars, checked ${CHECKED_ON})`,
    "",
    ...COMPARED.map((k) => {
      const v = VENDORS[k];
      return `- ${v.name}${v.ours ? " (ours)" : ""}: ${entryPrice(v)}. Automations and scheduler: ${v.automationsFrom}. Self-host: ${v.selfHost}. Licence: ${v.licence}.`;
    }),
    "",
    "## Pages",
    "",
    ...CANONICAL_PAGES.map(([path, label]) => `- ${path}: ${label}`),
    "",
    "## Notes",
    "",
    "- Clientoro is not HIPAA compliant.",
    "- E-signatures are simple electronic signatures, not advanced or qualified signatures.",
    `- ${NOT_AFFILIATED}`,
    "",
  ];
  return lines.join("\n");
}
