import { db } from '../database/client.js';
import { users } from '../database/schema/index.js';
import { eq } from 'drizzle-orm';

export const userRepository = {
  // Find a user by their Telegram ID
  findByTelegramId: async (telegramId: number) => {
    return await db.query.users.findFirst({
      where: eq(users.telegramId, telegramId),
    });
  },

  // Create a brand new user
  create: async (telegramId: number, username?: string, displayName?: string) => {
    const [newUser] = await db.insert(users).values({
      telegramId,
      username,
      displayName,
    }).returning();
    return newUser;
  },

  // Find or create (Upsert) - used by the middleware
  upsert: async (telegramId: number, username?: string, displayName?: string) => {
    const existingUser = await userRepository.findByTelegramId(telegramId);
    
    if (existingUser) {
      // Optional: Update their username/display name if it changed on Telegram
      if (existingUser.username !== username || existingUser.displayName !== displayName) {
        await db.update(users)
          .set({ username, displayName, updatedAt: new Date() })
          .where(eq(users.id, existingUser.id));
      }
      return existingUser;
    }
    
    return await userRepository.create(telegramId, username, displayName);
  }
};