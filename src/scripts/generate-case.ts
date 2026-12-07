import { caseGenerationService } from '../services/case-generation.service.js';
import { logger } from '../utils/logger.js';

async function main() {
  console.log('🎲 Generating new case...\n');
  
  try {
    const difficulty = process.argv[2] || 'NORMAL';
    const theme = process.argv[3] || 'Corporate';
    
    console.log(`Difficulty: ${difficulty}`);
    console.log(`Theme: ${theme}\n`);
    
    const newCase = await caseGenerationService.generateAndPersist(difficulty, theme);
    
    console.log('\n✅ Case generated successfully!');
    console.log(`Case #${newCase.displayNumber}: ${newCase.title}`);
    console.log(`Status: ${newCase.status}`);
    console.log(`Difficulty: ${newCase.difficulty}`);
    
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Case generation failed:', error);
    process.exit(1);
  }
}

main();