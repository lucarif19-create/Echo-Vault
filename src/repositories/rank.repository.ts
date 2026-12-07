import { db } from '../database/client.js';
import { users, casePlayers, groups, playerStatistics } from '../database/schema/index.js';
import { eq, and, desc, sql } from 'drizzle-orm';

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  username: string | null;
  currentRank: string;
  currentXp: number;
  casesSolved: number;
  accuracy: number;
  position: number;
}

export const rankRepository = {
  /**
   * Get top 10 investigators for a specific Telegram group
   */
  getGroupLeaderboard: async (telegramChatId: number): Promise<LeaderboardEntry[]> => {
    // 1. Find the group record
    const group = await db.query.groups.findFirst({
      where: eq(groups.telegramChatId, telegramChatId)
    });

    if (!group) return [];

    // 2. Get all users who have participated in cases in this group
    const participants = await db
      .select({
        userId: users.id,
        displayName: users.displayName,
        username: users.username,
        currentRank: users.currentRank,
        currentXp: users.currentXp,
        casesSolved: sql<number>`COALESCE(${playerStatistics.casesSolved}, 0)`,
        accuracy: sql<number>`COALESCE(${playerStatistics.accuracy}, 0)`,
      })
      .from(users)
      .innerJoin(casePlayers, eq(casePlayers.userId, users.id))
      .leftJoin(playerStatistics, eq(playerStatistics.userId, users.id))
      .where(eq(casePlayers.groupId, group.id))
      .orderBy(desc(users.currentXp))
      .limit(10);

    // 3. Remove duplicates (a user might have joined multiple cases in the same group)
    const seen = new Set<string>();
    const uniqueParticipants = participants.filter(p => {
      if (seen.has(p.userId)) return false;
      seen.add(p.userId);
      return true;
    });

    // 4. Add position numbers
    return uniqueParticipants.map((p, index) => ({
      ...p,
      position: index + 1
    }));
  },

  /**
   * Get a specific player's position in the group leaderboard
   */
  getPlayerPosition: async (telegramChatId: number, userId: string): Promise<{ position: number; total: number } | null> => {
    const group = await db.query.groups.findFirst({
      where: eq(groups.telegramChatId, telegramChatId)
    });

    if (!group) return null;

    // Get all participants ordered by XP
    const allParticipants = await db
      .select({ userId: users.id })
      .from(users)
      .innerJoin(casePlayers, eq(casePlayers.userId, users.id))
      .where(eq(casePlayers.groupId, group.id))
      .orderBy(desc(users.currentXp));

    // Remove duplicates
    const seen = new Set<string>();
    const unique = allParticipants.filter(p => {
      if (seen.has(p.userId)) return false;
      seen.add(p.userId);
      return true;
    });

    const position = unique.findIndex(p => p.userId === userId);
    if (position === -1) return null;

    return {
      position: position + 1,
      total: unique.length
    };
  }
};