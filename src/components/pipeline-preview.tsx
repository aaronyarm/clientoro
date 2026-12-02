import { STAGE_BG } from "@/components/studio/stage-badge";
import type { ProjectStage } from "@/db/schema";

const columns: {
  stage: ProjectStage;
  label: string;
  cards: { title: string; who: string; date: string }[];
}[] = [
  {
    stage: "inquiry",
    label: "Inquiry",
    cards: [
      { title: "Harbour elopement", who: "Noor and Elliot", date: "12 Apr" },
      { title: "Newborn session", who: "The Okafors", date: "03 Feb" },
    ],
  },
  {
    stage: "proposal",
    label: "Proposal",
    cards: [{ title: "Vale wedding", who: "Harriet Vale", date: "18 Sep" }],
  },
  {
    stage: "booked",
    label: "Booked",
    cards: [
      { title: "Brand portraits", who: "Fennel Studio", date: "07 Mar" },
      { title: "Garden wedding", who: "Ines and Tom", date: "21 Jun" },
    ],
  },
];

/** A static, decorative pipeline used on public pages. Fictional names only. */
export function PipelinePreview() {
  return (
    <div aria-hidden className="grid w-[36rem] grid-cols-3 gap-px bg-border text-foreground">
      {columns.map((col) => (
        <div key={col.stage} className="bg-background">
          <div className={`h-1.5 ${STAGE_BG[col.stage]}`} />
          <p className="border-b border-border px-3 py-2.5 text-xs font-medium">{col.label}</p>
          <div className="space-y-2 p-2">
            {col.cards.map((c) => (
              <div key={c.title} className="border border-border bg-card p-3">
                <p className="text-sm">{c.title}</p>
                <p className="text-xs text-muted-foreground">{c.who}</p>
                <p className="type-data mt-3 border-t border-border pt-2 text-[0.65rem]">
                  {c.date}
                </p>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
