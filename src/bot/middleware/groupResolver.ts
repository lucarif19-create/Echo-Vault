import type { EchoVaultContext } from '../context.js';
import { groupRepository } from '../../repositories/group.repository.js';
import { logger } from '../../utils/logger.js';

export async function groupResolver(ctx: EchoVaultContext, next: Function) {
  // Check if the update is from a group or supergroup
  if (ctx.chat && (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup')) {
    try {
      const group = await groupRepository.upsert(ctx.chat.id, ctx.chat.title, ctx.chat.type);
      ctx.group = group;
    } catch (error) {
      logger.error({ err: error, chatId: ctx.chat.id }, 'Failed to resolve group');
    }
  }
  await next();
}