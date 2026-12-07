import { db } from '../database/client.js';
import { witnesses } from '../database/schema/index.js';
import { eq } from 'drizzle-orm';

export const witnessRepository = {
  findByCase: async (caseId: string) => {
    return await db.query.witnesses.findMany({
      where: eq(witnesses.caseId, caseId)
    });
  },
  
  findById: async (id: string) => {
    return await db.query.witnesses.findFirst({
      where: eq(witnesses.id, id)
    });
  }
};