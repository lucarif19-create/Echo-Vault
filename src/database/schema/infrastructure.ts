import { pgTable, uuid, text, timestamp, integer, jsonb, bigint } from 'drizzle-orm/pg-core';
import { users } from './identity.js';
import { cases } from './investigation.js';

// 13.20 scheduled_events
export const scheduledEvents = pgTable('scheduled_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').references(() => cases.id, { onDelete: 'restrict' }),
  eventType: text('event_type').notNull(),
  executeAt: timestamp('execute_at', { withTimezone: true }).notNull(),
  status: text('status').default('PENDING').notNull(),
  retryCount: integer('retry_count').default(0).notNull(),
  payload: jsonb('payload'),
  processedAt: timestamp('processed_at', { withTimezone: true }),
});

// 13.21 notifications
export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  caseId: uuid('case_id').references(() => cases.id, { onDelete: 'restrict' }),
  type: text('type').notNull(),
  telegramMessageId: bigint('telegram_message_id', { mode: 'number' }),
  payload: jsonb('payload'),
  status: text('status').default('PENDING').notNull(),
  retryCount: integer('retry_count').default(0).notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }),
});

// 13.22 audit_logs
export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  actor: text('actor').notNull(),
  action: text('action').notNull(),
  target: text('target'),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 13.23 system_settings
export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey().notNull(),
  value: jsonb('value').notNull(),
  description: text('description'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});