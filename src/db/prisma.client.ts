import { PrismaClient } from '@prisma/client';

declare global {
  var __prisma: PrismaClient | undefined;
}

// ── Prisma Client ─────────────────────────────────────────────────────────
//
// Both 'error' and 'warn' are set to emit:'event' (NOT 'stdout') so that
// Prisma never writes raw stack traces or internal messages to the console.
//
// We handle all meaningful error cases (P2002, wallet not found, etc.)
// ourselves in the service layer with clean business-level log messages.
// Any unhandled Prisma errors bubble up to the global errorHandler which
// logs only the error message — never the full Prisma stack trace.
const prisma: PrismaClient =
  global.__prisma ??
  new PrismaClient({
    log: [
      { level: 'error', emit: 'event' },
      { level: 'warn',  emit: 'event' },
    ],
  });

// Attach no-op listeners so Node doesn't warn about unhandled EventEmitter events.
// We intentionally suppress these — business errors are logged in service layer.
(prisma as any).$on('error', () => {});
(prisma as any).$on('warn',  () => {});

if (process.env.NODE_ENV === 'development') {
  global.__prisma = prisma;
}

export default prisma;
