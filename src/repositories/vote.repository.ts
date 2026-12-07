import { db } from '../database/client.js';
import { votes, suspects } from '../database/schema/index.js';
import { eq, sql } from 'drizzle-orm'; // <--- Import sql here

export const voteRepository = {
  create: async (casePlayerId: string, suspectId: string) => {
    const [vote] = await db.insert(votes).values({
      casePlayerId,
      suspectId
    }).returning();
    return vote;
  },
  
  findByCasePlayer: async (casePlayerId: string) => {
    return await db.query.votes.findFirst({
      where: eq(votes.casePlayerId, casePlayerId)
    });
  },

  countBySuspect: async (caseId: string) => {
    const results = await db
      .select({
        suspectId: votes.suspectId,
        count: sql<number>`count(*)::int` // <--- Fixed here
      })
      .from(votes)
      .innerJoin(suspects, eq(votes.suspectId, suspects.id))
      .where(eq(suspects.caseId, caseId))
      .groupBy(votes.suspectId);
    
    return results;
  }
};