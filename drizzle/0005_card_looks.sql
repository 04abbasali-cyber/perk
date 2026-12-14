ALTER TABLE "shops" ADD COLUMN "pattern" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "stamp_look" text DEFAULT 'classic' NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "stamp_color" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "cover_url" text;