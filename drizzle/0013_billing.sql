ALTER TABLE "shops" ADD COLUMN "trial_ends_at" timestamp with time zone DEFAULT now() + interval '30 days' NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "billing_exempt" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "stripe_customer_id" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "stripe_subscription_id" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "subscription_status" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "subscription_period_end" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "subscription_cancel_at_period_end" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "past_due_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "billing_email_stage" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Cafés that existed before billing are demo and test shops: never bill or pause them.
UPDATE "shops" SET "billing_exempt" = true;
