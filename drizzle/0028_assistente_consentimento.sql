CREATE TABLE "assistant_consents" (
	"user_id" text NOT NULL,
	"version" date NOT NULL,
	"granted_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assistant_consents_pkey" PRIMARY KEY("user_id"),
	CONSTRAINT "assistant_consents_revoked_check" CHECK ("assistant_consents"."revoked_at" is null or "assistant_consents"."revoked_at" >= "assistant_consents"."granted_at")
);
--> statement-breakpoint
ALTER TABLE "assistant_consents" ADD CONSTRAINT "assistant_consents_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;