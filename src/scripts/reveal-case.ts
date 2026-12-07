import { db } from '../database/client.js';
import { cases, suspects, votes, casePlayers, users } from '../database/schema/index.js';
import { desc, eq, and, sql } from 'drizzle-orm'; // <--- Import sql from drizzle-orm

async function revealCase() {
  console.log('🔍 Revealing case results...');

  const activeCase = await db.query.cases.findFirst({
    orderBy: [desc(cases.createdAt)]
  });

  if (!activeCase) {
    console.error('❌ No cases found.');
    process.exit(1);
  }

  console.log(`\n━━━━━━━━━━━━━━`);
  console.log(`CASE CLOSED`);
  console.log(`Case #${activeCase.displayNumber}: ${activeCase.title}`);
  console.log(`━━━━━━━━━━━━━━\n`);

  const killer = await db.query.suspects.findFirst({
    where: and(
      eq(suspects.caseId, activeCase.id),
      eq(suspects.isKiller, true)
    )
  });

  if (!killer) {
    console.error('❌ No killer found for this case.');
    process.exit(1);
  }

  console.log(`THE CULPRIT`);
  console.log(`${killer.name}`);
  console.log(`Occupation: ${killer.occupation}`);
  console.log(`Motive: ${killer.motive}`);
  console.log(`Alibi: ${killer.alibi}\n`);

  // Get all votes (Using the imported sql template tag)
  const allVotes = await db
    .select({
      suspectName: suspects.name,
      suspectId: suspects.id,
      count: sql<number>`count(*)::int` // <--- Fixed here
    })
    .from(votes)
    .innerJoin(suspects, eq(votes.suspectId, suspects.id))
    .innerJoin(casePlayers, eq(votes.casePlayerId, casePlayers.id))
    .where(eq(casePlayers.caseId, activeCase.id))
    .groupBy(suspects.id, suspects.name);

  console.log(`FINAL VOTE DISTRIBUTION`);
  if (allVotes.length === 0) {
    console.log('No votes were cast.');
  } else {
    allVotes.forEach(v => {
      const isCorrect = v.suspectId === killer.id;
      console.log(`${v.suspectName}: ${v.count} votes ${isCorrect ? '✓' : ''}`);
    });
  }

  // Get player results (Simplified to calculate correctness in JS)
  const playerResults = await db
    .select({
      userName: users.displayName,
      votedFor: suspects.name,
      votedForId: suspects.id
    })
    .from(casePlayers)
    .innerJoin(users, eq(casePlayers.userId, users.id))
    .leftJoin(votes, eq(votes.casePlayerId, casePlayers.id))
    .leftJoin(suspects, eq(votes.suspectId, suspects.id))
    .where(eq(casePlayers.caseId, activeCase.id));

  console.log(`\n━━━━━━━━━━━━━━`);
  console.log(`PLAYER RESULTS`);
  console.log(`━━━━━━━━━━━━━━`);
  
  let correctCount = 0;
  playerResults.forEach(p => {
    const isCorrect = p.votedForId === killer.id;
    if (isCorrect) {
      correctCount++;
      console.log(`✓ ${p.userName}: Correct (${p.votedFor})`);
    } else if (p.votedFor) {
      console.log(`✗ ${p.userName}: Incorrect (${p.votedFor})`);
    } else {
      console.log(`- ${p.userName}: Did not vote`);
    }
  });

  console.log(`\n━━━━━━━━━━━━━━`);
  console.log(`CASE STATISTICS`);
  console.log(`━━━━━━━━━━━━━━`);
  console.log(`Total Players: ${playerResults.length}`);
  console.log(`Correct Accusations: ${correctCount}`);
  if (playerResults.length > 0) {
    console.log(`Accuracy: ${((correctCount / playerResults.length) * 100).toFixed(1)}%`);
  } else {
    console.log(`Accuracy: 0%`);
  }
  
  console.log(`\n🎉 Case revealed successfully!`);
  process.exit(0);
}

revealCase().catch((err) => {
  console.error('Reveal failed:', err);
  process.exit(1);
});