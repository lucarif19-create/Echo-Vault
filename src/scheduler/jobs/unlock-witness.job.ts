import { db } from '../../database/client.js';
import { witnesses, casePlayers, users, groups } from '../../database/schema/index.js';
import { eq, and } from 'drizzle-orm';
import { bot } from '../../bot/bot.js';
import { logger } from '../../utils/logger.js';

export async function unlockWitnessJob(event: any) {
  const { caseId, groupId } = event.payload;
  
  const group = await db.query.groups.findFirst({ where: eq(groups.id, groupId) });
  if (!group) {
    logger.warn({ groupId }, 'Group not found for witness unlock');
    return;
  }

  try {
    // 1. Unlock Witness B (Phase 2) in the database
    await db.update(witnesses)
      .set({ isLocked: false })
      .where(and(
        eq(witnesses.caseId, caseId), 
        eq(witnesses.releasePhase, 2)
      ));

    logger.info({ caseId }, '🔓 Unlocked Witness Phase 2 (Minute 5)');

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
👤 *MINUTE 5: WITNESS UNLOCKED*
━━━━━━━━━━━━━━
Witness B is now available for interrogation!
Check your private dashboard!
        `, { parse_mode: 'Markdown' });
      } catch (e) {
        // Ignore if user blocked the bot
      }
    }

    // 4. Post to the group chat
    await bot.api.sendMessage(group.telegramChatId, `
👤 *MINUTE 5: WITNESS UNLOCKED*
━━━━━━━━━━━━━━
Witness B is now available for interrogation!
  `, { parse_mode: 'Markdown' });

  } catch (error) {
    logger.error({ error, caseId }, '❌ Failed to unlock witness');
  }
}
