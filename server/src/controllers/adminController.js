import { asyncHandler, ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/response.js';
import User from '../models/User.js';
import Analysis from '../models/Analysis.js';
import Log from '../models/Log.js';
import Plan from '../models/Plan.js';
import { PLANS } from '../config/plans.js';
import { logAdmin } from '../services/logService.js';
import config from '../config/index.js';
import * as settingsService from '../services/settings/settingsService.js';
import { normalizeGeminiModel } from '../services/ai/GeminiProvider.js';
import {
  sendAdminBroadcastEmail,
  sendAccountActivatedByAdminEmail,
} from '../services/emailService.js';

/**
 * GET /admin/stats
 * Global platform statistics for the admin dashboard.
 */
export const getAdminStats = asyncHandler(async (req, res) => {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const [
    totalUsers,
    verifiedUsers,
    totalScans,
    scansToday,
    scansThisMonth,
    usersByPlan,
    scansByDecision,
    recentUsers,
    totalRenewals,
    recentRenewals,
    qualityByProvider,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ isVerified: true }),
    Analysis.countDocuments(),
    Analysis.countDocuments({ createdAt: { $gte: startOfDay } }),
    Analysis.countDocuments({ createdAt: { $gte: startOfMonth } }),
    User.aggregate([{ $group: { _id: '$subscription.plan', count: { $sum: 1 } } }]),
    Analysis.aggregate([{ $group: { _id: '$decision', count: { $sum: 1 } } }]),
    User.find().sort({ createdAt: -1 }).limit(5).lean(),
    User.countDocuments({ 'subscription.renewalCount': { $gt: 0 } }),
    User.find({ 'subscription.renewalCount': { $gt: 0 } }).sort({ 'subscription.lastRenewedAt': -1 }).limit(5).lean(),
    // Quality feedback loop (Engine 5): 👍/👎 counts + avg confidence per
    // vision provider / engine version, so admins can compare model quality.
    Analysis.aggregate([
      { $match: { visionProvider: { $ne: null } } },
      {
        $group: {
          _id: { provider: '$visionProvider', model: '$visionModel', engineVersion: '$engineVersion' },
          total: { $sum: 1 },
          up: { $sum: { $cond: [{ $eq: ['$feedback.rating', 'up'] }, 1, 0] } },
          down: { $sum: { $cond: [{ $eq: ['$feedback.rating', 'down'] }, 1, 0] } },
          avgConfidence: { $avg: '$confidenceScore' },
        },
      },
      { $sort: { total: -1 } },
    ]),
  ]);

  // Estimated monthly revenue from active paid plans.
  const planCounts = usersByPlan.reduce((acc, p) => ({ ...acc, [p._id]: p.count }), {});
  const estimatedRevenue =
    (planCounts.pro || 0) * PLANS.pro.price + (planCounts.premium || 0) * PLANS.premium.price;

  return sendSuccess(res, {
    data: {
      users: { total: totalUsers, verified: verifiedUsers, byPlan: planCounts },
      scans: {
        total: totalScans,
        today: scansToday,
        thisMonth: scansThisMonth,
        byDecision: scansByDecision.reduce((acc, d) => ({ ...acc, [d._id]: d.count }), {}),
      },
      revenue: { estimatedMonthly: estimatedRevenue, currency: 'USD' },
      recentUsers,
      renewals: { total: totalRenewals, recent: recentRenewals },
      quality: qualityByProvider.map((q) => ({
        provider: q._id.provider,
        model: q._id.model,
        engineVersion: q._id.engineVersion,
        total: q.total,
        up: q.up,
        down: q.down,
        rated: q.up + q.down,
        satisfaction: q.up + q.down > 0 ? Math.round((q.up / (q.up + q.down)) * 100) : null,
        avgConfidence: q.avgConfidence != null ? Math.round(q.avgConfidence) : null,
      })),
    },
  });
});

/**
 * GET /admin/users
 * Paginated user list with search.
 */
