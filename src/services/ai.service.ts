import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY!);

export const aiService = {
  generateCase: async (
    difficulty: string = 'NORMAL',
    theme: string = 'Corporate',
    language: string = 'en'
  ): Promise<any> => {
    const model = genAI.getGenerativeModel({ 
      model: 'gemini-3.5-flash-lite',
      generationConfig: {
        responseMimeType: 'application/json',
      }
    });

    const prompt = buildCaseGenerationPrompt(difficulty, theme, language);

    try {
      logger.info({ difficulty, theme }, 'Generating case with AI...');
      const result = await model.generateContent(prompt);
      const response = result.response.text();
      const masterCase = JSON.parse(response);
      logger.info({ caseId: masterCase.caseId }, 'Case generated successfully');
      return masterCase;
    } catch (error: any) {
      logger.error({ 
        message: error.message, 
        status: error.status, 
        statusText: error.statusText,
      }, '❌ AI case generation failed');
      throw new Error('Failed to generate case');
    }
  }
};

function buildCaseGenerationPrompt(difficulty: string, theme: string, language: string): string {
  return `You are a professional homicide investigator and crime novelist creating a complete, internally consistent criminal investigation for a detective game.

Generate a Master Case JSON with the following specifications:

DIFFICULTY: ${difficulty}
THEME: ${theme}
LANGUAGE: ${language}

STRICT REQUIREMENTS:
- Exactly 1 victim
- Exactly 1 killer (marked as isKiller: true)
- 4-6 suspects (including the killer)
- EXACTLY 2 witnesses (Witness A at releasePhase 0, Witness B at releasePhase 2)
- 3-6 locations
- 8-15 timeline events (chronological)
- EXACTLY 2 evidence bundles (Bundle 1 at releasePhase 0, Bundle 2 at releasePhase 1)
- Each evidence bundle must contain 3-5 individual evidence items
- At least 1 red herring across all evidence items
- At least 1 contradiction that can be resolved

DEPARTMENTS (assign evidence to these):
- MEDICAL_EXAMINER
- DIGITAL_FORENSICS
- DNA_LAB
- FINGERPRINT
- CCTV
- FINANCIAL_CRIMES
- CALL_RECORDS
- WITNESS_LIAISON
- VEHICLE_TRACKING
- TOXICOLOGY
- CRIME_SCENE
- EVIDENCE_CUSTODIAN

EVIDENCE CATEGORIES:
- PHYSICAL
- DIGITAL
- FORENSIC
- FINANCIAL
- WITNESS

VISIBILITY:
- PRIVATE (only assigned department sees it)
- PUBLIC (everyone sees it)
- SCHEDULED (released later)

RULES:
1. The killer must leave evidence
2. Perfect crimes are prohibited
3. No supernatural events
4. No impossible technology
5. Timeline must be chronological
6. All evidence must reference existing entities
7. Witnesses only know what they experienced
8. Red herrings must be truthful but misleading
9. Contradictions must have logical explanations

IMPORTANT: 
- You MUST generate EXACTLY 2 evidence bundles. Bundle 1 MUST have releasePhase: 0. Bundle 2 MUST have releasePhase: 1.
- You MUST generate EXACTLY 2 witnesses. Witness 1 MUST have releasePhase: 0. Witness 2 MUST have releasePhase: 2.

Return ONLY valid JSON matching this schema:

{
  "schemaVersion": "1.0",
  "caseId": "CASE-YYYYMMDD-XXX",
  "title": "Case title",
  "difficulty": "${difficulty}",
  "theme": "${theme}",
  "language": "${language}",
  "victim": {
    "id": "victim_001",
    "name": "Full name",
    "age": 35,
    "occupation": "Job title",
    "background": "Brief background"
  },
  "suspects": [
    {
      "id": "suspect_001",
      "name": "Full name",
      "age": 40,
      "occupation": "Job title",
      "relationshipToVictim": "How they knew victim",
      "motive": "Why they might want to kill",
      "alibi": "Where they claim to be",
      "behavior": "How they act when questioned",
      "opportunity": "How they could have done it",
      "secrets": "What they're hiding",
      "isKiller": false
    }
  ],
  "witnesses": [
    {
      "id": "witness_001",
      "name": "Full name",
      "occupation": "Job title",
      "reliability": "HIGH/MEDIUM/LOW",
      "memory": "What they actually know/saw",
      "releasePhase": 0
    },
    {
      "id": "witness_002",
      "name": "Full name",
      "occupation": "Job title",
      "reliability": "HIGH/MEDIUM/LOW",
      "memory": "What they actually know/saw",
      "releasePhase": 2
    }
  ],
  "locations": [
    {
      "id": "location_001",
      "name": "Location name",
      "type": "OFFICE/APARTMENT/STREET/etc",
      "description": "Brief description"
    }
  ],
  "timeline": [
    {
      "id": "timeline_001",
      "timestamp": "2026-07-11T20:30:00Z",
      "locationId": "location_001",
      "participants": ["suspect_001", "victim_001"],
      "description": "What happened",
      "visibility": "PUBLIC"
    }
  ],
  "evidenceBundles": [
    {
      "department": "DIGITAL_FORENSICS",
      "title": "Digital Forensics Report #1",
      "privateReport": "Confidential findings...",
      "publicSummary": "Sanitized summary...",
      "releasePhase": 0,
      "evidenceItems": [
        {
          "title": "Server Logs",
          "description": "Details...",
          "category": "DIGITAL",
          "importance": "HIGH",
          "isRedHerring": false
        }
      ]
    },
    {
      "department": "FINANCIAL_CRIMES",
      "title": "Financial Crimes Report #2",
      "privateReport": "Confidential findings...",
      "publicSummary": "Sanitized summary...",
      "releasePhase": 1,
      "evidenceItems": [
        {
          "title": "Bank Statements",
          "description": "Details...",
          "category": "FINANCIAL",
          "importance": "MEDIUM",
          "isRedHerring": true
        }
      ]
    }
  ],
  "solution": {
    "killerId": "suspect_003",
    "motive": "Detailed motive explanation",
    "method": "How the murder was committed",
    "timelineExplanation": "How the timeline reveals the truth",
    "evidenceExplanation": "How evidence points to killer",
    "redHerringExplanation": "Why the red herring was misleading"
  }
}

Generate the complete case now.`;
}
