import { db } from '../database/client.js';
import { cases, witnesses, evidence, suspects } from '../database/schema/index.js';
import { desc } from 'drizzle-orm';

async function seedMockCase() {
  console.log('🌱 Seeding mock case data...');

  const activeCase = await db.query.cases.findFirst({
    orderBy: [desc(cases.createdAt)]
  });

  if (!activeCase) {
    console.error('❌ No cases found. Please run /startcase in your Telegram group first!');
    process.exit(1);
  }

  console.log(`✅ Found active case: ${activeCase.title} (ID: ${activeCase.id})`);

  // Inject Suspects
  const [suspect1, suspect2, suspect3] = await db.insert(suspects).values([
    {
      caseId: activeCase.id,
      name: 'David Chen',
      occupation: 'Head of IT',
      relationship: 'Colleague',
      motive: 'Was about to be fired for embezzlement',
      alibi: 'Claims he left at 10:05 PM',
      isKiller: true // David is the killer
    },
    {
      caseId: activeCase.id,
      name: 'Elena Rostova',
      occupation: 'Corporate Rival',
      relationship: 'Business competitor',
      motive: 'Wanted to acquire victim\'s company',
      alibi: 'At a gala downtown until midnight',
      isKiller: false
    },
    {
      caseId: activeCase.id,
      name: 'Marcus Webb',
      occupation: 'Security Guard',
      relationship: 'Employee',
      motive: 'Owed victim money',
      alibi: 'Patrolling the east wing',
      isKiller: false
    }
  ]).returning();
  console.log('✅ Injected 3 suspects.');

  // Inject Witnesses (same as before)
  await db.insert(witnesses).values([
    {
      caseId: activeCase.id,
      name: 'Sarah Jenkins',
      occupation: 'Night Receptionist',
      memory: 'I was at the front desk all night. I saw the victim, Mr. Vance, leave his office at exactly 10:15 PM to go to the server room. He looked very angry and was holding a red folder. I did not see anyone else in the hallway.'
    },
    {
      caseId: activeCase.id,
      name: 'David Chen',
      occupation: 'Head of IT',
      memory: 'I logged out of the mainframe at 10:00 PM. My keycard shows I left the building at 10:05 PM. I have no idea why the server room logs show my credentials were used at 10:20 PM. Someone must have cloned my badge!'
    },
    {
      caseId: activeCase.id,
      name: 'Elena Rostova',
      occupation: 'Corporate Rival',
      memory: 'Yes, I hated Vance. He stole my client list last year. But I was at a gala downtown until midnight. Look at the society pages. I would never risk my freedom for someone like him.'
    }
  ]);
  console.log('✅ Injected 3 witnesses.');

  // Inject Evidence (same as before)
  await db.insert(evidence).values([
    {
      caseId: activeCase.id,
      department: 'Digital Forensics',
      title: 'Server Room Access Logs',
      content: 'The main server was accessed at 10:20 PM using David Chen\'s keycard. However, the internal terminal shows a user named "Admin" manually overriding the security camera at 10:18 PM.'
    },
    {
      caseId: activeCase.id,
      department: 'Medical Examiner',
      title: 'Autopsy Report',
      content: 'Cause of death: Blunt force trauma to the back of the head. Time of death estimated between 10:15 PM and 10:30 PM. Interestingly, the victim had trace amounts of rare industrial lubricant on his collar.'
    },
    {
      caseId: activeCase.id,
      department: 'Financial Crimes',
      title: 'Victim\'s Bank Statements',
      content: 'Mr. Vance transferred $50,000 to an offshore account just two hours before his death. The account is registered to a shell company owned by... Elena Rostova.'
    }
  ]);
  console.log('✅ Injected 3 pieces of evidence.');

  console.log('🎉 Mock case seeded successfully! You can now investigate and vote.');
  process.exit(0);
}

seedMockCase().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});