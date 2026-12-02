CREATE TABLE "mood_entries" (
	"user_id" text NOT NULL,
	"day" date NOT NULL,
	"level" smallint NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mood_entries_pkey" PRIMARY KEY("user_id","day"),
	CONSTRAINT "mood_entries_level_check" CHECK ("mood_entries"."level" between 1 and 5),
	CONSTRAINT "mood_entries_note_check" CHECK ("mood_entries"."note" is null or char_length("mood_entries"."note") between 1 and 140)
);
--> statement-breakpoint
ALTER TABLE "mood_entries" ADD CONSTRAINT "mood_entries_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;