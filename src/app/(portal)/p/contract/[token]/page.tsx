import { Download } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { signContractAction } from "../../actions";
import { ContractDocument } from "@/components/contract-document";
import { PortalNotice, PortalShell } from "@/components/portal/portal-shell";
import { SignForm } from "@/components/portal/sign-form";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { getContractByToken } from "@/lib/docs/contracts";
import { formatTimestamp } from "@/lib/format";

export const metadata: Metadata = { title: "Contract" };

export default function PublicContractPage({ params }: PageProps<"/p/contract/[token]">) {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <PublicContract params={params} />
    </Suspense>
  );
}

async function PublicContract({ params }: { params: PageProps<"/p/contract/[token]">["params"] }) {
  const { token } = await params;
  const data = await getContractByToken(getDb(), token);
  if (!data) {
    return (
      <PortalNotice title="This link isn't working">
        The contract may have been withdrawn, or the link was copied incompletely. Ask the studio to
        send it again.
      </PortalNotice>
    );
  }
  const { contract, client, workspace } = data;
  if (contract.status === "void") {
    return (
      <PortalNotice title="This contract was withdrawn">
        {workspace.name} withdrew this contract, so it can no longer be signed. They may send you an
        updated one.
      </PortalNotice>
    );
  }
  return (
    <PortalShell studioName={workspace.name}>
      <div className="mt-6 border border-border bg-card p-6 sm:p-10">
        <ContractDocument title={contract.renderedTitle ?? ""} body={contract.renderedBody ?? ""} />
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Fingerprint (SHA-256): <span className="type-data break-all">{contract.documentHash}</span>
      </p>

      {contract.status === "signed" ? (
        <div className="mt-12 border-l-2 border-stage-delivered bg-card px-5 py-5">
          <p className="type-display text-2xl">Signed. Thank you.</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Signed by {contract.signerName}
            {contract.signedAt && (
              <>
                {" "}
                on{" "}
                <span className="type-data text-xs">
                  {formatTimestamp(contract.signedAt, workspace.timezone)}
                </span>
              </>
            )}
            . A copy was emailed to you.
          </p>
          <Button asChild variant="outline" size="lg" className="mt-5">
            <a href={`/p/contract/${token}/pdf`}>
              <Download data-icon="inline-start" strokeWidth={1.6} />
              Download signed PDF
            </a>
          </Button>
        </div>
      ) : (
        <section
          aria-labelledby="sign-heading"
          className="mt-14 border-t border-foreground/80 pt-6"
        >
          <h2 id="sign-heading" className="type-display text-3xl">
            Sign
          </h2>
          <p className="mt-2 mb-8 max-w-prose text-sm text-muted-foreground">
            Read the contract above. When you sign, {workspace.name} and you both get the signed PDF
            by email.
          </p>
          <SignForm action={signContractAction.bind(null, token)} defaultName={client.name} />
        </section>
      )}
    </PortalShell>
  );
}
