import type { ReactNode } from "react";
import { formatEventDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

type Item = {
  id: string;
  label: string;
  amount: number;
  dueOn: string;
  status: "due" | "processing" | "paid";
};

const STATE: Record<Item["status"], string> = {
  due: "Due",
  processing: "Bank payment processing",
  paid: "Paid",
};

/** Deposit and balance rows. Used in the studio and on the client's invoice page. */
export function PaymentSchedule({
  items,
  currency,
  today,
  itemAction,
}: {
  items: Item[];
  currency: string;
  today: string;
  itemAction?: (item: Item) => ReactNode;
}) {
  return (
    <ol className="divide-y divide-border border-y border-foreground/80">
      {items.map((item) => {
        const late = item.status === "due" && item.dueOn < today;
        return (
          <li key={item.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
            <span
              aria-hidden
              className={cn(
                "size-2.5 shrink-0",
                item.status === "paid"
                  ? "bg-indigo"
                  : item.status === "processing"
                    ? "bg-dusk-blue"
                    : late
                      ? "bg-destructive"
                      : "bg-background ring-1 ring-indigo/30 ring-inset",
              )}
            />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{item.label}</span>
              <span className="text-xs text-muted-foreground">
                {item.status === "due"
                  ? `${late ? "Was due" : "Due"} ${formatEventDate(item.dueOn)}`
                  : STATE[item.status]}
              </span>
            </span>
            <span className="type-data text-[0.95rem]">{formatMoney(item.amount, currency)}</span>
            {itemAction && <span className="w-full sm:w-auto">{itemAction(item)}</span>}
          </li>
        );
      })}
    </ol>
  );
}
