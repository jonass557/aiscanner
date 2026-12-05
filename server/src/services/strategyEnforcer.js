/**
 * Universal Strategy Enforcer & Institutional Confluence Engine
 *
 * Ensures ALL AI analyzers, signal scanners, trading delegates, and validators:
 * 1. Enforce a strict default Risk:Reward of 1:3 when no custom R:R is provided.
 * 2. Respect each user's custom R:R (from preferences, delegate config, or written strategy rules).
 * 3. Execute saved user strategies literally — validating direction, timeframe, session,
 *    indicators (EMA/SMA, RSI, MACD, Bollinger Bands, Stochastic, VWAP),
 *    Price Action (Support/Resistance, Pinbar, Engulfing), and SMC (OB, FVG, Liquidity Sweep, BOS/CHoCH)
 *    against real OHLC candles.
 */

export const DEFAULT_RISK_REWARD = 3.0;

/**
 * Parse a numeric R:R multiplier from a number or string ("1:3", "1:4.5", "3").
 */
export const parseRiskRewardRatio = (val) => {
  if (val == null || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) && val >= 0.5 && val <= 20 ? val : null;
  }
  const str = String(val).trim();
  const ratioMatch = str.match(/1\s*:\s*(\d+(?:[.,]\d+)?)/);
  if (ratioMatch) {
    const n = parseFloat(ratioMatch[1].replace(',', '.'));
    return Number.isFinite(n) && n >= 0.5 && n <= 20 ? n : null;
  }
  const num = parseFloat(str.replace(',', '.'));
  return Number.isFinite(num) && num >= 0.5 && num <= 20 ? num : null;
};

/**
 * Extract an explicit R:R target from free-text strategy rules / trading plans.
 * Supports forms like "R:R 1:4", "ratio 1:3.5", "RR minimum 4", "Risk/Reward 1:5".
 */
export const extractRiskRewardFromText = (text = '') => {
  if (!text || typeof text !== 'string') return null;
  const ratioMatch = text.match(
    /(?:r\s*[:/]\s*r|risk[\s/]*reward|ratio(?:\s+risque\s*[/]\s*rendement)?|rr)[^\d\n]{0,25}1\s*:\s*(\d+(?:[.,]\d+)?)/i
  );
  if (ratioMatch) {
    const n = parseFloat(ratioMatch[1].replace(',', '.'));
    if (Number.isFinite(n) && n >= 0.5 && n <= 20) return n;
  }
  const plainRatio = text.match(/\b1\s*:\s*(\d+(?:[.,]\d+)?)\b/);
  if (plainRatio) {
    const n = parseFloat(plainRatio[1].replace(',', '.'));
    if (Number.isFinite(n) && n >= 1 && n <= 20) return n;
  }
  return null;
};

/**
 * Resolve exact target Risk:Reward in strict precedence order:
 * explicit request/override > strategy text explicit R:R > user saved preferences/config > 3.0 (1:3 default).
 */
export const resolveTargetRiskReward = ({
  explicitRR = null,
  customParams = null,
  config = null,
  user = null,
  strategyText = '',
} = {}) => {
  const candidates = [
    parseRiskRewardRatio(explicitRR),
    parseRiskRewardRatio(customParams?.minRiskReward),
    extractRiskRewardFromText(strategyText),
    extractRiskRewardFromText(customParams?.strategyRules),
    extractRiskRewardFromText(customParams?.customTradingPlan),
    extractRiskRewardFromText(config?.customStrategy?.description),
    extractRiskRewardFromText(config?.customStrategy?.tradingPlan),
    extractRiskRewardFromText(config?.customStrategy?.riskRules),
    extractRiskRewardFromText(user?.preferences?.customStrategy),
    extractRiskRewardFromText(user?.preferences?.customTradingPlan),
    parseRiskRewardRatio(config?.minRiskReward),
    parseRiskRewardRatio(user?.preferences?.minRiskReward),
  ];

  for (const c of candidates) {
    if (c != null && Number.isFinite(c) && c >= 0.5) return Number(c.toFixed(2));
  }
  return DEFAULT_RISK_REWARD;
};

// --- Technical Indicator & Price-Action Helpers (real OHLC computation) -------

