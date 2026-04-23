import { z } from 'zod';

// ── Shared Field Validators ───────────────────────────────────────────────
//
// Single source of truth for input validation rules.
// Both wallet.schema.ts and deposit.schema.ts import from here so that
// wallet_address rules stay identical across all endpoints.
//
// Design decisions:
//   - We do NOT enforce strict Ethereum rules (fixed 42/66 char lengths)
//     because the assignment scope is blockchain-agnostic.
//   - We DO enforce a loose "0x" prefix check as a basic sanity guard.
//     This catches obvious garbage (plain words, empty strings) without
//     locking us into any specific chain format.
//   - Min=10 / Max=255 is intentionally generous to support different
//     address/hash formats across chains.
// ─────────────────────────────────────────────────────────────────────────

/**
 * wallet_address field rules:
 *   - Required (non-empty string)
 *   - Trimmed of surrounding whitespace
 *   - Between 10 and 255 characters
 *   - Must start with "0x" (basic format sanity check)
 */
export const walletAddressField = z
  .string({ required_error: 'wallet_address is required' })
  .trim()
  .min(10, 'wallet_address must be at least 10 characters')
  .max(255, 'wallet_address must be at most 255 characters')
  .refine((val) => val.startsWith('0x'), {
    message: 'wallet_address must start with "0x"',
  });

/**
 * transaction_hash field rules:
 *   - Required (non-empty string)
 *   - Trimmed of surrounding whitespace
 *   - Between 10 and 255 characters
 *   - Must start with "0x" (basic format sanity check)
 *
 * Note: uniqueness is enforced at the DB level via a UNIQUE constraint
 * on transaction_hash. Duplicate submissions are caught there and returned
 * as a 409 DUPLICATE_TRANSACTION response — not a validation error.
 */
export const transactionHashField = z
  .string({ required_error: 'transaction_hash is required' })
  .trim()
  .min(10, 'transaction_hash must be at least 10 characters')
  .max(255, 'transaction_hash must be at most 255 characters')
  .refine((val) => val.startsWith('0x'), {
    message: 'transaction_hash must start with "0x"',
  });

/**
 * amount field rules:
 *   - Required number (not a string)
 *   - Must be greater than 0 (no zero or negative deposits)
 *   - Must be finite (rejects NaN and Infinity)
 */
export const amountField = z
  .number({
    required_error: 'amount is required',
    invalid_type_error: 'amount must be a number',
  })
  .finite('amount must be a finite number')
  .positive('amount must be greater than 0');
