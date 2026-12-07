import { Bot } from 'grammy';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import type { EchoVaultContext } from './context.js';
import { userResolver } from './middleware/userResolver.js';
import { groupResolver } from './middleware/groupResolver.js';
import { caseRepository } from '../repositories/case.repository.js';
import { evidenceRepository } from '../repositories/evidence.repository.js';
import { witnessRepository } from '../repositories/witness.repository.js';
import { voteRepository } from '../repositories/vote.repository.js';
import { suspectRepository } from '../repositories/suspect.repository.js';
import { db } from '../database/client.js';
import { cases, suspects, votes, casePlayers, users, groups, scheduledEvents, evidenceBundles } from '../database/schema/index.js';
import { eq, and, desc, sql, count } from 'drizzle-orm';
import { questionModeMiddleware, setQuestionMode } from './middleware/questionMode.js';
import { notebookRepository } from '../repositories/notebook.repository.js';
import { renderInvestigationBoard, renderClosedBoard } from './messages/board.js';
import { noteModeMiddleware } from './middleware/noteMode.js';
import { rankingService } from '../services/ranking.service.js';
import { revealCaseService } from '../services/reveal.service.js';
import { rankRepository } from '../repositories/rank.repository.js';
import { renderGroupLeaderboard } from './messages/leaderboard.js';

export const bot = new Bot<EchoVaultContext>(env.TELEGRAM_BOT_TOKEN);

// Register Middleware
bot.use(userResolver);
bot.use(groupResolver);
bot.use(questionModeMiddleware);
bot.use(noteModeMiddleware);

// ==========================================
// 1. PRIVATE CHAT COMMANDS
// ==========================================
bot.command('start', async (ctx) => {
  if (ctx.chat?.type !== 'private') return; 
  
  const user = ctx.user;
  const welcomeMessage = `
━━━━━━━━━━━━━━
🕵️ *ECHO VAULT*
━━━━━━━━━━━━━━
Welcome, Investigator \`${user?.displayName || 'Detective'}\`.

You have been recruited into a world of unsolved cases.
Add me to a Telegram group and use /startcase to begin an investigation!
━━━━━━━━━━━━━━
  `;
  await ctx.reply(welcomeMessage, { parse_mode: 'Markdown' });
});

// ==========================================
// 2. GROUP EVENTS & COMMANDS
// ==========================================

// Triggered when the bot is added to a group
bot.on('my_chat_member', async (ctx) => {
  const wasAdded = ctx.myChatMember.new_chat_member.status !== 'left' && 
                   ctx.myChatMember.new_chat_member.status !== 'kicked';
  
  if (wasAdded && ctx.group) {
    await ctx.reply(`
🕵️ *ECHO VAULT INITIALIZED*
I have securely connected to this group's network.

Administrators can use /startcase to deploy a new mystery.
Investigators, prepare your departments.
    `, { parse_mode: 'Markdown' });
  }
});

// ==========================================
// START CASE COMMAND (Creates Investigation Board)
// ==========================================
bot.command('startcase', async (ctx) => {
  if (!ctx.group || !ctx.user || ctx.chat?.type === 'private') return;

  // 1. Find oldest PENDING case from the bank
  const pendingCase = await db.query.cases.findFirst({
    where: eq(cases.status, 'PENDING'),
    orderBy: [cases.createdAt]
  });

  if (!pendingCase) return ctx.reply('❌ No pre-generated cases available. Run the bulk generation script.');

  // 2. Calculate required departments
  const deptCountResult = await db.select({ count: sql<number>`count(distinct ${evidenceBundles.department})` })
    .from(evidenceBundles).where(eq(evidenceBundles.caseId, pendingCase.id));
  const requiredDepts = deptCountResult[0].count;

  // 3. Set to LOBBY
  await db.update(cases).set({ status: 'LOBBY' }).where(eq(cases.id, pendingCase.id));

  // 4. Send Board
  const boardText = renderInvestigationBoard(pendingCase, 0, 'LOBBY', requiredDepts);
  const boardMessage = await ctx.reply(boardText, {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: [[{ text: '🔎 Join Investigation', callback_data: `join:${pendingCase.id}` }]] }
  });

  await db.update(groups).set({ activeBoardMessageId: boardMessage.message_id, activeCaseId: pendingCase.id }).where(eq(groups.id, ctx.group.id));

  // 5. Schedule CHECK_LOBBY in 2 minutes
  await db.insert(scheduledEvents).values({
    caseId: pendingCase.id,
    eventType: 'CHECK_LOBBY',
    executeAt: new Date(Date.now() + 2 * 60 * 1000),
    status: 'PENDING',
    payload: { caseId: pendingCase.id, groupId: ctx.group.id }
  });

  ctx.reply(`⏳ *Lobby Opened*\nYou have 2 minutes to gather at least ${requiredDepts} detectives!`, { parse_mode: 'Markdown' });
});

