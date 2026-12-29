import AnalyticsEvent from '../models/AnalyticsEvent.js';
import User from '../models/User.js';
import { asyncHandler } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/response.js';

const ONLINE_WINDOW_MS = 5 * 60 * 1000; // 5 minutes active window = "En ligne"

const PATH_FEATURE_MAP = {
  '/dashboard': 'Dashboard Accueil',
  '/dashboard/scanner': 'AI Scanner',
  '/dashboard/chart-vision': 'Chart Vision',
  '/dashboard/assistant': 'AI Trading Assistant',
  '/dashboard/opportunities': 'Robot (Opportunités)',
  '/dashboard/managed-trading': 'AI Managed Trading',
  '/dashboard/delegate': 'Trading Delegate',
  '/dashboard/backtesting': 'Backtesting & Orderflow Studio',
  '/dashboard/mentor': 'IA Mentor',
  '/dashboard/multi-timeframe': 'Multi-Timeframe Analysis',
  '/dashboard/journal': 'Journal de Trading',
  '/dashboard/trade-validator': 'Validateur de Trade',
  '/dashboard/calculator': 'Calculateur de Position',
  '/dashboard/economic-news': 'Actualités Économiques',
  '/dashboard/voice-assistant': 'Assistant Vocal',
  '/dashboard/subscription': 'Abonnements & Plans',
  '/dashboard/partner': 'Espace Partenaire VIP',
  '/dashboard/referral': 'Parrainage',
  '/dashboard/history': 'Historique des Analyses',
  '/dashboard/profile': 'Profil Utilisateur',
  '/dashboard/settings': 'Paramètres',
  '/': "Page d'accueil (Landing)",
  '/tools': 'Catalogue des Outils',
  '/plans': 'Page Tarifs & Plans',
  '/feature': 'Lien Fonctionnalité Partagée',
  '/share/chart': 'Analyse Graphique Partagée',
  '/login': 'Connexion',
  '/register': 'Inscription',
};

const resolveFeatureName = (path = '') => {
  if (PATH_FEATURE_MAP[path]) return PATH_FEATURE_MAP[path];
  // Check longer prefixes first so '/dashboard/backtesting' matches before '/dashboard'
  const sortedPrefixes = Object.keys(PATH_FEATURE_MAP).sort((a, b) => b.length - a.length);
  for (const prefix of sortedPrefixes) {
    if (prefix !== '/' && path.startsWith(prefix)) return PATH_FEATURE_MAP[prefix];
  }
  return path.startsWith('/admin') ? 'Administration' : 'Autre Page';
};

const detectDevice = (ua = '') => {
  const s = ua.toLowerCase();
  if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(s)) return 'tablet';
  if (/Mobile|iP(hone|od)|Android|BlackBerry|IEMobile|Kindle|NetFront|Silk-Accelerated|(hpw|web)OS|Fennec|Minimo|Opera M(obi|ini)|Blazer|Dolfin|Dolphin|Skyfire|Zune/i.test(s)) {
    return 'mobile';
  }
  return 'desktop';
};

const touchUserPresence = (userId, { path, featureName, deviceType }) => {
  if (!userId) return;
  User.updateOne(
    { _id: userId },
    {
      $set: {
        lastSeenAt: new Date(),
        lastActivePath: String(path || '').slice(0, 120),
        lastActiveFeature: String(featureName || '').slice(0, 80),
        lastDeviceType: deviceType || 'desktop',
      },
    }
  ).catch(() => {});
};

/**
 * POST /api/v1/analytics/track
 * Ingests a page view event and refreshes live user presence when authenticated.
 */
export const trackPageView = asyncHandler(async (req, res) => {
  const { path, featureName, deviceType } = req.body || {};
  if (!path || typeof path !== 'string') {
    return sendSuccess(res, { data: { tracked: false } });
  }

  const rawUa = req.headers['user-agent'] || '';
  const detectedDevice = deviceType || detectDevice(rawUa);
  const clientIp = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || req.ip || '').split(',')[0].trim();
  const effectiveFeature = featureName || resolveFeatureName(path);

  AnalyticsEvent.create({
    path: path.slice(0, 100),
    featureName: effectiveFeature.slice(0, 80),
    userId: req.user?._id || null,
    ip: clientIp.slice(0, 45),
    deviceType: detectedDevice,
    userAgent: rawUa.slice(0, 200),
  }).catch(() => {});

  if (req.user?._id) {
    touchUserPresence(req.user._id, {
      path,
      featureName: effectiveFeature,
      deviceType: detectedDevice,
    });
  }

  return sendSuccess(res, { data: { tracked: true } });
});

