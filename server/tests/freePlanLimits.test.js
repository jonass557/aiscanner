import { jest } from '@jest/globals';
import User, { FREE_PLAN_LIMITS } from '../src/models/User.js';
import { requireFullAccess } from '../src/middleware/auth.js';
import { FEATURE_OG_CATALOG, injectOpenGraphMeta, toAbsoluteUrl } from '../src/utils/ogMeta.js';

describe('Free Plan limits, quotas & paid/trial full access', () => {
  it('enforces 10 AI Scanner scans and 10 backtesting sessions/day on Free Plan while Paid & Trial have full access', async () => {
    const freeUser = new User({
      email: 'free@example.com',
      password: 'Password123',
      subscription: { plan: 'free', status: 'active', scansPerMonth: 10, scansUsed: 9 },
      trial: { isActive: false, isUsed: false, days: 0 },
    });
    freeUser.save = jest.fn(async () => freeUser);

    expect(freeUser.hasFullAccess()).toBe(false);
    expect(freeUser.isFreePlan()).toBe(true);
    expect(freeUser.canScan()).toBe(true);
    expect(freeUser.getPlanCapabilities().scansRemaining).toBe(1);

    // 10th scan reaches Free Plan cap -> 11th scan blocked
    freeUser.subscription.scansUsed = FREE_PLAN_LIMITS.maxScans;
    expect(freeUser.canScan()).toBe(false);
    expect(freeUser.getPlanCapabilities().scansRemaining).toBe(0);

    // Backtesting sessions: 10 allowed today, 11th rejected
    for (let i = 1; i <= 10; i += 1) {
      const r = await freeUser.consumeBacktestSession();
      expect(r.allowed).toBe(true);
      expect(r.capabilities.backtestSessionsToday).toBe(i);
    }
    const eleventh = await freeUser.consumeBacktestSession();
    expect(eleventh.allowed).toBe(false);
    expect(eleventh.capabilities.backtestSessionsRemaining).toBe(0);

    // Paid subscriber has full unlimited access
    const paidUser = new User({
      email: 'paid@example.com',
      password: 'Password123',
      subscription: {
        plan: '1mois',
        status: 'active',
        endDate: new Date(Date.now() + 30 * 86400 * 1000),
        scansPerMonth: -1,
        scansUsed: 250,
      },
      trial: { isActive: false, isUsed: true, days: 7 },
    });
    paidUser.save = jest.fn(async () => paidUser);

    expect(paidUser.hasFullAccess()).toBe(true);
    expect(paidUser.canScan()).toBe(true);
    expect(paidUser.getPlanCapabilities().maxBacktestSessionsPerDay).toBe(-1);

    // Active Free Trial also has full access
    const trialUser = new User({
      email: 'trial@example.com',
      password: 'Password123',
      subscription: { plan: '1mois', status: 'active', scansPerMonth: -1, scansUsed: 50 },
      trial: { isActive: true, isUsed: true, days: 3, endsAt: new Date(Date.now() + 2 * 86400 * 1000) },
    });
    expect(trialUser.hasFullAccess()).toBe(true);
    expect(trialUser.canScan()).toBe(true);
  });

  it('requireFullAccess blocks Free Plan users with 403 and allows Paid/Trial users', () => {
    const freeUser = new User({
      email: 'free2@example.com',
      password: 'Password123',
      subscription: { plan: 'free', status: 'active' },
    });
    const nextFree = jest.fn();
    requireFullAccess({ user: freeUser }, {}, nextFree);
    expect(nextFree).toHaveBeenCalledTimes(1);
    expect(nextFree.mock.calls[0][0]?.statusCode).toBe(403);

    const paidUser = new User({
      email: 'paid2@example.com',
      password: 'Password123',
      subscription: { plan: '2mois', status: 'active', endDate: new Date(Date.now() + 60 * 86400 * 1000) },
    });
    const nextPaid = jest.fn();
    requireFullAccess({ user: paidUser }, {}, nextPaid);
    expect(nextPaid).toHaveBeenCalledWith();
  });

  it('enforces max 1 saved personal strategy on Free Plan in createStrategy', async () => {
    jest.resetModules();
    const countDocuments = jest.fn(async () => 1);
    const create = jest.fn(async (doc) => ({ ...doc, _id: 'st1', toObject: () => doc }));

    jest.unstable_mockModule('../src/models/Strategy.js', () => ({
      default: { countDocuments, create },
    }));

    const { createStrategy } = await import('../src/controllers/strategyController.js');
    const freeUser = { _id: 'u-free', role: 'user', hasFullAccess: () => false };
    let resolveNext;
    const nextPromise = new Promise((r) => { resolveNext = r; });
    const next = jest.fn((err) => resolveNext(err));

    createStrategy(
      { user: freeUser, body: { name: 'Second Strategy', rules: 'OB + FVG' } },
      { status: jest.fn().mockReturnThis(), json: jest.fn() },
      next
    );
    const err = await nextPromise;

    expect(next).toHaveBeenCalledTimes(1);
    expect(err?.statusCode).toBe(403);
    expect(create).not.toHaveBeenCalled();
  });

  it('enforces cumulative 30 drawing tools limit on Free Plan (even if deleted or across days), while Paid/Trial remain unlimited', async () => {
    const freeUser = new User({
      email: 'draw30@example.com',
      password: 'Password123',
      subscription: { plan: 'free', status: 'active' },
      backtestUsage: { dateKey: '2026-01-01', sessionsToday: 10, drawingToolsUsed: 0 },
    });
    freeUser.save = jest.fn(async () => freeUser);

    for (let i = 1; i <= 30; i += 1) {
      const r = await freeUser.consumeDrawingTool();
      expect(r.allowed).toBe(true);
      expect(r.capabilities.drawingToolsUsed).toBe(i);
      expect(r.capabilities.drawingToolsRemaining).toBe(30 - i);
    }

    // Even if user clears all drawings and starts a new day backtest session, cumulative drawingToolsUsed stays 30!
    freeUser.preferences.backtestDrawings = [];
    const nextDaySession = await freeUser.consumeBacktestSession();
    expect(nextDaySession.allowed).toBe(true);
    expect(nextDaySession.capabilities.drawingToolsUsed).toBe(30);

    // 31st drawing tool placement MUST be blocked
    const thirtyFirst = await freeUser.consumeDrawingTool();
    expect(thirtyFirst.allowed).toBe(false);
    expect(thirtyFirst.capabilities.drawingToolsRemaining).toBe(0);

    // Paid subscriber has unlimited drawing tools even past 30
    const paidUser = new User({
      email: 'drawpaid@example.com',
      password: 'Password123',
      subscription: {
        plan: '1mois',
        status: 'active',
        endDate: new Date(Date.now() + 30 * 86400 * 1000),
      },
      backtestUsage: { dateKey: '2026-12-20', sessionsToday: 5, drawingToolsUsed: 45 },
    });
    paidUser.save = jest.fn(async () => paidUser);
    const paidRes = await paidUser.consumeDrawingTool();
    expect(paidRes.allowed).toBe(true);
    expect(paidRes.capabilities.maxDrawingTools).toBe(-1);
  });

  it('injects rich Open Graph chart preview image tags for /feature/backtesting and /share/chart/:shareId', () => {
    const baseHtml = `<!doctype html><html><head><title>Old</title><meta property="og:title" content="Old" /><meta name="description" content="Old" /></head><body></body></html>`;
    const featureOg = FEATURE_OG_CATALOG.backtesting;
    const htmlFeature = injectOpenGraphMeta(baseHtml, {
      title: featureOg.title,
      description: featureOg.description,
      image: toAbsoluteUrl(featureOg.image, 'https://chartscanner.online'),
      url: 'https://chartscanner.online/feature/backtesting',
    });

    expect(htmlFeature).toContain('property="og:image" content="https://chartscanner.online/og-backtesting.png"');
    expect(htmlFeature).toContain('name="twitter:card" content="summary_large_image"');
    expect(htmlFeature).toContain('Backtesting &amp; Replay');
    expect(htmlFeature).not.toContain('content="Old"');

    const htmlShare = injectOpenGraphMeta(baseHtml, {
      title: 'EURUSD (H4) — Analyse partagée par Alex',
      description: 'Consultez l’analyse graphique complète',
      image: toAbsoluteUrl('/uploads/shares/abc123.jpg', 'https://chartscanner.online'),
      url: 'https://chartscanner.online/share/chart/abc123',
    });
    expect(htmlShare).toContain('content="https://chartscanner.online/uploads/shares/abc123.jpg"');
    expect(htmlShare).toContain('EURUSD (H4)');
  });
});
