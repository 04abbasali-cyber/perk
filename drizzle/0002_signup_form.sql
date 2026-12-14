CREATE TABLE "consents" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"shop_id" uuid NOT NULL,
	"card_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"granted" boolean NOT NULL,
	"wording" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "first_name" text;--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "birth_month" integer;--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "birth_day" integer;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "welcome_stamps" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consents_card_kind_created" ON "consents" USING btree ("card_id","kind","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "cards_shop_email" ON "cards" USING btree ("shop_id","email");