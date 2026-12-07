import { asyncHandler, ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/response.js';
import ManagedTradingConfig from '../models/ManagedTradingConfig.js';
import BrokerAccount from '../models/BrokerAccount.js';
import ManagedOrder from '../models/ManagedOrder.js';
import Opportunity from '../models/Opportunity.js';
import { executeManagedOrder, triggerEmergencyStop, resetEmergencyStop as serviceResetEmergency } from '../services/trading/orderExecutionService.js';
import { getBrokerAdapter } from '../services/trading/brokerAdapters/BrokerAdapterFactory.js';
import { getQuote } from '../services/marketData/index.js';
import appConfig from '../config/index.js';
import logger from '../config/logger.js';

/**
 * GET /api/v1/managed-trading/config
 */
export const getConfig = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  let config = await ManagedTradingConfig.findOne({ userId }).populate('activeBrokerAccountId');
  if (!config) {
    config = await ManagedTradingConfig.create({ userId });
  }
  config.ensureDailyMetricsReset();
  await config.save();

  return sendSuccess(res, 200, { config });
});

/**
 * PUT /api/v1/managed-trading/config
 * Update risk limits & preferences.
 * Cannot enable 'automated' mode through simple PUT — requires /activate-automation.
 */
export const updateConfig = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const body = req.body || {};

  let config = await ManagedTradingConfig.findOne({ userId });
  if (!config) {
    config = await ManagedTradingConfig.create({ userId });
  }

  // Prevent activating automated mode via simple PUT
  if (body.operatingMode === 'automated' && config.operatingMode !== 'automated') {
    if (!config.explicitAuthorization?.confirmed) {
      throw ApiError.badRequest(
        'L\'activation du mode automatisé requiert une confirmation explicite via l\'écran d\'autorisation préalable.'
      );
    }
  }

  const allowedFields = [
    'activeBrokerAccountId',
    'operatingMode',
    'maxRiskPerTradePercent',
    'maxRiskPerTradeAmount',
    'maxDailyLossPercent',
    'maxDailyLossAmount',
    'maxDrawdownPercent',
    'maxOpenPositions',
    'maxOrdersPerDay',
    'maxAllowedSlippagePercent',
    'allowedMarkets',
    'allowedSymbols',
    'allowedStrategies',
    'minConfidenceScore',
    'minRiskReward',
    'tradingHours',
    'onDisconnectBehavior',
  ];

  for (const field of allowedFields) {
    if (body[field] !== undefined) {
      config[field] = body[field];
    }
  }

  await config.save();
  return sendSuccess(res, 200, { config, message: 'Configuration mise à jour avec succès.' });
});

/**
 * POST /api/v1/managed-trading/activate-automation
 * Explicit Authorization Flow: Requires acknowledgement of risks and explicit confirmation.
 */
export const activateAutomation = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { acknowledgedRisks, brokerAccountId } = req.body || {};

  if (!acknowledgedRisks) {
    throw ApiError.badRequest(
      'Vous devez obligatoirement accepter et reconnaître les risques liés à l\'automatisation des ordres.'
    );
  }

  let config = await ManagedTradingConfig.findOne({ userId });
  if (!config) {
    config = await ManagedTradingConfig.create({ userId });
  }

  // Verify broker account is selected and has trade permission
  const accountId = brokerAccountId || config.activeBrokerAccountId;
  if (!accountId) {
    throw ApiError.badRequest('Veuillez sélectionner un compte broker valide avant d\'activer l\'automatisation.');
  }

  const brokerAccount = await BrokerAccount.findById(accountId);
  if (!brokerAccount) {
    throw ApiError.notFound('Compte broker introuvable.');
  }

  if (brokerAccount.accountType !== 'paper' && !brokerAccount.isTradeAuthorized) {
    throw ApiError.forbidden(
      'Ce compte broker ne dispose pas des droits de passage d\'ordres (permission "trade" manquante).'
    );
  }

  config.activeBrokerAccountId = brokerAccount._id;
  config.operatingMode = 'automated';
  config.isEmergencyStopped = false;
  config.emergencyStoppedAt = null;
  config.emergencyStopReason = '';
  config.explicitAuthorization = {
    confirmed: true,
    confirmedAt: new Date(),
    confirmedIp: req.ip || req.connection?.remoteAddress || '',
    acknowledgedRisks: true,
  };

  await config.save();

  logger.info(`AUTOMATED TRADING ACTIVATED for user ${userId} on account ${brokerAccount.accountName}`);
  return sendSuccess(res, 200, {
    config,
    message: 'Trading automatisé autorisé avec succès. Vos règles de gestion du risque sont actives.',
  });
});

