import express from 'express';
import { webhookCallback } from 'grammy';
import { bot } from '../bot/bot.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { db } from '../database/client.js';
import { sql } from 'drizzle-orm';
import type { EchoVaultContext } from '../bot/context.js';

const app = express();
app.use(express.json());

// 1. Health Check Endpoint
app.get('/health', async (req, res) => {
  try {
    await db.execute(sql`SELECT 1`);
    res.json({ status: 'ok', telegram: true, database: true, version: '1.0' });
  } catch (error) {
    logger.error({ err: error }, '❌ Database health check failed');
    res.status(500).json({ 
      status: 'error', 
      database: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// 2. Webhook Endpoint (ONLY registered in production!)
// In development, we use long polling, so we don't need this route.
// Registering it in dev triggers grammY's internal webhook flag and blocks bot.start().
if (env.NODE_ENV === 'production') {
  app.post('/telegram/webhook', webhookCallback<EchoVaultContext>(bot, 'express'));
}

// 3. Start Server
const start = async () => {
  try {
    if (env.NODE_ENV === 'production') {
      // PRODUCTION: Use Webhooks
      await bot.api.setWebhook(env.TELEGRAM_WEBHOOK_URL);
      logger.info('Telegram webhook set successfully.');
    } else {
      // LOCAL DEVELOPMENT: Use Long Polling
      logger.info('🛠️ Development mode detected. Deleting webhook and starting long polling...');
      
      // Clear any old webhooks that might be stuck on Telegram's servers
      await bot.api.deleteWebhook({ drop_pending_updates: true });
      
      // Start polling (runs in the background)
      bot.start({
        onStart: (botInfo) => {
          logger.info(`✅ Bot @${botInfo.username} is running in polling mode! Send /start to test.`);
        }
      }).catch((pollingError: any) => {
        logger.error({ 
          message: pollingError.message, 
          description: pollingError.description,
          error_code: pollingError.error_code
        }, '❌ Long polling failed');
      });
    }
    
    // Start the Express server for the /health endpoint
    app.listen(env.PORT, () => {
      logger.info(`[API] Server running on port ${env.PORT}`);
    });
  } catch (error) {
    const err = error as any;
    logger.error({ 
      message: err.message, 
      description: err.description, 
      error_code: err.error_code,
      stack: err.stack 
    }, '❌ Failed to start server');
    process.exit(1);
  }
};

start();