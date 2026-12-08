CREATE TABLE "user_pin" (
	"user_id" text PRIMARY KEY NOT NULL,
	"pin_hash" text NOT NULL,
	"failed_attempts" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_pin_failed_attempts_check" CHECK ("user_pin"."failed_attempts" between 0 and 5)
);
--> statement-breakpoint
ALTER TABLE "user_settings" DROP CONSTRAINT "user_settings_idle_lock_minutes_check";--> statement-breakpoint
ALTER TABLE "user_pin" ADD CONSTRAINT "user_pin_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_idle_lock_minutes_check" CHECK ("user_settings"."idle_lock_minutes" in (0, 1, 5, 15, 30, 60, 240));