/**
 * POST /api/v1/managed-trading/emergency-stop
 * Instant Emergency Kill Switch.
 */
export const emergencyStop = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const reason = req.body?.reason || 'Déclenchement manuel de l\'arrêt d\'urgence par l\'utilisateur';

  const updatedConfig = await triggerEmergencyStop(userId, reason);

  return sendSuccess(res, 200, {
    config: updatedConfig,
    message: 'ARRÊT D\'URGENCE ACTIVÉ : Tout passage d\'ordre automatique est immédiatement suspendu.',
  });
});

/**
 * POST /api/v1/managed-trading/emergency-stop/reset
 */
export const resetEmergency = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const updatedConfig = await serviceResetEmergency(userId);

  return sendSuccess(res, 200, {
    config: updatedConfig,
    message: 'Arrêt d\'urgence réinitialisé. Le système est en mode Analyse Uniquement.',
  });
});

/**
 * POST /api/v1/managed-trading/broker-accounts
 * Connect and validate a broker account.
 */
export const connectBrokerAccount = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const {
    broker,
    accountName,
    accountId,
    appId,
    token,
    secret,
    accountType = 'demo',
    platform,
    server,
  } = req.body || {};

  if (!broker || !accountName) {
    throw ApiError.badRequest('Le nom du broker et le libellé du compte sont obligatoires.');
  }

  const explicitAccountId =
    accountId && !['DEFAULT', 'ACCOUNT-1'].includes(String(accountId).trim())
      ? String(accountId).trim()
      : null;

  const adapter = getBrokerAdapter(broker);
  const resolvedAppId = String(
    appId ||
    appConfig.brokers?.deriv?.appId ||
    process.env.DERIV_APP_ID ||
    '35abxETTpVErJ5gtPy1IL'
  ).trim();

  // Validate credentials with the broker adapter
  const validation = await adapter.validatePermissions({
    accountId: explicitAccountId || 'DEFAULT',
    accountName: String(accountName).trim(),
    appId: resolvedAppId,
    token: String(token || '').trim(),
    secret: String(secret || '').trim(),
    accountType,
    brokerPlatform: String(platform || '').trim().toLowerCase(),
    brokerServer: String(server || '').trim(),
    currency: req.body?.currency || 'USD',
    balance: req.body?.balance || 10000,
  });

  if (!validation.success) {
    throw ApiError.badRequest(`Échec de validation auprès du courtier : ${validation.error}`);
  }

  // Build deduplicated list of accounts to upsert (allows single token to expose both Demo & Real)
  const rawAccountsList =
    !explicitAccountId && Array.isArray(validation.accounts) && validation.accounts.length > 0
      ? validation.accounts
      : [
          {
            accountId: validation.accountId,
            appId: validation.appId,
            accountType: validation.accountType || accountType,
            currency: validation.currency || 'USD',
            balance: validation.balance ?? 0,
            equity: validation.equity ?? validation.balance ?? 0,
            canTrade: Boolean(validation.canTrade),
            permissions: validation.permissions || ['read'],
          },
        ];

  const dedupedAccounts = [];
  const seenAccountIds = new Set();
  for (const item of rawAccountsList) {
    const idStr = String(item.accountId || '').trim();
    if (!idStr || seenAccountIds.has(idStr)) continue;
    seenAccountIds.add(idStr);
    dedupedAccounts.push(item);
  }

  const typeCounts = dedupedAccounts.reduce((accMap, item) => {
    const t = item.accountType === 'real' ? 'real' : item.accountType === 'paper' ? 'paper' : 'demo';
    accMap[t] = (accMap[t] || 0) + 1;
    return accMap;
  }, {});

  const buildAccountLabel = (item) => {
    const baseName = String(accountName).trim();
    if (dedupedAccounts.length <= 1) return baseName;
    const normType = item.accountType === 'real' ? 'real' : item.accountType === 'paper' ? 'paper' : 'demo';
    const modeTag = normType === 'real' ? 'Réel' : normType === 'paper' ? 'Simulation' : 'Démo';
    const cleanedBase = baseName.replace(/\s*\((démo|demo|réel|real|simulation)\)\s*$/i, '').trim() || baseName;
    const duplicateOfType = (typeCounts[normType] || 0) > 1;
    const suffix = duplicateOfType ? `${modeTag} · ${item.currency || item.accountId}` : modeTag;
    return `${cleanedBase} (${suffix})`;
  };

  const savedAccounts = [];
  for (const item of dedupedAccounts) {
    let accDoc = await BrokerAccount.findOne({ userId, broker, accountId: item.accountId });
    if (!accDoc) {
      accDoc = new BrokerAccount({
        userId,
        broker,
        accountId: item.accountId,
      });
    }

    const numericBalance = Number.isFinite(Number(item.balance)) ? Number(item.balance) : 0;
    const numericEquity = Number.isFinite(Number(item.equity)) ? Number(item.equity) : numericBalance;

    accDoc.accountName = buildAccountLabel(item);
    accDoc.appId = item.appId || validation.appId || resolvedAppId || accDoc.appId || '';
    accDoc.brokerPlatform = item.brokerPlatform || validation.brokerPlatform || String(platform || '').trim().toLowerCase() || accDoc.brokerPlatform || '';
    accDoc.brokerServer = item.brokerServer || validation.brokerServer || String(server || '').trim() || accDoc.brokerServer || '';
    accDoc.metaApiAccountId = item.metaApiAccountId || validation.metaApiAccountId || accDoc.metaApiAccountId || '';
    accDoc.metaApiRegion = item.metaApiRegion || validation.metaApiRegion || accDoc.metaApiRegion || '';
    accDoc.accountType = item.accountType || validation.accountType || accountType;
    accDoc.setToken(
      String(token || (broker === 'metaapi_mt5' ? 'metaapi-managed' : 'paper-sim')).trim()
    );
    if (secret) accDoc.setSecret(secret);
    accDoc.permissions = item.permissions || validation.permissions || ['read'];
    accDoc.isTradeAuthorized = Boolean(item.canTrade ?? validation.canTrade);
    accDoc.currency = item.currency || validation.currency || 'USD';
    accDoc.balance = numericBalance;
    accDoc.equity = numericEquity;
    accDoc.connectionStatus = 'connected';
    accDoc.isActive = true;
    accDoc.lastConnectedAt = new Date();
    accDoc.lastError = '';

    await accDoc.save();
    savedAccounts.push(accDoc);
  }

  // Pick active account: prefer exact validated primary ID or requested accountType (highest balance)
  const account =
    savedAccounts.find((a) => a.accountId === validation.accountId) ||
    savedAccounts
      .filter((a) => a.accountType === accountType)
      .sort((a, b) => Number(b.balance || 0) - Number(a.balance || 0))[0] ||
    savedAccounts[0];

  // Set primary connected account as active
  let config = await ManagedTradingConfig.findOne({ userId });
  if (!config) {
    config = await ManagedTradingConfig.create({ userId });
  }
  config.activeBrokerAccountId = account._id;
  await config.save();

  logger.info(
    `Broker account(s) connected: ${broker} (${savedAccounts.map((a) => `${a.accountId}:${a.accountType}`).join(', ')}) for user ${userId}`
  );

  let message;
  if (savedAccounts.length > 1) {
    const summaryParts = savedAccounts.map(
      (a) =>
        `${a.accountType === 'real' ? 'Réel' : a.accountType === 'paper' ? 'Simulation' : 'Démo'} : ${Number(
          a.balance || 0
        ).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${a.currency || 'USD'}`
    );
    message = `${savedAccounts.length} comptes connectés (${summaryParts.join(' · ')}). Vous pouvez basculer entre Démo et Réel à tout moment.`;
  } else {
    message = account.isTradeAuthorized
      ? 'Compte courtier connecté avec autorisations de trading confirmées.'
      : 'Compte courtier connecté en LECTURE SEULE. Le trading est désactivé.';
  }

  return sendSuccess(res, 201, {
    account,
    accounts: savedAccounts,
    canTrade: account.isTradeAuthorized,
    message,
  });
});