// ==========================================
// EXTEND LOBBY TIME
// ==========================================
bot.command('extendtime', async (ctx) => {
  if (ctx.chat?.type === 'private') {
    return ctx.reply('❌ This command can only be used in groups.');
  }
  
  if (!ctx.group || !ctx.user) return;

  try {
    // 1. Find the active case for this group
    const activeCase = await db.query.cases.findFirst({
      where: eq(cases.id, ctx.group.activeCaseId!)
    });

    if (!activeCase) {
      return ctx.reply('❌ No active case in this group.');
    }

    // 2. Check if case is still in LOBBY phase
    if (activeCase.status !== 'LOBBY') {
      return ctx.reply(`❌ Cannot extend time. The case is already in **${activeCase.status}** phase.`);
    }

    // 3. Find the CHECK_LOBBY scheduled event
    const lobbyEvent = await db.query.scheduledEvents.findFirst({
      where: and(
        eq(scheduledEvents.caseId, activeCase.id),
        eq(scheduledEvents.eventType, 'CHECK_LOBBY'),
        eq(scheduledEvents.status, 'PENDING')
      )
    });

    if (!lobbyEvent) {
      return ctx.reply('❌ No lobby timer found. The case may have already started or been cancelled.');
    }

    // 4. Extend by 2 minutes
    const newExecuteAt = new Date(Date.now() + 2 * 60 * 1000);
    
    await db.update(scheduledEvents)
      .set({ executeAt: newExecuteAt })
      .where(eq(scheduledEvents.id, lobbyEvent.id));

    // 5. Update the Investigation Board
    if (ctx.group.activeBoardMessageId) {
      const playerCountResult = await db.select({ count: count() })
        .from(casePlayers).where(eq(casePlayers.caseId, activeCase.id));
      const currentCount = playerCountResult[0].count;

      const deptCountResult = await db.select({ count: sql<number>`count(distinct ${evidenceBundles.department})` })
        .from(evidenceBundles).where(eq(evidenceBundles.caseId, activeCase.id));
      const requiredDepts = deptCountResult[0].count;

      const boardText = renderInvestigationBoard(activeCase, currentCount, 'LOBBY', requiredDepts);
      
      await ctx.api.editMessageText(
        ctx.group.telegramChatId,
        ctx.group.activeBoardMessageId,
        boardText,
        { parse_mode: 'Markdown' }
      );
    }

    // 6. Announce the extension
    await ctx.reply(`
⏰ *LOBBY EXTENDED*
━━━━━━━━━━━━━━
The lobby has been extended by **2 minutes**.
More time to gather detectives!

*${ctx.from.first_name}* extended the lobby.
    `, { parse_mode: 'Markdown' });

  } catch (error) {
    logger.error({ error, chatId: ctx.group.telegramChatId }, 'Failed to extend lobby time');
    await ctx.reply('❌ Failed to extend the lobby time. Please try again.');
  }
});

// ==========================================
// GROUP LEADERBOARD
// ==========================================
bot.command('rank', async (ctx) => {
  if (ctx.chat?.type === 'private') {
    return ctx.reply('❌ The leaderboard is only available in groups where investigations take place.');
  }
  
  if (!ctx.group || !ctx.user) return;

  try {
    // 1. Get top 10 players in this group
    const leaderboard = await rankRepository.getGroupLeaderboard(ctx.group.telegramChatId);

    // 2. Get the requester's position (in case they're not in top 10)
    const requesterPosition = await rankRepository.getPlayerPosition(
      ctx.group.telegramChatId, 
      ctx.user.id
    );

    // 3. Render and send
    const message = renderGroupLeaderboard(
      ctx.group.title || 'Unknown Group',
      leaderboard,
      requesterPosition
    );

    await ctx.reply(message, { parse_mode: 'Markdown' });

  } catch (error) {
    logger.error({ error, chatId: ctx.group.telegramChatId }, 'Failed to load leaderboard');
    await ctx.reply('❌ Failed to load the leaderboard. Please try again.');
  }
});

// ==========================================
// JOIN CALLBACK (DYNAMIC DEPARTMENTS)
// ==========================================
bot.callbackQuery(/^join:(.+)/, async (ctx) => {
  const caseId = ctx.match[1];
  if (!ctx.user || !ctx.group) return;

  try {
    // 1. Get all departments available for THIS specific case from the AI-generated bundles
    const caseDeptsResult = await db.select({ department: evidenceBundles.department })
      .from(evidenceBundles).where(eq(evidenceBundles.caseId, caseId));
    
    const allCaseDepts = [...new Set(caseDeptsResult.map(r => r.department))];

    if (allCaseDepts.length === 0) {
      return ctx.answerCallbackQuery({ text: 'No departments available for this case.', show_alert: true });
    }

    // 2. Get departments already assigned to players in this case
    const assignedDeptsResult = await db.select({ department: casePlayers.department })
      .from(casePlayers).where(eq(casePlayers.caseId, caseId));
    
    const assignedDepts = assignedDeptsResult.map(r => r.department).filter(d => d !== null);

    // 3. Determine player's department
    let assignedDept: string;
    const unassignedDepts = allCaseDepts.filter(d => !assignedDepts.includes(d));

    if (unassignedDepts.length > 0) {
      // Pick a random unassigned specialist department
      assignedDept = unassignedDepts[Math.floor(Math.random() * unassignedDepts.length)];
    } else {
      // All specialist roles taken, become General Detective (Blueprint 5.10)
      assignedDept = 'GENERAL_DETECTIVE';
    }

    // 4. Join the case in database
    const result = await caseRepository.joinCase(caseId, ctx.group.id, ctx.user.id, assignedDept);
    if (result.alreadyJoined) return ctx.answerCallbackQuery({ text: 'Already joined.', show_alert: true });

    const deptDisplayName = assignedDept === 'GENERAL_DETECTIVE' ? 'General Detective' : assignedDept.replace(/_/g, ' ');
    await ctx.answerCallbackQuery({ text: `Assigned to ${deptDisplayName}` });

    // 5. Send private DM
// In the join callback, replace the private DM section with this:

    // 5. Send simple confirmation (NO investigation tools yet)
    await ctx.answerCallbackQuery({ text: `Assigned to ${deptDisplayName}` });

    await ctx.api.sendMessage(ctx.from.id, `
━━━━━━━━━━━━━━
✅ *LOBBY JOINED*
━━━━━━━━━━━━━━
Department: \`${deptDisplayName}\`

You'll receive your investigation tools once the game starts.
━━━━━━━━━━━━━━
    `, { parse_mode: 'Markdown' });

    // 6. Update Board
    const playerCountResult = await db.select({ count: count() }).from(casePlayers).where(eq(casePlayers.caseId, caseId));
    const currentCount = playerCountResult[0].count;
    const activeCase = await db.query.cases.findFirst({ where: eq(cases.id, caseId) });
    const requiredDepts = allCaseDepts.length;

    if (activeCase && ctx.chat) {
      const newBoardText = renderInvestigationBoard(activeCase, currentCount, 'LOBBY', requiredDepts);
      await ctx.editMessageText(newBoardText, { 
        parse_mode: 'Markdown', 
        reply_markup: { 
          inline_keyboard: [[{ text: '🔎 Join Investigation', callback_data: `join:${caseId}` }]] 
        } 
      });
    }
  } catch (error) {
    logger.error({ error }, 'Failed to join case');
    ctx.answerCallbackQuery({ text: 'System error.', show_alert: true });
  }
});

