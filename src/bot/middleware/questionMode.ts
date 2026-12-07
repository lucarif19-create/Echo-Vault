import type { EchoVaultContext } from '../context.js';
import { logger } from '../../utils/logger.js';
import { db } from '../../database/client.js';
import { casePlayers, witnesses } from '../../database/schema/index.js';
import { eq, desc } from 'drizzle-orm';
import { witnessService } from '../../services/witness.service.js';

// Simple in-memory store for players currently in "question mode"
// In production, this would be in Redis or the database
const questionModeMap = new Map<number, { witnessId: string; witnessName: string }>();

export function setQuestionMode(userId: number, witnessId: string, witnessName: string) {
  questionModeMap.set(userId, { witnessId, witnessName });
}

export function clearQuestionMode(userId: number) {
  questionModeMap.delete(userId);
}

export function getQuestionMode(userId: number) {
  return questionModeMap.get(userId);
}

/**
 * Middleware that intercepts text messages when a player is in "question mode"
 */
export async function questionModeMiddleware(ctx: EchoVaultContext, next: Function) {
  // Only intercept text messages in private chats
  if (!ctx.message?.text || ctx.chat?.type !== 'private' || !ctx.user) {
    return await next();
  }

  // Skip commands
  if (ctx.message.text.startsWith('/')) {
    return await next();
  }

  // Check if this user is in question mode
  const mode = getQuestionMode(ctx.user.telegramId);
  if (!mode) {
    return await next();
  }

  // This user is asking a question to a witness!
  const question = ctx.message.text;
  clearQuestionMode(ctx.user.telegramId);

  // Show "typing" indicator
  await ctx.api.sendChatAction(ctx.chat.id, 'typing');

  try {
    // Find the player's record
    const playerRecord = await db.query.casePlayers.findFirst({
      where: eq(casePlayers.userId, ctx.user.id),
      orderBy: [desc(casePlayers.joinedAt)]
    });

    if (!playerRecord) {
      await ctx.reply('❌ You are not in an active investigation.');
      return;
    }

    // Ask the AI witness
    const answer = await witnessService.askQuestion(playerRecord.id, mode.witnessId, question);

    const responseText = `
👤 *${mode.witnessName}*
━━━━━━━━━━━━━━
"${answer}"
━━━━━━━━━━━━━━
    `;

    await ctx.reply(responseText, {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [
          [{ text: '🗣 Ask Another Question', callback_data: `witness:ask:${mode.witnessId}` }],
          [{ text: '🔙 Back to Witnesses', callback_data: 'ui:witnesses' }]
        ]
      }
    });

  } catch (error) {
    logger.error({ error }, 'Failed to process witness question');
    await ctx.reply('⚠️ The witness seems distracted. Please try again later.', {
      reply_markup: {
        inline_keyboard: [
          [{ text: '🔙 Back to Witnesses', callback_data: 'ui:witnesses' }]
        ]
      }
    });
  }
}