/**
 * Shared live PnL calculator for open positions (uses Deriv live contract profit when available,
 * otherwise market quote diff). Auto-reconciles contracts already closed at broker SL/TP.
 */
const enrichOpenPositionMetrics = async (pos, accDoc = null) => {
  let currentPrice = Number(pos.executionPrice || pos.requestedPrice || pos.signalPrice || 1.0);
  let liveBrokerProfit = null;

  if (
    accDoc &&
    (accDoc.broker === 'deriv' || accDoc.broker === 'metaapi_mt5') &&
    pos.brokerPositionId &&
    accDoc.connectionStatus === 'connected'
  ) {
    try {
      const adapter = getBrokerAdapter(accDoc.broker);
      if (typeof adapter.getOpenContractSnapshot === 'function') {
        const poc = await adapter.getOpenContractSnapshot(accDoc, pos.brokerPositionId);
        if (poc) {
          if (poc.currentSpot && poc.currentSpot > 0) currentPrice = poc.currentSpot;
          if (poc.profit != null && Number.isFinite(Number(poc.profit))) {
            liveBrokerProfit = Number(poc.profit);
          }
          if (poc.isSold) {
            await ManagedOrder.updateOne(
              { _id: pos._id, status: { $in: ['FILLED', 'ACCEPTED', 'SUBMITTED'] } },
              {
                $set: {
                  status: 'CLOSED',
                  closedAt: new Date(),
                  closeReason: (liveBrokerProfit ?? 0) >= 0 ? 'take_profit' : 'stop_loss',
                  closePrice: poc.sellPrice || currentPrice,
                  realizedPnL: Number((liveBrokerProfit ?? 0).toFixed(2)),
                },
              }
            );
            return null;
          }
        }
      }
    } catch {}
  }

  if (liveBrokerProfit == null) {
    try {
      const quote = await getQuote(pos.symbol);
      if (quote?.price && Number(quote.price) > 0) {
        currentPrice = Number(quote.price);
      }
    } catch {}
  }

  const entryPrice = Number(pos.executionPrice || pos.requestedPrice || pos.signalPrice || currentPrice);
  const volume = Number(pos.volume || 1);
  const symUpper = String(pos.symbol || '').toUpperCase();
  const isForex =
    !symUpper.includes('BTC') &&
    !symUpper.includes('ETH') &&
    !symUpper.includes('VOLATILITY') &&
    !symUpper.includes('BOOM') &&
    !symUpper.includes('CRASH') &&
    pos.market === 'forex';
  const contractSize = isForex ? 100000 : 1;

  let pnl = liveBrokerProfit != null ? liveBrokerProfit : 0;
  let pnlPercent = 0;

  if (liveBrokerProfit == null && entryPrice > 0) {
    pnl = pos.direction === 'BUY'
      ? (currentPrice - entryPrice) * volume * contractSize
      : (entryPrice - currentPrice) * volume * contractSize;
  }

  if (entryPrice > 0) {
    const refDenominator = liveBrokerProfit != null && pos.volume > 0 ? Number(pos.volume) : entryPrice;
    pnlPercent = liveBrokerProfit != null
      ? (pnl / Math.max(1, refDenominator)) * 100
      : ((pos.direction === 'BUY' ? currentPrice - entryPrice : entryPrice - currentPrice) / entryPrice) * 100;
  }

  return {
    ...pos,
    currentPrice: Number(currentPrice.toFixed(currentPrice > 100 ? 2 : 5)),
    unrealizedPnL: Number(pnl.toFixed(2)),
    liveBrokerProfit,
    pnlPercent: Number(pnlPercent.toFixed(2)),
  };
};

