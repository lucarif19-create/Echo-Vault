ALTER TABLE "evidence_bundles" ADD COLUMN "release_phase" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "evidence_bundles" ADD COLUMN "is_locked" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "witnesses" ADD COLUMN "release_phase" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "witnesses" ADD COLUMN "is_locked" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "evidence_bundles" DROP COLUMN "release_at";