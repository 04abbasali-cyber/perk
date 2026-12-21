ALTER TABLE "cards" ADD COLUMN "phone" text;--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "phone_confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "pending_phone_stamps" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "cards_shop_phone" ON "cards" USING btree ("shop_id","phone");