// ==========================================
// 4. INVESTIGATION DASHBOARD CALLBACKS
// ==========================================

// Helper to get the player's current active case in private chat
async function getPlayerRecord(userId: string) {
  return await db.query.casePlayers.findFirst({
    where: eq(casePlayers.userId, userId),
    orderBy: [desc(casePlayers.joinedAt)]
  });
}

// ==========================================
// EVIDENCE VIEWING
// ==========================================
// Handle "📂 Evidence" button
bot.callbackQuery('ui:evidence', async (ctx) => {
  if (!ctx.user) return;
  const playerRecord = await getPlayerRecord(ctx.user.id);
  if (!playerRecord) return ctx.answerCallbackQuery('You are not in an investigation.');

  const deptDisplayName = playerRecord.department === 'GENERAL_DETECTIVE' ? 'General Detective' : playerRecord.department?.replace(/_/g, ' ') || 'Unknown';
  let evidenceText = `📂 *CONFIDENTIAL EVIDENCE*\nDepartment: \`${deptDisplayName}\`\n\n`;

  if (playerRecord.department === 'GENERAL_DETECTIVE') {
    evidenceText += 'As a General Detective, you do not have exclusive evidence.\nRely on discussions with other specialists!';
  } else {
    const bundles = await db.query.evidenceBundles.findMany({
      where: and(eq(evidenceBundles.caseId, playerRecord.caseId), eq(evidenceBundles.department, playerRecord.department!))
    });

    if (bundles.length === 0) {
      evidenceText += 'No evidence assigned to your department.';
    } else {
      bundles.forEach((bundle, index) => {
        if (bundle.isLocked) {
          evidenceText += `🔒 *${index + 1}. ${bundle.title}*\n_Locked until Minute 3_\n\n`;
        } else {
          const sharedIcon = bundle.sharedAt ? '✅ ' : '';
          evidenceText += `${sharedIcon}*${index + 1}. ${bundle.title}*\n${bundle.privateReport}\n\n`;
        }
      });
    }
  }

  const keyboard: any[] = [];
  const unsharedBundles = await db.query.evidenceBundles.findMany({
    where: and(eq(evidenceBundles.caseId, playerRecord.caseId), eq(evidenceBundles.department, playerRecord.department!))
  }).then(b => b.filter(b => !b.sharedAt && !b.isLocked));

  unsharedBundles.forEach(bundle => {
    keyboard.push([{ text: `📢 Share: ${bundle.title}`, callback_data: `evidence:share:${bundle.id}` }]);
  });
  keyboard.push([{ text: '🔙 Back to Dashboard', callback_data: 'ui:dashboard' }]);

  await ctx.editMessageText(evidenceText, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: keyboard } });
  await ctx.answerCallbackQuery();});

// Handle "👥 Witnesses" button
bot.callbackQuery('ui:witnesses', async (ctx) => {
  if (!ctx.user) return;
  const playerRecord = await getPlayerRecord(ctx.user.id);
  if (!playerRecord) return ctx.answerCallbackQuery('You are not in an investigation.');

  const caseWitnesses = await db.query.witnesses.findMany({
    where: eq(witnesses.caseId, playerRecord.caseId)
  });

  let witnessText = `👥 *AVAILABLE WITNESSES*\nSelect a witness to review their statement:\n\n`;
  const keyboard: any[] = [];

  caseWitnesses.forEach(w => {
    if (w.isLocked) {
      witnessText += `🔒 *${w.name} (${w.occupation})*\n_Locked until Minute 5_\n\n`;
    } else {
      witnessText += `👤 *${w.name} (${w.occupation})*\n\n`;
      keyboard.push([{ text: `🗣 Interview ${w.name}`, callback_data: `witness:view:${w.id}` }]);
    }
  });

  keyboard.push([{ text: '🔙 Back to Dashboard', callback_data: 'ui:dashboard' }]);

  await ctx.editMessageText(witnessText, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: keyboard } });
  await ctx.answerCallbackQuery();
});