/**
 * GET /api/v1/managed-trading/broker-accounts
 * Returns accounts with real-time equity & unrealized PnL computed from active positions.
 */
export const getBrokerAccounts = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';
  const accounts = await BrokerAccount.find({ userId })
    .select('+encryptedToken +encryptedSecret')
    .sort({ createdAt: -1 });

  // Refresh live broker balances & permissions (Deriv / Binance); bypass 15s throttle if forced, balance=0, or read-only
  await Promise.all(
    accounts.map(async (acc) => {
      if (acc.broker === 'paper' || acc.accountType === 'paper') return;
      if (acc.connectionStatus !== 'connected') return;
      const ageMs = acc.lastConnectedAt ? Date.now() - new Date(acc.lastConnectedAt).getTime() : Infinity;
      const skipThrottle = forceRefresh || Number(acc.balance || 0) === 0 || !acc.isTradeAuthorized;
      if (!skipThrottle && ageMs < 15000) return;
      try {
        const adapter = getBrokerAdapter(acc.broker);
        const snap = await adapter.getAccountSnapshot(acc);
        if (snap && snap.balance != null && Number.isFinite(Number(snap.balance))) {
          acc.balance = Number(snap.balance);
          acc.equity = Number(snap.equity ?? snap.balance);
          if (snap.currency) acc.currency = snap.currency;
          if (snap.accountType) acc.accountType = snap.accountType;
          if (snap.canTrade != null) acc.isTradeAuthorized = Boolean(snap.canTrade);
          if (Array.isArray(snap.permissions) && snap.permissions.length > 0) acc.permissions = snap.permissions;
          acc.lastConnectedAt = new Date();
          await acc.save();
        }
      } catch (err) {
        logger.warn(`Broker balance refresh skipped for ${acc.broker} (${acc.accountId}): ${err.message}`);
      }
    })
  );

  const openPositions = await ManagedOrder.find({
    userId,
    status: { $in: ['FILLED', 'ACCEPTED', 'SUBMITTED'] },
  }).lean();

  const enhancedAccounts = await Promise.all(
    accounts.map(async (accDoc) => {
      const acc = accDoc.toJSON();
      const accPositions = openPositions.filter(
        (p) => String(p.brokerAccountId) === String(acc._id)
      );

      let totalPnL = 0;
      for (const pos of accPositions) {
        const enriched = await enrichOpenPositionMetrics(pos, accDoc);
        if (enriched) totalPnL += Number(enriched.unrealizedPnL || 0);
      }

      const balance = acc.balance != null ? Number(acc.balance) : (acc.accountType === 'paper' ? 10000 : 0);
      const equity = Number((balance + totalPnL).toFixed(2));
      return {
        ...acc,
        balance,
        equity,
        unrealizedPnL: Number(totalPnL.toFixed(2)),
      };
    })
  );

  return sendSuccess(res, 200, { accounts: enhancedAccounts });
});

