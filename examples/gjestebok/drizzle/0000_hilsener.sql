CREATE TABLE "gjestebok_hilsener" (
	"id" serial PRIMARY KEY NOT NULL,
	"navn" text NOT NULL,
	"tekst" text NOT NULL,
	"godkjent" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "gjestebok_hilsener_godkjent" ON "gjestebok_hilsener" USING btree ("godkjent","created_at");