// ==========================================
// EVIDENCE SHARING — Confirmation Screen
// ==========================================
bot.callbackQuery(/^evidence:share:(.+)/, async (ctx) => {
  if (!ctx.user) return;
  
  const bundleId = ctx.match[1];
  const bundle = await evidenceRepository.findBundleById(bundleId);
  
  if (!bundle) return ctx.answerCallbackQuery('Evidence not found.');
  
  const playerRecord = await getPlayerRecord(ctx.user.id);
  if (!playerRecord || playerRecord.department !== bundle.department) {
    return ctx.answerCallbackQuery({ text: 'You do not have access to this evidence.', show_alert: true });
  }
  
  if (bundle.sharedAt) {
    return ctx.answerCallbackQuery({ text: 'This evidence has already been shared.', show_alert: true });
  }
  
  const confirmationText = `
📢 *SHARE EVIDENCE SUMMARY*
━━━━━━━━━━━━━━
*${bundle.title}*

Public Summary:
"${bundle.publicSummary}"

This will be posted to the group chat.
Your full confidential report remains private.

Share this discovery?
  `;

  await ctx.editMessageText(confirmationText, {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [
        [
          { text: '✅ Confirm Share', callback_data: `evidence:confirm:${bundleId}` },
          { text: '❌ Cancel', callback_data: 'ui:evidence' }
        ]
      ]
    }
  });
  await ctx.answerCallbackQuery();
});

