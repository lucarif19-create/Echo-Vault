import { db } from '../database/client.js';
import { suspects } from '../database/schema/index.js';
import { eq } from 'drizzle-orm';

export const suspectRepository = {
  findByCase: async (caseId: string) => {
    return await db.query.suspects.findMany({
      where: eq(suspects.caseId, caseId)
    });
  },
  
  findById: async (id: string) => {
    return await db.query.suspects.findFirst({
      where: eq(suspects.id, id)
    });
  },

  findKiller: async (caseId: string) => {
    return await db.query.suspects.findFirst({
      where: eq(suspects.caseId, caseId)
    });
  }
};