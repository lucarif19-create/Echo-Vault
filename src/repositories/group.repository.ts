import { db } from '../database/client.js';
import { groups } from '../database/schema/index.js';
import { eq } from 'drizzle-orm';

export const groupRepository = {
  findByChatId: async (chatId: number) => {
    return await db.query.groups.findFirst({
      where: eq(groups.telegramChatId, chatId),
    });
  },
  upsert: async (chatId: number, title?: string, type?: string) => {
    const existing = await groupRepository.findByChatId(chatId);
    if (existing) {
      if (existing.title !== title) {
        await db.update(groups)
          .set({ title, updatedAt: new Date() })
          .where(eq(groups.id, existing.id));
      }
      return existing;
    }
    const [newGroup] = await db.insert(groups).values({ telegramChatId: chatId, title, type }).returning();
    return newGroup;
  }
};