import { pgTable, uuid, text, timestamp, integer, boolean } from 'drizzle-orm/pg-core';

// 13.5 cases
export const cases = pgTable('cases', {
  id: uuid('id').primaryKey().defaultRandom(),
  displayNumber: integer('display_number').unique().notNull(),
  title: text('title').notNull(),
  difficulty: text('difficulty').default('NORMAL'),
  status: text('status').default('PENDING').notNull(),
  activationAt: timestamp('activation_at', { withTimezone: true }),
  revealAt: timestamp('reveal_at', { withTimezone: true }),
  masterCaseUrl: text('master_case_url'),
  promptVersion: text('prompt_version'),
  modelVersion: text('model_version'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 13.6 victims
export const victims = pgTable('victims', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').references(() => cases.id, { onDelete: 'restrict' }).notNull().unique(),
  name: text('name').notNull(),
  age: integer('age'),
  occupation: text('occupation'),
  background: text('background'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 13.7 suspects
export const suspects = pgTable('suspects', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').references(() => cases.id, { onDelete: 'restrict' }).notNull(),
  name: text('name').notNull(),
  occupation: text('occupation'),
  relationship: text('relationship'),
  motive: text('motive'),
  alibi: text('alibi'),
  behavior: text('behavior'),
  isKiller: boolean('is_killer').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 13.8 witnesses
export const witnesses = pgTable('witnesses', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').references(() => cases.id, { onDelete: 'restrict' }).notNull(),
  name: text('name').notNull(),
  occupation: text('occupation'),
  reliability: text('reliability'),
  questionLimit: integer('question_limit').default(5),
  memory: text('memory').notNull(),
  releasePhase: integer('release_phase').default(0).notNull(), // 0 = Minute 0, 2 = Minute 5
  isLocked: boolean('is_locked').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 13.9 locations
export const locations = pgTable('locations', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').references(() => cases.id, { onDelete: 'restrict' }).notNull(),
  name: text('name').notNull(),
  type: text('type'),
  description: text('description'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 13.10 timeline_events
export const timelineEvents = pgTable('timeline_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').references(() => cases.id, { onDelete: 'restrict' }).notNull(),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'restrict' }),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
  description: text('description').notNull(),
  visibility: text('visibility').default('PUBLIC'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 13.12 evidence_bundles
export const evidenceBundles = pgTable('evidence_bundles', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').references(() => cases.id, { onDelete: 'restrict' }).notNull(),
  department: text('department').notNull(),
  title: text('title').notNull(),
  privateReport: text('private_report').notNull(),
  publicSummary: text('public_summary'),
  releasePhase: integer('release_phase').default(0).notNull(), // 0 = Minute 0, 1 = Minute 3
  isLocked: boolean('is_locked').default(true).notNull(),
  sharedBy: uuid('shared_by'),
  sharedAt: timestamp('shared_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// 13.11 evidence (individual evidence items)
export const evidence = pgTable('evidence', {
  id: uuid('id').primaryKey().defaultRandom(),
  caseId: uuid('case_id').references(() => cases.id, { onDelete: 'restrict' }).notNull(),
  bundleId: uuid('bundle_id').references(() => evidenceBundles.id, { onDelete: 'restrict' }),
  department: text('department').notNull(),
  category: text('category').notNull(),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  visibility: text('visibility').default('PRIVATE'),
  importance: text('importance').default('MEDIUM'),
  timelineEventId: uuid('timeline_event_id').references(() => timelineEvents.id, { onDelete: 'restrict' }),
  locationId: uuid('location_id').references(() => locations.id, { onDelete: 'restrict' }),
  isRedHerring: boolean('is_red_herring').default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});
