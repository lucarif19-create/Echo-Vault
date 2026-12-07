export function renderInvestigationBoard(caseData: any, playerCount: number, status: string = 'INVESTIGATING', requiredDepts?: number) {
  let statusEmoji = '🚨';
  let statusText = status;
  
  if (status === 'LOBBY') { statusEmoji = '⏳'; statusText = 'LOBBY (2 mins)'; }
  else if (status === 'COMPLETED') { statusEmoji = '🔒'; }
  else if (status === 'VOTING') { statusEmoji = '⚖️'; }

  return `
━━━━━━━━━━━━━━
${statusEmoji} *CASE #${caseData.displayNumber}*
*${caseData.title}*
━━━━━━━━━━━━━━
*Status:* \`${statusText}\`
*Detectives:* ${playerCount}${requiredDepts ? ` / ${requiredDepts} Required` : ''}

${status === 'LOBBY' ? 'Press Join to enter the investigation.' : ''}
${status === 'INVESTIGATING' ? 'The 10-minute timer is running.' : ''}
${status === 'VOTING' ? 'Submit your accusation!' : ''}
${status === 'COMPLETED' ? 'The truth has been uncovered.' : ''}
━━━━━━━━━━━━━━
  `.trim();
}

export function renderClosedBoard(caseData: any, playerCount: number) {
  return `
━━━━━━━━━━━━━━
🔒 *CASE #${caseData.displayNumber} CLOSED*
*${caseData.title}*
━━━━━━━━━━━━━━
*Total Detectives:* ${playerCount}
The truth has been uncovered.
━━━━━━━━━━━━━━
  `.trim();
}