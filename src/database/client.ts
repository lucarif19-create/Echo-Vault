import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '../config/env.js';
import * as schema from './schema/index.js'; // <--- Import schema

const client = postgres(env.DATABASE_URL);
// Pass the schema to drizzle so it understands relations
export const db = drizzle(client, { schema }); 