import type { ReactNode } from "react";
import { formatMoney, lineTotal } from "@/lib/money";

type Line = {
  id: string;
  description: string;
  details: string | null;
  quantity: number;
  unitAmount: number;
};

/** Proposal lines and total. Used in the studio editor and on the client's page. */
export function ProposalLines({
  lines,
  currency,
  total,
  lineAction,
}: {
  lines: Line[];
  currency: string;
  total: number;
  /** Optional control per line, e.g. a remove button in the editor. */
  lineAction?: (line: Line) => ReactNode;
}) {
  return (
    <div className="border-y border-foreground/80">
      <table className="w-full text-sm">
        <thead className="sr-only">
          <tr>
            <th>Item</th>
            <th>Quantity</th>
            <th>Amount</th>
            {lineAction && <th>Actions</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {lines.map((line) => (
            <tr key={line.id} className="align-top">
              <td className="py-4 pr-4">
                <p className="text-[0.95rem]">{line.description}</p>
                {line.details && (
                  <p className="mt-1 max-w-prose whitespace-pre-line text-muted-foreground">
                    {line.details}
                  </p>
                )}
              </td>
              <td className="type-data py-4 pr-4 text-right text-xs whitespace-nowrap text-muted-foreground">
                {line.quantity > 1
                  ? `${line.quantity} × ${formatMoney(line.unitAmount, currency)}`
                  : ""}
              </td>
              <td className="type-data py-4 text-right whitespace-nowrap">
                {formatMoney(lineTotal(line), currency)}
              </td>
              {lineAction && <td className="w-10 py-3 pl-2 text-right">{lineAction(line)}</td>}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-border">
            <td className="py-4 text-[0.95rem]" colSpan={2}>
              Total
            </td>
            <td className="type-display py-4 text-right text-2xl whitespace-nowrap">
              {formatMoney(total, currency)}
            </td>
            {lineAction && <td />}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
