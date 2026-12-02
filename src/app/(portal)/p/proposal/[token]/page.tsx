import type { Metadata } from "next";
import { Suspense } from "react";
import { respondToProposalAction } from "../../actions";
import { PortalNotice, PortalShell } from "@/components/portal/portal-shell";
import { ProposalLines } from "@/components/proposal-lines";
import { ActionForm, SubmitButton } from "@/components/studio/form";
import { getDb } from "@/db/client";
import { getProposalByToken, type PublicProposal } from "@/lib/docs/proposals";
import { formatEventDate, formatTimestamp } from "@/lib/format";

export const metadata: Metadata = { title: "Proposal" };

export default function PublicProposalPage({ params }: PageProps<"/p/proposal/[token]">) {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <PublicProposal params={params} />
    </Suspense>
  );
}

async function PublicProposal({ params }: { params: PageProps<"/p/proposal/[token]">["params"] }) {
  const { token } = await params;
  const data = await getProposalByToken(getDb(), token);
  if (!data) {
    return (
      <PortalNotice title="This link isn't working">
        The proposal may have been withdrawn, or the link was copied incompletely. Ask the studio to
        send it again.
      </PortalNotice>
    );
  }
  const { proposal, project, client, workspace, lines, total, status } = data;
  return (
    <PortalShell studioName={workspace.name}>
      <p className="mt-6 text-sm text-muted-foreground">
        Prepared for {client.name}
        {project.eventDate && <>, for {formatEventDate(project.eventDate)}</>}
      </p>
      <h1 className="type-display mt-3 text-[2.6rem] sm:text-[3.5rem]">{proposal.title}</h1>
      {proposal.message && (
        <p className="mt-6 max-w-prose leading-relaxed whitespace-pre-line">{proposal.message}</p>
      )}
      <div className="mt-10">
        <ProposalLines lines={lines} currency={proposal.currency} total={total} />
      </div>
      <Response data={data} token={token} status={status} />
    </PortalShell>
  );
}

function Response({
  data,
  token,
  status,
}: {
  data: PublicProposal;
  token: string;
  status: PublicProposal["status"];
}) {
  const { proposal, workspace } = data;
  if (status === "accepted" || status === "declined") {
    const when = proposal.respondedAt
      ? formatTimestamp(proposal.respondedAt, workspace.timezone)
      : "";
    return (
      <div className="mt-10 border-l-2 border-stage-booked bg-card px-5 py-4">
        <p className="font-medium">
          {status === "accepted" ? "You accepted this proposal." : "You declined this proposal."}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {when && <span className="type-data text-xs">{when}</span>}
          {status === "accepted" && <> {workspace.name} will send the contract next.</>}
        </p>
      </div>
    );
  }
  if (status === "expired") {
    return (
      <p className="mt-10 border-l-2 border-mauve bg-card px-5 py-4 text-sm">
        This proposal has expired. Ask {workspace.name} for an updated one.
      </p>
    );
  }
  return (
    <div className="mt-10">
      {proposal.expiresOn && (
        <p className="mb-4 text-sm text-muted-foreground">
          Please reply by {formatEventDate(proposal.expiresOn)}.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <ActionForm action={respondToProposalAction.bind(null, token, "accepted")}>
          <SubmitButton pendingLabel="Accepting…" className="px-6">
            Accept proposal
          </SubmitButton>
        </ActionForm>
        <ActionForm action={respondToProposalAction.bind(null, token, "declined")}>
          <SubmitButton variant="outline" pendingLabel="Declining…">
            Decline
          </SubmitButton>
        </ActionForm>
      </div>
    </div>
  );
}
