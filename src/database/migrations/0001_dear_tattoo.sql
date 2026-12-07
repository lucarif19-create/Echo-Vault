ALTER TABLE "evidence_bundles" ADD COLUMN "shared_by" uuid;--> statement-breakpoint
ALTER TABLE "evidence_bundles" ADD COLUMN "shared_at" timestamp with time zone;