/**
 * Institutional Trade-Plan Sanitizer & ATR Calibrator.
 *
 * Guarantees that every AI Trading Assistant trade plan (entry, stopLoss, takeProfit1/2/3,
 * riskRewardRatio) is:
 *  1. Anchored strictly to the REAL snapshot OHLC candles and real live quote.
 *  2. Properly oriented by direction (BUY: SL < Entry < TP1; SELL: SL > Entry > TP1).
 *  3. Sized realistically relative to real 14-period ATR & local swing structure
 *     (prevents absurd 600-pip Forex stop losses that push a 1:3 TP completely off-chart).
 *  4. Mathematically exact so displayed R:R matches |TP1 - Entry| / |Entry - SL| to 1 decimal.
 */

export function getPriceDecimals(price, symbol = '') {
  const s = String(symbol || '').toUpperCase();
  if (/JPY/.test(s)) return 3;
  const p = Number(price);
  if (!Number.isFinite(p) || p <= 0) return 4;
  if (p < 10) return 5;
  if (p < 500) return 3;
  return 2;
}

export function roundPrice(val, dp) {
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return Number(n.toFixed(dp));
}

/**
 * Compute real 14-period Average True Range (ATR) from OHLC candles.
 */
export function computeRealAtr(candles = [], period = 14) {
  if (!Array.isArray(candles) || candles.length < 2) return null;
  const slice = candles.slice(-(period + 1));
  const trs = [];
  for (let i = 1; i < slice.length; i += 1) {
    const cur = slice[i];
    const prevClose = Number(slice[i - 1]?.close);
    const high = Number(cur?.high);
    const low = Number(cur?.low);
    if (!Number.isFinite(high) || !Number.isFinite(low) || !Number.isFinite(prevClose)) continue;
    const tr = Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose));
    if (tr > 0) trs.push(tr);
  }
  if (!trs.length) return null;
  return trs.reduce((a, b) => a + b, 0) / trs.length;
}

/**
 * Sanitize and calibrate an AI-generated analysis tradePlan against the real market snapshot.
 */
