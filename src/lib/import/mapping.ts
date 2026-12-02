import type { DateOrder, ImportKind, ImportMapping, ProjectStage } from "@/db/schema";

/**
 * What a column can fill. The header names other tools use are not published,
 * so defaults come from common synonyms and the studio can always remap.
 */
export type Target = {
  key: string;
  label: string;
  /** Several columns may feed it (joined in order). */
  multi?: boolean;
  synonyms: string[];
};

const CONTACT_TARGETS: Target[] = [
  {
    key: "name",
    label: "Full name",
    synonyms: ["name", "full name", "client name", "contact name", "client", "contact"],
  },
  {
    key: "firstName",
    label: "First name",
    synonyms: ["first name", "first", "given name", "firstname"],
  },
  {
    key: "lastName",
    label: "Last name",
    synonyms: ["last name", "last", "surname", "family name", "lastname"],
  },
  {
    key: "email",
    label: "Email",
    synonyms: ["email", "email address", "e mail", "primary email", "client email"],
  },
  {
    key: "phone",
    label: "Phone",
    synonyms: ["phone", "phone number", "mobile", "cell", "telephone", "primary phone"],
  },
  {
    key: "address",
    label: "Address",
    multi: true,
    synonyms: [
      "address",
      "street",
      "street address",
      "address 1",
      "address line 1",
      "address 2",
      "address line 2",
      "city",
      "state",
      "province",
      "state province",
      "zip",
      "zip code",
      "postal code",
      "postcode",
      "country",
    ],
  },
  {
    key: "eventDate",
    label: "Event date",
    synonyms: ["event date", "project date", "wedding date", "date of event", "session date"],
  },
  {
    key: "notes",
    label: "Notes",
    multi: true,
    synonyms: [
      "notes",
      "note",
      "comments",
      "company",
      "company name",
      "lead source",
      "source",
      "tags",
      "how did you hear about us",
    ],
  },
];

const PROJECT_TARGETS: Target[] = [
  {
    key: "title",
    label: "Project name",
    synonyms: ["project name", "project", "project title", "title", "job name"],
  },
  {
    key: "clientName",
    label: "Client name",
    synonyms: ["client name", "client", "contact name", "name", "full name"],
  },
  {
    key: "clientEmail",
    label: "Client email",
    synonyms: ["client email", "email", "email address", "contact email", "primary email"],
  },
  {
    key: "eventDate",
    label: "Event date",
    synonyms: ["event date", "project date", "date", "wedding date", "session date", "start date"],
  },
  {
    key: "stage",
    label: "Stage or status",
    synonyms: ["stage", "status", "project stage", "project status", "pipeline stage"],
  },
  {
    key: "total",
    label: "Total",
    synonyms: [
      "total",
      "project total",
      "amount",
      "contract value",
      "total amount",
      "booked amount",
    ],
  },
  {
    key: "paid",
    label: "Amount paid",
    synonyms: ["paid", "amount paid", "total paid", "payments received", "collected"],
  },
  {
    key: "notes",
    label: "Notes",
    multi: true,
    synonyms: [
      "notes",
      "note",
      "comments",
      "location",
      "venue",
      "project type",
      "type",
      "lead source",
      "source",
    ],
  },
];

export const TARGETS: Record<ImportKind, Target[]> = {
  contacts: CONTACT_TARGETS,
  projects: PROJECT_TARGETS,
};

const normalize = (h: string) =>
  h
    .toLowerCase()
    .replace(/[_\-./]+/g, " ")
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Default mapping: exact synonym matches first, each column used once. */
export function guessMapping(kind: ImportKind, headers: string[]): ImportMapping {
  const used = new Set<number>();
  const mapping: ImportMapping = {};
  const norm = headers.map(normalize);
  for (const target of TARGETS[kind]) {
    const hits: number[] = [];
    for (const synonym of target.synonyms) {
      norm.forEach((h, i) => {
        if (h === synonym && !used.has(i) && !hits.includes(i)) hits.push(i);
      });
      if (hits.length && !target.multi) break;
    }
    const picked = target.multi ? hits.sort((a, b) => a - b) : hits.slice(0, 1);
    picked.forEach((i) => used.add(i));
    mapping[target.key] = target.multi ? picked : (picked[0] ?? null);
  }
  // A full name column wins over first/last only when both exist.
  if (
    kind === "contacts" &&
    mapping.name !== null &&
    (mapping.firstName !== null || mapping.lastName !== null)
  ) {
    mapping.firstName = null;
    mapping.lastName = null;
  }
  return mapping;
}

/**
 * Checks a mapping that came back from the browser: known targets only, column
 * indexes that exist, and a way to name each row.
 */