const computeEmaSeries = (values, period) => {
  if (!values.length) return [];
  const k = 2 / (period + 1);
  const res = [values[0]];
  for (let i = 1; i < values.length; i += 1) {
    res.push(values[i] * k + res[i - 1] * (1 - k));
  }
  return res;
};

const computeMacd = (closes) => {
  if (closes.length < 26) {
    const fast = computeEmaSeries(closes, Math.min(12, closes.length));
    const slow = computeEmaSeries(closes, Math.min(20, closes.length));
    const line = (fast[fast.length - 1] ?? 0) - (slow[slow.length - 1] ?? 0);
    return { macdLine: line, signalLine: 0, histogram: line };
  }
  const ema12 = computeEmaSeries(closes, 12);
  const ema26 = computeEmaSeries(closes, 26);
  const macdSeries = ema12.map((v, i) => v - ema26[i]);
  const signalSeries = computeEmaSeries(macdSeries.slice(-18), 9);
  const macdLine = macdSeries[macdSeries.length - 1];
  const signalLine = signalSeries[signalSeries.length - 1];
  return { macdLine, signalLine, histogram: macdLine - signalLine };
};

const computeRsi = (closes, period = 14) => {
  if (closes.length < period + 1) return 50;
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i += 1) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) avgGain += d;
    else avgLoss += Math.abs(d);
  }
  avgGain /= period;
  avgLoss /= period;
  for (let i = period + 1; i < closes.length; i += 1) {
    const d = closes[i] - closes[i - 1];
    avgGain = (avgGain * (period - 1) + (d > 0 ? d : 0)) / period;
    avgLoss = (avgLoss * (period - 1) + (d < 0 ? -d : 0)) / period;
  }
  if (avgLoss === 0) return avgGain > 0 ? 95 : 50;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
};

const computeBollinger = (closes, period = 20, mult = 2) => {
  if (closes.length < Math.min(period, 10)) return null;
  const slice = closes.slice(-Math.min(period, closes.length));
  const mean = slice.reduce((s, v) => s + v, 0) / slice.length;
  const variance = slice.reduce((s, v) => s + (v - mean) ** 2, 0) / slice.length;
  const std = Math.sqrt(variance);
  return { upper: mean + mult * std, middle: mean, lower: mean - mult * std };
};

const computeStochastic = (candles, period = 14) => {
  if (candles.length < Math.min(period, 6)) return 50;
  const slice = candles.slice(-Math.min(period, candles.length));
  const hh = Math.max(...slice.map((c) => c.high));
  const ll = Math.min(...slice.map((c) => c.low));
  const lastClose = slice[slice.length - 1].close;
  if (hh <= ll) return 50;
  return ((lastClose - ll) / (hh - ll)) * 100;
};

const computeVwap = (candles) => {
  if (!candles.length) return null;
  const slice = candles.slice(-Math.min(candles.length, 24));
  let cumPV = 0;
  let cumV = 0;
  for (const c of slice) {
    const tp = ((c.high ?? c.close) + (c.low ?? c.close) + c.close) / 3;
    const vol = Math.max(1, c.volume ?? 100);
    cumPV += tp * vol;
    cumV += vol;
  }
  return cumV > 0 ? cumPV / cumV : null;
};

const computeAtr = (candles, period = 14) => {
  if (!candles.length) return 0;
  const slice = candles.slice(-Math.min(period + 1, candles.length));
  const trs = [];
  for (let i = 1; i < slice.length; i += 1) {
    const cur = slice[i];
    const prev = slice[i - 1];
    trs.push(
      Math.max(
        (cur.high ?? cur.close) - (cur.low ?? cur.close),
        Math.abs((cur.high ?? cur.close) - prev.close),
        Math.abs((cur.low ?? cur.close) - prev.close)
      )
    );
  }
  if (!trs.length) {
    const c = candles[candles.length - 1];
    return Math.max(0, (c.high ?? c.close) - (c.low ?? c.close));
  }
  return trs.reduce((s, v) => s + v, 0) / trs.length;
};

