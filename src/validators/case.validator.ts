import { z } from 'zod';

// Victim Schema
const victimSchema = z.object({
  id: z.string().nullish().default(() => `victim_${Math.random().toString(36).substring(7)}`),
  name: z.string().nullish().default('Unknown Victim'),
  age: z.number().nullish(),
  occupation: z.string().nullish().default('Unknown'),
  background: z.string().nullish().default('No background available'),
});

// Suspect Schema
const suspectSchema = z.object({
  id: z.string().nullish().default(() => `suspect_${Math.random().toString(36).substring(7)}`),
  name: z.string().nullish().default('Unknown Suspect'),
  age: z.number().nullish(),
  occupation: z.string().nullish().default('Unknown'),
  relationshipToVictim: z.string().nullish().default('Unknown'),
  motive: z.string().nullish().default('Unknown'),
  alibi: z.string().nullish().default('Unknown'),
  behavior: z.string().nullish().default('Unknown'),
  opportunity: z.string().nullish().default('Unknown'),
  secrets: z.string().nullish().default('None'),
  isKiller: z.boolean()
    .or(z.string().transform(v => v.toLowerCase() === 'true'))
    .or(z.any().transform(() => false))
    .nullish().default(false),
});

// Witness Schema
const witnessSchema = z.object({
  id: z.string().nullish().default(() => `witness_${Math.random().toString(36).substring(7)}`),
  name: z.string().nullish().default('Unknown Witness'),
  occupation: z.string().nullish().default('Unknown'),
  reliability: z.string().nullish().default('MEDIUM'),
  memory: z.string().nullish().default('I saw nothing.'),
  releasePhase: z.number().nullish().default(0),
});

// Location Schema
const locationSchema = z.object({
  id: z.string().nullish().default(() => `location_${Math.random().toString(36).substring(7)}`),
  name: z.string().nullish().default('Unknown Location'),
  type: z.string().nullish().default('UNKNOWN'),
  description: z.string().nullish().default(''),
});

// Timeline Schema
const timelineEventSchema = z.object({
  id: z.string().nullish().default(() => `timeline_${Math.random().toString(36).substring(7)}`),
  timestamp: z.string().nullish().default(new Date().toISOString()),
  locationId: z.string().nullish(),
  participants: z.array(z.string()).nullish(),
  description: z.string().nullish().default('Something happened.'),
  visibility: z.string().nullish().default('PUBLIC'),
});

// NEW: Evidence Item Schema (inside a bundle)
const evidenceItemSchema = z.object({
  title: z.string().nullish().default('Untitled Evidence'),
  description: z.string().nullish().default('No description available'),
  category: z.string().nullish().default('PHYSICAL'),
  importance: z.string().nullish().default('MEDIUM'),
  isRedHerring: z.boolean()
    .or(z.string().transform(v => v.toLowerCase() === 'true'))
    .or(z.any().transform(() => false))
    .nullish().default(false),
});

// NEW: Evidence Bundle Schema
const evidenceBundleSchema = z.object({
  department: z.string().nullish().default('EVIDENCE_CUSTODIAN'),
  title: z.string().nullish().default('Untitled Report'),
  privateReport: z.string().nullish().default('Confidential findings.'),
  publicSummary: z.string().nullish().default('Findings have been analyzed.'),
  releasePhase: z.number().nullish().default(0),
  evidenceItems: z.array(evidenceItemSchema).min(1),
});

// Solution Schema
const solutionSchema = z.object({
  killerId: z.string().nullish().default('suspect_001'),
  motive: z.string().nullish().default('Unknown'),
  method: z.string().nullish().default('Unknown'),
  timelineExplanation: z.string().nullish(),
  evidenceExplanation: z.string().nullish(),
  redHerringExplanation: z.string().nullish(),
});

// Master Case Schema
export const masterCaseSchema = z.object({
  schemaVersion: z.string().nullish().default("1.0"),
  caseId: z.string().nullish().default(() => `CASE-${Date.now()}`),
  title: z.string().nullish().default('Untitled Case'),
  difficulty: z.string().nullish().default("NORMAL"),
  theme: z.string().nullish(),
  language: z.string().nullish().default("en"),
  victim: victimSchema,
  suspects: z.array(suspectSchema).min(4).max(6),
  witnesses: z.array(witnessSchema).min(2).max(2), // Enforce exactly 2 witnesses
  locations: z.array(locationSchema).min(1),
  timeline: z.array(timelineEventSchema).min(1),
  evidenceBundles: z.array(evidenceBundleSchema).min(2).max(2), // Enforce exactly 2 bundles
  solution: solutionSchema,
});

export type MasterCase = z.infer<typeof masterCaseSchema>;

export function validateMasterCase(data: any): { success: boolean; error?: string; data?: MasterCase } {
  try {
    const validated = masterCaseSchema.parse(data);
    
    // Additional validation: exactly one killer
    const killers = validated.suspects.filter(s => s.isKiller);
    if (killers.length !== 1) {
      return { success: false, error: `Must have exactly one killer. Found ${killers.length}.` };
    }
    
    // Validate killer exists in suspects
    if (!validated.suspects.find(s => s.id === validated.solution.killerId)) {
      return { success: false, error: 'Solution killerId must reference a valid suspect' };
    }
    
    return { success: true, data: validated };
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      const issues = error.issues || error.errors || [];
      const messages = issues.map((e: any) => `${e.path.join('.')}: ${e.message}`).join('; ');
      return { success: false, error: messages || 'Zod validation failed' };
    }
    return { success: false, error: error.message || 'Validation failed' };
  }
}
