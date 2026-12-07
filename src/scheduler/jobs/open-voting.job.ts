import { db } from '../../database/client.js';
import { cases, groups } from '../../database/schema/index.js';
import { eq } from 'drizzle-orm';
import { bot } from '../../bot/bot.js';

export async function openVotingJob(event: any) {
  const { caseId, groupId } = event.payload;
  await db.update(cases).set({ status: 'VOTING' }).where(eq(cases.id, caseId));
  
  const group = await db.query.groups.findFirst({ where: eq(groups.id, groupId) });
  if (!group) return;

  await bot.api.sendMessage(group.telegramChatId, `
⚖️ *MINUTE 7: VOTING OPEN*
━━━━━━━━━━━━━━
The investigation phase is over.
Submit your accusation in your private dashboard!
  `, { parse_mode: 'Markdown' });
}