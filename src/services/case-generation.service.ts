
import { aiService } from './ai.service.js';
import { validateMasterCase } from '../validators/case.validator.js';
import { db } from '../database/client.js';
import { 
  cases, victims, suspects, witnesses, locations, 
  timelineEvents, evidence, evidenceBundles 
} from '../database/schema/index.js';
import { logger } from '../utils/logger.js';

export const caseGenerationService = {
  generateAndPersist: async (difficulty: string = 'NORMAL', theme: string = 'Corporate') => {
    const MAX_RETRIES = 3;
    
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        logger.info({ attempt, difficulty, theme }, 'Starting case generation...');
        
        const masterCase = await aiService.generateCase(difficulty, theme);
        const validation = validateMasterCase(masterCase);
        
        if (!validation.success) {
          logger.warn({ 
            error: validation.error, 
            attempt,
            aiResponseSnippet: JSON.stringify(masterCase).substring(0, 1000) 
          }, '❌ Case validation failed, retrying...');
          continue;
        }
        
        const persistedCase = await caseGenerationService.persistCase(validation.data!);
        
        logger.info({ caseId: persistedCase.id, displayNumber: persistedCase.displayNumber }, 'Case generated and persisted successfully');
        
        return persistedCase;
        
      } catch (error: any) {
        logger.error({ 
          message: error.message, 
          stack: error.stack,
          cause: error.cause?.message || error.cause,
          query: error.query,
          attempt 
        }, '❌ Case generation failed');
        
        if (attempt === MAX_RETRIES) {
          throw new Error('Failed to generate case after maximum retries');
        }
      }
    }
    
    throw new Error('Failed to generate valid case');
  },

  persistCase: async (masterCase: any) => {
    return await db.transaction(async (tx) => {
      // 1. Create the case
      const lastCase = await tx.query.cases.findFirst({
        orderBy: (cases, { desc }) => [desc(cases.displayNumber)]
      });
      const nextNum = (lastCase?.displayNumber || 0) + 1;
      
      const [newCase] = await tx.insert(cases).values({
        displayNumber: nextNum,
        title: masterCase.title,
        difficulty: masterCase.difficulty || 'NORMAL',
        status: 'PENDING',
      }).returning();

      // 2. Create victim
      await tx.insert(victims).values({
        caseId: newCase.id,
        name: masterCase.victim.name,
        age: masterCase.victim.age,
        occupation: masterCase.victim.occupation || 'Unknown',
        background: masterCase.victim.background || 'No background available',
      });

      // 3. Create suspects
      for (const suspect of masterCase.suspects) {
        await tx.insert(suspects).values({
          caseId: newCase.id,
          name: suspect.name,
          occupation: suspect.occupation || 'Unknown',
          relationship: suspect.relationshipToVictim || 'Unknown',
          motive: suspect.motive || 'Unknown',
          alibi: suspect.alibi || 'Unknown',
          behavior: suspect.behavior || 'Unknown',
          isKiller: suspect.isKiller || false,
        });
      }

      // 4. Create witnesses
      for (const witness of masterCase.witnesses) {
        await tx.insert(witnesses).values({
          caseId: newCase.id,
          name: witness.name,
          occupation: witness.occupation || 'Unknown',
          memory: witness.memory,
          reliability: witness.reliability || 'MEDIUM',
          questionLimit: witness.questionLimit || 5,
          releasePhase: witness.releasePhase || 0,
          isLocked: (witness.releasePhase || 0) > 0, // Lo
        });
      }

      // 5. Create locations
      for (const location of masterCase.locations) {
        await tx.insert(locations).values({
          caseId: newCase.id,
          name: location.name,
          type: location.type || 'UNKNOWN',
          description: location.description || '',
        });
      }

      // 6. Create timeline events
      for (const event of masterCase.timeline) {
        await tx.insert(timelineEvents).values({
          caseId: newCase.id,
          occurredAt: new Date(event.timestamp),
          description: event.description,
          visibility: event.visibility || 'PUBLIC',
        });
      }

/*      // 7. Group evidence by department
      const evidenceByDepartment = new Map<string, any[]>();
      for (const ev of masterCase.evidence) {
        const dept = ev.department;
        if (!evidenceByDepartment.has(dept)) {
          evidenceByDepartment.set(dept, []);
        }
        evidenceByDepartment.get(dept)!.push(ev);
      }

      // 8. Create evidence bundles and items
      for (const bundle of masterCase.evidenceBundles) {
        const releasePhase = bundle.releasePhase || 0;
        
        const [newBundle] = await tx.insert(evidenceBundles).values({
          caseId: newCase.id,
          department: bundle.department,
          title: bundle.title,
          privateReport: bundle.privateReport,
          publicSummary: bundle.publicSummary,
          releasePhase: releasePhase,
          isLocked: releasePhase > 0, // Lock if phase > 0
        }).returning();

        for (const ev of bundle.evidenceItems) {
          let importance = (ev.importance || 'MEDIUM').toString().toUpperCase();
          if (!['LOW', 'MEDIUM', 'HIGH'].includes(importance)) importance = 'MEDIUM';

          await tx.insert(evidence).values({
            caseId: newCase.id,
            bundleId: newBundle.id,
            department: bundle.department,
            category: ev.category || 'PHYSICAL',
            title: ev.title,
            summary: ev.description,
            visibility: ev.visibility || 'PRIVATE',
            importance: importance,
            isRedHerring: ev.isRedHerring || false,
          });
        }
      }

      return newCase;
    });
  }
};*/
      // 7 & 8. Process evidence bundles and their items
      for (const bundle of masterCase.evidenceBundles || []) {
        const releasePhase = bundle.releasePhase || 0;
        
        // Create the bundle
        const [newBundle] = await tx.insert(evidenceBundles).values({
          caseId: newCase.id,
          department: bundle.department || 'EVIDENCE_CUSTODIAN',
          title: bundle.title || 'Untitled Report',
          privateReport: bundle.privateReport || 'Confidential findings.',
          publicSummary: bundle.publicSummary || 'Findings have been analyzed.',
          releasePhase: releasePhase,
          isLocked: releasePhase > 0, // Lock if phase > 0
        }).returning();

        // Create individual evidence items linked to this bundle
        for (const ev of bundle.evidenceItems || []) {
          let importance = (ev.importance || 'MEDIUM').toString().toUpperCase();
          if (!['LOW', 'MEDIUM', 'HIGH'].includes(importance)) {
            importance = 'MEDIUM';
          }

          await tx.insert(evidence).values({
            caseId: newCase.id,
            bundleId: newBundle.id,
            department: bundle.department || 'EVIDENCE_CUSTODIAN',
            category: ev.category || 'PHYSICAL',
            title: ev.title || 'Untitled Evidence',
            summary: ev.description || 'No description available',
            visibility: 'PRIVATE',
            importance: importance,
            isRedHerring: ev.isRedHerring || false,
          });
        }
      }

      return newCase;
    });
  }
};