/**
 * POST /api/v1/managed-trading/broker-accounts/:id/select
 */
export const selectBrokerAccount = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { id } = req.params;
  const account = await BrokerAccount.findOne({ _id: id, userId });
  if (!account) {
    throw ApiError.notFound('Compte courtier introuvable.');
  }

  let config = await ManagedTradingConfig.findOne({ userId });
  if (!config) {
    config = await ManagedTradingConfig.create({ userId });
  }
  config.activeBrokerAccountId = account._id;
  await config.save();

  return sendSuccess(res, 200, {
    config,
    activeAccount: account,
    message: `Compte ${account.accountName} activé avec succès.`,
  });
});

/**
 * DELETE /api/v1/managed-trading/broker-accounts/:id
 */
export const deleteBrokerAccount = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const account = await BrokerAccount.findOneAndDelete({ _id: req.params.id, userId });
  if (!account) {
    throw ApiError.notFound('Compte courtier introuvable.');
  }

  // If deleted account was active, clear it from config
  await ManagedTradingConfig.updateOne(
    { userId, activeBrokerAccountId: account._id },
    { $set: { activeBrokerAccountId: null, operatingMode: 'analysis_only' } }
  );

  return sendSuccess(res, 200, { message: 'Compte courtier supprimé avec succès.' });
});

/**
 * POST /api/v1/managed-trading/orders/execute-manual
 * Mode 2: Explicit single-click confirmation of a prepared trade.
 */
