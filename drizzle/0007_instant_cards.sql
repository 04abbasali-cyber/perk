ALTER TABLE "cards" ADD COLUMN "pending_welcome_stamps" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "email_confirmed_at" timestamp with time zone;