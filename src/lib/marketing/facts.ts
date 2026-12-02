/**
 * Every public claim about prices and products, in one place. The marketing
 * pages, the README table, llms.txt and the JSON-LD all read from here.
 *
 * Competitor prices were read on CHECKED_ON from each vendor's own pricing
 * page, except where a note says otherwise. Other cells say only what those
 * pages (or a cited help page) state; anything else is "Not checked". Do not
 * edit a price without re-checking the source and moving CHECKED_ON.
 */

export const CHECKED_ON = "2026-12-02";
export const CHECKED_ON_LABEL = "2 December 2026";

export const REPO_URL = "https://github.com/aaronyarm/clientoro";

export type Source = { label: string; url: string };

export const SOURCES = {
  honeybookPricing: { label: "HoneyBook pricing page", url: "https://www.honeybook.com/pricing" },
  honeybookPayments: {
    label: "HoneyBook online payments page",
    url: "https://www.honeybook.com/online-payments",
  },
  honeybookHike: {
    label: "Fstoppers: HoneyBook's price hike (third-party)",
    url: "https://fstoppers.com/business/honeybooks-price-hike-coming-heres-what-need-know-and-how-save-690584",
  },
  honeybookContactsExport: {
    label: "HoneyBook help centre: download and export your contacts list",
    url: "https://help.honeybook.com/en/articles/2650752-export-your-honeybook-contacts-list",
  },
  dubsadoProjectsExport: {
    label: "Dubsado help centre: exporting project data",
    url: "https://help.dubsado.com/en/articles/15920571-exporting-project-data",
  },
  dubsadoImport: {
    label: "Dubsado help centre: bulk import or export your contact list",
    url: "https://help.dubsado.com/en/articles/15920585-bulk-import-or-export-your-contact-list",
  },
  dubsadoPricing: { label: "Dubsado pricing page", url: "https://www.dubsado.com/pricing" },
  dubsadoPlans: {
    label: "Dubsado help centre: choose the right plan",
    url: "https://help.dubsado.com/en/articles/15920232-choose-the-right-dubsado-plan-for-your-business",
  },
  dubsadoHike: {
    label: "Agiled: Dubsado pricing 2026 (third-party)",
    url: "https://agiled.app/blog/dubsado-pricing",
  },
  moxiePricing: { label: "Moxie pricing page", url: "https://www.withmoxie.com/pricing" },
  bonsaiPricing: { label: "Bonsai pricing page", url: "https://www.hellobonsai.com/pricing" },
} satisfies Record<string, Source>;

/** A price in whole US dollars. */
export type Plan = {
  name: string;
  monthly: number | null;
  /** Per month when billed yearly. */
  annualPerMonth: number | null;
  /** Total for a year, when the vendor shows one. */
  annualTotal?: number;
  perUser?: boolean;
  includes: string;
};

export type Vendor = {
  key: "clientoro" | "honeybook" | "dubsado" | "moxie" | "bonsai";
  name: string;
  ours?: boolean;
  plans: Plan[];
  /** The cheapest plan that has both automations and a scheduler. */
  automationsFrom: string;
  selfHost: string;
  eSign: string;
  payments: string;
  importer: string;
  licence: string;
  sources: Source[];
  notes: string[];
};

