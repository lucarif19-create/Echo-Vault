import type { EchoVaultContext } from '../context.js';
import { logger } from '../../utils/logger.js';
import { db } from '../../database/client.js';
import { casePlayers } from '../../database/schema/index.js';
import { eq, desc } from 'drizzle-orm';
import { notebookRepository } from '../../repositories/notebook.repository.js';

// Simple in-memory store for players currently in "note mode"
const noteModeMap = new Set<number>();

export function setNoteMode(userId: number) {
  noteModeMap.add(userId);
}

export function clearNoteMode(userId: number) {
  noteModeMap.delete(userId);
}

export function isNoteMode(userId: number) {
  return noteModeMap.has(userId);
}

/**
 * Middleware that intercepts text messages when a player is in "note mode"
 */
export async function noteModeMiddleware(ctx: EchoVaultContext, next: Function) {
  // Only intercept text messages in private chats
  if (!ctx.message?.text || ctx.chat?.type !== 'private' || !ctx.user) {
    return await next();
  }

  // Skip commands
  if (ctx.message.text.startsWith('/')) {
    return await next();
  }

  // Check if this user is in note mode
  if (!isNoteMode(ctx.user.telegramId)) {
    return await next();
  }

  // This user is adding a note!
  const noteText = ctx.message.text;
  clearNoteMode(ctx.user.telegramId);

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

    // Save the note
    await notebookRepository.create(playerRecord.id, noteText);

    await ctx.reply(`
✅ *Note Saved*
━━━━━━━━━━━━━━
"${noteText}"
━━━━━━━━━━━━━━
    `, {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [
          [{ text: '✍️ Add Another Note', callback_data: 'notebook:add' }],
          [{ text: '🔙 Back to Notebook', callback_data: 'ui:notebook' }]
        ]
      }
    });

  } catch (error) {
    logger.error({ error }, 'Failed to save note');
    await ctx.reply('⚠️ Failed to save note. Please try again.', {
      reply_markup: {
        inline_keyboard: [
          [{ text: '🔙 Back to Notebook', callback_data: 'ui:notebook' }]
        ]
      }
    });
  }
}