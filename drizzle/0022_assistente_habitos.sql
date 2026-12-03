CREATE TABLE "habit_checks" (
	"user_id" text NOT NULL,
	"habit_id" uuid NOT NULL,
	"day" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "habit_checks_pkey" PRIMARY KEY("user_id","habit_id","day")
);
--> statement-breakpoint
CREATE TABLE "habits" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"icon" text NOT NULL,
	"color" text NOT NULL,
	"frequency" text NOT NULL,
	"weekdays" smallint,
	"times_per_week" smallint,
	"starts_on" date NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "habits_id_user_id_key" UNIQUE("id","user_id"),
	CONSTRAINT "habits_name_check" CHECK (char_length("habits"."name") between 1 and 40),
	CONSTRAINT "habits_frequency_check" CHECK ("habits"."frequency" in ('daily', 'weekdays', 'weekly')),
	CONSTRAINT "habits_color_check" CHECK ("habits"."color" in ('cat-1', 'cat-2', 'cat-3', 'cat-4', 'cat-5', 'cat-6', 'cat-7', 'cat-8')),
	CONSTRAINT "habits_schedule_check" CHECK (("habits"."frequency" = 'daily' and "habits"."weekdays" is null and "habits"."times_per_week" is null)
        or ("habits"."frequency" = 'weekdays' and "habits"."weekdays" between 1 and 127 and "habits"."times_per_week" is null)
        or ("habits"."frequency" = 'weekly' and "habits"."times_per_week" between 1 and 6 and "habits"."weekdays" is null))
);
--> statement-breakpoint
ALTER TABLE "habit_checks" ADD CONSTRAINT "habit_checks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habit_checks" ADD CONSTRAINT "habit_checks_habit_fk" FOREIGN KEY ("habit_id","user_id") REFERENCES "public"."habits"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "habit_checks_user_day_idx" ON "habit_checks" USING btree ("user_id","day");--> statement-breakpoint
CREATE UNIQUE INDEX "habits_user_active_name_key" ON "habits" USING btree ("user_id",f_unaccent(lower("name"))) WHERE "habits"."archived_at" is null;--> statement-breakpoint
CREATE INDEX "habits_user_order_idx" ON "habits" USING btree ("user_id","sort_order");