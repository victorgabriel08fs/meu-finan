CREATE TABLE "assistant_reminders" (
	"user_id" text NOT NULL,
	"weekly_review" boolean DEFAULT true NOT NULL,
	"mood" boolean DEFAULT false NOT NULL,
	"mood_hour" smallint DEFAULT 14 NOT NULL,
	"habits" boolean DEFAULT false NOT NULL,
	"habits_hour" smallint DEFAULT 20 NOT NULL,
	"journal" boolean DEFAULT false NOT NULL,
	"journal_hour" smallint DEFAULT 21 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assistant_reminders_pkey" PRIMARY KEY("user_id"),
	CONSTRAINT "assistant_reminders_hours_check" CHECK ("assistant_reminders"."mood_hour" between 0 and 23 and "assistant_reminders"."habits_hour" between 0 and 23 and "assistant_reminders"."journal_hour" between 0 and 23)
);
--> statement-breakpoint
ALTER TABLE "assistant_reminders" ADD CONSTRAINT "assistant_reminders_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;