// ==========================================
// EVIDENCE SHARING — Final Confirmation
// ==========================================
bot.callbackQuery(/^evidence:confirm:(.+)/, async (ctx) => {
  if (!ctx.user) return;
  
  const bundleId = ctx.match[1];
  logger.info({ bundleId, userId: ctx.user.id }, '✅ Confirm share clicked');
  
  const bundle = await evidenceRepository.findBundleById(bundleId);
  if (!bundle) {
    logger.warn({ bundleId }, 'Bundle not found on confirm');
    return ctx.answerCallbackQuery({ text: 'Evidence not found.', show_alert: true });
  }
  
  if (bundle.sharedAt) {
    return ctx.answerCallbackQuery({ text: 'Evidence already shared.', show_alert: true });
  }
  
  try {
    // 1. Mark as shared in database
    await evidenceRepository.markBundleShared(bundleId, ctx.user.id);
    logger.info({ bundleId }, 'Bundle marked as shared in database');
    
    // 2. Find the group this player belongs to for this case
    const playerRecord = await getPlayerRecord(ctx.user.id);
    if (!playerRecord) {
      throw new Error('Player record not found');
    }
    
    const group = await db.query.groups.findFirst({
      where: eq(groups.id, playerRecord.groupId)
    });
    
    if (!group) {
      throw new Error('Group not found for this case');
    }
    
    logger.info({ 
      bundleId, 
      groupId: group.id, 
      chatId: group.telegramChatId 
    }, 'Posting summary to group');
    
    // 3. Post summary to group
    const deptDisplayName = bundle.department.replace(/_/g, ' ');
    
    // Escape special characters for Markdown
    const escapeMarkdown = (text: string) => {
      return text.replace(/[_*[\]()~`>#+=|{}.!-]/g, '\\$&');
    };
    
    const escapedSummary = escapeMarkdown(bundle.publicSummary || 'Findings have been analyzed.');
    const escapedPlayerName = escapeMarkdown(ctx.from.first_name);
    
    const groupMessage = `
📢 *${escapeMarkdown(deptDisplayName)} Report*
━━━━━━━━━━━━━━
${escapedSummary}
━━━━━━━━━━━━━━
*${escapedPlayerName}* shared this finding with the investigation team.
    `;
    
    try {
      await ctx.api.sendMessage(group.telegramChatId, groupMessage, {
        parse_mode: 'Markdown'
      });
      logger.info({ bundleId, chatId: group.telegramChatId }, 'Group message sent successfully');
    } catch (telegramError: any) {
      logger.error({ 
        telegramError: {
          message: telegramError.message,
          description: telegramError.description,
          error_code: telegramError.error_code,
          parameters: telegramError.parameters
        },
        bundleId,
        chatId: group.telegramChatId,
        messagePreview: groupMessage.substring(0, 200)
      }, '❌ Failed to send group message');
      
      // Don't throw - the database update succeeded, just the message failed
      // Continue to award XP and update UI
    }
    
    // 4. Award XP for sharing (+15 XP per Blueprint 18.5)
    await db.update(users)
      .set({ 
        currentXp: sql`${users.currentXp} + 15`,
        updatedAt: new Date()
      })
      .where(eq(users.id, ctx.user.id));
    
    // 5. Update private message
    await ctx.editMessageText(`
✅ *Evidence Shared*
━━━━━━━━━━━━━━
Your ${deptDisplayName} summary has been posted to the group.

+15 XP awarded for team contribution.
    `, {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [
          [{ text: '🔙 Back to Evidence', callback_data: 'ui:evidence' }]
        ]
      }
    });
    
    await ctx.answerCallbackQuery({ text: 'Evidence shared successfully!' });
    logger.info({ bundleId, userId: ctx.user.id }, 'Evidence shared successfully');
    
  } catch (error: any) {
    logger.error({ 
      errorMessage: error.message,
      errorStack: error.stack,
      errorName: error.name,
      bundleId,
      userId: ctx.user?.id
    }, '❌ Failed to share evidence');
    
    ctx.answerCallbackQuery({ text: `Failed to share evidence: ${error.message}`, show_alert: true });
  }
});

// Handle "👥 Witnesses" button
bot.callbackQuery('ui:witnesses', async (ctx) => {
  if (!ctx.user) return;
  const playerRecord = await getPlayerRecord(ctx.user.id);
  if (!playerRecord) return ctx.answerCallbackQuery('You are not in an investigation.');

  const caseWitnesses = await db.query.witnesses.findMany({
    where: eq(witnesses.caseId, playerRecord.caseId)
  });

  let witnessText = `👥 *AVAILABLE WITNESSES*\nSelect a witness to review their statement:\n\n`;
  const keyboard: any[] = [];

  caseWitnesses.forEach(w => {
    if (w.isLocked) {
      witnessText += `🔒 *${w.name} (${w.occupation})*\n_Locked until Minute 5_\n\n`;
    } else {
      witnessText += `👤 *${w.name} (${w.occupation})*\n\n`;
      keyboard.push([{ text: `🗣 Interview ${w.name}`, callback_data: `witness:view:${w.id}` }]);
    }
  });

  keyboard.push([{ text: '🔙 Back to Dashboard', callback_data: 'ui:dashboard' }]);

  await ctx.editMessageText(witnessText, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: keyboard } });
  await ctx.answerCallbackQuery();
});

// Handle viewing a specific witness
bot.callbackQuery(/^witness:view:(.+)/, async (ctx) => {
  const witnessId = ctx.match[1];
  const witness = await witnessRepository.findById(witnessId);
  
  if (!witness) return ctx.answerCallbackQuery('Witness not found.');

  const witnessText = `
👤 *${witness.name}*
*Occupation:* ${witness.occupation}
━━━━━━━━━━━━━━
*Official Statement:*
"${witness.memory}"
━━━━━━━━━━━━━━

You can ask this witness a question.
Press the button below, then type your question.
  `;

  await ctx.editMessageText(witnessText, {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [
        [{ text: '🗣 Ask a Question', callback_data: `witness:ask:${witnessId}` }],
        [{ text: '🔙 Back to Witnesses', callback_data: 'ui:witnesses' }]
      ]
    }
  });
  await ctx.answerCallbackQuery();
});

// Handle "Ask a Question" button
bot.callbackQuery(/^witness:ask:(.+)/, async (ctx) => {
  const witnessId = ctx.match[1];
  const witness = await witnessRepository.findById(witnessId);
  
  if (!witness || !ctx.user) return ctx.answerCallbackQuery('Witness not found.');

  // Put the player in "question mode"
  setQuestionMode(ctx.user.telegramId, witnessId, witness.name);

  const askText = `
🎙️ *INTERROGATION MODE*
Witness: ${witness.name}
━━━━━━━━━━━━━━
Type your question below.

Example:
"Where were you at 10:15 PM?"
"Why were you in the server room?"
"Do you know anything about the red folder?"

Type /cancel to exit interrogation mode.
  `;

  await ctx.editMessageText(askText, { parse_mode: 'Markdown' });
  await ctx.answerCallbackQuery();
});

// Cancel command
bot.command('cancel', async (ctx) => {
  if (ctx.chat?.type !== 'private') return;
  
  const { clearQuestionMode, getQuestionMode } = await import('./middleware/questionMode.js');
  const { clearNoteMode, isNoteMode } = await import('./middleware/noteMode.js');
  
  if (ctx.user) {
    if (getQuestionMode(ctx.user.telegramId)) {
      clearQuestionMode(ctx.user.telegramId);
      await ctx.reply('❌ Interrogation cancelled.', {
        reply_markup: {
          inline_keyboard: [
            [{ text: '🔙 Back to Dashboard', callback_data: 'ui:dashboard' }]
          ]
        }
      });
    } else if (isNoteMode(ctx.user.telegramId)) {
      clearNoteMode(ctx.user.telegramId);
      await ctx.reply('❌ Note cancelled.', {
        reply_markup: {
          inline_keyboard: [
            [{ text: '🔙 Back to Notebook', callback_data: 'ui:notebook' }]
          ]
        }
      });
    }
  }
});

// Handle "🔙 Back to Dashboard"
bot.callbackQuery('ui:dashboard', async (ctx) => {
  if (!ctx.user) return;
  
  const playerRecord = await getPlayerRecord(ctx.user.id);
  const existingVote = playerRecord ? await voteRepository.findByCasePlayer(playerRecord.id) : null;
  
  const privateMessage = `
━━━━━━━━━━━━━━
*YOUR ASSIGNMENT*
Department: \`${playerRecord?.department || 'Unassigned'}\`
Clearance: \`CONFIDENTIAL\`

Your investigation tools are ready.
${existingVote ? '\n✅ *Accusation Submitted*' : ''}
  `;

  const keyboard: any[] = [
    [{ text: '📂 Evidence', callback_data: 'ui:evidence' }],
    [{ text: '👥 Witnesses', callback_data: 'ui:witnesses' }],
    [{ text: '📓 Notebook', callback_data: 'ui:notebook' }],
    [{ text: '👤 Profile', callback_data: 'profile:view' }]
  ];

  if (!existingVote) {
    keyboard.push([{ text: '⚖️ Submit Accusation', callback_data: 'ui:vote' }]);
  }

  await ctx.editMessageText(privateMessage, {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: keyboard }
  });
  await ctx.answerCallbackQuery();
});

// Handle profile view from dashboard
bot.callbackQuery('profile:view', async (ctx) => {
  if (!ctx.user || ctx.chat?.type !== 'private') return;
  
  const profile = await rankingService.getUserProfile(ctx.user.id);
  if (!profile) return ctx.answerCallbackQuery('Profile not found.');

  const profileMessage = `
🕵️ *INVESTIGATOR PROFILE*
━━━━━━━━━━━━━━
*Rank:* ${profile.currentRank}
*XP:* ${profile.currentXp.toLocaleString()}

*Cases Joined:* ${profile.casesJoined}
*Cases Solved:* ${profile.casesSolved}
*Accuracy:* ${profile.accuracy}%

*Current Streak:* 🔥 ${profile.currentStreak}
*Longest Streak:* ⭐ ${profile.longestStreak}
━━━━━━━━━━━━━━

*Rank Progress:*
${profile.rankProgress.next ? `${profile.rankProgress.progress}% to ${profile.rankProgress.next}` : 'Maximum rank achieved! 🏆'}
  `;

  await ctx.editMessageText(profileMessage, {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [
        [{ text: '🔙 Back to Dashboard', callback_data: 'ui:dashboard' }]
      ]
    }
  });
  await ctx.answerCallbackQuery();
});

// Placeholder for Notebook
//bot.callbackQuery('ui:notebook', async (ctx) => {
//  await ctx.answerCallbackQuery({ text: 'Notebook coming in next update!', show_alert: true });
//});

// ==========================================
// 5. VOTING SYSTEM
// ==========================================

// Handle "⚖️ Submit Accusation" button
bot.callbackQuery('ui:vote', async (ctx) => {
  if (!ctx.user) return;
  
  const playerRecord = await getPlayerRecord(ctx.user.id);
  if (!playerRecord) return ctx.answerCallbackQuery('You are not in an investigation.');

  // Check if already voted
  const existingVote = await voteRepository.findByCasePlayer(playerRecord.id);
  if (existingVote) {
    return ctx.answerCallbackQuery({ text: 'You have already submitted your accusation.', show_alert: true });
  }

  // Get all suspects for this case
  const suspects = await suspectRepository.findByCase(playerRecord.caseId);
  
  let voteText = `⚖️ *ACCUSATION PHASE*\n\nChoose the suspect you believe is responsible.\nYour vote is final and cannot be changed.\n\n`;
  
  const keyboard = suspects.map(s => [
    { text: `🔍 ${s.name}`, callback_data: `vote:select:${s.id}` }
  ]);

  keyboard.push([{ text: '🔙 Back to Dashboard', callback_data: 'ui:dashboard' }]);


  await ctx.editMessageText(voteText, {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: keyboard }
  });
  await ctx.answerCallbackQuery();
});

// Handle suspect selection
bot.callbackQuery(/^vote:select:(.+)/, async (ctx) => {
  const suspectId = ctx.match[1];
  const suspect = await suspectRepository.findById(suspectId);
  
  if (!suspect) return ctx.answerCallbackQuery('Suspect not found.');

  const confirmationText = `
⚖️ *CONFIRM ACCUSATION*

You selected:
*${suspect.name}*
${suspect.occupation}

This accusation cannot be changed.
Are you certain?
  `;

  await ctx.editMessageText(confirmationText, {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [
        [
          { text: '✅ Confirm Accusation', callback_data: `vote:confirm:${suspectId}` },
          { text: '🔙 Back', callback_data: 'ui:vote' }
        ]
      ]
    }
  });
  await ctx.answerCallbackQuery();
});

