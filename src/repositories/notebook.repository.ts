import { db } from '../database/client.js';
import { playerNotes } from '../database/schema/index.js';
import { eq, desc } from 'drizzle-orm';

export const notebookRepository = {
  findByCasePlayer: async (casePlayerId: string) => {
    return await db.query.playerNotes.findMany({
      where: eq(playerNotes.casePlayerId, casePlayerId),
      orderBy: [desc(playerNotes.createdAt)]
    });
  },

  create: async (casePlayerId: string, note: string) => {
    const [newNote] = await db.insert(playerNotes).values({
      casePlayerId,
      note
    }).returning();
    return newNote;
  },

  delete: async (noteId: string) => {
    await db.delete(playerNotes).where(eq(playerNotes.id, noteId));
  }
};