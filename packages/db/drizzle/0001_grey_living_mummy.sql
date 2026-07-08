CREATE TYPE "public"."diff_kind" AS ENUM('cell_update', 'row_delete');--> statement-breakpoint
CREATE TYPE "public"."diff_status" AS ENUM('proposed', 'accepted', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."export_status" AS ENUM('idle', 'running', 'ready', 'failed');--> statement-breakpoint
CREATE TYPE "public"."issue_severity" AS ENUM('info', 'warning', 'error');--> statement-breakpoint
CREATE TABLE "diffs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"file_id" uuid NOT NULL,
	"row_id" text NOT NULL,
	"column" text,
	"kind" "diff_kind" NOT NULL,
	"old_value" text,
	"new_value" text,
	"detector" text NOT NULL,
	"code" text NOT NULL,
	"confidence" real NOT NULL,
	"reasoning" text NOT NULL,
	"status" "diff_status" DEFAULT 'proposed' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "issues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"file_id" uuid NOT NULL,
	"detector" text NOT NULL,
	"row_id" text NOT NULL,
	"column" text,
	"code" text NOT NULL,
	"severity" "issue_severity" NOT NULL,
	"confidence" real NOT NULL
);
--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "export_status" "export_status" DEFAULT 'idle' NOT NULL;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "clean_file_key" text;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "report_key" text;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "export_failure_reason" text;