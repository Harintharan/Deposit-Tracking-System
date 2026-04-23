import { z } from 'zod';
import { walletAddressField } from '../../validation/shared.validators';


export const CreateWalletSchema = z.object({
  address: walletAddressField,
});

export type CreateWalletInput = z.infer<typeof CreateWalletSchema>;
