CREATE TABLE "sleep_entries" (
	"user_id" text NOT NULL,
	"day" date NOT NULL,
	"sleep_minutes" smallint NOT NULL,
	"sleep_quality" smallint NOT NULL,
	"energy" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sleep_entries_pkey" PRIMARY KEY("user_id","day"),
	CONSTRAINT "sleep_entries_minutes_check" CHECK ("sleep_entries"."sleep_minutes" between 0 and 1440),
	CONSTRAINT "sleep_entries_quality_check" CHECK ("sleep_entries"."sleep_quality" between 1 and 5),
	CONSTRAINT "sleep_entries_energy_check" CHECK ("sleep_entries"."energy" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "sleep_entries" ADD CONSTRAINT "sleep_entries_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;