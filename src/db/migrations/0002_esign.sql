CREATE TYPE "public"."contract_status" AS ENUM('draft', 'sent', 'signed', 'void');--> statement-breakpoint
CREATE TYPE "public"."proposal_status" AS ENUM('draft', 'sent', 'accepted', 'declined', 'expired');--> statement-breakpoint
CREATE TYPE "public"."signature_method" AS ENUM('typed', 'drawn');--> statement-breakpoint
CREATE TABLE "contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"proposal_id" uuid,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"status" "contract_status" DEFAULT 'draft' NOT NULL,
	"token" text NOT NULL,
	"rendered_title" text,
	"rendered_body" text,
	"document_hash" text,
	"signer_name" text,
	"signer_email" text,
	"sent_at" timestamp with time zone,
	"signed_at" timestamp with time zone,
	"voided_at" timestamp with time zone,
	"signed_pdf_key" text,
	"signed_pdf_sha256" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contracts_token_unique" UNIQUE("token"),
	CONSTRAINT "contracts_workspace_id_id_key" UNIQUE("workspace_id","id")
);
--> statement-breakpoint
CREATE TABLE "packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"price_amount" integer NOT NULL,
	"currency" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "packages_workspace_id_id_key" UNIQUE("workspace_id","id"),
	CONSTRAINT "packages_price_check" CHECK ("packages"."price_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "proposal_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"proposal_id" uuid NOT NULL,
	"package_id" uuid,
	"position" integer NOT NULL,
	"description" text NOT NULL,
	"details" text,
	"quantity" integer DEFAULT 1 NOT NULL,
	"unit_amount" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proposal_lines_quantity_check" CHECK ("proposal_lines"."quantity" > 0),
	CONSTRAINT "proposal_lines_amount_check" CHECK ("proposal_lines"."unit_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"title" text NOT NULL,
	"message" text,
	"currency" text NOT NULL,
	"status" "proposal_status" DEFAULT 'draft' NOT NULL,
	"token" text NOT NULL,
	"expires_on" date,
	"sent_at" timestamp with time zone,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proposals_token_unique" UNIQUE("token"),
	CONSTRAINT "proposals_workspace_id_id_key" UNIQUE("workspace_id","id")
);
--> statement-breakpoint
CREATE TABLE "signature_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"contract_id" uuid NOT NULL,
	"signer_name" text NOT NULL,
	"signer_email" text,
	"method" "signature_method" NOT NULL,
	"signature_image" text,
	"ip_address" text,
	"user_agent" text,
	"consent" boolean NOT NULL,
	"document_hash" text NOT NULL,
	"pdf_sha256" text NOT NULL,
	"signed_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "signature_events_consent_check" CHECK ("signature_events"."consent" = true)
);
--> statement-breakpoint
ALTER TABLE "activity_events" DROP CONSTRAINT "activity_kind_check";--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_project_fk" FOREIGN KEY ("workspace_id","project_id") REFERENCES "public"."projects"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_proposal_fk" FOREIGN KEY ("workspace_id","proposal_id") REFERENCES "public"."proposals"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "packages" ADD CONSTRAINT "packages_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal_lines" ADD CONSTRAINT "proposal_lines_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal_lines" ADD CONSTRAINT "proposal_lines_package_id_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."packages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal_lines" ADD CONSTRAINT "proposal_lines_proposal_fk" FOREIGN KEY ("workspace_id","proposal_id") REFERENCES "public"."proposals"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_project_fk" FOREIGN KEY ("workspace_id","project_id") REFERENCES "public"."projects"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_events" ADD CONSTRAINT "signature_events_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "signature_events" ADD CONSTRAINT "signature_events_contract_fk" FOREIGN KEY ("workspace_id","contract_id") REFERENCES "public"."contracts"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contracts_workspace_project_idx" ON "contracts" USING btree ("workspace_id","project_id");--> statement-breakpoint
CREATE INDEX "packages_workspace_name_idx" ON "packages" USING btree ("workspace_id","name");--> statement-breakpoint
CREATE INDEX "proposal_lines_proposal_idx" ON "proposal_lines" USING btree ("workspace_id","proposal_id","position");--> statement-breakpoint
CREATE INDEX "proposals_workspace_project_idx" ON "proposals" USING btree ("workspace_id","project_id");--> statement-breakpoint
CREATE INDEX "signature_events_contract_idx" ON "signature_events" USING btree ("workspace_id","contract_id");--> statement-breakpoint
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_kind_check" CHECK (kind in ('client_created', 'client_updated', 'project_created', 'project_updated', 'stage_changed', 'note_added', 'proposal_sent', 'proposal_accepted', 'proposal_declined', 'contract_sent', 'contract_signed', 'contract_voided'));--> statement-breakpoint
-- Legal records. A signature event is never changed or removed. A sent
-- contract's frozen document never changes, and a signed contract stays signed.
CREATE FUNCTION "signature_events_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'signature_events is append-only';
END;
$$;--> statement-breakpoint
CREATE TRIGGER "signature_events_no_update_delete" BEFORE UPDATE OR DELETE ON "signature_events"
  FOR EACH ROW EXECUTE FUNCTION "signature_events_append_only"();--> statement-breakpoint
CREATE FUNCTION "contracts_protect_legal_record"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'signed' THEN
      RAISE EXCEPTION 'a signed contract cannot be deleted';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.document_hash IS NOT NULL AND (NEW.rendered_title, NEW.rendered_body, NEW.document_hash)
      IS DISTINCT FROM (OLD.rendered_title, OLD.rendered_body, OLD.document_hash) THEN
    RAISE EXCEPTION 'a sent contract''s document cannot change';
  END IF;
  IF OLD.status = 'signed' AND (NEW.status, NEW.signed_at, NEW.signed_pdf_key, NEW.signed_pdf_sha256,
      NEW.signer_name, NEW.signer_email)
      IS DISTINCT FROM (OLD.status, OLD.signed_at, OLD.signed_pdf_key, OLD.signed_pdf_sha256,
      OLD.signer_name, OLD.signer_email) THEN
    RAISE EXCEPTION 'a signed contract cannot change';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "contracts_protect_legal_record" BEFORE UPDATE OR DELETE ON "contracts"
  FOR EACH ROW EXECUTE FUNCTION "contracts_protect_legal_record"();
