import { db } from '../database/client.js';
import { evidence, evidenceBundles } from '../database/schema/index.js';
import { eq, and } from 'drizzle-orm';

export const evidenceRepository = {
  /**
   * Get all evidence bundles for a specific department in a case
   * (This is what the specialist sees)
   */
  findBundlesByDepartment: async (caseId: string, department: string) => {
    return await db.query.evidenceBundles.findMany({
      where: and(
        eq(evidenceBundles.caseId, caseId),
        eq(evidenceBundles.department, department)
      )
    });
  },

  /**
   * Get individual evidence items for a bundle
   */
  findEvidenceByBundle: async (bundleId: string) => {
    return await db.query.evidence.findMany({
      where: eq(evidence.bundleId, bundleId)
    });
  },

  /**
   * Get all evidence for a case (admin/reveal use)
   */
  findAllForCase: async (caseId: string) => {
    return await db.query.evidence.findMany({
      where: eq(evidence.caseId, caseId)
    });
  },

  /**
   * Get a single bundle by ID
   */
  findBundleById: async (bundleId: string) => {
    return await db.query.evidenceBundles.findFirst({
      where: eq(evidenceBundles.id, bundleId)
    });
  },

  /**
   * Get unshared bundles for a department
   */
  findUnsharedBundles: async (caseId: string, department: string) => {
    return await db.query.evidenceBundles.findMany({
      where: and(
        eq(evidenceBundles.caseId, caseId),
        eq(evidenceBundles.department, department),
        // sharedAt IS NULL
      )
    });
  },

  /**
   * Mark a bundle as shared
   */
  markBundleShared: async (bundleId: string, sharedByUserId: string) => {
    const [updated] = await db.update(evidenceBundles)
      .set({
        sharedBy: sharedByUserId,
        sharedAt: new Date()
      })
      .where(eq(evidenceBundles.id, bundleId))
      .returning();
    return updated;
  }
};