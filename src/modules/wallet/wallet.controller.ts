import { Request, Response, NextFunction } from 'express';
import { walletService, DuplicateWalletError } from './wallet.service';
import { CreateWalletSchema } from './wallet.schema';
import { validateBody } from '../../middleware/validate';

export const walletController = {
  create: [
    validateBody(CreateWalletSchema),

    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const wallet = await walletService.createWallet(req.body as { address: string });
        res.status(201).json({
          success: true,
          data: wallet,
        });
      } catch (err) {
        if (err instanceof DuplicateWalletError) {
          res.status(409).json({
            success: false,
            error: 'DUPLICATE_WALLET',
            message: err.message,
          });
          return;
        }
        next(err);
      }
    },
  ],
};
