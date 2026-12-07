import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { db } from '../database/client.js';
import { witnessConversations, witnesses, casePlayers } from '../database/schema/index.js';
import { eq, and, desc } from 'drizzle-orm';

// Initialize Gemini (Only if API key is provided)
const genAI = env.GEMINI_API_KEY ? new GoogleGenerativeAI(env.GEMINI_API_KEY) : null;

export const witnessService = {
  /**
   * Ask a witness a question and get an AI-generated in-character response
   */
  askQuestion: async (casePlayerId: string, witnessId: string, question: string): Promise<string> => {
    // 1. Load the witness
    const witness = await db.query.witnesses.findFirst({
      where: eq(witnesses.id, witnessId)
    });

    if (!witness) throw new Error('Witness not found.');

    // 2. Load conversation history for this player + witness
    const history = await db.query.witnessConversations.findMany({
      where: and(
        eq(witnessConversations.casePlayerId, casePlayerId),
        eq(witnessConversations.witnessId, witnessId)
      ),
      orderBy: [desc(witnessConversations.createdAt)]
    });

    // 3. If no Gemini key, return a fallback response
    if (!genAI) {
      const fallbackAnswer = `[SYSTEM: AI not configured]\n\nThe witness "${witness.name}" looks at you nervously.\n\nTheir official statement: "${witness.memory}"`;
      
      // Still save the conversation
      await witnessService.saveConversation(casePlayerId, witnessId, question, fallbackAnswer);
      return fallbackAnswer;
    }

    // 4. Build the conversation context for Gemini
    const historyText = history.length > 0 
      ? history.reverse().map(h => `Q: ${h.question}\nA: ${h.answer}`).join('\n\n')
      : 'No previous questions asked.';

    const systemPrompt = `You are roleplaying as a witness in a murder mystery game called Echo Vault.

WITNESS PROFILE:
Name: ${witness.name}
Occupation: ${witness.occupation || 'Unknown'}
What you know: ${witness.memory}

RULES:
1. Stay in character at ALL times. You are a real person being interviewed by a detective.
2. You ONLY know what is in "What you know" above. Do NOT invent new facts.
3. If asked about something you don't know, say you don't know or weren't there.
4. Be emotional, nervous, defensive, or helpful depending on the question.
5. Keep responses concise (2-4 sentences max). This is a Telegram chat.
6. NEVER reveal that you are an AI. You are ${witness.name}.
7. If a detective presses you on a contradiction, get defensive or confused, but do NOT change your core facts.
8. Do NOT confess to anything unless the facts explicitly state you did it.

PREVIOUS CONVERSATION WITH THIS DETECTIVE:
${historyText}

The detective now asks you a new question. Respond in character as ${witness.name}.`;

    try {
      const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
      const result = await model.generateContent(systemPrompt + `\n\nDetective's question: "${question}"\n\nYour response as ${witness.name}:`);
      const answer = result.response.text().trim();

      // 5. Save the conversation to database
      await witnessService.saveConversation(casePlayerId, witnessId, question, answer);

      return answer;
    } catch (error) {
      logger.error({ error, witnessId }, 'Gemini API call failed');
      throw new Error('The witness seems distracted. Please try again later.');
    }
  },

  /**
   * Save a question-answer pair to the database
   */
  saveConversation: async (casePlayerId: string, witnessId: string, question: string, answer: string) => {
    await db.insert(witnessConversations).values({
      casePlayerId,
      witnessId,
      question,
      answer
    });
  },

  /**
   * Get all conversations for a player in a case
   */
  getConversations: async (casePlayerId: string) => {
    return await db.query.witnessConversations.findMany({
      where: eq(witnessConversations.casePlayerId, casePlayerId),
      orderBy: [desc(witnessConversations.createdAt)]
    });
  }
};