export const listUsers = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, parseInt(req.query.limit, 10) || 20);
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.query.search) {
    filter.$or = [
      { email: new RegExp(req.query.search, 'i') },
      { firstName: new RegExp(req.query.search, 'i') },
      { lastName: new RegExp(req.query.search, 'i') },
    ];
  }
  if (req.query.plan) filter['subscription.plan'] = req.query.plan;
  if (req.query.role) filter.role = req.query.role;
  if (req.query.isVerified === 'true') filter.isVerified = true;
  else if (req.query.isVerified === 'false') filter.isVerified = { $ne: true };
  if (req.query.online === 'true') {
    filter.lastSeenAt = { $gte: new Date(Date.now() - 5 * 60 * 1000) };
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    data: { users },
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

/**
 * GET /admin/users/:id
 */
export const getUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).lean();
  if (!user) throw ApiError.notFound('User not found.');
  const scanCount = await Analysis.countDocuments({ userId: user._id });
  return sendSuccess(res, { data: { user, scanCount } });
});

/**
 * PATCH /admin/users/:id
 * Update a user's plan, status, role, or scan credits. The admin can assign
 * ANY plan (including paid ones) freely — this is an admin override.
 */
export const updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found.');

  const { plan, status, role, scansPerMonth, addCredits, isVerified, trialDays, extendTrialDays, subscriptionEndDate, referralEnabled, commissionRate, disableSubscription, reactivateSubscription } = req.body;

  if (disableSubscription) {
    user.subscription = user.subscription || {};
    user.subscription.plan = 'free';
    user.subscription.status = 'expired';
    user.subscription.endDate = null;
    user.subscription.scansPerMonth = 0;
    user.trial = user.trial || {};
    user.trial.isActive = false;
    user.trial.endsAt = null;
    if (user.partnership?.isActive) {
      user.partnership.isActive = false;
      user.partnership.status = 'suspended';
      user.partnership.lifetimeAccess = false;
    }
  }

  if (reactivateSubscription) {
    user.subscription = user.subscription || {};
    const targetPlanId = (plan && plan !== 'free') ? plan : (user.subscription.plan && user.subscription.plan !== 'free' ? user.subscription.plan : '1mois');
    user.subscription.plan = targetPlanId;
    user.subscription.status = 'active';
    user.subscription.scansPerMonth = -1;
    user.subscription.startDate = new Date();
    const end = new Date();
    if (targetPlanId === '1an') end.setMonth(end.getMonth() + 12);
    else if (targetPlanId === '6mois') end.setMonth(end.getMonth() + 6);
    else if (targetPlanId === '2mois') end.setMonth(end.getMonth() + 2);
    else end.setMonth(end.getMonth() + 1);
    user.subscription.endDate = end;
    if (user.trial) user.trial.isActive = false;
  }

  if (plan) {
    if (plan === 'partner_lifetime') {
      user.partnership = user.partnership || {};
      user.partnership.isActive = true;
      user.partnership.status = 'active';
      user.partnership.lifetimeAccess = true;
      if (!user.partnership.joinedAt) user.partnership.joinedAt = new Date();
      user.partnership.excludedAt = null;
      user.partnership.excludedReason = '';
      user.subscription.plan = 'partner_lifetime';
      user.subscription.scansPerMonth = -1;
      user.subscription.status = 'active';
      user.subscription.startDate = new Date();
      user.subscription.endDate = null;
      if (user.trial) user.trial.isActive = false;
    } else if (plan === 'free') {
      user.subscription.plan = 'free';
      user.subscription.scansPerMonth = 0;
      user.subscription.status = status || 'active';
    } else {
      // Admin override: allow assigning any plan from Plan collection, active or not.
      const planDoc = await Plan.findOne({ id: plan }).lean();
      if (!planDoc) throw ApiError.badRequest('Invalid plan.');
      user.subscription.plan = planDoc.id;
      user.subscription.scansPerMonth = planDoc.scansPerMonth ?? -1;
      user.subscription.status = 'active';
      user.subscription.startDate = new Date();
      const end = new Date();
      if (planDoc.durationDays && Number(planDoc.durationDays) > 0) {
        end.setDate(end.getDate() + Number(planDoc.durationDays));
      } else {
        end.setMonth(end.getMonth() + Number(planDoc.promo?.durationMonths || 1));
      }
      user.subscription.endDate = end;
      if (user.trial) user.trial.isActive = false;
    }
  }
  if (status) user.subscription.status = status;
  if (role) user.role = role;
  if (typeof scansPerMonth === 'number') user.subscription.scansPerMonth = -1;
  if (typeof addCredits === 'number') {
    // Grant credits by reducing scansUsed (never below 0).
    user.subscription.scansUsed = Math.max(0, user.subscription.scansUsed - addCredits);
  }
  const wasVerifiedBefore = Boolean(user.isVerified);
  if (typeof isVerified === 'boolean') {
    user.isVerified = isVerified;
    if (isVerified) {
      user.verificationCode = undefined;
      user.verificationCodeExpires = undefined;
      user.verificationToken = undefined;
    }
  }

  // Modification ou prolongation individuelle du free trial
  if (typeof trialDays === 'number') {
    user.trial = user.trial || {};
    user.trial.days = trialDays;
    user.trial.isActive = trialDays > 0 && !plan;
    if (trialDays > 0) {
      user.trial.startedAt = user.trial.startedAt || new Date();
      user.trial.endsAt = new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000);
      if (!plan) {
        user.subscription.status = 'active';
        user.subscription.endDate = user.trial.endsAt;
      }
    }
  }
  if (typeof extendTrialDays === 'number' && extendTrialDays > 0) {
    user.trial = user.trial || {};
    const baseDate = (user.trial.endsAt && new Date(user.trial.endsAt) > new Date())
      ? new Date(user.trial.endsAt)
      : new Date();
    const newEnd = new Date(baseDate.getTime() + extendTrialDays * 24 * 60 * 60 * 1000);
    user.trial.endsAt = newEnd;
    user.trial.isActive = true;
    user.trial.days = Math.max(0, Math.ceil((newEnd - (user.trial.startedAt || new Date())) / (1000 * 60 * 60 * 24)));
    user.subscription.status = 'active';
    user.subscription.endDate = newEnd;
  }
  if (subscriptionEndDate) {
    user.subscription.endDate = new Date(subscriptionEndDate);
  }

  // Referral / Parrainage management
  if (typeof referralEnabled === 'boolean') {
    user.referral = user.referral || {};
    user.referral.enabled = referralEnabled;
  }
  if (commissionRate !== undefined && !isNaN(commissionRate)) {
    user.referral = user.referral || {};
    user.referral.commissionRate = Math.max(1, Math.min(100, Number(commissionRate)));
  }
  if (user.referral?.enabled && !user.referralCode) {
    user.referralCode = (user.firstName ? user.firstName.slice(0, 3).toUpperCase() : 'TRD') + Math.random().toString(36).substring(2, 6).toUpperCase();
  }

  await user.save();

  // Auto-notify user by email when admin flips isVerified from false -> true
  if (!wasVerifiedBefore && user.isVerified) {
    sendAccountActivatedByAdminEmail(user).catch(() => {});
  }

  await logAdmin('update_user', {
    message: `Admin updated user ${user.email}`,
    userId: req.user._id,
    metadata: { targetUser: user._id, changes: req.body },
    ip: req.ip,
  });

  return sendSuccess(res, { message: 'User updated.', data: { user } });
});

