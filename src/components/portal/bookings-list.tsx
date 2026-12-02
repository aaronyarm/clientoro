import { CalendarDays, MapPin } from "lucide-react";
import { formatSlot } from "@/lib/scheduling/ics";

type Item = {
  id: string;
  startsAt: Date;
  title: string;
  location: string | null;
  timezone: string;
};

export function BookingsList({ bookings }: { bookings: Item[] }) {
  return (
    <ul className="divide-y divide-border border-y border-border">
      {bookings.map((b) => (
        <li key={b.id} className="flex gap-3 py-3">
          <CalendarDays
            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            strokeWidth={1.6}
          />
          <div className="min-w-0">
            <p className="text-sm font-medium">{b.title}</p>
            <p className="type-data text-xs text-muted-foreground">
              {formatSlot(b.startsAt, b.timezone)}
            </p>
            {b.location && (
              <p className="mt-1 flex items-center gap-1.5 text-xs break-words text-muted-foreground">
                <MapPin className="size-3.5 shrink-0" />
                {b.location}
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
