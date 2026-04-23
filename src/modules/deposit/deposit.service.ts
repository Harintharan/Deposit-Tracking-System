import { Prisma } from '@prisma/client';
import { PrismaClientKnownRequestError, Decimal } from '@prisma/client/runtime/library';
import prisma from '../../db/prisma.client';
import logger from '../../logger';
import type { CreateDepositInput } from './deposit.schema';


export class WalletNotFoundError extends Error {
  constructor(address: string) {
    super(`Wallet with address "${address}" not found`);
    this.name = 'WalletNotFoundError';
  }
}

export class DuplicateTransactionError extends Error {
  constructor(hash: string) {
    super(`Transaction with hash "${hash}" already exists`);
    this.name = 'DuplicateTransactionError';
  }
}


export const depositService = {

  async createDeposit(input: CreateDepositInput) {
    
    const wallet = await prisma.wallet.findUnique({
      where: { address: input.wallet_address },
    });

    if (!wallet) {
      throw new WalletNotFoundError(input.wallet_address);
    }

   
    try {
      const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
       
        const transaction = await tx.transaction.create({
          data: {
            walletId: wallet.id,
            transactionHash: input.transaction_hash,
            amount: new Decimal(input.amount),
          },
        });

        
        const outboxEvent = await tx.outbox.create({
          data: {
            eventType: 'DEPOSIT_RECEIVED',
            payload: {
              transaction_id: transaction.id,
              wallet_id: wallet.id,
              wallet_address: input.wallet_address,
              transaction_hash: input.transaction_hash,
              amount: input.amount,
            },
            status: 'PENDING',
          },
        });

        return { transaction, outboxEvent };
      });

      logger.info('deposit_accepted', {
        tx:     input.transaction_hash,
        wallet: input.wallet_address,
        amount: input.amount,
        event:  result.outboxEvent.id,
      });

      return result;
    } catch (err) {
      
      if (err instanceof PrismaClientKnownRequestError && err.code === 'P2002') {
        logger.warn('deposit_rejected_duplicate', { tx: input.transaction_hash });
        throw new DuplicateTransactionError(input.transaction_hash);
      }
      throw err;
    }
  },
};