export function checkMapping(
  kind: ImportKind,
  headers: string[],
  raw: unknown,
): { ok: true; mapping: ImportMapping } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Choose the columns to import." };
  const isColumn = (v: unknown): v is number =>
    Number.isInteger(v) && (v as number) >= 0 && (v as number) < headers.length;
  const mapping: ImportMapping = {};
  for (const target of TARGETS[kind]) {
    const value = (raw as Record<string, unknown>)[target.key];
    if (target.multi) {
      const list = Array.isArray(value)
        ? value
        : value === null || value === undefined
          ? []
          : [value];
      if (!list.every(isColumn))
        return { ok: false, error: `That column for ${target.label} doesn't exist.` };
      mapping[target.key] = [...new Set(list as number[])];
    } else if (value === null || value === undefined) {
      mapping[target.key] = null;
    } else if (isColumn(value)) {
      mapping[target.key] = value;
    } else {
      return { ok: false, error: `That column for ${target.label} doesn't exist.` };
    }
  }
  if (
    kind === "contacts" &&
    mapping.name === null &&
    mapping.firstName === null &&
    mapping.lastName === null &&
    mapping.email === null
  ) {
    return { ok: false, error: "Choose a column for the name or the email." };
  }
  if (kind === "projects" && mapping.clientName === null && mapping.clientEmail === null) {
    return {
      ok: false,
      error: "Choose a column for the client's name or email, so each project has a client.",
    };
  }
  return { ok: true, mapping };
}

/** Reads one mapped cell (or several joined). */
export function cell(row: string[], mapping: ImportMapping, key: string, joiner = ", "): string {
  const index = mapping[key];
  if (index === null || index === undefined) return "";
  if (Array.isArray(index))
    return index
      .map((i) => row[i] ?? "")
      .filter(Boolean)
      .join(joiner);
  return row[index] ?? "";
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Reads a date in the order the studio chose. Accepts / - . separators,
 * two-digit years (as 20xx), ISO dates with a time, and month names. Returns
 * YYYY-MM-DD, or null if it can't be read with certainty.
 */
export function parseDate(value: string, order: DateOrder): string | null {
  const v = value.trim();
  if (!v) return null;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(v);
  if (iso) return valid(+iso[1]!, +iso[2]!, +iso[3]!);
  const parts = /^(\d{1,4})[/.\-](\d{1,2})[/.\-](\d{1,4})$/.exec(v);
  if (parts) {
    const [a, b, c] = [+parts[1]!, +parts[2]!, +parts[3]!];
    if (parts[1]!.length === 4) return valid(a, b, c);
    const year = c < 100 ? 2000 + c : c;
    return order === "dmy" ? valid(year, b, a) : order === "mdy" ? valid(year, a, b) : null;
  }
  const named = /^(?:[a-z]+,?\s+)?([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/i.exec(v) ?? null;
  if (named) {
    const month = monthIndex(named[1]!);
    return month ? valid(+named[3]!, month, +named[2]!) : null;
  }
  const namedDayFirst = /^(\d{1,2})\s+([a-z]{3,9})\.?,?\s+(\d{4})$/i.exec(v);
  if (namedDayFirst) {
    const month = monthIndex(namedDayFirst[2]!);
    return month ? valid(+namedDayFirst[3]!, month, +namedDayFirst[1]!) : null;
  }
  return null;
}

function monthIndex(name: string): number | null {
  const i = [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
  ].indexOf(name.slice(0, 3).toLowerCase());
  return i < 0 ? null : i + 1;
}

function valid(y: number, m: number, d: number): string | null {
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

const STAGE_WORDS: [RegExp, ProjectStage][] = [
  [/\b(inquiry|enquiry|lead|new|prospect|contacted)\b/, "inquiry"],
  [/\b(proposal|quote|quoted|proposal sent|pending|follow up)\b/, "proposal"],
  [/\b(booked|retained|confirmed|signed|active|in progress|upcoming|scheduled)\b/, "booked"],
  [/\b(completed|complete|delivered|done|finished|wrapped)\b/, "delivered"],
  [/\b(archived|lost|declined|cancelled|canceled|closed|inactive)\b/, "archived"],
];

/** Maps another tool's stage or status word to a pipeline stage; null when unsure. */
export function parseStage(value: string): ProjectStage | null {
  const v = value.trim().toLowerCase();
  if (!v) return null;
  for (const [pattern, stage] of STAGE_WORDS) if (pattern.test(v)) return stage;
  return null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const looksLikeEmail = (v: string) => v.length <= 254 && EMAIL.test(v);
