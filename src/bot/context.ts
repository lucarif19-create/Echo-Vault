import { Context } from 'grammy';
import type { InferSelectModel } from 'drizzle-orm';
import { users, groups } from '../database/schema/index.js';

// Define the shape of our database user
export type User = InferSelectModel<typeof users>;

// Define the shape of our database group
export type Group = InferSelectModel<typeof groups>;

// Extend grammY's default Context
export interface EchoVaultContext extends Context {
  user?: User;
  group?: Group;
  // We will add group and case later
}