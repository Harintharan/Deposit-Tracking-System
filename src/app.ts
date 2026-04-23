import 'dotenv/config';
import logger from './logger';
import { startOutboxWorker } from './worker/outbox.worker';
import prisma from './db/prisma.client';
import app from './server';


const PORT = parseInt(process.env.PORT ?? '3000', 10);

async function bootstrap(): Promise<void> {
  
  try {
    await prisma.$connect();
    logger.info('Database connected successfully');
  } catch (err) {
    logger.error('Failed to connect to database', {
      error: err instanceof Error ? err.message : String(err),
    });
    process.exit(1);
  }

 
  const server = app.listen(PORT, () => {
    logger.info('Deposit Tracking API running', {
      port: PORT,
      env: process.env.NODE_ENV ?? 'development',
    });
  });

 
  startOutboxWorker().catch((err) => {
    logger.error('Outbox worker crashed', {
      error: err instanceof Error ? err.message : String(err),
    });
  });

  
  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal} — shutting down gracefully`);
    server.close(async () => {
      await prisma.$disconnect();
      logger.info('Database disconnected — exiting');
      process.exit(0);
    });
  };

  process.on('SIGINT',  () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
