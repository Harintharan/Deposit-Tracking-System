import type { EventDispatcher } from './EventDispatcher.interface';
import logger from '../logger';

// ── HttpDispatcher ────────────────────────────────────────────────────────
//
// Simulates an HTTP POST to a webhook (mock for assignment purposes).
// In production, replace the logger call with:
//
//   await axios.post(process.env.WEBHOOK_URL, { eventType, payload });
//
// Swapping to Kafka → create KafkaDispatcher implementing the same interface.
// Zero changes needed in the worker or business logic.

export class HttpDispatcher implements EventDispatcher {
  async dispatch(
    eventType: string,
    payload: Record<string, unknown>
  ): Promise<void> {
    // Simulate network latency (remove in production)
    await new Promise((resolve) => setTimeout(resolve, 50));

    // Log only key business fields — never the full payload object.
    // This keeps logs clean, safe (no PII dump), and parseable by ELK/Datadog.
    logger.info('callback_dispatched', {
      event:  eventType,
      wallet: payload['wallet_address']    ?? 'unknown',
      tx:     payload['transaction_hash']  ?? 'unknown',
      amount: payload['amount']            ?? 'unknown',
    });
  }
}