export function sanitizeAssistantTradePlan({ analysis, snapshot, minRR = 3 } = {}) {
  if (!analysis || !snapshot) return analysis;

  const candles = Array.isArray(snapshot.candles) ? snapshot.candles : [];
  const lastCandle = candles[candles.length - 1] || null;
  const realPrice = Number(snapshot.quote?.price ?? lastCandle?.close ?? analysis.currentPrice);
  if (!Number.isFinite(realPrice) || realPrice <= 0) return analysis;

  const dp = getPriceDecimals(realPrice, snapshot.symbol || analysis.symbol);
  const fmt = (v) => roundPrice(v, dp);

  // Always lock currentPrice to the true live market quote
  analysis.currentPrice = fmt(realPrice);

  const isBuy = analysis.decision === 'BUY';
  const isSell = analysis.decision === 'SELL';
  if (!isBuy && !isSell) {
    // WAIT: ensure suggested zone stays within the real chart price scale
    if (analysis.tradePlan?.entry != null) {
      const e = Number(analysis.tradePlan.entry);
      if (!Number.isFinite(e) || Math.abs(e - realPrice) / realPrice > 0.08) {
        analysis.tradePlan.entry = fmt(realPrice);
      } else {
        analysis.tradePlan.entry = fmt(e);
      }
    }
    return analysis;
  }

  const recent = candles.slice(-40);
  const swingHigh = recent.length
    ? Math.max(...recent.map((c) => Number(c.high)).filter(Number.isFinite))
    : realPrice * 1.005;
  const swingLow = recent.length
    ? Math.min(...recent.map((c) => Number(c.low)).filter(Number.isFinite))
    : realPrice * 0.995;
  const recentRange = Math.max(realPrice * 0.001, swingHigh - swingLow);
  const rawAtr = computeRealAtr(candles, 14);
  const atr =
    rawAtr && Number.isFinite(rawAtr) && rawAtr > 0
      ? rawAtr
      : Math.max(realPrice * 0.0012, recentRange * 0.14);

  const targetRR = Number.isFinite(Number(minRR)) && Number(minRR) >= 1 ? Number(minRR) : 3;

  // Realistic risk bounds relative to actual timeframe ATR & visible range:
  // Prevents absurd 500–800 pip stops on Forex H1/H4 that push a 1:3 TP completely off-chart.
  const minRisk = Math.max(atr * 0.45, realPrice * 0.0005, Math.pow(10, -dp) * 8);
  const maxRisk = Math.max(minRisk * 2, Math.min(atr * 2.4, recentRange * 0.28, realPrice * 0.018));
  const maxEntryDrift = Math.max(atr * 2.2, recentRange * 0.22);

  const tp = analysis.tradePlan || {};
  let entry = Number(tp.entry);
  if (!Number.isFinite(entry) || entry <= 0 || Math.abs(entry - realPrice) > maxEntryDrift) {
    entry = realPrice;
  }
  entry = fmt(entry);

  // Validate Stop Loss direction & realistic risk distance
  let stopLoss = Number(tp.stopLoss);
  const slWrongSide = isBuy ? !(stopLoss < entry) : !(stopLoss > entry);
  const rawRisk = Number.isFinite(stopLoss) ? Math.abs(entry - stopLoss) : NaN;
  const slOutOfBounds = !Number.isFinite(rawRisk) || rawRisk < minRisk || rawRisk > maxRisk;

  if (slWrongSide || slOutOfBounds) {
    // Anchor Stop Loss behind local micro-swing (last 12 bars) clamped cleanly within [minRisk, maxRisk]
    const micro = candles.slice(-12);
    const localHigh = micro.length
      ? Math.max(...micro.map((c) => Number(c.high)).filter(Number.isFinite))
      : entry + atr * 1.3;
    const localLow = micro.length
      ? Math.min(...micro.map((c) => Number(c.low)).filter(Number.isFinite))
      : entry - atr * 1.3;

    let idealRisk;
    if (isBuy) {
      const structDist = entry - (localLow - atr * 0.2);
      idealRisk =
        structDist >= minRisk && structDist <= maxRisk
          ? structDist
          : Math.min(maxRisk, Math.max(minRisk, atr * 1.25));
      stopLoss = fmt(entry - idealRisk);
    } else {
      const structDist = localHigh + atr * 0.2 - entry;
      idealRisk =
        structDist >= minRisk && structDist <= maxRisk
          ? structDist
          : Math.min(maxRisk, Math.max(minRisk, atr * 1.25));
      stopLoss = fmt(entry + idealRisk);
    }
  } else {
    stopLoss = fmt(stopLoss);
  }

  const risk = Math.abs(entry - stopLoss);

  // Validate / compute Take Profit 1 strictly honoring targetRR & direction
  let takeProfit1 = Number(tp.takeProfit1);
  const tp1WrongSide = isBuy ? !(takeProfit1 > entry) : !(takeProfit1 < entry);
  const tp1RR = !tp1WrongSide && risk > 0 ? Math.abs(takeProfit1 - entry) / risk : 0;

  // Keep model's TP1 if it is already valid and achieves [minRR * 0.95 .. minRR * 2.2];
  // otherwise compute exact TP1 matching the required R:R cleanly.
  if (tp1WrongSide || !Number.isFinite(tp1RR) || tp1RR < targetRR * 0.95 || tp1RR > targetRR * 2.2) {
    takeProfit1 = fmt(entry + (isBuy ? 1 : -1) * risk * targetRR);
  } else {
    takeProfit1 = fmt(takeProfit1);
  }

  const exactRR = risk > 0 ? Math.abs(takeProfit1 - entry) / risk : targetRR;

  // Validate TP2 & TP3 so they strictly progress beyond TP1
  let takeProfit2 = Number(tp.takeProfit2);
  const tp2Valid =
    Number.isFinite(takeProfit2) &&
    (isBuy ? takeProfit2 > takeProfit1 + risk * 0.25 : takeProfit2 < takeProfit1 - risk * 0.25) &&
    Math.abs(takeProfit2 - entry) / risk <= exactRR + 3;
  takeProfit2 = tp2Valid
    ? fmt(takeProfit2)
    : fmt(entry + (isBuy ? 1 : -1) * risk * (exactRR + 1));

  let takeProfit3 = Number(tp.takeProfit3);
  const tp3Valid =
    Number.isFinite(takeProfit3) &&
    (isBuy ? takeProfit3 > takeProfit2 + risk * 0.25 : takeProfit3 < takeProfit2 - risk * 0.25) &&
    Math.abs(takeProfit3 - entry) / risk <= exactRR + 5;
  takeProfit3 = tp3Valid
    ? fmt(takeProfit3)
    : fmt(entry + (isBuy ? 1 : -1) * risk * (exactRR + 2));

  analysis.tradePlan = {
    ...tp,
    entry,
    stopLoss,
    takeProfit1,
    takeProfit2,
    takeProfit3,
    riskRewardRatio: `1:${exactRR.toFixed(1)}`,
  };

  return analysis;
}
