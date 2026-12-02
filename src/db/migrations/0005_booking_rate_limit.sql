ALTER TABLE "bookings" ADD COLUMN "sender_hash" text;--> statement-breakpoint
CREATE INDEX "bookings_sender_idx" ON "bookings" USING btree ("sender_hash","created_at");