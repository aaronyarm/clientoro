import { parseDocument } from "@/lib/esign/document";

/** Renders contract text the same way the PDF does: headings and paragraphs. */
export function ContractDocument({ title, body }: { title: string; body: string }) {
  return (
    <article className="max-w-prose">
      <h2 className="type-display text-3xl sm:text-4xl">{title}</h2>
      <div className="mt-8 space-y-4 text-[0.97rem] leading-relaxed">
        {parseDocument(body).map((block, i) =>
          block.kind === "heading" ? (
            <h3 key={i} className="type-heading pt-4 text-base">
              {block.text}
            </h3>
          ) : (
            <p key={i} className="whitespace-pre-line">
              {block.text}
            </p>
          ),
        )}
      </div>
    </article>
  );
}
