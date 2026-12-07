import { db } from '../database/client.js';
import { cases, suspects, votes, casePlayers, users, groups, scheduledEvents } from '../database/schema/index.js';
import { eq, and, sql } from 'drizzle-orm';
import { bot } from '../bot/bot.js';
import { logger } from '../utils/logger.js';
import { rankingService } from './ranking.service.js';
import { renderClosedBoard } from '../bot/messages/board.js';

export const revealCaseService = {
  executeReveal: async (caseId: string, groupId: string) => {
    const activeCase = await db.query.cases.findFirst({ where: eq(cases.id, caseId) });
    const group = await db.query.groups.findFirst({ where: eq(groups.id, groupId) });
    if (!activeCase || !group || activeCase.status === 'COMPLETED') return;

    const killer = await db.query.suspects.findFirst({ where: and(eq(suspects.caseId, caseId), eq(suspects.isKiller, true)) });
    if (!killer) return;

    // Tally votes
    const voteTally = await db.select({ suspectId: votes.suspectId, count: sql<number>`count(*)::int` })
      .from(votes).innerJoin(casePlayers, eq(votes.casePlayerId, casePlayers.id))
      .where(eq(casePlayers.caseId, caseId)).groupBy(votes.suspectId);

    const allSuspects = await db.query.suspects.findMany({ where: eq(suspects.caseId, caseId) });
    let voteDistribution = '';
    allSuspects.forEach(s => {
      const tally = voteTally.find(v => v.suspectId === s.id);
      voteDistribution += `• ${s.name}: ${tally ? tally.count : 0} votes ${s.id === killer.id ? '🔪🩸💀' : ''}\n`;
    });

    await db.update(cases).set({ status: 'COMPLETED' }).where(eq(cases.id, caseId));
    // Cancel any pending scheduled events (in case of early reveal)
    await db.update(scheduledEvents).set({ status: 'CANCELLED' }).where(and(eq(scheduledEvents.caseId, caseId), eq(scheduledEvents.status, 'PENDING')));

    // Group Message
    await bot.api.sendMessage(group.telegramChatId, `
━━━━━━━━━━━━━━
🚨 *CASE CLOSED*
━━━━━━━━━━━━━━
*Case #${activeCase.displayNumber}: ${activeCase.title}*

*THE CULPRIT*
👤 ${killer.name}
🩸 Motive: ${killer.motive}

*FINAL VOTES*
${voteDistribution || '• No votes were cast.\n'}
━━━━━━━━━━━━━━
    `, { parse_mode: 'Markdown' });

    // Private DMs & XP
    const playersWithVotes = await db.select({
      userId: users.id, telegramId: users.telegramId, votedSuspectId: votes.suspectId
    }).from(casePlayers).innerJoin(users, eq(casePlayers.userId, users.id))
      .leftJoin(votes, eq(votes.casePlayerId, casePlayers.id)).where(eq(casePlayers.caseId, caseId));

    for (const player of playersWithVotes) {
      const isCorrect = player.votedSuspectId === killer.id;
      const xpResult = await rankingService.awardCaseXP(player.userId, caseId);
      
      try {
        await bot.api.sendMessage(player.telegramId, `
━━━━━━━━━━━━━━
🕵️ *INVESTIGATION COMPLETE*
Your accusation: \`${allSuspects.find(s => s.id === player.votedSuspectId)?.name || 'Abstained'}\`
Result: ${isCorrect ? '✔️ Correct' : '❌ Incorrect'}
${xpResult ? `XP Earned: +${xpResult.xpEarned}` : ''}
━━━━━━━━━━━━━━
        `, { parse_mode: 'Markdown' });
      } catch (e) { /* User blocked bot */ }
    }

    // Update Board
    if (group.activeBoardMessageId) {
      const closedBoardText = renderClosedBoard(activeCase, playersWithVotes.length);
      try { await bot.api.editMessageText(group.telegramChatId, group.activeBoardMessageId, closedBoardText, { parse_mode: 'Markdown' }); } catch(e) {}
    }
  }
};