import { z } from 'zod';
import {
  walletAddressField,
  transactionHashField,
  amountField,
} from '../../validation/shared.validators';


export const CreateDepositSchema = z.object({
  wallet_address:    walletAddressField,
  transaction_hash:  transactionHashField,
  amount:            amountField,
});

export type CreateDepositInput = z.infer<typeof CreateDepositSchema>;
