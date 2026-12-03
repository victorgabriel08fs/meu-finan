ALTER TABLE "session" ADD COLUMN "last_active_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN "idle_lock_minutes" smallint DEFAULT 15 NOT NULL;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_idle_lock_minutes_check" CHECK ("user_settings"."idle_lock_minutes" in (5, 15, 30, 60));