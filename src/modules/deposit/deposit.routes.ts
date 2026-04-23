import { Router } from 'express';
import { depositController } from './deposit.controller';

const router = Router();


router.post('/', ...depositController.create);

export default router;
