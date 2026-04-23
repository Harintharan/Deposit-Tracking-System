// ── EventDispatcher Interface ─────────────────────────────────────────────
//
// This is the abstraction layer that decouples the outbox worker from the
// specific delivery mechanism.
//
// Current implementations:  HttpDispatcher (logs / mock HTTP call)
// Future implementations:   KafkaDispatcher, RabbitMQDispatcher, SNSDispatcher
//
// To switch from HTTP to Kafka → create KafkaDispatcher, update the factory
// in index.ts. Zero changes needed in the worker or business logic.

export interface EventDispatcher {
  /**
   * Dispatch an outbox event to the target system.
   *
   * @param eventType - e.g. "DEPOSIT_RECEIVED"
   * @param payload   - event data as a plain object
   *
   * Must throw on failure (so the worker can retry).
   */
  dispatch(
    eventType: string,
    payload: Record<string, unknown>
  ): Promise<void>;
}