/**
 * POST /admin/users/:id/verify-email
 * Manually activates/verifies a user's email when they could not receive the OTP code.
 */
export const verifyUserEmail = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found.');

  const wasVerified = Boolean(user.isVerified);
  user.isVerified = true;
  user.verificationCode = undefined;
  user.verificationCodeExpires = undefined;
  user.verificationToken = undefined;

  // If the user was stuck waiting for OTP on a free trial and hasn't used any scan yet,
  // refresh their trial window from now so they get their full trial duration.
  if (
    !wasVerified &&
    user.trial?.isActive &&
    Number(user.trial?.days) > 0 &&
    Number(user.subscription?.scansUsed || 0) === 0
  ) {
    const freshEnd = new Date(Date.now() + Number(user.trial.days) * 24 * 60 * 60 * 1000);
    user.trial.endsAt = freshEnd;
    if (user.subscription) {
      user.subscription.status = 'active';
      user.subscription.endDate = freshEnd;
    }
  }

  await user.save();

  let emailNotified = false;
  let emailError = null;
  if (!wasVerified && user.email) {
    const mailRes = await sendAccountActivatedByAdminEmail(user);
    if (mailRes && !mailRes.error) {
      emailNotified = true;
    } else {
      emailError = mailRes?.error || 'Impossible d’envoyer l’e-mail de notification';
    }
  }

  await logAdmin('verify_user_email', {
    message: `Admin manually verified email for ${user.email}${emailNotified ? ' (notification envoyée)' : ''}`,
    userId: req.user._id,
    metadata: { targetUser: user._id, email: user.email, wasVerified, emailNotified, emailError },
    ip: req.ip,
  });

  return sendSuccess(res, {
    message: wasVerified
      ? 'Cet email était déjà vérifié.'
      : emailNotified
      ? `Email activé pour ${user.email} et notification de connexion envoyée automatiquement !`
      : `Email activé pour ${user.email} (l'utilisateur peut se connecter, mais la notification email a échoué : ${emailError}).`,
    data: { user, emailNotified, emailError },
  });
});

