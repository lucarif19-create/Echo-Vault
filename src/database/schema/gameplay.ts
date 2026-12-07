import { pgTable, uuid, text, timestamp, boolean, integer } from 'drizzle-orm/pg-core';
import { cases } from './investigation.js';
import { groups, users } from './identity.js';
import { suspects, witnesses } from './investigation.js';

// 13.13 case_players
export const casePlayers = pgTable('case_players', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').references(() => cases.id, { onDelete: 'restrict' }).notNull(),
  groupId: uuid('group_id').references(() => groups.id, { onDelete: 'restrict' }).notNull(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'restrict' }).notNull(),
  department: text('department'),
  roleType: text('role_type').default('SPECIALIST'),
  joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
  participationScore: integer('participation_score').default(0),
  voteSubmitted: boolean('vote_submitted').default(false),
});

// 13.14 votes
export const votes = pgTable('votes', {
  id: uuid('id').primaryKey().defaultRandom(),
  casePlayerId: uuid('case_player_id').references(() => casePlayers.id, { onDelete: 'restrict' }).notNull().unique(),
  suspectId: uuid('suspect_id').references(() => suspects.id, { onDelete: 'restrict' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 13.15 witness_conversations
export const witnessConversations = pgTable('witness_conversations', {
  id: uuid('id').primaryKey().defaultRandom(),
  casePlayerId: uuid('case_player_id').references(() => casePlayers.id, { onDelete: 'cascade' }).notNull(),
  witnessId: uuid('witness_id').references(() => witnesses.id, { onDelete: 'restrict' }).notNull(),
  question: text('question').notNull(),
  answer: text('answer').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 13.16 player_notes
export const playerNotes = pgTable('player_notes', {
  id: uuid('id').primaryKey().defaultRandom(),
  casePlayerId: uuid('case_player_id').references(() => casePlayers.id, { onDelete: 'cascade' }).notNull(),
  note: text('note').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});