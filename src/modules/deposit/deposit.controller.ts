import { Request, Response, NextFunction } from 'express';
import { depositService, WalletNotFoundError, DuplicateTransactionError } from './deposit.service';
import { CreateDepositSchema } from './deposit.schema';
import { validateBody } from '../../middleware/validate';


export const depositController = {
 
  create: [
    validateBody(CreateDepositSchema),

    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const body = req.body as { wallet_address: string; transaction_hash: string; amount: number };

        const result = await depositService.createDeposit(body);

        res.status(201).json({
          success: true,
          data: {
            transaction: result.transaction,
            outbox_event_id: result.outboxEvent.id,
          },
        });
      } catch (err) {
        if (err instanceof WalletNotFoundError) {
          res.status(404).json({
            success: false,
            error: 'WALLET_NOT_FOUND',
            message: err.message,
          });
          return;
        }

        if (err instanceof DuplicateTransactionError) {
          res.status(409).json({
            success: false,
            error: 'DUPLICATE_TRANSACTION',
            message: err.message,
          });
          return;
        }

        next(err);
      }
    },
  ],
};
