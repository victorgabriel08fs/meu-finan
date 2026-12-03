CREATE TABLE "personal_goal_steps" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"goal_id" uuid NOT NULL,
	"title" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"done_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "personal_goal_steps_title_check" CHECK (char_length("personal_goal_steps"."title") between 1 and 80)
);
--> statement-breakpoint
CREATE TABLE "personal_goals" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"area" text NOT NULL,
	"deadline" date,
	"financial_goal_id" uuid,
	"started_on" date NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"completed_on" date,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "personal_goals_id_user_id_key" UNIQUE("id","user_id"),
	CONSTRAINT "personal_goals_name_check" CHECK (char_length("personal_goals"."name") between 1 and 60),
	CONSTRAINT "personal_goals_area_check" CHECK ("personal_goals"."area" in ('personal', 'professional', 'health', 'studies', 'relationships', 'leisure', 'other'))
);
--> statement-breakpoint
ALTER TABLE "personal_goal_steps" ADD CONSTRAINT "personal_goal_steps_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_goal_steps" ADD CONSTRAINT "personal_goal_steps_goal_fk" FOREIGN KEY ("goal_id","user_id") REFERENCES "public"."personal_goals"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_goals" ADD CONSTRAINT "personal_goals_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_goals" ADD CONSTRAINT "personal_goals_financial_goal_fk" FOREIGN KEY ("financial_goal_id","user_id") REFERENCES "public"."goals"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "personal_goal_steps_user_goal_idx" ON "personal_goal_steps" USING btree ("user_id","goal_id","sort_order");--> statement-breakpoint
CREATE INDEX "personal_goals_user_order_idx" ON "personal_goals" USING btree ("user_id","sort_order");