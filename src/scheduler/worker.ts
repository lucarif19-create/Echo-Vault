import { db } from '../database/client.js';
import { scheduledEvents } from '../database/schema/index.js';
import { eq, and, lte } from 'drizzle-orm';
import { logger } from '../utils/logger.js';

// Import Jobs
import { checkLobbyJob } from './jobs/check-lobby.job.js';
import { releaseEvidenceJob } from './jobs/release-evidence.job.js';
import { unlockWitnessJob } from './jobs/unlock-witness.job.js';
import { openVotingJob } from './jobs/open-voting.job.js';
import { revealCaseJob } from './jobs/reveal-case.job.js';

const JOB_HANDLERS: Record<string, Function> = {
  'CHECK_LOBBY': checkLobbyJob,
  'RELEASE_EVIDENCE_2': releaseEvidenceJob,
  'UNLOCK_WITNESS_B': unlockWitnessJob,
  'OPEN_VOTING': openVotingJob,
  'REVEAL_CASE': revealCaseJob,
};

async function workerLoop() {
  while (true) {
    try {
      // Fetch pending events that are due
      const pendingEvents = await db
        .select()
        .from(scheduledEvents)
        .where(and(
          eq(scheduledEvents.status, 'PENDING'),
          lte(scheduledEvents.executeAt, new Date())
        ))
        .limit(10);

      for (const event of pendingEvents) {
        // Lock the event (optimistic locking)
        const updated = await db
          .update(scheduledEvents)
          .set({ status: 'PROCESSING' })
          .where(and(eq(scheduledEvents.id, event.id), eq(scheduledEvents.status, 'PENDING')))
          .returning();

        if (updated.length === 0) continue; 

        const handler = JOB_HANDLERS[event.eventType];
        if (handler) {
          logger.info({ eventType: event.eventType, caseId: event.caseId }, '⚙️ Executing job');
          await handler(event);
          
          await db.update(scheduledEvents)
            .set({ status: 'COMPLETED', processedAt: new Date() })
            .where(eq(scheduledEvents.id, event.id));
        }
      }
    } catch (error) {
      logger.error({ error }, 'Worker loop error');
    }

    // Poll every 5 seconds
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}

logger.info('🚀 Scheduler Worker started...');
workerLoop();