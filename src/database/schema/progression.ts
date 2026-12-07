import { pgTable, uuid, text, timestamp, integer, boolean } from 'drizzle-orm/pg-core';
import { users } from './identity.js';
import { cases } from './investigation.js';

// 13.17 player_statistics
export const playerStatistics = pgTable('player_statistics', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'restrict' }).notNull().unique(),
  casesJoined: integer('cases_joined').default(0).notNull(),
  casesSolved: integer('cases_solved').default(0).notNull(),
  accuracy: integer('accuracy').default(0).notNull(),
  evidenceShared: integer('evidence_shared').default(0).notNull(),
  questionsAsked: integer('questions_asked').default(0).notNull(),
  votesCast: integer('votes_cast').default(0).notNull(),
  favoriteDepartment: text('favorite_department'),
  lastCaseAt: timestamp('last_case_at', { withTimezone: true }),
});

// 13.18 achievements
export const achievements = pgTable('achievements', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').unique().notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  icon: text('icon'),
  hidden: boolean('hidden').default(false),
});

// 13.19 player_achievements
export const playerAchievements = pgTable('player_achievements', {
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  achievementId: uuid('achievement_id').references(() => achievements.id, { onDelete: 'cascade' }).notNull(),
  unlockedAt: timestamp('unlocked_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  pk: { primaryKey: { columns: [table.userId, table.achievementId] } }
}));