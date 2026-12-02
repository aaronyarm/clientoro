import type { Client } from "@/lib/crm/clients";
import { Field } from "./form";

export function ClientFields({ client }: { client?: Client }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field
        name="name"
        label="Name"
        required
        autoComplete="off"
        defaultValue={client?.name}
        className="sm:col-span-2"
        hint="A person, a couple or a company."
      />
      <Field
        name="email"
        label="Email"
        type="email"
        autoComplete="off"
        defaultValue={client?.email ?? ""}
      />
      <Field
        name="phone"
        label="Phone"
        type="tel"
        autoComplete="off"
        defaultValue={client?.phone ?? ""}
      />
      <Field
        name="address"
        label="Address"
        defaultValue={client?.address ?? ""}
        className="sm:col-span-2"
      />
      <Field
        name="notes"
        label="Background"
        multiline
        rows={3}
        defaultValue={client?.notes ?? ""}
        className="sm:col-span-2"
        hint="Anything that stays true about this client. Dated notes go in Notes."
      />
    </div>
  );
}
