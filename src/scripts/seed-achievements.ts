import { db } from '../database/client.js';
import { achievements } from '../database/schema/index.js';

const ACHIEVEMENTS = [
  { code: 'FIRST_CASE', title: 'Rookie Investigator', description: 'Join your first investigation', icon: '🔰', hidden: false },
  { code: 'FIRST_VOTE', title: 'Judgment Day', description: 'Cast your first accusation', icon: '⚖️', hidden: false },
  { code: 'FIRST_SHARE', title: 'Team Player', description: 'Share your first evidence with the group', icon: '📢', hidden: false },
  { code: 'FIRST_QUESTION', title: 'Interrogator', description: 'Ask your first witness question', icon: '🎙️', hidden: false },
  { code: 'FIRST_CORRECT', title: 'Sharp Eye', description: 'Correctly identify the killer', icon: '🎯', hidden: false },
  { code: 'CORRECT_5', title: 'Seasoned Detective', description: 'Solve 5 cases correctly', icon: '🕵️', hidden: false },
  { code: 'CORRECT_10', title: 'Veteran Investigator', description: 'Solve 10 cases correctly', icon: '🎖️', hidden: false },
  { code: 'STREAK_3', title: 'On Fire', description: 'Get 3 correct votes in a row', icon: '🔥', hidden: false },
  { code: 'STREAK_5', title: 'Unstoppable', description: 'Get 5 correct votes in a row', icon: '💫', hidden: false },
  { code: 'CASES_5', title: 'Dedicated', description: 'Participate in 5 investigations', icon: '📋', hidden: false },
  { code: 'CASES_10', title: 'Committed', description: 'Participate in 10 investigations', icon: '📚', hidden: false },
  { code: 'CASES_25', title: 'Obsessed', description: 'Participate in 25 investigations', icon: '🏛️', hidden: false },
  { code: 'SHARES_5', title: 'Information Broker', description: 'Share 5 pieces of evidence', icon: '🗂️', hidden: false },
  { code: 'QUESTIONS_10', title: 'Relentless', description: 'Ask 10 witness questions', icon: '❓', hidden: false },
  { code: 'RANK_FIELD', title: 'Field Investigator', description: 'Reach the rank of Field Investigator', icon: '👣', hidden: false },
  { code: 'RANK_SENIOR', title: 'Senior Investigator', description: 'Reach the rank of Senior Investigator', icon: '🎖️', hidden: false },
  { code: 'RANK_SPECIAL', title: 'Special Agent', description: 'Reach the rank of Special Agent', icon: '🌟', hidden: false },
  { code: 'RANK_MASTER', title: 'Master Detective', description: 'Reach the rank of Master Detective', icon: '⭐', hidden: false },
  { code: 'RANK_LEGENDARY', title: 'Legendary Investigator', description: 'Reach the highest rank', icon: '👑', hidden: false },
  { code: 'WRONG_3', title: 'Learning Experience', description: 'Make 3 incorrect accusations', icon: '📖', hidden: true },
  { code: 'NIGHT_OWL', title: 'Night Owl', description: 'Complete 10 cases between 00:00 and 05:00', icon: '🦉', hidden: true },
];

async function seed() {
  console.log('🏅 Seeding achievements...\n');

  let inserted = 0;
  for (const ach of ACHIEVEMENTS) {
    try {
      await db.insert(achievements).values(ach).onConflictDoNothing();
      inserted++;
      console.log(`  ✅ ${ach.icon} ${ach.title} (${ach.code})`);
    } catch (error: any) {
      console.error(`  ❌ Failed to insert ${ach.code}:`, error.message);
    }
  }

  console.log(`\n🎉 Seeded ${inserted} achievements!`);
  process.exit(0);
}

seed();
