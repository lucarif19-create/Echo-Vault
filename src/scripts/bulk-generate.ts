import { caseGenerationService } from '../services/case-generation.service.js';
import { logger } from '../utils/logger.js';

async function main() {
  const count = parseInt(process.argv[2] || '5');
  console.log(`🎲 Generating ${count} cases for the bank...\n`);
  
  for (let i = 1; i <= count; i++) {
    console.log(`--- Generating Case ${i}/${count} ---`);
    try {
      const newCase = await caseGenerationService.generateAndPersist('NORMAL', 'Corporate');
      console.log(`✅ Case #${newCase.displayNumber} generated.\n`);
    } catch (error) {
      console.error(`❌ Failed to generate case ${i}:`, error);
    }
    // 2-second delay to avoid AI rate limits
    await new Promise(resolve => setTimeout(resolve, 8000)); 
  }
  console.log('🎉 Bulk generation complete! You now have cases ready to play.');
  process.exit(0);
}
main();