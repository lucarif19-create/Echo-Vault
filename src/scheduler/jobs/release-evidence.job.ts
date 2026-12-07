import { db } from '../../database/client.js';
import { evidenceBundles, casePlayers, users, groups } from '../../database/schema/index.js';
import { eq, and } from 'drizzle-orm';
import { bot } from '../../bot/bot.js';
import { logger } from '../../utils/logger.js';

export async function releaseEvidenceJob(event: any) {
  const { caseId, groupId } = event.payload;
  
  const group = await db.query.groups.findFirst({ where: eq(groups.id, groupId) });
  if (!group) {
    logger.warn({ groupId }, 'Group not found for evidence release');
    return;
  }

  try {
    // 1. Unlock Evidence #2 (Phase 1) in the database
    await db.update(evidenceBundles)
      .set({ isLocked: false })
      .where(and(
        eq(evidenceBundles.caseId, caseId), 
        eq(evidenceBundles.releasePhase, 1)
      ));

    logger.info({ caseId }, '🔓 Unlocked Evidence Phase 1 (Minute 3)');

    // 2. Fetch all players in this case to notify them
    const players = await db
      .select({ telegramId: users.telegramId })
      .from(casePlayers)
      .innerJoin(users, eq(casePlayers.userId, users.id))
      .where(eq(casePlayers.caseId, caseId));

    // 3. Send DM to each player
    for (const player of players) {
      try {
        await bot.api.sendMessage(player.telegramId, `
📂 *MINUTE 3: NEW EVIDENCE UNLOCKED*
━━━━━━━━━━━━━━
Evidence #2 has been released to the relevant departments.
Check your private dashboard!
        `, { parse_mode: 'Markdown' });
      } catch (e) {
        // Ignore if user blocked the bot
      }
    }

    // 4. Post to the group chat
    await bot.api.sendMessage(group.telegramChatId, `
📂 *MINUTE 3: NEW EVIDENCE*
━━━━━━━━━━━━━━
Evidence #2 has been released to the relevant departments.
Check your private dashboards!
    `, { parse_mode: 'Markdown' });

  } catch (error) {
    logger.error({ error, caseId }, '❌ Failed to release evidence');
  }
}