export const executeManualOrder = asyncHandler(async (req, res) => {
  const user = req.user;
  const {
    opportunityId,
    brokerAccountId,
    directParams,
    symbol,
    direction,
    entryPrice,
    entry,
    stopLoss,
    takeProfit,
    takeProfit1,
    comment,
  } = req.body || {};

  let opportunity = null;
  if (opportunityId) {
    opportunity = await Opportunity.findById(opportunityId);
  }

  // Support directParams passed either nested or flattened at top-level
  const resolvedDirectParams = directParams || (symbol ? {
    symbol,
    direction: direction || 'BUY',
    entry: Number(entryPrice || entry),
    stopLoss: Number(stopLoss),
    takeProfit: Number(takeProfit || takeProfit1),
    comment: comment || 'Managed Trading Order',
  } : null);

  let account = null;
  if (brokerAccountId) {
    account = await BrokerAccount.findOne({ _id: brokerAccountId, userId: user._id });
  }

  // If no specific broker was found, fall back to active paper account
  if (!account) {
    account = await BrokerAccount.findOne({ userId: user._id, broker: 'paper' });
  }

  const result = await executeManagedOrder({
    user,
    account,
    opportunity,
    executionMode: 'manual_confirmation',
    directParams: resolvedDirectParams,
  });

  if (!result.success) {
    throw ApiError.badRequest(result.rejectionReason || 'Ordre rejeté par le moteur de gestion des risques.');
  }

  return sendSuccess(res, 200, {
    order: result.order,
    message: `Ordre ${result.order.symbol} exécuté avec succès au prix de ${result.order.executionPrice}.`,
  });
});

/**
 * GET /api/v1/managed-trading/orders
 */
export const getOrders = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { status, limit = 50, page = 1 } = req.query;

  const query = { userId };
  if (status) query.status = status;

  const orders = await ManagedOrder.find(query)
    .populate('brokerAccountId', 'accountName broker accountType currency')
    .sort({ createdAt: -1 })
    .skip((Number(page) - 1) * Number(limit))
    .limit(Number(limit));

  const total = await ManagedOrder.countDocuments(query);

  return sendSuccess(res, 200, { orders, total, page: Number(page) });
});

/**
 * GET /api/v1/managed-trading/positions
 * Open positions enhanced with live market quotes and real-time PnL.
 */
export const getPositions = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const openPositions = await ManagedOrder.find({
    userId,
    status: { $in: ['FILLED', 'ACCEPTED', 'SUBMITTED'] },
  }).populate('brokerAccountId', 'accountName broker accountType currency balance equity').lean();

  const accountIds = [...new Set(openPositions.map((p) => String(p.brokerAccountId?._id || p.brokerAccountId || '')).filter(Boolean))];
  const fullAccounts = accountIds.length
    ? await BrokerAccount.find({ _id: { $in: accountIds } }).select('+encryptedToken +encryptedSecret')
    : [];
  const accountMap = new Map(fullAccounts.map((a) => [String(a._id), a]));

  const maybePositions = await Promise.all(
    openPositions.map(async (pos) => {
      const accIdStr = String(pos.brokerAccountId?._id || pos.brokerAccountId || '');
      const fullAcc = accountMap.get(accIdStr) || null;
      return enrichOpenPositionMetrics(pos, fullAcc);
    })
  );

  return sendSuccess(res, 200, { positions: maybePositions.filter(Boolean) });
});

/**
 * POST /api/v1/managed-trading/positions/:id/close
 */