/**
 * POST /admin/users/:id/send-email
 * Sends a direct email from the Admin Dashboard to a specific registered user's email address.
 */
export const sendEmailToUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('email firstName lastName isVerified');
  if (!user) throw ApiError.notFound('Utilisateur introuvable.');
  if (!user.email) throw ApiError.badRequest("Cet utilisateur n'a pas d'adresse email enregistrée.");

  const { subject, title, content, ctaText = '', ctaUrl = '' } = req.body || {};
  const cleanSubject = String(subject || '').trim();
  const cleanTitle = String(title || cleanSubject).trim();
  const cleanContent = String(content || '').trim();

  if (!cleanSubject) throw ApiError.badRequest("L'objet de l'email est obligatoire.");
  if (!cleanContent) throw ApiError.badRequest('Le message est obligatoire.');

  const result = await sendAdminBroadcastEmail(user, {
    subject: cleanSubject,
    title: cleanTitle,
    content: cleanContent,
    ctaText,
    ctaUrl,
  });

  if (result?.error) {
    throw ApiError.internal(`Échec de l'envoi de l'email à ${user.email} : ${result.error}`);
  }

  await logAdmin('send_user_email', {
    message: `Email direct envoyé à ${user.email} : "${cleanSubject}"`,
    userId: req.user._id,
    metadata: { targetUser: user._id, email: user.email, subject: cleanSubject },
    ip: req.ip,
  });

  return sendSuccess(res, {
    message: `Email envoyé avec succès à ${user.email}.`,
    data: { email: user.email, sent: true },
  });
});

const buildBroadcastAudienceFilter = (audience) => {
  const now = new Date();
  const base = { email: { $exists: true, $ne: '' } };
  if (audience === 'verified') return { ...base, isVerified: true };
  if (audience === 'unverified') return { ...base, isVerified: { $ne: true } };
  if (audience === 'paid') {
    return {
      ...base,
      $or: [
        { 'partnership.isActive': true, 'partnership.status': 'active', 'partnership.lifetimeAccess': true },
        { 'trial.isActive': true, 'trial.endsAt': { $gt: now } },
        {
          'subscription.plan': { $nin: ['free', '', null] },
          'subscription.status': 'active',
          $or: [{ 'subscription.endDate': null }, { 'subscription.endDate': { $gt: now } }],
        },
      ],
    };
  }
  if (audience === 'free') {
    return {
      ...base,
      $nor: [
        { 'partnership.isActive': true, 'partnership.status': 'active', 'partnership.lifetimeAccess': true },
        { 'trial.isActive': true, 'trial.endsAt': { $gt: now } },
        {
          'subscription.plan': { $nin: ['free', '', null] },
          'subscription.status': 'active',
          $or: [{ 'subscription.endDate': null }, { 'subscription.endDate': { $gt: now } }],
        },
      ],
    };
  }
  return base;
};

/**
 * GET /admin/users/broadcast-history
 * Returns live recipient counts per audience + last 15 broadcast email campaigns.
 */
