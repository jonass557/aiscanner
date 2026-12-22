import { asyncHandler, ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/response.js';
import { getPublicPlans, getPlanById } from '../services/planService.js';
import { logAuth } from '../services/logService.js';
import config from '../config/index.js';

/**
 * GET /users/plans  (public)
 * Returns the ACTIVE plan catalog (DB-backed) for the pricing page.
 */
export const getPlans = asyncHandler(async (req, res) => {
  const plans = await getPublicPlans();
  return sendSuccess(res, { data: { plans } });
});

/**
 * PATCH /users/profile
 */
export const updateProfile = asyncHandler(async (req, res) => {
  const { firstName, lastName } = req.body;
  const user = req.user;
  if (firstName !== undefined) user.firstName = firstName;
  if (lastName !== undefined) user.lastName = lastName;
  await user.save();
  return sendSuccess(res, { message: 'Profile updated.', data: { user } });
});

/**
 * PATCH /users/password
 */
export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await req.user.constructor.findById(req.user._id).select('+password');

  if (!(await user.comparePassword(currentPassword))) {
    throw ApiError.badRequest('Current password is incorrect.');
  }
  user.password = newPassword;
  await user.save();
  await logAuth('change_password', { message: 'Password changed', userId: user._id, ip: req.ip });
  return sendSuccess(res, { message: 'Password changed successfully.' });
});

/**
 * POST /users/subscription
 * Changes the current user's plan. In production this is gated behind SebPay
 * payment (see paymentController); this endpoint applies free plans directly
 * and honors a plan's free trial when enabled by the admin.
 */
export const changeSubscription = asyncHandler(async (req, res) => {
  const { plan } = req.body;
  const planDef = await getPlanById(plan, { activeOnly: true });
  if (!planDef) throw ApiError.badRequest('Invalid or inactive plan.');

  const user = req.user;

  // Paid plans must go through Mobile Money payment unless global free trial is enabled
  // AND the user has not already used a free trial.
  const freeTrialGloballyEnabled = config.features?.freeTrialEnabled !== false;
  const trialAvailable = Boolean(
    freeTrialGloballyEnabled &&
    planDef.trial?.enabled &&
    !user.trial?.startedAt &&
    user.trial?.appliedFor !== plan
  );
  if (planDef.price > 0 && !trialAvailable) {
    throw ApiError.badRequest('Ce plan est payant. Utilisez le paiement Mobile Money pour y souscrire.');
  }

  user.subscription.plan = plan;
  user.subscription.status = 'active';
  user.subscription.scansPerMonth = plan === 'free' ? 10 : planDef.scansPerMonth;
  user.subscription.startDate = new Date();
  if (plan === 'free') {
    user.subscription.endDate = null;
  } else {
    const end = new Date();
    // Trial → end at trial length; otherwise a month.
    if (trialAvailable) {
      const days = Math.max(1, Number(planDef.trial?.days || config.features?.freeTrialDays || 7));
      end.setDate(end.getDate() + days);
      user.trial = {
        startedAt: new Date(),
        endsAt: end,
        days,
        appliedFor: plan,
        isActive: true,
        isUsed: true,
      };
    } else {
      end.setMonth(end.getMonth() + 1);
    }
    user.subscription.endDate = end;
  }
  await user.save();

  await logAuth('change_subscription', {
    message: `Subscribed to ${planDef.name}${trialAvailable ? ' (free trial)' : ''}`,
    userId: user._id,
  });

  return sendSuccess(res, {
    message: trialAvailable
      ? `Essai gratuit de ${planDef.trial.days} jours activé pour ${planDef.name}.`
      : `Abonnement changé vers ${planDef.name}.`,
    data: { user, capabilities: user.getPlanCapabilities() },
  });
});

/**
 * POST /users/backtest-session
 * Records a backtesting session start and enforces the 10 sessions/day quota on Free Plan.
 */
export const recordBacktestSession = asyncHandler(async (req, res) => {
  const result = await req.user.consumeBacktestSession();
  if (!result.allowed) {
    throw ApiError.forbidden(
      'Limite atteinte : 10 sessions de backtesting par jour pour le Plan Gratuit. Passez à un plan payant pour un accès illimité.'
    );
  }
  return sendSuccess(res, {
    message: 'Session de backtesting enregistrée.',
    data: { capabilities: result.capabilities },
  });
});

/**
 * POST /users/drawing-tool-use
 * Records a chart drawing tool placement and enforces the 30 lifetime cumulative quota on Free Plan
 * (deleting drawings never restores this quota).
 */
export const recordDrawingToolUse = asyncHandler(async (req, res) => {
  const result = await req.user.consumeDrawingTool();
  if (!result.allowed) {
    throw ApiError.forbidden(
      'Limite atteinte : 30 outils de tracé utilisés sur le Plan Gratuit (supprimés ou non). Passez à un plan payant pour utiliser tous les outils sans aucune limite.'
    );
  }
  return sendSuccess(res, {
    message: 'Outil graphique enregistré.',
    data: { capabilities: result.capabilities },
  });
});

/**
 * GET /users/preferences
 * Returns the current user's trading preferences (with schema defaults).
 */
export const getPreferences = asyncHandler(async (req, res) => {
  return sendSuccess(res, { data: { preferences: req.user.preferences || {} } });
});

// Whitelist of updatable preference keys, with light coercion/validation.
const PREFERENCE_FIELDS = {
  level: (v) => (['beginner', 'intermediate', 'expert'].includes(v) ? v : undefined),
  favoriteStrategy: (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined),
  customStrategyName: (v) => (typeof v === 'string' ? v.trim().slice(0, 120) : undefined),
  customStrategy: (v) => (typeof v === 'string' ? v.slice(0, 3000) : undefined),
  customTradingPlan: (v) => (typeof v === 'string' ? v.slice(0, 4000) : undefined),
  favoriteSession: (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 40) : undefined),
  opportunityEmailAlerts: (v) => (typeof v === 'boolean' ? v : Boolean(v)),
  minOpportunityConfidence: (v) => (Number.isFinite(+v) ? Math.min(100, Math.max(70, +v)) : undefined),
  riskPercent: (v) => (Number.isFinite(+v) ? Math.min(100, Math.max(0.1, +v)) : undefined),
  minRiskReward: (v) => {
    if (v == null || v === '') return undefined;
    const raw = String(v).trim().replace(/^1\s*:\s*/i, '').replace(',', '.');
    const num = parseFloat(raw);
    return Number.isFinite(num) ? Math.min(20, Math.max(0.5, num)) : undefined;
  },
  favoriteMarkets: (v) => (Array.isArray(v) ? v.map((s) => String(s).trim().slice(0, 60)).filter(Boolean).slice(0, 60) : undefined),
  favoriteTimeframes: (v) => (Array.isArray(v) ? v.map(String).slice(0, 20) : undefined),
  language: (v) => (['fr', 'en'].includes(v) ? v : undefined),
  backtestDrawings: (v) => (Array.isArray(v) ? v.slice(0, 300) : undefined),
  chartLayouts: (v) => (Array.isArray(v) ? v.slice(0, 30) : undefined),
};

/**
 * PATCH /users/preferences
 * Merges validated preference fields into the user's profile.
 */
export const updatePreferences = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user.preferences) user.preferences = {};

  for (const [key, coerce] of Object.entries(PREFERENCE_FIELDS)) {
    if (req.body[key] !== undefined) {
      const value = coerce(req.body[key]);
      if (value !== undefined) user.preferences[key] = value;
    }
  }

  await user.save();
  return sendSuccess(res, { message: 'Preferences updated.', data: { preferences: user.preferences } });
});
