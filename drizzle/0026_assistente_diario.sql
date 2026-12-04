CREATE TABLE "journal_entries" (
	"user_id" text NOT NULL,
	"day" date NOT NULL,
	"body" text,
	"went_well" text,
	"worried" text,
	"grateful" text,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "journal_entries_pkey" PRIMARY KEY("user_id","day"),
	CONSTRAINT "journal_entries_body_check" CHECK ("journal_entries"."body" is null or char_length("journal_entries"."body") between 1 and 5000),
	CONSTRAINT "journal_entries_went_well_check" CHECK ("journal_entries"."went_well" is null or char_length("journal_entries"."went_well") between 1 and 1000),
	CONSTRAINT "journal_entries_worried_check" CHECK ("journal_entries"."worried" is null or char_length("journal_entries"."worried") between 1 and 1000),
	CONSTRAINT "journal_entries_grateful_check" CHECK ("journal_entries"."grateful" is null or char_length("journal_entries"."grateful") between 1 and 1000),
	CONSTRAINT "journal_entries_not_empty_check" CHECK (coalesce("journal_entries"."body", "journal_entries"."went_well", "journal_entries"."worried", "journal_entries"."grateful") is not null),
	CONSTRAINT "journal_entries_revision_check" CHECK ("journal_entries"."revision" >= 1)
);
--> statement-breakpoint
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;