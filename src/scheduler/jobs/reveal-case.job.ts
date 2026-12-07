import { revealCaseService } from '../../services/reveal.service.js';

export async function revealCaseJob(event: any) {
  const { caseId, groupId } = event.payload;
  await revealCaseService.executeReveal(caseId, groupId);
}