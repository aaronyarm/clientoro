/**
 * Merge fields for contract bodies: {{client.name}}, {{project.event_date}} and so on.
 * Unknown fields are reported, never silently dropped, so a typo blocks sending.
 */

export const MERGE_FIELDS = [
  { key: "client.name", label: "Client name" },
  { key: "client.email", label: "Client email" },
  { key: "project.title", label: "Project title" },
  { key: "project.event_date", label: "Event date" },
  { key: "package.name", label: "Package names from the proposal" },
  { key: "proposal.total", label: "Proposal total" },
  { key: "studio.name", label: "Your studio name" },
  { key: "today", label: "Date the contract is sent" },
] as const;

export type MergeKey = (typeof MERGE_FIELDS)[number]["key"];
export type MergeContext = Record<MergeKey, string | null>;

const FIELD = /\{\{\s*([a-z_.]+)\s*\}\}/gi;
const KNOWN = new Set<string>(MERGE_FIELDS.map((f) => f.key));

/** Fields in a body that are not known merge fields. */
export function unknownMergeFields(body: string): string[] {
  const unknown = new Set<string>();
  for (const [, key] of body.matchAll(FIELD)) {
    if (!KNOWN.has(key.toLowerCase())) unknown.add(key);
  }
  return [...unknown];
}

/** Replaces known fields. Empty values become "to be confirmed"; unknown fields stay as typed. */
export function renderMergeFields(body: string, context: MergeContext): string {
  return body.replace(FIELD, (match, key: string) => {
    const k = key.toLowerCase();
    if (!KNOWN.has(k)) return match;
    const value = context[k as MergeKey];
    return value && value.trim() !== "" ? value : "to be confirmed";
  });
}
