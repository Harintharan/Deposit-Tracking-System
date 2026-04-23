import { Router } from 'express';
import walletRoutes from '../modules/wallet/wallet.routes';
import depositRoutes from '../modules/deposit/deposit.routes';

const router = Router();


router.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});


router.use('/wallets', walletRoutes);
router.use('/deposits', depositRoutes);

export default router;
