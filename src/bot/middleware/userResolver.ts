import type { EchoVaultContext } from '../context.js';
import { userRepository } from '../../repositories/user.repository.js';
import { logger } from '../../utils/logger.js';

export async function userResolver(ctx: EchoVaultContext, next: Function) {
  // Only process if the update comes from a user (not an anonymous admin, etc.)
  if (ctx.from) {
    try {
      const telegramId = ctx.from.id;
      const username = ctx.from.username;
      const displayName = ctx.from.first_name + (ctx.from.last_name ? ` ${ctx.from.last_name}` : '');

      // Find or create the user in the database
      const user = await userRepository.upsert(telegramId, username, displayName);
      
      // Attach the user to the context so commands can use it
      ctx.user = user;
    } catch (error) {
      logger.error({ err: error, telegramId: ctx.from.id }, 'Failed to resolve user in middleware');
      // We don't throw here so the bot doesn't crash, but the user won't have ctx.user
    }
  }
  
  // Continue to the next middleware or command
  await next();
}