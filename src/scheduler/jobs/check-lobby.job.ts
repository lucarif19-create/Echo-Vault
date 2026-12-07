import { db } from '../../database/client.js';
import { 
  cases, 
  casePlayers, 
  evidenceBundles, 
  groups, 
  scheduledEvents, 
  users 
} from '../../database/schema/index.js';
import { eq, sql, count } from 'drizzle-orm';
import { bot } from '../../bot/bot.js';
import { renderInvestigationBoard } from '../../bot/messages/board.js';
import { logger } from '../../utils/logger.js';

export async function checkLobbyJob(event: any) {
  const { caseId, groupId } = event.payload;
  
  const gameCase = await db.query.cases.findFirst({ where: eq(cases.id, caseId) });
  const group = await db.query.groups.findFirst({ where: eq(groups.id, groupId) });
  
  if (!gameCase || !group) {
    logger.warn({ caseId, groupId }, 'Case or Group not found for lobby check');
    return;
  }

  // 1. Count how many players joined
  const playerCountResult = await db.select({ count: count() })
    .from(casePlayers)
    .where(eq(casePlayers.caseId, caseId));
  const playerCount = playerCountResult[0].count;

  // 2. Count how many departments are required
  const deptCountResult = await db.select({ 
    count: sql<number>`count(distinct ${evidenceBundles.department})` 
  })
    .from(evidenceBundles)
    .where(eq(evidenceBundles.caseId, caseId));
  const requiredDepts = 1; //deptCountResult[0].count;

  // 3. THE CRITICAL CHECK
  if (playerCount >= requiredDepts) {
    logger.info({ caseId, playerCount, requiredDepts }, '✅ Lobby successful, starting investigation');

    // Update case status
    await db.update(cases)
      .set({ status: 'INVESTIGATING' })
      .where(eq(cases.id, caseId));
    
    const now = new Date();
    const addMins = (m: number) => new Date(now.getTime() + m * 60000);

    // Schedule the 10-minute timeline events
    await db.insert(scheduledEvents).values([
      { caseId, eventType: 'RELEASE_EVIDENCE_2', executeAt: addMins(3), status: 'PENDING', payload: { caseId, groupId } },
      { caseId, eventType: 'UNLOCK_WITNESS_B', executeAt: addMins(5), status: 'PENDING', payload: { caseId, groupId } },
      { caseId, eventType: 'OPEN_VOTING', executeAt: addMins(7), status: 'PENDING', payload: { caseId, groupId } },
      { caseId, eventType: 'REVEAL_CASE', executeAt: addMins(10), status: 'PENDING', payload: { caseId, groupId } },
    ]);

    // Send group announcement
    await bot.api.sendMessage(group.telegramChatId, `
🚨 *INVESTIGATION STARTED*
━━━━━━━━━━━━━━
${playerCount} detectives have joined. The 10-minute timer is running!

*Minute 0:* Evidence #1 is available.
*Minute 3:* Evidence #2 will be released.
*Minute 5:* Witness B will be unlocked.
*Minute 7:* Voting will open.

Good luck!
    `, { parse_mode: 'Markdown' });

    // Update the Investigation Board in the group
    if (group.activeBoardMessageId) {
       const boardText = renderInvestigationBoard(gameCase, playerCount, 'INVESTIGATING');
       try {
         await bot.api.editMessageText(group.telegramChatId, group.activeBoardMessageId, boardText, { parse_mode: 'Markdown' });
       } catch (e) {
         logger.warn('Failed to edit board message');
       }
    }

    // 🔥 NEW: Send private investigation dashboards to all players
    const players = await db
      .select({
        telegramId: users.telegramId,
        department: casePlayers.department,
        displayName: users.displayName
      })
      .from(casePlayers)
      .innerJoin(users, eq(casePlayers.userId, users.id))
      .where(eq(casePlayers.caseId, caseId));

    for (const player of players) {
      const deptDisplayName = player.department === 'GENERAL_DETECTIVE' 
        ? 'General Detective' 
        : player.department?.replace(/_/g, ' ') || 'Unknown';

      try {
        await bot.api.sendMessage(player.telegramId, `
━━━━━━━━━━━━━━
🕵️ *INVESTIGATION STARTED*
━━━━━━━━━━━━━━
Department: \`${deptDisplayName}\`
Clearance: \`CONFIDENTIAL\`

Your investigation tools are now active.
━━━━━━━━━━━━━━
        `, {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [
              [{ text: '📂 Evidence', callback_data: 'ui:evidence' }],
              [{ text: '👥 Witnesses', callback_data: 'ui:witnesses' }],
              [{ text: '📓 Notebook', callback_data: 'ui:notebook' }]
            ]
          }
        });
      } catch (error) {
        // User might have blocked the bot or never started it
        logger.warn({ telegramId: player.telegramId }, 'Failed to send dashboard DM');
      }
    }

  } else {
    // FAILURE: Not enough players, cancel the case
    logger.info({ caseId, playerCount, requiredDepts }, '❌ Lobby failed, cancelling case');
    
    await db.update(cases)
      .set({ status: 'CANCELLED' })
      .where(eq(cases.id, caseId));
      
    await bot.api.sendMessage(group.telegramChatId, `
❌ *INVESTIGATION CANCELLED*
━━━━━━━━━━━━━━
Not enough detectives joined.
Required: ${requiredDepts} | Joined: ${playerCount}

The case has been archived. Use /startcase to try again.
    `, { parse_mode: 'Markdown' });
  }
}
