import { Router } from 'express';
import * as journalController from '../controllers/journalController.js';
import { protect, requireFullAccess } from '../middleware/auth.js';

const router = Router();

router.use(protect, requireFullAccess);

router.get('/', journalController.listJournalEntries);
router.post('/', journalController.createJournalEntry);
router.patch('/:id', journalController.updateJournalEntry);
router.delete('/:id', journalController.deleteJournalEntry);

export default router;