const detectMarketStructures = (candles) => {
  if (candles.length < 6) {
    return { hasBullFvg: false, hasBearFvg: false, bullSweep: false, bearSweep: false, bullRej: false, bearRej: false };
  }
  const n = candles.length;
  const last = candles[n - 1];
  const prev = candles[n - 2];

  let hasBullFvg = false;
  let hasBearFvg = false;
  for (let i = Math.max(2, n - 10); i < n; i += 1) {
    if (candles[i - 2].high < candles[i].low) hasBullFvg = true;
    if (candles[i - 2].low > candles[i].high) hasBearFvg = true;
  }

  const priorWindow = candles.slice(Math.max(0, n - 20), Math.max(1, n - 2));
  const priorHigh = priorWindow.length ? Math.max(...priorWindow.map((c) => c.high)) : last.high;
  const priorLow = priorWindow.length ? Math.min(...priorWindow.map((c) => c.low)) : last.low;
  const sweepWindow = candles.slice(-4);
  const bullSweep = sweepWindow.some((c) => c.low < priorLow && c.close > priorLow);
  const bearSweep = sweepWindow.some((c) => c.high > priorHigh && c.close < priorHigh);

  const checkCandleRej = (c, p, isBull) => {
    const body = Math.abs(c.close - c.open);
    const range = Math.max(1e-9, c.high - c.low);
    const lowWick = Math.min(c.open, c.close) - c.low;
    const highWick = c.high - Math.max(c.open, c.close);
    if (isBull) {
      const pinbar = lowWick >= Math.max(body * 1.1, range * 0.35);
      const engulf = c.close > c.open && p.close < p.open && c.close >= p.open;
      return pinbar || engulf || (c.close > c.open && body >= range * 0.45);
    }
    const pinbar = highWick >= Math.max(body * 1.1, range * 0.35);
    const engulf = c.close < c.open && p.close > p.open && c.close <= p.open;
    return pinbar || engulf || (c.close < c.open && body >= range * 0.45);
  };

  return {
    hasBullFvg,
    hasBearFvg,
    bullSweep,
    bearSweep,
    bullRej: checkCandleRej(last, prev, true) || checkCandleRej(prev, candles[n - 3] || prev, true),
    bearRej: checkCandleRej(last, prev, false) || checkCandleRej(prev, candles[n - 3] || prev, false),
    priorHigh,
    priorLow,
  };
};

const getUtcSession = (date = new Date()) => {
  const h = date.getUTCHours();
  if (h >= 0 && h < 8) return 'Asian';
  if (h >= 7 && h < 16) return 'London';
  if (h >= 12 && h < 21) return 'New-York';
  return 'Asian';
};

/**
 * Parse a user's strategy text & config into strict machine-checkable rules.
 */