export const listBroadcastHistory = asyncHandler(async (_req, res) => {
  const [allCount, verifiedCount, unverifiedCount, paidCount, freeCount, history] = await Promise.all([
    User.countDocuments(buildBroadcastAudienceFilter('all')),
    User.countDocuments(buildBroadcastAudienceFilter('verified')),
    User.countDocuments(buildBroadcastAudienceFilter('unverified')),
    User.countDocuments(buildBroadcastAudienceFilter('paid')),
    User.countDocuments(buildBroadcastAudienceFilter('free')),
    Log.find({ action: 'broadcast_email' }).sort({ createdAt: -1 }).limit(15).lean(),
  ]);

  return sendSuccess(res, {
    data: {
      counts: {
        all: allCount,
        verified: verifiedCount,
        unverified: unverifiedCount,
        paid: paidCount,
        free: freeCount,
      },
      history: history.map((h) => ({
        _id: h._id,
        createdAt: h.createdAt,
        message: h.message,
        metadata: h.metadata || {},
      })),
    },
  });
});

/**
 * POST /admin/users/broadcast-email
 * Sends an announcement / feature-update email from the Admin Dashboard to registered users
 * (or a single preview test email).
 */
export const broadcastEmailToUsers = asyncHandler(async (req, res) => {
  const {
    audience = 'all',
    subject,
    title,
    content,
    ctaText = '',
    ctaUrl = '',
    testEmail = '',
  } = req.body || {};

  const cleanSubject = String(subject || '').trim();
  const cleanTitle = String(title || cleanSubject).trim();
  const cleanContent = String(content || '').trim();

  if (!cleanSubject) throw ApiError.badRequest("L'objet de l'email est obligatoire.");
  if (!cleanContent) throw ApiError.badRequest('Le contenu du message est obligatoire.');

  let recipients = [];
  const isTest = audience === 'test' || Boolean(String(testEmail || '').trim());

  if (isTest) {
    const targetEmail = String(testEmail || req.user?.email || '').trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@')) {
      throw ApiError.badRequest('Adresse email de test invalide.');
    }
    recipients = [{ email: targetEmail, firstName: req.user?.firstName || 'Admin' }];
  } else {
    const filter = buildBroadcastAudienceFilter(audience);
    const users = await User.find(filter).select('email firstName').lean();
    const seen = new Set();
    for (const u of users) {
      const em = String(u.email || '').trim().toLowerCase();
      if (!em || !em.includes('@') || seen.has(em)) continue;
      seen.add(em);
      recipients.push({ email: em, firstName: u.firstName || '' });
    }
  }

  if (recipients.length === 0) {
    throw ApiError.badRequest('Aucun utilisateur trouvé pour cette audience.');
  }

  let sentCount = 0;
  let failedCount = 0;
  const failedEmails = [];
  const batchSize = 5;

  for (let i = 0; i < recipients.length; i += batchSize) {
    const batch = recipients.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map((recipient) =>
        sendAdminBroadcastEmail(recipient, {
          subject: cleanSubject,
          title: cleanTitle,
          content: cleanContent,
          ctaText,
          ctaUrl,
        })
      )
    );

    results.forEach((r, idx) => {
      if (r && !r.error) {
        sentCount += 1;
      } else {
        failedCount += 1;
        if (failedEmails.length < 20) {
          failedEmails.push({ email: batch[idx].email, error: r?.error || 'Erreur inconnue' });
        }
      }
    });

    if (i + batchSize < recipients.length) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  if (!isTest) {
    await logAdmin('broadcast_email', {
      message: `Campagne email "${cleanSubject}" envoyée (${sentCount}/${recipients.length})`,
      userId: req.user._id,
      metadata: {
        audience,
        subject: cleanSubject,
        title: cleanTitle,
        totalRecipients: recipients.length,
        sentCount,
        failedCount,
      },
      ip: req.ip,
    });
  }

  return sendSuccess(res, {
    message: isTest
      ? `Email de test envoyé à ${recipients[0].email}.`
      : `Campagne terminée : ${sentCount} email(s) envoyé(s) sur ${recipients.length}${
          failedCount > 0 ? ` (${failedCount} échec(s))` : ''
        }.`,
    data: {
      isTest,
      audience,
      totalRecipients: recipients.length,
      sentCount,
      failedCount,
      failedEmails,
    },
  });
});

