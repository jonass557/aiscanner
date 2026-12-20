import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import * as shareController from '../controllers/shareController.js';

const router = Router();

router.post('/chart', protect, shareController.createChartShare);
router.get('/chart/:shareId', shareController.getChartShare);

export default router;
