import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import config from '../config/index.js';

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 8,
      select: false,
    },
    firstName: {
      type: String,
      trim: true,
    },
    lastName: {
      type: String,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    verificationToken: String,
    verificationCode: String,
    verificationCodeExpires: Date,
    resetPasswordToken: String,
    resetPasswordExpires: Date,

    subscription: {
      plan: {
        type: String,
        default: 'free',
      },
      status: {
        type: String,
        enum: ['active', 'expired', 'cancelled'],
        default: 'active',
      },
      startDate: {
        type: Date,
        default: Date.now,
      },
      endDate: Date,
      scansPerMonth: {
        type: Number,
        default: 5,
      },
      scansUsed: {
        type: Number,
        default: 0,
      },
      lastResetDate: {
        type: Date,
        default: Date.now,
      },
      renewalCount: {
        type: Number,
        default: 0,
      },
      lastRenewedAt: {
        type: Date,
        default: null,
      },
      isRenewed: {
        type: Boolean,
        default: false,
      },
    },

    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },

    // Referral / Parrainage System
    referralCode: {
      type: String,
      unique: true,
      sparse: true,
      uppercase: true,
    },
    referredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    referral: {
      enabled: { type: Boolean, default: false }, // Activated by Admin
      commissionRate: { type: Number, default: 20 }, // 20%
      balance: { type: Number, default: 0 }, // Solde disponible en FCFA
      totalEarned: { type: Number, default: 0 },
      totalWithdrawn: { type: Number, default: 0 },
    },

    // VIP Partnership Program (Accès à vie + Commission mensuelle configurable)
    partnership: {
      isActive: { type: Boolean, default: false },
      status: {
        type: String,
        enum: ['none', 'pending_form', 'active', 'excluded', 'disabled'],
        default: 'none',
      },
      joinedAt: { type: Date, default: null },
      lifetimeAccess: { type: Boolean, default: false },
      formSubmitted: { type: Boolean, default: false },
      formSubmittedAt: { type: Date, default: null },
      fullName: { type: String, default: '' },
      email: { type: String, default: '' },
      phone: { type: String, default: '' },
      signatureDataUrl: { type: String, default: '' },
      signatureName: { type: String, default: '' },
      signedAt: { type: Date, default: null },
      signedTermsSnapshot: { type: String, default: '' },
      paymentRef: { type: String, default: '' },
      paidAmount: { type: Number, default: 0 },
      balance: { type: Number, default: 0 },
      totalEarned: { type: Number, default: 0 },
      totalWithdrawn: { type: Number, default: 0 },
      lastAffiliateAt: { type: Date, default: null },
      excludedReason: { type: String, default: '' },
      excludedAt: { type: Date, default: null },
    },

    // Anti-Abuse device & IP tracking
    registrationIp: { type: String, default: '' },
    deviceFingerprint: { type: String, default: '' },

    // Live presence & online tracking (updated via PageTracker & heartbeat)
    lastSeenAt: { type: Date, default: null },
    lastActivePath: { type: String, default: '' },
    lastActiveFeature: { type: String, default: '' },
    lastDeviceType: { type: String, default: 'desktop' },

    // Free-trial tracking (per-user custom days, expiration & anti-abuse)
    trial: {
      startedAt: Date,
      endsAt: Date,
      days: { type: Number, default: 0 },
      appliedFor: String, // plan id the trial was applied to
      isActive: { type: Boolean, default: false },
      isUsed: { type: Boolean, default: false },
    },

    // Daily Backtesting session tracking (enforces 10 sessions/day on Free Plan)
    // and cumulative drawing tools counter (enforces 30 lifetime placements on Free Plan, never decremented on delete)
    backtestUsage: {
      dateKey: { type: String, default: '' }, // YYYY-MM-DD (UTC)
      sessionsToday: { type: Number, default: 0 },
      drawingToolsUsed: { type: Number, default: 0 },
    },

    // Trading preferences — personalize AI Trading Assistant responses.
    preferences: {
      level: {
        type: String,
        enum: ['beginner', 'intermediate', 'expert'],
        default: 'intermediate',
      },
      // Favorite methodology (can be any system, admin, or custom strategy key).
      favoriteStrategy: {
        type: String,
        default: 'smc',
      },
      customStrategyName: { type: String, default: '' },
      customStrategy: { type: String, default: '' }, // injected into the AI prompt and robot scanner
      customTradingPlan: { type: String, default: '' }, // detailed personal trading plan & execution guidelines
      favoriteSession: { type: String, default: 'London' }, // target trading session
      opportunityEmailAlerts: { type: Boolean, default: true }, // receive high-probability setups by email when active
      minOpportunityConfidence: { type: Number, min: 70, max: 100, default: 80 }, // filter for email dispatch
      riskPercent: { type: Number, min: 0.1, max: 100, default: 1 },
      minRiskReward: { type: Number, min: 0.5, max: 20, default: 3 }, // e.g. 3 → require 1:3 by default
      favoriteMarkets: { type: [String], default: [] }, // starred favorite trading symbols/pairs
      favoriteTimeframes: { type: [String], default: [] }, // ['H1','H4']
      language: { type: String, enum: ['fr', 'en'], default: 'fr' },
      backtestDrawings: { type: [mongoose.Schema.Types.Mixed], default: [] },
      chartLayouts: { type: [mongoose.Schema.Types.Mixed], default: [] },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes (email already indexed via `unique: true` on the field)
userSchema.index({ 'subscription.plan': 1 });
userSchema.index({ createdAt: -1 });
userSchema.index({ registrationIp: 1 });
userSchema.index({ deviceFingerprint: 1 });
userSchema.index({ lastSeenAt: -1 });

export const FREE_PLAN_LIMITS = {
  maxScans: 10,
  maxSavedStrategies: 1,
  maxBacktestSessionsPerDay: 10,
  maxDrawingTools: 30,
};

/**
 * Live Free Plan limits — reads admin-configured overrides from `config.freePlan`
 * so any admin change takes effect immediately across all users.
 */
export const getFreePlanLimits = () => {
  const fp = config.freePlan || {};
  const toNonNegInt = (val, fallback) => {
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
  };
  return {
    maxScans: toNonNegInt(fp.maxScans, FREE_PLAN_LIMITS.maxScans),
    maxSavedStrategies: toNonNegInt(fp.maxSavedStrategies, FREE_PLAN_LIMITS.maxSavedStrategies),
    maxBacktestSessionsPerDay: toNonNegInt(fp.maxBacktestSessionsPerDay, FREE_PLAN_LIMITS.maxBacktestSessionsPerDay),
    maxDrawingTools: toNonNegInt(fp.maxDrawingTools, FREE_PLAN_LIMITS.maxDrawingTools),
  };
};

const getUtcDateKey = (date = new Date()) => date.toISOString().slice(0, 10);

// Virtual: scans remaining (unlimited for full-access/paid/trial, live admin cap for Free Plan)
userSchema.virtual('subscription.scansRemaining').get(function () {
  if (typeof this.hasFullAccess === 'function' && this.hasFullAccess()) {
    return Infinity;
  }
  const limits = getFreePlanLimits();
  return Math.max(0, limits.maxScans - (this.subscription?.scansUsed || 0));
});

// Hash password and ensure referral code before saving
userSchema.pre('save', async function (next) {
  if (!this.referralCode) {
    this.referralCode = (this.firstName ? this.firstName.slice(0, 3).toUpperCase() : 'TRD') + crypto.randomBytes(3).toString('hex').toUpperCase();
  }
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Compare password method
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Check and reset monthly scans if needed
userSchema.methods.checkAndResetMonthlyScans = function () {
  const now = new Date();
  const lastReset = this.subscription.lastResetDate;
  const daysSinceReset = (now - lastReset) / (1000 * 60 * 60 * 24);

  if (daysSinceReset >= 30) {
    this.subscription.scansUsed = 0;
    this.subscription.lastResetDate = now;
    return true;
  }
  return false;
};

// Check whether user has full access (Admin, Lifetime Partner, Active Paid Plan, or Active Free Trial)
userSchema.methods.hasFullAccess = function () {
  if (this.role === 'admin') return true;

  if (this.partnership?.isActive && this.partnership?.status === 'active' && this.partnership?.lifetimeAccess) {
    return true;
  }

  const freeTrialGloballyEnabled = config.features?.freeTrialEnabled !== false;
  if (freeTrialGloballyEnabled && this.trial?.isActive && this.trial?.endsAt && new Date() < new Date(this.trial.endsAt)) {
    return true;
  }

  const plan = this.subscription?.plan || 'free';
  if (plan === 'free') return false;

  // If trial was active on a paid plan ID and global free trial was disabled, ensure user actually paid beyond trial end
  if (
    !freeTrialGloballyEnabled &&
    this.trial?.isActive &&
    (!this.subscription?.endDate ||
      (this.trial?.endsAt && new Date(this.subscription.endDate).getTime() <= new Date(this.trial.endsAt).getTime()))
  ) {
    return false;
  }

  if (this.subscription?.status !== 'active') return false;
  if (this.subscription?.endDate && new Date() > new Date(this.subscription.endDate)) return false;

  return true;
};

userSchema.methods.isFreePlan = function () {
  return !this.hasFullAccess();
};

userSchema.methods.getPlanCapabilities = function () {
  const fullAccess = this.hasFullAccess();
  const freeTrialGloballyEnabled = config.features?.freeTrialEnabled !== false;
  const hasActiveTrial = Boolean(
    freeTrialGloballyEnabled &&
      this.trial?.isActive &&
      this.trial?.endsAt &&
      new Date() < new Date(this.trial.endsAt)
  );
  const today = getUtcDateKey();
  const sessionsToday = this.backtestUsage?.dateKey === today ? Number(this.backtestUsage.sessionsToday || 0) : 0;
  const drawingToolsUsed = Number(this.backtestUsage?.drawingToolsUsed || 0);
  const scansUsed = Number(this.subscription?.scansUsed || 0);
  const limits = getFreePlanLimits();

  return {
    tier: fullAccess ? (hasActiveTrial ? 'trial' : 'paid') : 'free',
    isFreePlan: !fullAccess,
    hasFullAccess: fullAccess,
    hasActiveTrial,
    maxScans: fullAccess ? -1 : limits.maxScans,
    scansUsed,
    scansRemaining: fullAccess ? -1 : Math.max(0, limits.maxScans - scansUsed),
    maxSavedStrategies: fullAccess ? -1 : limits.maxSavedStrategies,
    maxBacktestSessionsPerDay: fullAccess ? -1 : limits.maxBacktestSessionsPerDay,
    backtestSessionsToday: sessionsToday,
    backtestSessionsRemaining: fullAccess
      ? -1
      : Math.max(0, limits.maxBacktestSessionsPerDay - sessionsToday),
    maxDrawingTools: fullAccess ? -1 : limits.maxDrawingTools,
    drawingToolsUsed,
    drawingToolsRemaining: fullAccess
      ? -1
      : Math.max(0, limits.maxDrawingTools - drawingToolsUsed),
    allowedFeatures: fullAccess
      ? ['all']
      : ['overview', 'backtesting', 'scanner', 'settings', 'profile', 'subscription'],
  };
};

// Check if user can scan (unlimited for full-access/paid/trial; admin-configured cap on Free Plan)
userSchema.methods.canScan = function () {
  if (this.hasFullAccess()) return true;
  return (this.subscription?.scansUsed || 0) < getFreePlanLimits().maxScans;
};

// Increment scan count for tracking
userSchema.methods.useScan = async function () {
  this.subscription.scansUsed = (this.subscription.scansUsed || 0) + 1;
  await this.save();
};

// Record one backtesting session (enforces admin-configured daily cap on Free Plan)
userSchema.methods.consumeBacktestSession = async function () {
  const today = getUtcDateKey();
  const existingToolsUsed = Number(this.backtestUsage?.drawingToolsUsed || 0);
  if (!this.backtestUsage || this.backtestUsage.dateKey !== today) {
    this.backtestUsage = {
      dateKey: today,
      sessionsToday: 0,
      drawingToolsUsed: existingToolsUsed,
    };
  }

  if (!this.hasFullAccess() && this.backtestUsage.sessionsToday >= getFreePlanLimits().maxBacktestSessionsPerDay) {
    return { allowed: false, capabilities: this.getPlanCapabilities() };
  }

  this.backtestUsage.sessionsToday += 1;
  await this.save();
  return { allowed: true, capabilities: this.getPlanCapabilities() };
};

// Record one chart drawing tool placement (enforces admin-configured cumulative cap on Free Plan — never decremented on delete)
userSchema.methods.consumeDrawingTool = async function () {
  const today = getUtcDateKey();
  if (!this.backtestUsage) {
    this.backtestUsage = { dateKey: today, sessionsToday: 0, drawingToolsUsed: 0 };
  }
  const currentUsed = Number(this.backtestUsage.drawingToolsUsed || 0);

  if (!this.hasFullAccess() && currentUsed >= getFreePlanLimits().maxDrawingTools) {
    return { allowed: false, capabilities: this.getPlanCapabilities() };
  }

  this.backtestUsage.drawingToolsUsed = currentUsed + 1;
  await this.save();
  return { allowed: true, capabilities: this.getPlanCapabilities() };
};

// Remove sensitive data from JSON output
userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.verificationToken;
  delete obj.verificationCode;
  delete obj.verificationCodeExpires;
  delete obj.resetPasswordToken;
  delete obj.resetPasswordExpires;
  delete obj.__v;
  return obj;
};

const User = mongoose.model('User', userSchema);

export default User;
