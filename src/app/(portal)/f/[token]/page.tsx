import type { Metadata } from "next";
import { Suspense } from "react";
import { submitLeadFormAction } from "../../public-actions";
import { EmbedResizer } from "@/components/forms/embed-resizer";
import { FormRenderer } from "@/components/forms/form-renderer";
import { PortalNotice, PortalShell } from "@/components/portal/portal-shell";
import { getDb } from "@/db/client";
import { getLeadFormByToken } from "@/lib/forms/forms";

export const metadata: Metadata = { title: "Inquiry" };

/** A studio's lead form: hosted at /f/<token>, and framed by other sites with ?embed=1. */
export default function LeadFormPage({ params, searchParams }: PageProps<"/f/[token]">) {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <LeadForm params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function LeadForm({
  params,
  searchParams,
}: {
  params: PageProps<"/f/[token]">["params"];
  searchParams: PageProps<"/f/[token]">["searchParams"];
}) {
  const { token } = await params;
  const { embed } = await searchParams;
  const data = await getLeadFormByToken(getDb(), token);
  if (!data) {
    return (
      <PortalNotice title="This form isn't available">
        The studio may have taken it down. If you were trying to get in touch, contact them
        directly.
      </PortalNotice>
    );
  }
  const { form, studioName } = data;
  const body = (
    <>
      <h1 className="type-display text-[2.4rem] sm:text-[3.25rem]">{form.title}</h1>
      {form.intro && (
        <p className="mt-4 max-w-xl leading-relaxed text-muted-foreground">{form.intro}</p>
      )}
      <div className="mt-10 max-w-xl">
        <FormRenderer
          fields={form.fields}
          action={submitLeadFormAction.bind(null, token)}
          submitLabel="Send"
          done={
            <div role="status" className="border-l-2 border-primary bg-card px-5 py-5">
              <p className="font-medium">Sent.</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {form.thankYou || `Thanks, ${studioName} will be in touch soon.`}
              </p>
            </div>
          }
        />
      </div>
    </>
  );

  if (embed === "1") {
    return (
      <main className="px-5 py-8 sm:px-8">
        <EmbedResizer token={token} />
        {body}
        <p className="mt-10 text-xs text-muted-foreground">Sent to {studioName} with Clientoro.</p>
      </main>
    );
  }
  return (
    <PortalShell studioName={studioName}>
      <div className="mt-6">{body}</div>
    </PortalShell>
  );
}