export const closePosition = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const order = await ManagedOrder.findOne({ _id: req.params.id, userId });
  if (!order) {
    throw ApiError.notFound('Position introuvable.');
  }

  const account = await BrokerAccount.findById(order.brokerAccountId).select('+encryptedToken +encryptedSecret');
  let closePrice = order.executionPrice || order.requestedPrice;

  try {
    const quote = await getQuote(order.symbol);
    if (quote?.price) closePrice = Number(quote.price);
  } catch (err) {}

  const entryPrice = Number(order.executionPrice || order.requestedPrice || closePrice);
  const volume = Number(order.volume || 1);
  const symUpper = String(order.symbol || '').toUpperCase();
  const isForex =
    !symUpper.includes('BTC') &&
    !symUpper.includes('ETH') &&
    !symUpper.includes('VOLATILITY') &&
    !symUpper.includes('BOOM') &&
    !symUpper.includes('CRASH') &&
    order.market === 'forex';
  const contractSize = isForex ? 100000 : 1;
  let finalPnl = order.direction === 'BUY'
    ? (closePrice - entryPrice) * volume * contractSize
    : (entryPrice - closePrice) * volume * contractSize;

  if (account) {
    if (account.accountType === 'paper' || account.broker === 'paper') {
      account.balance = Math.max(0, Number((Number(account.balance || 10000) + finalPnl).toFixed(2)));
      account.equity = account.balance;
      await account.save();
    } else {
      const adapter = getBrokerAdapter(account.broker);
      try {
        const brokerClose = await adapter.closePosition(account, order.brokerPositionId || order.brokerOrderId);
        if (brokerClose?.realizedPnL != null && Number.isFinite(Number(brokerClose.realizedPnL))) {
          finalPnl = Number(brokerClose.realizedPnL);
        }
        if (brokerClose?.soldPrice != null && Number.isFinite(Number(brokerClose.soldPrice))) {
          closePrice = Number(brokerClose.soldPrice);
        }
        if (brokerClose?.balanceAfter != null && Number.isFinite(Number(brokerClose.balanceAfter))) {
          account.balance = Number(brokerClose.balanceAfter);
        } else {
          account.balance = Math.max(0, Number((Number(account.balance || 0) + finalPnl).toFixed(2)));
        }
        account.equity = account.balance;
        await account.save();
      } catch (err) {
        logger.warn(`Could not close on broker side: ${err.message}`);
      }
    }
  }

  if (finalPnl < 0) {
    const config = await ManagedTradingConfig.findOne({ userId });
    if (config) {
      config.ensureDailyMetricsReset();
      config.dailyMetrics.realizedLossToday = Number(
        (Number(config.dailyMetrics.realizedLossToday || 0) + Math.abs(finalPnl)).toFixed(2)
      );
      await config.save();
    }
  }

  order.status = 'CLOSED';
  order.closedAt = new Date();
  order.closeReason = 'manual_close';
  order.closePrice = Number(Number(closePrice).toFixed(closePrice > 100 ? 2 : 5));
  order.realizedPnL = Number(finalPnl.toFixed(2));
  await order.save();

  return sendSuccess(res, 200, {
    order,
    account,
    message: `Position fermée avec succès. P&L réalisé : ${finalPnl >= 0 ? '+' : ''}${finalPnl.toFixed(2)} $`,
  });
});

/**
 * POST /api/v1/managed-trading/broker-accounts/deposit-paper
 * POST /api/v1/managed-trading/broker-accounts/:id/deposit-paper
 * Recharge or reset paper/demo simulation balance.
 */
export const depositPaperBalance = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { amount = 5000, action = 'add' } = req.body || {};
  const accountId = req.params.id || req.body?.accountId;

  let account;
  if (accountId) {
    account = await BrokerAccount.findOne({ _id: accountId, userId });
  }
  if (!account) {
    account = await BrokerAccount.findOne({
      userId,
      $or: [{ broker: 'paper' }, { accountType: 'paper' }],
    });
  }

  const numAmount = Math.max(1, Number(amount) || 5000);

  if (!account) {
    account = await BrokerAccount.create({
      userId,
      broker: 'paper',
      accountName: 'Portefeuille Virtuel (Simulation)',
      accountId: `PAPER-${userId.toString().slice(-6).toUpperCase()}`,
      accountType: 'paper',
      authType: 'api_token',
      encryptedToken: 'enc:v1:paper-sim',
      permissions: ['read', 'trade'],
      isTradeAuthorized: true,
      currency: 'USD',
      balance: numAmount,
      equity: numAmount,
      connectionStatus: 'connected',
      lastConnectedAt: new Date(),
      isDefault: true,
    });

    return sendSuccess(res, 200, {
      account,
      message: `Compte simulation créé et crédité de ${account.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })} $ !`,
    });
  }

  if (action === 'set') {
    account.balance = numAmount;
    account.equity = numAmount;
  } else {
    account.balance = Math.min(10000000, (Number(account.balance) || 0) + numAmount);
    account.equity = account.balance;
  }

  await account.save();

  return sendSuccess(res, 200, {
    account,
    message: `Solde démo/simulation mis à jour avec succès : ${account.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })} $`,
  });
});
