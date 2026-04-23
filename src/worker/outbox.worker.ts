import { dispatcher } from '../dispatcher';
import { outboxRepository } from '../modules/outbox/outbox.repository';
import logger from '../logger';

// ── Worker Configuration (from .env with defaults) ────────────────────────

export interface WorkerConfig {
  batchSize: number;
  maxRetries: number;
  backoffBaseSec: number;   // base delay in seconds (doubles each retry)
  backoffMaxSec: number;    // cap — never wait longer than this
  jitterMaxMs: number;      // random jitter to prevent thundering herd
  sleepFullMs: number;      // sleep after a FULL batch (more work likely)
  sleepPartialMs: number;   // sleep after a PARTIAL batch
  sleepEmptyMs: number;     // sleep after an EMPTY batch (system idle)
}

export function loadConfig(): WorkerConfig {
  return {
    batchSize: parseInt(process.env.WORKER_BATCH_SIZE ?? '10', 10),
    maxRetries: parseInt(process.env.WORKER_MAX_RETRIES ?? '5', 10),
    backoffBaseSec: parseInt(process.env.WORKER_BACKOFF_BASE_SEC ?? '5', 10),
    backoffMaxSec: parseInt(process.env.WORKER_BACKOFF_MAX_SEC ?? '300', 10),
    jitterMaxMs: parseInt(process.env.WORKER_JITTER_MAX_MS ?? '1000', 10),
    sleepFullMs: parseInt(process.env.WORKER_SLEEP_FULL_MS ?? '1000', 10),
    sleepPartialMs: parseInt(process.env.WORKER_SLEEP_PARTIAL_MS ?? '5000', 10),
    sleepEmptyMs: parseInt(process.env.WORKER_SLEEP_EMPTY_MS ?? '30000', 10),
  };
}

// ── Backoff Calculator ────────────────────────────────────────────────────

/**
 * Exponential backoff with jitter.
 *
 * Formula: delay = min(BASE * 2^retryCount, MAX) + random_jitter
 *
 * The jitter prevents "thundering herd" — if many events fail at the same
 * time, they won't all retry at the exact same moment (which would cause
 * a DB/network spike).
 *
 * Example progression (BASE=5s, MAX=300s, no jitter for clarity):
 *   retry 0 → already happened (initial attempt)
 *   retry 1 → 10s
 *   retry 2 → 20s
 *   retry 3 → 40s
 *   retry 4 → 80s
 *   retry 5 → 160s
 */
function computeNextRetryAt(retryCount: number, config: WorkerConfig): Date {
  const backoffSec = Math.min(
    config.backoffBaseSec * Math.pow(2, retryCount),
    config.backoffMaxSec
  );
  const jitterMs = Math.random() * config.jitterMaxMs;
  const totalMs = backoffSec * 1000 + jitterMs;

  return new Date(Date.now() + totalMs);
}

// ── Sleep Helper ──────────────────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── Single Poll Cycle ─────────────────────────────────────────────────────

export async function pollOnce(config: WorkerConfig): Promise<number> {
  const events = await outboxRepository.fetchPendingBatch(config.batchSize);

  if (events.length === 0) {
    return 0;
  }


  // Process events sequentially within a batch (safer — avoids DB write contention)
  for (const event of events) {
    try {
      const payload = event.payload as Record<string, unknown>;

      await dispatcher.dispatch(event.eventType, payload);
      await outboxRepository.markDone(event.id);

      // Compact callback log — key fields only, no full payload dump
      logger.info('callback_sent', {
        event: event.eventType,
        wallet: payload['wallet_address'] ?? 'unknown',
        amount: payload['amount'] ?? '?',
        tx: payload['transaction_hash'] ?? 'unknown',
      });
    } catch (err) {
      const newRetryCount = event.retryCount + 1;

      if (newRetryCount > config.maxRetries) {
        // ── Dead-letter: exhausted all retries ───────────────────────
        await outboxRepository.markFailed(event.id, newRetryCount);
        logger.error('Event permanently failed', {
          id: event.id,
          retries: newRetryCount,
          error: err instanceof Error ? err.message : String(err),
        });
      } else {
        // ── Schedule retry with exponential backoff + jitter ─────────
        const nextRetryAt = computeNextRetryAt(newRetryCount, config);
        await outboxRepository.scheduleRetry(event.id, newRetryCount, nextRetryAt);

        logger.warn('Event dispatch failed — retry scheduled', {
          id: event.id,
          retry: newRetryCount,
          nextRetryAt: nextRetryAt.toISOString(),
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  return events.length;
}

// ── Main Worker Loop ──────────────────────────────────────────────────────

/**
 * Outbox Worker — polls the outbox table and dispatches events.
 *
 * Adaptive sleep strategy (system-load awareness):
 *   FULL batch  → short sleep  (more events likely waiting)
 *   PARTIAL batch → medium sleep (catching up, slow down slightly)
 *   EMPTY batch   → long sleep  (nothing to do, conserve resources)
 *
 * This means the worker automatically adjusts its polling frequency based
 * on actual system load — no external scheduler or Redis needed.
 */
export async function startOutboxWorker(): Promise<void> {
  const config = loadConfig();

  logger.info('Outbox worker started', {
    batchSize: config.batchSize,
    maxRetries: config.maxRetries,
  });

  let running = true;

  // Graceful shutdown
  process.on('SIGINT', () => { running = false; });
  process.on('SIGTERM', () => { running = false; });

  while (running) {
    try {
      const processed = await pollOnce(config);

      // ── Adaptive sleep based on batch saturation ──────────────────
      let sleepMs: number;

      if (processed === 0) {
        sleepMs = config.sleepEmptyMs;
      } else if (processed < config.batchSize) {
        sleepMs = config.sleepPartialMs; // partial — medium sleep
      } else {
        sleepMs = config.sleepFullMs;    // full batch — short sleep, more likely coming
      }

      await sleep(sleepMs);
    } catch (err) {
      logger.error('Worker poll error', {
        error: err instanceof Error ? err.message : String(err),
      });
      await sleep(15_000);
    }
  }

  logger.info('[Worker] Outbox worker stopped gracefully');
}