/**
 * DELETE /admin/users/:id
 */
export const deleteUser = asyncHandler(async (req, res) => {
  if (req.params.id === req.user._id.toString()) {
    throw ApiError.badRequest('You cannot delete your own admin account.');
  }
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found.');

  await Analysis.deleteMany({ userId: user._id });
  await user.deleteOne();

  await logAdmin('delete_user', {
    message: `Admin deleted user ${user.email}`,
    userId: req.user._id,
    metadata: { targetUser: user._id },
    ip: req.ip,
  });

  return sendSuccess(res, { message: 'User and their data deleted.' });
});

/**
 * GET /admin/logs
 * Filterable system logs.
 */
export const listLogs = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(200, parseInt(req.query.limit, 10) || 50);
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.query.category) filter.category = req.query.category;
  if (req.query.level) filter.level = req.query.level;

  const [logs, total] = await Promise.all([
    Log.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('userId', 'email').lean(),
    Log.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    data: { logs },
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

/**
 * GET /admin/ai-config
 * Returns current AI/vision/payment provider configuration (keys masked).
 * Reflects EFFECTIVE values (DB overrides via settingsService, else env).
 */
export const getAIConfig = asyncHandler(async (req, res) => {
  const mask = (key) => (key ? `${'*'.repeat(8)}${key.slice(-4)}` : null);
  const val = (k) => settingsService.getValue(k);
  return sendSuccess(res, {
    data: {
      activeProvider: val('ai.provider') || config.ai.provider,
      activeVisionProvider: val('vision.provider') || config.vision.provider,
      activePaymentProvider: val('payments.provider') || config.payments.provider,
      providers: {
        openai: { model: val('ai.openai.model'), configured: Boolean(val('ai.openai.apiKey')), keyPreview: mask(val('ai.openai.apiKey')) },
        claude: { model: val('ai.claude.model'), configured: Boolean(val('ai.claude.apiKey')), keyPreview: mask(val('ai.claude.apiKey')) },
        gemini: { model: val('ai.gemini.model'), configured: Boolean(val('ai.gemini.apiKey')), keyPreview: mask(val('ai.gemini.apiKey')) },
        nvidia: { model: val('ai.nvidia.model'), configured: Boolean(val('ai.nvidia.apiKey')), keyPreview: mask(val('ai.nvidia.apiKey')) },
      },
      payments: {
        sebpay: { configured: Boolean(val('payments.sebpay.secretKey')), keyPreview: mask(val('payments.sebpay.secretKey')) },
        ikeepay: {
          configured: Boolean(val('payments.ikeepay.secretKey') || config.payments.ikeepay?.secretKey),
          publicKeyPreview: mask(val('payments.ikeepay.publicKey')),
          secretKeyPreview: mask(val('payments.ikeepay.secretKey') || config.payments.ikeepay?.secretKey),
          mobileMoneyEnabled: val('payments.ikeepay.mobileMoneyEnabled') !== false,
        },
      },
      brokers: {
        deriv: {
          appId: val('brokers.deriv.appId') || config.brokers?.deriv?.appId || '35abxETTpVErJ5gtPy1IL',
        },
        metaapi: {
          configured: Boolean(val('brokers.metaapi.token') || config.brokers?.metaapi?.token),
          tokenPreview: mask(val('brokers.metaapi.token') || config.brokers?.metaapi?.token),
        },
      },
    },
  });
});

/**
 * GET /admin/settings
 * Grouped, client-safe view of all editable settings. Secrets are masked and
 * never returned in clear.
 */
export const getSettings = asyncHandler(async (req, res) => {
  return sendSuccess(res, { data: { settings: settingsService.getPublicSettings() } });
});

/**
 * PUT /admin/settings
 * Upsert a batch of settings: body = { settings: [{ key, value }, ...] }.
 * Only whitelisted keys (settingsService.SETTING_DEFS) are accepted; unknown
 * keys are rejected. Secrets are encrypted at rest by the service.
 */
export const updateSettings = asyncHandler(async (req, res) => {
  const entries = Array.isArray(req.body.settings) ? req.body.settings : [];
  if (!entries.length) throw ApiError.badRequest('No settings provided.');

  const allowed = new Set(settingsService.SETTING_DEFS.map((d) => d.key));
  const invalid = entries.filter((e) => !e || !allowed.has(e.key));
  if (invalid.length) {
    throw ApiError.badRequest(`Unknown setting key(s): ${invalid.map((e) => e?.key).join(', ')}`);
  }

  await settingsService.setMany(entries, req.user._id);

  await logAdmin('update_settings', {
    message: `Admin updated ${entries.length} setting(s)`,
    userId: req.user._id,
    // Never log secret values — only which keys changed.
    metadata: { keys: entries.map((e) => e.key) },
    ip: req.ip,
  });

  return sendSuccess(res, {
    message: 'Settings updated.',
    data: { settings: settingsService.getPublicSettings() },
  });
});

/**
 * POST /admin/settings/test-provider
 * Best-effort connectivity check for a provider using its EFFECTIVE key.
 * body = { provider: 'openai'|'claude'|'gemini'|'nvidia' }.
 * Returns { ok, message } without exposing the key.
 */
export const testProvider = asyncHandler(async (req, res) => {
  const provider = String(req.body.provider || '').toLowerCase();

  if (provider === 'metaapi') {
    const token =
      (typeof req.body.apiKey === 'string' && req.body.apiKey.trim()) ||
      settingsService.getValue('brokers.metaapi.token') ||
      config.brokers?.metaapi?.token ||
      '';
    if (!token.trim()) {
      return sendSuccess(res, { data: { ok: false, message: 'Aucun token API MetaApi configuré.' } });
    }
    try {
      const r = await fetch('https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai/users/current/accounts', {
        method: 'GET',
        headers: { Accept: 'application/json', 'auth-token': token.trim() },
        signal: AbortSignal.timeout(10000),
      });
      if (r.ok) {
        const list = await r.json();
        const count = Array.isArray(list) ? list.length : 0;
        return sendSuccess(res, {
          data: {
            ok: true,
            message: `Connexion MetaApi réussie ! Token valide (${count} compte(s) MT4/MT5 provisionné(s)).`,
          },
        });
      }
      return sendSuccess(res, {
        data: {
          ok: false,
          message:
            r.status === 401 || r.status === 403
              ? 'Token MetaApi refusé (401/403). Vérifiez que le token API est valide sur app.metaapi.cloud.'
              : `MetaApi a retourné HTTP ${r.status}.`,
        },
      });
    } catch (err) {
      return sendSuccess(res, { data: { ok: false, message: `Erreur réseau MetaApi : ${err.message}` } });
    }
  }

  if (provider === 'ikeepay') {
    const secretKey = settingsService.getValue('payments.ikeepay.secretKey') || config.payments.ikeepay?.secretKey;
    if (!secretKey || !secretKey.trim()) {
      return sendSuccess(res, { data: { ok: false, message: 'Aucune clé secrète iKeePay H2H (x-api-key) configurée.' } });
    }
    let ok = false;
    let message = '';
    try {
      const baseUrl = (settingsService.getValue('payments.ikeepay.baseUrl') || config.payments.ikeepay?.baseUrl || 'https://api.ikeepay.com').replace(/\/$/, '');
      const r = await fetch(`${baseUrl}/h2h-verify/ping_test_ref`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'x-api-key': secretKey.trim(),
        },
        signal: AbortSignal.timeout(8000),
      });
      ok = r.status !== 401 && r.status !== 403;
      message = ok
        ? `Connexion iKeePay H2H validée (HTTP ${r.status}). Passerelle Payin/Payout prête.`
        : `iKeePay H2H a retourné une erreur d'authentification HTTP ${r.status}. Vérifiez votre clé secrète (x-api-key).`;
    } catch (err) {
      if (publicKey.startsWith('pk_live_') || publicKey.startsWith('pk_test_')) {
        ok = true;
        message = `Clé iKeePay au format valide (${publicKey.slice(0, 10)}...). Prête pour l'inline checkout.`;
      } else {
        ok = false;
        message = `Test iKeePay: ${err.message}`;
      }
    }
    return sendSuccess(res, { data: { ok, message } });
  }

  const rawApiKey = typeof req.body.apiKey === 'string' && req.body.apiKey.trim()
    ? req.body.apiKey.trim()
    : String(settingsService.getValue(`ai.${provider}.apiKey`) || '').trim();
  if (!rawApiKey) {
    return sendSuccess(res, { data: { ok: false, message: 'Aucune clé API configurée pour ce fournisseur. Collez votre clé puis réessayez.' } });
  }
  const apiKey = rawApiKey;

  let ok = false;
  let message = '';
  try {
    if (provider === 'openai' || provider === 'nvidia') {
      const baseUrl = provider === 'nvidia' ? settingsService.getValue('ai.nvidia.baseUrl') : 'https://api.openai.com/v1';
      const r = await fetch(`${baseUrl}/models`, { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(12000) });
      ok = r.ok;
      message = r.ok ? 'Connexion réussie ! Clé valide.' : `Le fournisseur a retourné HTTP ${r.status}.`;
    } else if (provider === 'claude') {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: req.body.model || settingsService.getValue('ai.claude.model') || 'claude-3-haiku-20240307', max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] }),
        signal: AbortSignal.timeout(12000),
      });
      ok = r.status !== 401 && r.status !== 403;
      message = ok ? 'Connexion réussie ! Clé Anthropic acceptée.' : 'Échec d’authentification (clé invalide).';
    } else if (provider === 'gemini') {
      const t0 = Date.now();
      const selectedModel = normalizeGeminiModel(
        req.body.model || settingsService.getValue('ai.gemini.model') || 'gemini-3.8-flash'
      );

      // Step 1: validate API key against /v1beta/models
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
        headers: { 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(12000),
      });
      if (!r.ok) {
        const errBody = await r.json().catch(() => ({}));
        const detail = errBody?.error?.message || `HTTP ${r.status}`;
        ok = false;
        message = `Échec Gemini (HTTP ${r.status}) : ${detail}`;
      } else {
        const modelsPayload = await r.json().catch(() => ({}));
        // Step 2: test real generateContent call directly on the selected model (never fallback to deprecated 2.5)
        const testEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent`;
        const genRes = await fetch(testEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }],
            generationConfig: { maxOutputTokens: 4, temperature: 0 },
          }),
          signal: AbortSignal.timeout(15000),
        });
        const latency = Date.now() - t0;
        if (genRes.ok) {
          ok = true;
          // Persist tested model & key immediately across the whole platform
          if (req.body.persistOnSuccess !== false) {
            const updates = [{ key: 'ai.gemini.model', value: selectedModel }];
            if (typeof req.body.apiKey === 'string' && req.body.apiKey.trim()) {
              updates.push({ key: 'ai.gemini.apiKey', value: req.body.apiKey.trim() });
            }
            await settingsService.setMany(updates, req.user._id);
          }
          message = `Connexion réussie (${latency}ms) ! Clé Gemini valide · Modèle ${selectedModel} opérationnel et activé sur toute la plateforme.`;
        } else {
          const genErr = await genRes.json().catch(() => ({}));
          const detail = genErr?.error?.message || `HTTP ${genRes.status}`;
          const recentAvailable = (modelsPayload?.models || [])
            .map((m) => String(m.name || '').replace(/^models\//, ''))
            .filter((name) => /^gemini-(4|3\.)/i.test(name))
            .slice(0, 6);
          const hint = recentAvailable.length
            ? ` Modèles récents disponibles sur votre clé : ${recentAvailable.join(', ')}.`
            : '';
          ok = false;
          message = `Clé reconnue mais échec sur le modèle ${selectedModel} (HTTP ${genRes.status}) : ${detail}${hint}`;
        }
      }
    } else {
      throw ApiError.badRequest('Unknown provider.');
    }
  } catch (err) {
    ok = false;
    message = `Échec de connexion : ${err.message}`;
  }

  return sendSuccess(res, {
    data: {
      ok,
      message,
      model: provider === 'gemini'
        ? normalizeGeminiModel(req.body.model || settingsService.getValue('ai.gemini.model'))
        : undefined,
    },
  });
});
