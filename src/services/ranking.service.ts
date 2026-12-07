import { db } from '../database/client.js';
import { users, playerStatistics, casePlayers, votes, suspects } from '../database/schema/index.js';
import { eq, and, sql } from 'drizzle-orm';
import { logger } from '../utils/logger.js';

const RANK_THRESHOLDS = [
  { rank: 'Rookie Detective', xp: 0 },
  { rank: 'Field Investigator', xp: 500 },
  { rank: 'Senior Investigator', xp: 2000 },
  { rank: 'Special Agent', xp: 5000 },
  { rank: 'Master Detective', xp: 10000 },
  { rank: 'Legendary Investigator', xp: 25000 },
];

export const rankingService = {
  awardCaseXP: async (userId: string, caseId: string) => {
    try {
      const playerRecord = await db.query.casePlayers.findFirst({
        where: and(
          eq(casePlayers.userId, userId),
          eq(casePlayers.caseId, caseId)
        )
      });

      if (!playerRecord) {
        logger.warn({ userId, caseId }, 'Player record not found for XP award');
        return;
      }

      const vote = await db.query.votes.findFirst({
        where: eq(votes.casePlayerId, playerRecord.id)
      });

      let xpEarned = 10;

      if (vote) {
        const killer = await db.query.suspects.findFirst({
          where: and(
            eq(suspects.caseId, caseId),
            eq(suspects.isKiller, true)
          )
        });

        if (killer && vote.suspectId === killer.id) {
          xpEarned += 100;
        } else if (vote) {
          xpEarned += 20;
        }
      }

      const user = await db.query.users.findFirst({
        where: eq(users.id, userId)
      });

      if (!user) return;

      const newXP = user.currentXp + xpEarned;
      const newRank = rankingService.calculateRank(newXP);

      // Update user XP and rank
      await db.update(users)
        .set({
          currentXp: newXP,
          currentRank: newRank,
          updatedAt: new Date()
        })
        .where(eq(users.id, userId));

      // Get or create player statistics
      let stats = await db.query.playerStatistics.findFirst({
        where: eq(playerStatistics.userId, userId)
      });

      if (!stats) {
        // Create statistics record if it doesn't exist
        const [newStats] = await db.insert(playerStatistics).values({
          userId,
          casesJoined: 0,
          casesSolved: 0,
          accuracy: 0,
          evidenceShared: 0,
          questionsAsked: 0,
          votesCast: 0,
        }).returning();
        stats = newStats;
      }

      // Calculate if vote was correct
      const wasCorrect = vote ? await rankingService.wasVoteCorrect(vote.suspectId, caseId) : false;

      // Update statistics
      const newCasesJoined = stats.casesJoined + 1;
      const newCasesSolved = wasCorrect ? stats.casesSolved + 1 : stats.casesSolved;
      const newVotesCast = vote ? stats.votesCast + 1 : stats.votesCast;
      const newCorrectVotes = wasCorrect ? (stats.accuracy / 100 * stats.votesCast) + 1 : (stats.accuracy / 100 * stats.votesCast);
      const newAccuracy = newVotesCast > 0 ? Math.round((newCorrectVotes / newVotesCast) * 100) : 0;

      // Update streak
      const newStreak = user.currentStreak + 1;
      const newLongestStreak = Math.max(user.longestStreak, newStreak);

      await db.update(users)
        .set({
          currentStreak: newStreak,
          longestStreak: newLongestStreak,
        })
        .where(eq(users.id, userId));

      await db.update(playerStatistics)
        .set({
          casesJoined: newCasesJoined,
          casesSolved: newCasesSolved,
          accuracy: newAccuracy,
          votesCast: newVotesCast,
          lastCaseAt: new Date(),
        })
        .where(eq(playerStatistics.userId, userId));

      logger.info({ userId, xpEarned, newRank }, 'XP awarded successfully');

      return {
        xpEarned,
        newRank,
        newXP,
        casesSolved: newCasesSolved,
        streak: newStreak
      };

    } catch (error) {
      logger.error({ error, userId, caseId }, 'Failed to award XP');
    }
  },

  calculateRank: (xp: number): string => {
    let currentRank = 'Rookie Detective';
    for (const threshold of RANK_THRESHOLDS) {
      if (xp >= threshold.xp) {
        currentRank = threshold.rank;
      }
    }
    return currentRank;
  },

  wasVoteCorrect: async (suspectId: string, caseId: string): Promise<boolean> => {
    const killer = await db.query.suspects.findFirst({
      where: and(
        eq(suspects.caseId, caseId),
        eq(suspects.isKiller, true)
      )
    });
    return killer?.id === suspectId;
  },

  getUserProfile: async (userId: string) => {
    const user = await db.query.users.findFirst({
      where: eq(users.id, userId)
    });

    if (!user) return null;

    // Fetch statistics from player_statistics table
    const stats = await db.query.playerStatistics.findFirst({
      where: eq(playerStatistics.userId, userId)
    });

    const casesJoined = stats?.casesJoined || 0;
    const casesSolved = stats?.casesSolved || 0;
    const accuracy = stats?.accuracy || 0;
    const questionsAsked = stats?.questionsAsked || 0;
    const evidenceShared = stats?.evidenceShared || 0;

    return {
      ...user,
      casesJoined,
      casesSolved,
      accuracy,
      questionsAsked,
      evidenceShared,
      rankProgress: rankingService.getRankProgress(user.currentXp)
    };
  },

  getRankProgress: (currentXP: number) => {
    const currentIndex = RANK_THRESHOLDS.findIndex(t => t.xp > currentXP);
    if (currentIndex === -1) {
      return { current: 'Legendary Investigator', next: null, progress: 100 };
    }

    const current = RANK_THRESHOLDS[currentIndex - 1] || RANK_THRESHOLDS[0];
    const next = RANK_THRESHOLDS[currentIndex];
    const progress = Math.round(((currentXP - current.xp) / (next.xp - current.xp)) * 100);

    return {
      current: current.rank,
      next: next.rank,
      progress: Math.min(100, Math.max(0, progress))
    };
  }
};