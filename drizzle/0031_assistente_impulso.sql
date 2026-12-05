CREATE TABLE "impulse_marks" (
	"user_id" text NOT NULL,
	"transaction_id" uuid NOT NULL,
	"impulse" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "impulse_marks_pkey" PRIMARY KEY("user_id","transaction_id")
);
--> statement-breakpoint
ALTER TABLE "impulse_marks" ADD CONSTRAINT "impulse_marks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impulse_marks" ADD CONSTRAINT "impulse_marks_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "impulse_marks_transaction_id" ON "impulse_marks" USING btree ("transaction_id");