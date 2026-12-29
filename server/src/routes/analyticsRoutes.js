import { Router } from 'express';
import { trackPageView, heartbeat, getAdminAnalytics } from '../controllers/analyticsController.js';
import { protect, requireAdmin, optionalAuth } from '../middleware/auth.js';

const router = Router();

// Track page view (public or authenticated)
router.post('/track', optionalAuth, trackPageView);

// Authenticated live presence heartbeat
router.post('/heartbeat', protect, heartbeat);

// Admin analytics dashboard (includes online users + per-user daily activity)
router.get('/admin', protect, requireAdmin, getAdminAnalytics);

export default router;