// Handle vote confirmation
bot.callbackQuery(/^vote:confirm:(.+)/, async (ctx) => {
  if (!ctx.user) return;
  const suspectId = ctx.match[1];
  const playerRecord = await getPlayerRecord(ctx.user.id);
  if (!playerRecord) return;

  const existingVote = await voteRepository.findByCasePlayer(playerRecord.id);
  if (existingVote) return ctx.answerCallbackQuery({ text: 'Already voted.', show_alert: true });

  await voteRepository.create(playerRecord.id, suspectId);
  await ctx.editMessageText(`✅ Accusation recorded.`, { reply_markup: { inline_keyboard: [[{ text: '🔙 Dashboard', callback_data: 'ui:dashboard' }]] } });

  // CHECK FOR EARLY REVEAL!
  const totalPlayersResult = await db.select({ count: count() }).from(casePlayers).where(eq(casePlayers.caseId, playerRecord.caseId));
  const totalVotesResult = await db.select({ count: count() }).from(votes).innerJoin(casePlayers, eq(votes.casePlayerId, casePlayers.id)).where(eq(casePlayers.caseId, playerRecord.caseId));

  if (totalVotesResult[0].count >= totalPlayersResult[0].count) {
    // Everyone voted! Trigger reveal immediately via the service
    const group = await db.query.groups.findFirst({ where: eq(groups.activeCaseId, playerRecord.caseId) });
    if (group) {
      await revealCaseService.executeReveal(playerRecord.caseId, group.id);
    }
  }
});

