ALTER TABLE "sessions" ADD COLUMN "ip_address" text;
--> statement-breakpoint
UPDATE "sessions" SET "user_agent" = '' WHERE "user_agent" IS NULL;