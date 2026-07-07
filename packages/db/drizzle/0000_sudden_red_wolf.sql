CREATE TYPE "public"."file_format" AS ENUM('csv', 'xlsx');--> statement-breakpoint
CREATE TYPE "public"."inferred_type" AS ENUM('string', 'number', 'date', 'email', 'phone', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('pending', 'running', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."pipeline_stage" AS ENUM('upload', 'parse', 'profile', 'detect', 'suggest', 'review', 'apply', 'export');--> statement-breakpoint
CREATE TABLE "file_columns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"file_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"inferred_type" "inferred_type" NOT NULL,
	"sample_values" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"non_empty_count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"original_filename" text NOT NULL,
	"format" "file_format" NOT NULL,
	"size_bytes" integer NOT NULL,
	"source_key" text NOT NULL,
	"parsed_key" text,
	"encoding" text,
	"delimiter" text,
	"sheet_name" text,
	"header_row_index" integer,
	"row_count" integer,
	"index_checkpoints" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"warnings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"file_id" uuid,
	"status" "job_status" DEFAULT 'pending' NOT NULL,
	"stage" "pipeline_stage",
	"processed_rows" integer,
	"total_rows" integer,
	"failure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