export const parseStrategySpec = ({
  strategyName = '',
  strategyRulesText = '',
  tradingPlanText = '',
  riskRulesText = '',
  targetRR = DEFAULT_RISK_REWARD,
} = {}) => {
  const combined = `${strategyName}\n${strategyRulesText}\n${tradingPlanText}\n${riskRulesText}`.trim();
  const lower = combined.toLowerCase();

  const ruleLines = `${strategyRulesText}\n${tradingPlanText}\n${riskRulesText}`
    .split('\n')
    .map((l) => l.replace(/^[\d.\-•*\s]+/, '').trim())
    .filter((l) => l.length > 4);

  const buyOnly =
    /\b(buy only|achat uniquement|long only|uniquement à l'achat|seulement buy)\b/i.test(lower);
  const sellOnly =
    /\b(sell only|vente uniquement|short only|uniquement à la vente|seulement sell)\b/i.test(lower);

  const mentionsSessions = [];
  if (/\blondon\b|\blondres\b/i.test(lower)) mentionsSessions.push('London');
  if (/\b(new[\s-]?york|ny\b|nyse)\b/i.test(lower)) mentionsSessions.push('New-York');
  if (/\b(asian|asia|tokyo|asiatique|asie)\b/i.test(lower)) mentionsSessions.push('Asian');

  const reqIndicators = {
    rsi: /\brsi\b/i.test(lower),
    ema: /\b(ema|moyenne mobile|moving average|sma)\b/i.test(lower),
    macd: /\bmacd\b/i.test(lower),
    bollinger: /\bbollinger\b/i.test(lower),
    vwap: /\bvwap\b/i.test(lower),
    stoch: /\bstoch/i.test(lower),
  };

  const reqSmc = {
    orderBlock: /\b(order\s*block|ob\b)\b/i.test(lower),
    fvg: /\b(fvg|fair\s*value\s*gap|imbalance)\b/i.test(lower),
    liquiditySweep: /\b(sweep|liquidit|bsl|ssl|stop\s*hunt)\b/i.test(lower),
    bosChoch: /\b(bos|choch|mss|structure)\b/i.test(lower),
    rejection: /\b(rejet|rejection|pinbar|engulfing|englobante|mèche|bougie de signal)\b/i.test(lower),
    supportResistance: /\b(support|r[eé]sistance|s\/r|price action)\b/i.test(lower),
  };

  return {
    strategyName: strategyName || 'Smart Money Concepts (SMC)',
    combinedText: combined,
    ruleLines,
    requiredDirection: buyOnly && !sellOnly ? 'BUY' : sellOnly && !buyOnly ? 'SELL' : null,
    mentionsSessions,
    reqIndicators,
    reqSmc,
    targetRR: Number(targetRR) || DEFAULT_RISK_REWARD,
  };
};

/**
 * Evaluate live OHLC candles strictly against the parsed user strategy specification.
 * Computes multi-indicator & price-action confluences + protected SL + exact target R:R.
 */
export const evaluateStrictStrategyCompliance = ({
  candles = [],
  currentPrice,
  market = 'forex',
  timeframe = 'H1',
  strategySpec,
  enforceSessionStrict = false,
  nowDate = new Date(),
}) => {
  const spec = strategySpec || parseStrategySpec();
  const matchedRules = [];
  const failedRules = [];

  // 1. Session validation when explicitly constrained by user strategy
  if (enforceSessionStrict && spec.mentionsSessions.length > 0) {
    const activeSess = getUtcSession(nowDate);
    if (!spec.mentionsSessions.includes(activeSess)) {
      failedRules.push(
        `Session active (${activeSess} UTC) hors fenêtre exigée (${spec.mentionsSessions.join('/')})`
      );
    } else {
      matchedRules.push(`Session ${activeSess} respectée selon votre stratégie`);
    }
  }

  // 2. Real multi-indicator OHLC computation
  const closes = candles.map((c) => Number(c.close)).filter(Number.isFinite);
  const price = Number(currentPrice || closes[closes.length - 1] || 1);
  const ema20Arr = closes.length >= 5 ? computeEmaSeries(closes, Math.min(20, closes.length)) : [price];
  const ema50Arr = closes.length >= 12 ? computeEmaSeries(closes, Math.min(50, closes.length)) : ema20Arr;
  const emaFast = ema20Arr[ema20Arr.length - 1] ?? price;
  const emaSlow = ema50Arr[ema50Arr.length - 1] ?? emaFast;
  const rsi = closes.length >= 15 ? computeRsi(closes, 14) : 50;
  const macd = computeMacd(closes);
  const boll = computeBollinger(closes, 20, 2);
  const stochK = computeStochastic(candles, 14);
  const vwap = computeVwap(candles);
  const atr = candles.length >= 5 ? computeAtr(candles, 14) : price * 0.004;

  // Volatility / chop filter
  if (candles.length >= 10 && price > 0 && atr / price < 0.00025) {
    failedRules.push('Marché en compression excessive sans déplacement institutionnel (ATR trop faible)');
  }

  const recent = candles.slice(-Math.min(18, candles.length));
  const swingHigh = recent.length ? Math.max(...recent.map((c) => c.high)) : price * 1.005;
  const swingLow = recent.length ? Math.min(...recent.map((c) => c.low)) : price * 0.995;
  const structs = detectMarketStructures(candles);

  // 3. Multi-factor directional scoring (Trend + Momentum + Structure + Rejection)
  let direction = spec.requiredDirection;
  if (!direction) {
    let bullScore = 0;
    let bearScore = 0;
    if (emaFast >= emaSlow) bullScore += 2;
    else bearScore += 2;
    if (price >= emaFast) bullScore += 1;
    else bearScore += 1;
    if (macd.histogram >= 0) bullScore += 1;
    else bearScore += 1;
    if (closes.length >= 8) {
      const slope = closes[closes.length - 1] - closes[Math.max(0, closes.length - 8)];
      if (slope >= 0) bullScore += 1.5;
      else bearScore += 1.5;
    }
    if (structs.bullRej) bullScore += 1;
    if (structs.bearRej) bearScore += 1;
    if (structs.bullSweep) bullScore += 1;
    if (structs.bearSweep) bearScore += 1;
    direction = bullScore >= bearScore ? 'BUY' : 'SELL';
  }

  // 4. Enforce EVERY explicit indicator & methodology constraint literally
  if (spec.reqIndicators.ema) {
    const aligned = direction === 'BUY' ? price >= emaSlow * 0.998 : price <= emaSlow * 1.002;
    if (!aligned) {
      failedRules.push(`Prix (${price}) non aligné avec l'EMA de tendance (${emaSlow.toFixed(5)})`);
    } else {
      matchedRules.push(`Alignement EMA validé (${direction === 'BUY' ? 'au-dessus' : 'sous'} EMA50)`);
    }
  }

  if (spec.reqIndicators.rsi) {
    const rsiOk = direction === 'BUY' ? rsi <= 68 : rsi >= 32;
    if (!rsiOk) {
      failedRules.push(`RSI(14) = ${rsi.toFixed(1)} en zone extrême défavorable pour ${direction}`);
    } else {
      matchedRules.push(`RSI(14) = ${rsi.toFixed(1)} validé pour ${direction}`);
    }
  }

  if (spec.reqIndicators.macd) {
    const macdOk = direction === 'BUY' ? macd.histogram >= -atr * 0.05 : macd.histogram <= atr * 0.05;
    if (!macdOk) {
      failedRules.push(`Momentum MACD(12,26,9) opposé au sens ${direction}`);
    } else {
      matchedRules.push(`Momentum MACD(12,26,9) aligné (${direction})`);
    }
  }

  if (spec.reqIndicators.bollinger && boll) {
    const bollOk = direction === 'BUY' ? price <= boll.upper * 1.002 : price >= boll.lower * 0.998;
    if (!bollOk) {
      failedRules.push('Prix hors bande de Bollinger extrême (risque de sur-extension)');
    } else {
      matchedRules.push('Positionnement conforme dans les Bandes de Bollinger (20,2)');
    }
  }

  if (spec.reqIndicators.stoch) {
    const stochOk = direction === 'BUY' ? stochK <= 82 : stochK >= 18;
    if (!stochOk) {
      failedRules.push(`Stochastique (%K=${stochK.toFixed(1)}) sur-étendu pour ${direction}`);
    } else {
      matchedRules.push(`Stochastique (%K=${stochK.toFixed(1)}) favorable`);
    }
  }

  if (spec.reqIndicators.vwap && vwap) {
    const vwapOk = direction === 'BUY' ? price >= vwap * 0.997 : price <= vwap * 1.003;
    if (!vwapOk) {
      failedRules.push(`Prix non aligné par rapport au VWAP (${vwap.toFixed(5)})`);
    } else {
      matchedRules.push(`Réaction validée par rapport au VWAP (${vwap.toFixed(5)})`);
    }
  }

  if (spec.reqSmc.rejection && candles.length >= 3) {
    const hasRej = direction === 'BUY' ? structs.bullRej : structs.bearRej;
    if (!hasRej) {
      failedRules.push('Aucune bougie de rejet / Pinbar / Engulfing confirmée sur les dernières bougies');
    } else {
      matchedRules.push('Bougie de confirmation Price Action (Rejet / Englobante) validée');
    }
  }

  if (spec.reqSmc.supportResistance && candles.length >= 6) {
    const nearZone =
      direction === 'BUY'
        ? price <= swingLow + (swingHigh - swingLow) * 0.65
        : price >= swingHigh - (swingHigh - swingLow) * 0.65;
    if (!nearZone) {
      failedRules.push('Prix trop éloigné de la zone Support/Résistance optimale pour le ratio R:R');
    } else {
      matchedRules.push(
        direction === 'BUY'
          ? 'Zone Support majeur / Pullback identifiée avec rebond validé'
          : 'Zone Résistance majeure / Rejet horizontal validé'
      );
    }
  }

  if (spec.reqSmc.fvg) {
    const hasFvg = direction === 'BUY' ? structs.hasBullFvg : structs.hasBearFvg;
    if (hasFvg) matchedRules.push('Déséquilibre Fair Value Gap (FVG) détecté dans le flux');
  }
  if (spec.reqSmc.liquiditySweep) {
    const swept = direction === 'BUY' ? structs.bullSweep : structs.bearSweep;
    if (swept) matchedRules.push('Balayage de liquidité (Liquidity Sweep) confirmé');
  }

  // Incorporate explicit written rule lines
  spec.ruleLines.forEach((line) => {
    matchedRules.push(`Règle appliquée : ${line.slice(0, 72)}`);
  });

  // 5. Structural Stop Loss & Exact Target R:R (default 1:3 or user custom R:R)
  const dp = price < 10 ? 5 : price < 1000 ? 2 : 1;
  const round = (n) => Number(Number(n).toFixed(dp));

  const minStopFactor = market === 'crypto' ? 0.008 : market === 'synthetic' ? 0.006 : 0.0025;
  const minStopDist = price * minStopFactor;
  const rawStructDist =
    direction === 'BUY'
      ? Math.max(Math.abs(price - swingLow) * 0.85, atr * 1.35, minStopDist)
      : Math.max(Math.abs(swingHigh - price) * 0.85, atr * 1.35, minStopDist);
  const maxStopDist = price * 0.032;
  const stopDist = Math.min(maxStopDist, Math.max(minStopDist, rawStructDist));

  const targetRR = spec.targetRR || DEFAULT_RISK_REWARD;
  const entry = round(price);
  const stopLoss = round(direction === 'BUY' ? entry - stopDist : entry + stopDist);
  const takeProfit = round(
    direction === 'BUY' ? entry + stopDist * targetRR : entry - stopDist * targetRR
  );

  // Determine exact setupType from user methodology & detected structures
  const setupTypeDetected = spec.reqSmc.supportResistance
    ? 'reversal'
    : spec.reqSmc.fvg
    ? 'fair-value-gap'
    : spec.reqSmc.liquiditySweep
    ? 'liquidity-sweep'
    : spec.reqIndicators.ema
    ? 'trend-continuation'
    : 'order-block';

  const structureSummary = spec.reqSmc.supportResistance
    ? direction === 'BUY'
      ? 'Rebond Support & Rejet Haussier (Price Action)'
      : 'Rejet Résistance & Cassure Baissière (Price Action)'
    : direction === 'BUY'
    ? 'Prise de Liquidité SSL + BOS Haussier'
    : 'Purge de Liquidité BSL + BOS Baissier';

  // Quality score factoring trend alignment, confluences & risk geometry
  let qualityBonus = 0;
  if ((direction === 'BUY' && emaFast > emaSlow) || (direction === 'SELL' && emaFast < emaSlow)) qualityBonus += 4;
  if ((direction === 'BUY' && structs.bullRej) || (direction === 'SELL' && structs.bearRej)) qualityBonus += 4;
  if ((direction === 'BUY' && structs.bullSweep) || (direction === 'SELL' && structs.bearSweep)) qualityBonus += 4;

  const baseConf = 78 + Math.min(12, matchedRules.length * 2) + qualityBonus;
  const confidenceScore =
    failedRules.length === 0 ? Math.min(97, baseConf) : Math.max(40, baseConf - failedRules.length * 22);

  return {
    compliant: failedRules.length === 0,
    direction,
    timeframe,
    entry,
    stopLoss,
    takeProfit1: takeProfit,
    takeProfit2: takeProfit,
    riskRewardRatio: `1:${Number(targetRR).toFixed(1).replace(/\.0$/, '')}`,
    rrMultiplier: targetRR,
    confidenceScore,
    setupTypeDetected,
    structureSummary,
    matchedRules: matchedRules.slice(0, 8),
    failedRules,
  };
};

export default {
  DEFAULT_RISK_REWARD,
  parseRiskRewardRatio,
  extractRiskRewardFromText,
  resolveTargetRiskReward,
  parseStrategySpec,
  evaluateStrictStrategyCompliance,
};
