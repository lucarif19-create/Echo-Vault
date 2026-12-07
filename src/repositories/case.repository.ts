import { db } from '../database/client.js';
import { cases, casePlayers } from '../database/schema/index.js';
import { desc, eq, and } from 'drizzle-orm';

export const caseRepository = {
  create: async (title: string, difficulty: string = 'NORMAL') => {
    // Get the highest case number to increment it
    const lastCase = await db.query.cases.findFirst({ orderBy: [desc(cases.displayNumber)] });
    const nextNum = (lastCase?.displayNumber || 0) + 1;

    const [newCase] = await db.insert(cases).values({
      displayNumber: nextNum,
      title,
      difficulty,
      status: 'ACTIVE' // For MVP, we skip PENDING and go straight to ACTIVE
    }).returning();
    return newCase;
  },
  
  findActiveCaseForGroup: async (groupId: string) => {
    // In a real scenario, we'd link cases to groups, but for MVP we just grab the latest active case
    return await db.query.cases.findFirst({
      where: eq(cases.status, 'ACTIVE'),
      orderBy: [desc(cases.createdAt)]
    });
  },

  joinCase: async (caseId: string, groupId: string, userId: string, department: string) => {
    // Check if already joined
    const existing = await db.query.casePlayers.findFirst({
      where: and(
        eq(casePlayers.caseId, caseId),
        eq(casePlayers.userId, userId)
      )
    });
    if (existing) return { alreadyJoined: true, player: existing };

    const [player] = await db.insert(casePlayers).values({
      caseId, groupId, userId, department, roleType: 'SPECIALIST'
    }).returning();
    
    return { alreadyJoined: false, player };
  }
};