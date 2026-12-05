CREATE TABLE "weekly_focus" (
	"user_id" text NOT NULL,
	"week_start" date NOT NULL,
	"focus" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weekly_focus_pkey" PRIMARY KEY("user_id","week_start"),
	CONSTRAINT "weekly_focus_week_start_check" CHECK (extract(isodow from "weekly_focus"."week_start") = 1),
	CONSTRAINT "weekly_focus_focus_check" CHECK (char_length("weekly_focus"."focus") between 1 and 140)
);
--> statement-breakpoint
ALTER TABLE "weekly_focus" ADD CONSTRAINT "weekly_focus_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;