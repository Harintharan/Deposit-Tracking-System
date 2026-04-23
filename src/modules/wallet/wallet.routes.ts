import { Router } from 'express';
import { walletController } from './wallet.controller';

const router = Router();

router.post('/', ...walletController.create);

export default router;
