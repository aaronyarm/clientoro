import { STAGE_DOT } from "@/components/studio/stage-badge";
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
      { title: "Harbour elopement", who: "Noor & Elliot", date: "Apr 12" },
      { title: "Newborn session", who: "The Okafors", date: "Feb 3" },
    ],
  },
  {
    stage: "proposal",
    label: "Proposal",
    cards: [{ title: "Vale wedding", who: "Harriet Vale", date: "Sep 18" }],
  },
  {
    stage: "booked",
    label: "Booked",
    cards: [
      { title: "Brand portraits", who: "Fennel Studio", date: "Mar 7" },
      { title: "Garden wedding", who: "Ines & Tom", date: "Jun 21" },
    ],
  },
];

/** A static, decorative pipeline used on public pages. Fictional names only. */
export function PipelinePreview() {
  return (
    <div
      aria-hidden
      className="grid w-[40rem] grid-cols-3 gap-3 rounded-3xl bg-background p-3 text-foreground shadow-2xl"
    >
      {columns.map((col) => (
        <div key={col.stage} className="rounded-2xl bg-muted/70 p-2">
          <p className="flex items-center gap-2 px-1.5 pt-0.5 pb-2.5 text-xs font-medium">
            <span className={`size-2 rounded-full ${STAGE_DOT[col.stage]}`} />
            {col.label}
          </p>
          <div className="space-y-2">
            {col.cards.map((c) => (
              <div key={c.title} className="rounded-xl border border-border bg-card p-3">
                <p className="text-sm font-medium">{c.title}</p>
                <p className="text-xs text-muted-foreground">{c.who}</p>
                <p className="mt-2.5 text-[0.7rem] font-medium">{c.date}</p>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
