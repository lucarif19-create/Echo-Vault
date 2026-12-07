import { pgTable, uuid, bigint, text, timestamp, integer } from 'drizzle-orm/pg-core';

// 13.3 users
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  telegramId: bigint('telegram_id', { mode: 'number' }).unique().notNull(),
  username: text('username'),
  displayName: text('display_name'),
  language: text('language').default('en'),
  timezone: text('timezone'),
  currentXp: integer('current_xp').default(0).notNull(),
  currentRank: text('current_rank').default('Rookie Detective').notNull(),
  currentStreak: integer('current_streak').default(0).notNull(),
  longestStreak: integer('longest_streak').default(0).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 13.4 groups
export const groups = pgTable('groups', {
  id: uuid('id').primaryKey().defaultRandom(),
  telegramChatId: bigint('telegram_chat_id', { mode: 'number' }).unique().notNull(),
  title: text('title'),
  type: text('type').default('group'),
  activeCaseId: uuid('active_case_id'), // FK added below
  activeBoardMessageId: bigint('active_board_message_id', { mode: 'number' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});