import prisma from '../../db/prisma.client';

export const outboxRepository = {
  async fetchPendingBatch(batchSize: number) {
    const now = new Date();
    return prisma.outbox.findMany({
      where: {
        status: 'PENDING',
        OR: [
          { nextRetryAt: null },
          { nextRetryAt: { lte: now } },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: batchSize,
    });
  },

  async markDone(id: number) {
    return prisma.outbox.update({
      where: { id },
      data: { status: 'DONE' },
    });
  },

  async scheduleRetry(id: number, retryCount: number, nextRetryAt: Date) {
    return prisma.outbox.update({
      where: { id },
      data: { retryCount, nextRetryAt },
    });
  },

  async markFailed(id: number, retryCount: number) {
    return prisma.outbox.update({
      where: { id },
      data: { status: 'FAILED', retryCount },
    });
  },
};