/**
 * POST /api/v1/analytics/heartbeat (authenticated)
 * Lightweight live presence ping (every ~45s) so Admin can see who is online right now
 * without artificially inflating page-view counts.
 */
export const heartbeat = asyncHandler(async (req, res) => {
  const { path, featureName, deviceType } = req.body || {};
  const rawUa = req.headers['user-agent'] || '';
  const detectedDevice = deviceType || detectDevice(rawUa);
  const cleanPath = typeof path === 'string' ? path : '/dashboard';
  const effectiveFeature = featureName || resolveFeatureName(cleanPath);

  touchUserPresence(req.user._id, {
    path: cleanPath,
    featureName: effectiveFeature,
    deviceType: detectedDevice,
  });

  return sendSuccess(res, { data: { ok: true, serverTime: new Date().toISOString() } });
});

/**
 * GET /api/v1/analytics/admin
 * Returns top features, top pages, traffic trends, device breakdown,
 * LIVE online users, and detailed per-user daily feature activity.
 */
export const getAdminAnalytics = asyncHandler(async (req, res) => {
  const now = new Date();
  const onlineThreshold = new Date(now.getTime() - ONLINE_WINDOW_MS);

  // Support ?date=YYYY-MM-DD (defaults to today UTC/server day)
  const rawDate = String(req.query.date || '').trim();
  let startOfDay;
  let endOfDay;
  let selectedDate;
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    const [y, m, d] = rawDate.split('-').map(Number);
    startOfDay = new Date(y, m - 1, d, 0, 0, 0, 0);
    endOfDay = new Date(y, m - 1, d, 23, 59, 59, 999);
    selectedDate = rawDate;
  } else {
    startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    selectedDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  const [
    totalViews,
    todayViews,
    uniqueVisitorsToday,
    topFeaturesRaw,
    topPagesRaw,
    deviceBreakdownRaw,
    timelineRaw,
    onlineUsersRaw,
    dailyUserEventsRaw,
  ] = await Promise.all([
    AnalyticsEvent.countDocuments(),
    AnalyticsEvent.countDocuments({ createdAt: { $gte: startOfDay, $lte: endOfDay } }),
    AnalyticsEvent.distinct('ip', { createdAt: { $gte: startOfDay, $lte: endOfDay } }).then((ips) => ips.length),
    AnalyticsEvent.aggregate([
      { $match: { createdAt: { $gte: fourteenDaysAgo } } },
      { $group: { _id: '$featureName', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]),
    AnalyticsEvent.aggregate([
      { $match: { createdAt: { $gte: fourteenDaysAgo } } },
      { $group: { _id: '$path', count: { $sum: 1 }, feature: { $first: '$featureName' } } },
      { $sort: { count: -1 } },
      { $limit: 12 },
    ]),
    AnalyticsEvent.aggregate([
      { $match: { createdAt: { $gte: fourteenDaysAgo } } },
      { $group: { _id: '$deviceType', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    AnalyticsEvent.aggregate([
      { $match: { createdAt: { $gte: fourteenDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          views: { $sum: 1 },
          uniqueIps: { $addToSet: '$ip' },
        },
      },
      {
        $project: {
          date: '$_id',
          views: 1,
          uniqueVisitors: { $size: '$uniqueIps' },
        },
      },
      { $sort: { date: 1 } },
    ]),
    // Live Online Users (active within last 5 minutes)
    User.find({ lastSeenAt: { $gte: onlineThreshold } })
      .sort({ lastSeenAt: -1 })
      .limit(100)
      .select(
        'email firstName lastName phone role isVerified subscription.plan subscription.status trial.isActive lastSeenAt lastActivePath lastActiveFeature lastDeviceType'
      )
      .lean(),
    // Per-User Daily Feature Activity (selected day)
    AnalyticsEvent.aggregate([
      {
        $match: {
          userId: { $ne: null },
          createdAt: { $gte: startOfDay, $lte: endOfDay },
        },
      },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: { userId: '$userId', featureName: '$featureName' },
          path: { $first: '$path' },
          count: { $sum: 1 },
          lastVisitedAt: { $max: '$createdAt' },
          firstVisitedAt: { $min: '$createdAt' },
          deviceType: { $first: '$deviceType' },
        },
      },
      {
        $group: {
          _id: '$_id.userId',
          totalViews: { $sum: '$count' },
          lastSeenAt: { $max: '$lastVisitedAt' },
          firstSeenAt: { $min: '$firstVisitedAt' },
          devices: { $addToSet: '$deviceType' },
          features: {
            $push: {
              name: '$_id.featureName',
              path: '$path',
              count: '$count',
              lastVisitedAt: '$lastVisitedAt',
            },
          },
        },
      },
      { $sort: { lastSeenAt: -1 } },
      { $limit: 150 },
    ]),
  ]);

  // Hydrate full user info for each active user of the day
  const activeUserIds = dailyUserEventsRaw.map((row) => row._id).filter(Boolean);
  const activeUserDocs = activeUserIds.length
    ? await User.find({ _id: { $in: activeUserIds } })
        .select(
          'email firstName lastName phone role isVerified subscription.plan subscription.status trial.isActive lastSeenAt lastActiveFeature lastDeviceType createdAt'
        )
        .lean()
    : [];
  const userMap = new Map(activeUserDocs.map((u) => [String(u._id), u]));

  const dailyUserActivity = dailyUserEventsRaw
    .map((row) => {
      const u = userMap.get(String(row._id));
      if (!u) return null;
      const isOnline = Boolean(u.lastSeenAt && new Date(u.lastSeenAt).getTime() >= onlineThreshold.getTime());
      const sortedFeatures = (row.features || []).sort(
        (a, b) => new Date(b.lastVisitedAt).getTime() - new Date(a.lastVisitedAt).getTime()
      );
      return {
        userId: u._id,
        email: u.email,
        firstName: u.firstName || '',
        lastName: u.lastName || '',
        phone: u.phone || '',
        role: u.role || 'user',
        isVerified: Boolean(u.isVerified),
        plan: u.subscription?.plan || 'free',
        subscriptionStatus: u.subscription?.status || 'active',
        isTrialActive: Boolean(u.trial?.isActive),
        isOnline,
        totalViews: row.totalViews,
        firstSeenAt: row.firstSeenAt,
        lastSeenAt: row.lastSeenAt,
        currentFeature: u.lastActiveFeature || sortedFeatures[0]?.name || '',
        devices: row.devices || [],
        features: sortedFeatures,
      };
    })
    .filter(Boolean);

  const onlineUsers = onlineUsersRaw.map((u) => ({
    _id: u._id,
    email: u.email,
    firstName: u.firstName || '',
    lastName: u.lastName || '',
    phone: u.phone || '',
    role: u.role || 'user',
    isVerified: Boolean(u.isVerified),
    plan: u.subscription?.plan || 'free',
    subscriptionStatus: u.subscription?.status || 'active',
    isTrialActive: Boolean(u.trial?.isActive),
    lastSeenAt: u.lastSeenAt,
    lastActivePath: u.lastActivePath || '/dashboard',
    lastActiveFeature: u.lastActiveFeature || resolveFeatureName(u.lastActivePath || '/dashboard'),
    lastDeviceType: u.lastDeviceType || 'desktop',
  }));

  const totalPeriodFeatures = topFeaturesRaw.reduce((sum, item) => sum + item.count, 0) || 1;
  const topFeatures = topFeaturesRaw.map((f) => ({
    name: f._id || 'Autre',
    count: f.count,
    percentage: Math.round((f.count / totalPeriodFeatures) * 100),
  }));

  const topPages = topPagesRaw.map((p) => ({
    path: p._id || '/',
    feature: p.feature || resolveFeatureName(p._id),
    count: p.count,
  }));

  const totalDevices = deviceBreakdownRaw.reduce((sum, d) => sum + d.count, 0) || 1;
  const devices = deviceBreakdownRaw.map((d) => ({
    type: d._id || 'desktop',
    count: d.count,
    percentage: Math.round((d.count / totalDevices) * 100),
  }));

  return sendSuccess(res, {
    data: {
      selectedDate,
      summary: {
        totalViews,
        todayViews,
        uniqueVisitorsToday,
        onlineUsersCount: onlineUsers.length,
        activeLoggedUsersToday: dailyUserActivity.length,
      },
      onlineUsers,
      dailyUserActivity,
      topFeatures,
      topPages,
      devices,
      timeline: timelineRaw,
    },
  });
});
