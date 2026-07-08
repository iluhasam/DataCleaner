CREATE TYPE "public"."llm_status" AS ENUM('idle', 'running', 'ready', 'skipped', 'failed');--> statement-breakpoint
CREATE TABLE "llm_cache" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "diffs" ADD COLUMN "prompt_version" text;--> statement-breakpoint
ALTER TABLE "file_columns" ADD COLUMN "semantic_type" text;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "llm_consent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "llm_status" "llm_status" DEFAULT 'idle' NOT NULL;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "llm_tokens_used" integer DEFAULT 0 NOT NULL;