// ==========================================
// 6. THE REVEAL (GROUP FINALE)
// ==========================================
bot.command('reveal', async (ctx) => {
  if (ctx.chat?.type === 'private') return ctx.reply('This command can only be used in groups.');
  if (!ctx.group) return;

  // 1. Find the active case
  const activeCase = await db.query.cases.findFirst({
    orderBy: [desc(cases.createdAt)]
  });

  if (!activeCase) return ctx.reply('❌ No active case found to reveal.');
  if (activeCase.status === 'COMPLETED') return ctx.reply('⚠️ This case has already been closed.');

  // 2. Find the Killer
  const killer = await db.query.suspects.findFirst({
    where: and(
      eq(suspects.caseId, activeCase.id),
      eq(suspects.isKiller, true)
    )
  });

  if (!killer) return ctx.reply('❌ System Error: Killer not found for this case.');

  // 3. Tally the Votes
  const voteTally = await db
    .select({
      suspectId: votes.suspectId,
      count: sql<number>`count(*)::int`
    })
    .from(votes)
    .innerJoin(casePlayers, eq(votes.casePlayerId, casePlayers.id))
    .where(eq(casePlayers.caseId, activeCase.id))
    .groupBy(votes.suspectId);

  // Get all suspects to map names to the vote counts
  const allSuspects = await db.query.suspects.findMany({
    where: eq(suspects.caseId, activeCase.id)
  });

  let voteDistribution = '';
  allSuspects.forEach(s => {
    const tally = voteTally.find(v => v.suspectId === s.id);
    const count = tally ? tally.count : 0;
    const isKiller = s.id === killer.id ? ' 👑' : '';
    voteDistribution += `• ${s.name}: ${count} votes${isKiller}\n`;
  });

  if (voteDistribution === '') voteDistribution = '• No votes were cast.\n';

  // 4. Mark Case as Completed in DB
  await db.update(cases)
    .set({ status: 'COMPLETED' })
    .where(eq(cases.id, activeCase.id));

  // 5. Send the Group Reveal Message
  const groupRevealMessage = `
━━━━━━━━━━━━━━
🚨 *CASE CLOSED*
━━━━━━━━━━━━━━
*Case #${activeCase.displayNumber}: ${activeCase.title}*

*THE CULPRIT*
👤 ${killer.name}
💼 ${killer.occupation}
🩸 Motive: ${killer.motive}

*FINAL VOTES*
${voteDistribution}
━━━━━━━━━━━━━━
The investigation is now archived.
Thank you for your service, Detectives.
  `;

  await ctx.reply(groupRevealMessage, { parse_mode: 'Markdown' });

  // 6. Send Private DMs to all players with their personal results
  const playersWithVotes = await db
    .select({
      userId: users.id,
      telegramId: users.telegramId,
      displayName: users.displayName,
      votedSuspectId: votes.suspectId
    })
    .from(casePlayers)
    .innerJoin(users, eq(casePlayers.userId, users.id))
    .leftJoin(votes, eq(votes.casePlayerId, casePlayers.id))
    .where(eq(casePlayers.caseId, activeCase.id));

  for (const player of playersWithVotes) {
    const isCorrect = player.votedSuspectId === killer.id;
    const resultIcon = isCorrect ? '✔️' : '❌';
    const resultText = isCorrect ? 'Correct' : 'Incorrect';
    
    const accusedSuspect = player.votedSuspectId 
      ? allSuspects.find(s => s.id === player.votedSuspectId)?.name || 'Unknown'
      : 'No one (Abstained)';

    // AWARD XP HERE
    const xpResult = await rankingService.awardCaseXP(player.userId, activeCase.id);

    const privateMessage = `
━━━━━━━━━━━━━━
🕵️ *INVESTIGATION COMPLETE*
━━━━━━━━━━━━━━
Your accusation:
\`${accusedSuspect}\`

Result:
${resultIcon} *${resultText}*

${xpResult ? `
*XP Earned:* +${xpResult.xpEarned}
*Current Rank:* ${xpResult.newRank}
*Cases Solved:* ${xpResult.casesSolved}
*Streak:* 🔥 ${xpResult.streak}
` : ''}
━━━━━━━━━━━━━━
The truth has been uncovered.
  `;

    try {
      // Send DM to the player
      await ctx.api.sendMessage(player.telegramId, privateMessage, { parse_mode: 'Markdown' });
    } catch (error) {
      // If the user blocked the bot or never started it, this will fail. We just log it and continue.
      logger.warn({ telegramId: player.telegramId }, 'Failed to send private reveal DM (user might have blocked bot).');
    }
  }

  // ==========================================
  // UPDATE THE INVESTIGATION BOARD TO "CLOSED"
  // ==========================================
  if (ctx.group?.activeBoardMessageId) {
    try {
      const finalPlayerCount = playersWithVotes.length;
      const closedBoardText = renderClosedBoard(activeCase, finalPlayerCount);
      
      await ctx.api.editMessageText(
        ctx.chat.id, 
        ctx.group.activeBoardMessageId, 
        closedBoardText, 
        { parse_mode: 'Markdown' }
      );
    } catch (error) {
      logger.warn({ error }, 'Failed to edit investigation board on reveal (might have been deleted).');
    }
  }

  logger.info({ caseId: activeCase.id }, 'Case revealed successfully');
});

// ==========================================
// 7. NOTEBOOK SYSTEM
// ==========================================

