import type { LeaderboardEntry } from '../../repositories/rank.repository.js';

const RANK_ICONS: Record<string, string> = {
  'Rookie Detective': '🔰',
  'Field Investigator': '🕵️',
  'Senior Investigator': '🎖️',
  'Special Agent': '🌟',
  'Master Detective': '⭐',
  'Legendary Investigator': '👑',
};

const POSITION_MEDALS = ['🥇', '🥈', '🥉'];

export function renderGroupLeaderboard(
  groupTitle: string,
  entries: LeaderboardEntry[],
  requesterPosition?: { position: number; total: number } | null
): string {
  if (entries.length === 0) {
    return `
🏆 *GROUP LEADERBOARD*
━━━━━━━━━━━━━━
*${escapeMarkdown(groupTitle)}*

No investigators have played in this group yet.
Start a case to build the leaderboard!

Use /startcase to begin.
━━━━━━━━━━━━━━
    `.trim();
  }

  let message = `
🏆 *GROUP LEADERBOARD*
━━━━━━━━━━━━━━
*${escapeMarkdown(groupTitle)}*

`;

  entries.forEach((entry, index) => {
    const medal = POSITION_MEDALS[index] || `**${index + 1}.**`;
    const rankIcon = RANK_ICONS[entry.currentRank] || '🕵️';
    const name = entry.displayName || entry.username || 'Unknown Detective';
    const accuracy = entry.casesSolved > 0 ? `${entry.accuracy}%` : '—';

    message += `${medal} ${rankIcon} *${escapeMarkdown(name)}*\n`;
    message += `   └ 🎯 ${entry.currentXp.toLocaleString()} XP · 📊 ${entry.casesSolved} solved · ${accuracy}\n\n`;
  });

  // Show requester's position if they're not in top 10
  if (requesterPosition && requesterPosition.position > 10) {
    message += `━━━━━━━━━━━━━━\n`;
    message += `📍 Your position: *#${requesterPosition.position}* of ${requesterPosition.total}\n`;
  } else if (requesterPosition) {
    message += `━━━━━━━━━━━━━━\n`;
    message += `📍 Total investigators: ${requesterPosition.total}\n`;
  }

  return message.trim();
}

function escapeMarkdown(text: string): string {
  return text.replace(/[_*[\]()~`>#+=|{}.!-]/g, '\\$&');
}