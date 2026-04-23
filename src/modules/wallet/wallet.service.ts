import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import prisma from '../../db/prisma.client';
import logger from '../../logger';
import type { CreateWalletInput } from './wallet.schema';

export class DuplicateWalletError extends Error {
  constructor(address: string) {
    super(`Wallet with address "${address}" already exists`);
    this.name = 'DuplicateWalletError';
  }
}

export const walletService = {
  async createWallet(input: CreateWalletInput) {
    try {
      const wallet = await prisma.wallet.create({
        data: { address: input.address },
      });

      logger.info('wallet_created', {
        walletId: wallet.id,
        address:  wallet.address,
      });

      return wallet;
    } catch (err) {
      if (err instanceof PrismaClientKnownRequestError && err.code === 'P2002') {
        logger.warn('wallet_rejected_duplicate', { address: input.address });
        throw new DuplicateWalletError(input.address);
      }
      throw err;
    }
  },

  async findByAddress(address: string) {
    return prisma.wallet.findUnique({ where: { address } });
  },
};
