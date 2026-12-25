ALTER TABLE "payments" ADD COLUMN "transaction_id" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "proof_file_id" uuid;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "crypto_name" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "crypto_network" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "crypto_wallet_address" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "crypto_quote_currency" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "crypto_quote_rate" numeric(36, 18);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "crypto_quote_amount" numeric(36, 18);--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_proof_file_id_files_id_fk" FOREIGN KEY ("proof_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payments_manual_tx_uq" ON "payments" USING btree ("transaction_id") WHERE "payments"."transaction_id" IS NOT NULL;