// Handle "📓 Notebook" button
bot.callbackQuery('ui:notebook', async (ctx) => {
  if (!ctx.user) return;
  
  const playerRecord = await getPlayerRecord(ctx.user.id);
  if (!playerRecord) return ctx.answerCallbackQuery('You are not in an investigation.');

  const notes = await notebookRepository.findByCasePlayer(playerRecord.id);
  
  let notebookText = `📓 *INVESTIGATION NOTEBOOK*\n\nYour private notes are stored here.\nThese notes are never shared automatically.\n\n`;
  
  if (notes.length === 0) {
    notebookText += 'No notes yet.\nPress "Add Note" to start documenting your findings.';
  } else {
    notes.forEach((note, index) => {
      const preview = note.note.length > 50 ? note.note.substring(0, 50) + '...' : note.note;
      notebookText += `*${index + 1}.* ${preview}\n`;
    });
  }

  const keyboard: any[] = [
    [{ text: '✍️ Add Note', callback_data: 'notebook:add' }],
    [{ text: '📖 View All Notes', callback_data: 'notebook:view' }],
    [{ text: '🔙 Back to Dashboard', callback_data: 'ui:dashboard' }]
  ];

  await ctx.editMessageText(notebookText, {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: keyboard }
  });
  await ctx.answerCallbackQuery();
});

// Handle "Add Note" button
bot.callbackQuery('notebook:add', async (ctx) => {
  if (!ctx.user) return;
  
  const playerRecord = await getPlayerRecord(ctx.user.id);
  if (!playerRecord) return ctx.answerCallbackQuery('You are not in an investigation.');

  // Put the player in "note mode" (similar to question mode)
  const { setNoteMode } = await import('./middleware/noteMode.js');
  setNoteMode(ctx.user.telegramId);

  const addNoteText = `
✍️ *ADD NOTE*
━━━━━━━━━━━━━━
Type your note below.

Examples:
"The victim received a call at 21:14"
"David Chen's alibi doesn't match the CCTV"
"Elena had a financial motive"

Type /cancel to exit note mode.
  `;

  await ctx.editMessageText(addNoteText, { parse_mode: 'Markdown' });
  await ctx.answerCallbackQuery();
});

// Handle "View All Notes" button
bot.callbackQuery('notebook:view', async (ctx) => {
  if (!ctx.user) return;
  
  const playerRecord = await getPlayerRecord(ctx.user.id);
  if (!playerRecord) return ctx.answerCallbackQuery('You are not in an investigation.');

  const notes = await notebookRepository.findByCasePlayer(playerRecord.id);
  
  if (notes.length === 0) {
    await ctx.editMessageText('📓 No notes yet.', {
      reply_markup: {
        inline_keyboard: [
          [{ text: '🔙 Back to Notebook', callback_data: 'ui:notebook' }]
        ]
      }
    });
    return ctx.answerCallbackQuery();
  }

  let allNotesText = `📓 *ALL NOTES*\n━━━━━━━━━━━━━━\n\n`;
  
  const keyboard: any[] = [];
  notes.forEach((note, index) => {
    allNotesText += `*Note ${index + 1}:*\n${note.note}\n\n`;
    keyboard.push([{ text: `🗑️ Delete Note ${index + 1}`, callback_data: `notebook:delete:${note.id}` }]);
  });

  keyboard.push([{ text: '🔙 Back to Notebook', callback_data: 'ui:notebook' }]);

  await ctx.editMessageText(allNotesText, {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: keyboard }
  });
  await ctx.answerCallbackQuery();
});

// Handle delete note
bot.callbackQuery(/^notebook:delete:(.+)/, async (ctx) => {
  const noteId = ctx.match[1];
  
  try {
    await notebookRepository.delete(noteId);
    await ctx.answerCallbackQuery({ text: 'Note deleted.' });
    
    // Refresh the notebook view
    await ctx.answerCallbackQuery();
    // Trigger the notebook view again
    await bot.handleUpdate({
      callback_query: {
        id: ctx.callbackQuery.id,
        from: ctx.from,
        chat_instance: ctx.callbackQuery.chat_instance,
        data: 'notebook:view',
        message: ctx.callbackQuery.message
      }
    });
  } catch (error) {
    logger.error({ error }, 'Failed to delete note');
    ctx.answerCallbackQuery({ text: 'Failed to delete note.', show_alert: true });
  }
});

// ... (make sure this is imported at the top)

// ==========================================
// PROFILE COMMAND
// ==========================================
bot.command('profile', async (ctx) => {
  if (ctx.chat?.type !== 'private') return ctx.reply('This command can only be used in private chat.');
  if (!ctx.user) return;

  const profile = await rankingService.getUserProfile(ctx.user.id);
  
  if (!profile) {
    return ctx.reply('❌ Profile not found.');
  }

  const profileMessage = `
🕵️ *INVESTIGATOR PROFILE*
━━━━━━━━━━━━━━
*Rank:* ${profile.currentRank}
*XP:* ${profile.currentXp.toLocaleString()}

*Cases Joined:* ${profile.casesJoined}
*Cases Solved:* ${profile.casesSolved}
*Accuracy:* ${profile.accuracy}%

*Current Streak:* 🔥 ${profile.currentStreak}
*Longest Streak:* ⭐ ${profile.longestStreak}
━━━━━━━━━━━━━━

*Rank Progress:*
${profile.rankProgress.next ? `${profile.rankProgress.progress}% to ${profile.rankProgress.next}` : 'Maximum rank achieved! 🏆'}
  `;

  await ctx.reply(profileMessage, {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [
        [{ text: '📓 Notebook', callback_data: 'ui:notebook' }],
        [{ text: '🔙 Back to Dashboard', callback_data: 'ui:dashboard' }]
      ]
    }
  });
});

// IMPROVED ERROR HANDLER
bot.catch((err) => {
  const actualError = err.error || err;
  logger.error({ 
    message: actualError.message, 
    stack: actualError.stack,
    name: actualError.name
  }, '❌ Bot error occurred');
});