export const VENDORS: Record<Vendor["key"], Vendor> = {
  clientoro: {
    key: "clientoro",
    name: "Clientoro",
    ours: true,
    plans: [
      {
        name: "Self-hosted",
        monthly: 0,
        annualPerMonth: 0,
        includes: "Every feature, on your own server",
      },
      {
        name: "Cloud Solo (proposed)",
        monthly: 12,
        annualPerMonth: 10,
        annualTotal: 120,
        includes: "Every feature, hosted for you",
      },
      {
        name: "Cloud Studio (proposed)",
        monthly: 29,
        annualPerMonth: 24.17,
        annualTotal: 290,
        includes: "Up to 5 users; custom domain when it ships",
      },
    ],
    automationsFrom: "Every plan, including free self-hosting",
    selfHost: "Yes, with Docker",
    eSign: "Simple electronic signature with an audit trail",
    payments: "Your own Stripe account, no Clientoro fee",
    importer: "Contacts and projects from CSV; PDFs kept, optional AI rebuild",
    licence: "AGPL-3.0 (open source)",
    sources: [],
    notes: [
      "Cloud prices are proposed and not yet approved. The cloud is not open yet.",
      "Online payments need a Stripe account, so they work only where Stripe is available.",
    ],
  },
  honeybook: {
    key: "honeybook",
    name: "HoneyBook",
    plans: [
      { name: "Starter", monthly: 36, annualPerMonth: 29, includes: "Core client flow" },
      {
        name: "Essentials",
        monthly: 59,
        annualPerMonth: 49,
        includes: "Adds automations and the scheduler; up to 2 team members",
      },
      {
        name: "Premium",
        monthly: 129,
        annualPerMonth: 109,
        includes: "Unlimited team members",
      },
    ],
    automationsFrom: "Essentials, $59/mo ($49/mo billed yearly)",
    selfHost: "No",
    eSign: "Yes, every plan",
    payments: "HoneyBook processes card and ACH payments itself",
    importer: "Not checked",
    licence: "Proprietary",
    sources: [SOURCES.honeybookPricing, SOURCES.honeybookPayments],
    notes: [
      "On 2 December 2026 the pricing page showed a holiday discount; these are the list prices.",
      "Card payments cost from 2.9% + 25¢ and ACH bank payments 1.5%, per HoneyBook's payments page.",
      "HoneyBook sells in the US, Canada, the UK and Australia.",
    ],
  },
  dubsado: {
    key: "dubsado",
    name: "Dubsado",
    plans: [
      {
        name: "Starter",
        monthly: 35,
        annualPerMonth: 27.92,
        annualTotal: 335,
        includes: "Core client flow; 3 extra users included",
      },
      {
        name: "Premier",
        monthly: 55,
        annualPerMonth: 43.75,
        annualTotal: 525,
        includes: "Adds automated workflows and scheduling; 3 extra users included",
      },
    ],
    automationsFrom: "Premier, $55/mo ($525/yr)",
    selfHost: "No",
    eSign: "Not checked",
    payments: "Not checked",
    importer: "Contacts from CSV",
    licence: "Proprietary",
    sources: [SOURCES.dubsadoPricing, SOURCES.dubsadoPlans, SOURCES.dubsadoImport],
    notes: [
      "Dubsado's pricing page shows yearly prices only ($335 and $525). The monthly prices come from third-party reports.",
      "More users cost extra: 4 to 10 users add $25/mo.",
    ],
  },
  moxie: {
    key: "moxie",
    name: "Moxie",
    plans: [
      { name: "Starter", monthly: 12, annualPerMonth: 10, includes: "Includes meeting schedulers" },
      { name: "Pro", monthly: 25, annualPerMonth: 20, includes: "Adds workflow automations" },
      { name: "Teams", monthly: 40, annualPerMonth: 32, includes: "Up to 5 team members" },
    ],
    automationsFrom: "Pro, $25/mo ($20/mo billed yearly)",
    selfHost: "No",
    eSign: "Contracts on every plan",
    payments: "Not checked",
    importer: "Not checked",
    licence: "Proprietary",
    sources: [SOURCES.moxiePricing],
    notes: [],
  },
  bonsai: {
    key: "bonsai",
    name: "Bonsai",
    plans: [
      {
        name: "Basic",
        monthly: 15,
        annualPerMonth: 9,
        perUser: true,
        includes: "Per user",
      },
      {
        name: "Essentials",
        monthly: 25,
        annualPerMonth: 19,
        perUser: true,
        includes: "Per user; adds scheduling",
      },
    ],
    automationsFrom: "Not stated on the pricing page; scheduling from Essentials, $25/user/mo",
    selfHost: "No",
    eSign: "Contracts from Essentials",
    payments: "Not checked",
    importer: "Custom data import on Elite",
    licence: "Proprietary",
    sources: [SOURCES.bonsaiPricing],
    notes: ["Bonsai prices each user separately."],
  },
};

export const COMPARED: Vendor["key"][] = ["clientoro", "honeybook", "dubsado", "moxie", "bonsai"];

export function money(value: number | null, perUser = false): string {
  if (value === null) return "Not shown";
  if (value === 0) return "Free";
  const text = Number.isInteger(value) ? `$${value}` : `$${value.toFixed(2)}`;
  return perUser ? `${text}/user` : text;
}

export function entryPrice(vendor: Vendor): string {
  const paid = vendor.plans.find((p) => (p.monthly ?? 0) > 0);
  const first = vendor.plans[0]!;
  if (vendor.key === "clientoro") return "Free to self-host; cloud $12/mo (proposed)";
  const plan = paid ?? first;
  const yearly =
    plan.annualTotal !== undefined
      ? `$${plan.annualTotal}/yr`
      : `${money(plan.annualPerMonth, plan.perUser)}/mo yearly`;
  return `${money(plan.monthly, plan.perUser)}/mo (${yearly})`;
}

/** Price history, with the date and a source for each change. Monthly prices. */
export const HONEYBOOK_INCREASE = {
  date: "4 February 2025",
  rows: [
    { plan: "Starter", before: 19, after: 36 },
    { plan: "Essentials", before: 39, after: 59 },
    { plan: "Premium", before: 79, after: 129 },
  ],
  sources: [SOURCES.honeybookHike, SOURCES.honeybookPricing],
  note: "Today's prices are on HoneyBook's pricing page. The earlier prices and the date are from third-party reports; one lists the new Premium price as $125.",
};

export const DUBSADO_INCREASE = {
  date: "1 December 2025",
  rows: [
    { plan: "Starter", before: 20, after: 35 },
    { plan: "Premier", before: 40, after: 55 },
  ],
  sources: [SOURCES.dubsadoHike, SOURCES.dubsadoPricing],
  note: "For new subscribers. Reported by third parties; Dubsado's own page shows current yearly prices only.",
};

export const HONEYBOOK_FEES = {
  card: "2.9% + 25¢",
  ach: "1.5%",
  source: SOURCES.honeybookPayments,
};

/** Facts about Clientoro that every page may repeat. Keep them true to the build. */
export const CLIENTORO_FACTS = [
  "Open source under AGPL-3.0. Self-hosting is free and includes every feature.",
  "Inquiry forms, proposals, contracts with a simple electronic signature, invoices with deposits, questionnaires, booking links, workflows and a client portal.",
  "Clients pay online through the studio's own Stripe account. Clientoro adds no fee. Online payments work only where Stripe is available.",
  "Imports contacts and projects from HoneyBook or Dubsado CSV exports. Contracts and forms come over as PDFs; an optional AI step, using your own AI provider, can turn them into editable templates. No import is perfect, so every row gets a report.",
  "The hosted cloud is not open yet. Its prices ($12 and $29 a month) are proposed.",
  "Clientoro is not HIPAA compliant and makes no HIPAA claim.",
  "No SMS and no custom domains yet.",
];

export const NOT_AFFILIATED =
  "Clientoro is not affiliated with HoneyBook, Dubsado, Moxie or Bonsai. Product names belong to their owners.";
