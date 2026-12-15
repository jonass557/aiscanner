/**
 * Closed-market, stagnant-tick, anomaly-wick & session-aligned aggregation
 * shared by all market data providers.
 *
 * Non-24/7 markets (forex, commodities, indices) sometimes emit off-hours /
 * weekend indicative spread quotes (Friday 22:00 UTC through Sunday 20:59 UTC,
 * plus Saturday/Sunday daily duplicates) or isolated rollover liquidity spikes
 * (single-bar needles unrelated to surrounding price action). Filtering and
 * aligning buckets to New York 17:00 rollover ensures clean institutional candles.
 */

const MARKET_24_7 = new Set(['crypto', 'synthetic']);
const NY_OFFSET_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  timeZoneName: 'shortOffset',
});
const nyDayOffsetCache = new Map();

export const decimalsForMarketPrice = (price) => {
  if (!price || !Number.isFinite(price)) return 5;
  if (price < 10) return 5;
  if (price < 500) return 3;
  return 2;
};

/**
 * Return the UTC hour (22 in EST winter, 21 in EDT summer) corresponding to
 * 17:00 America/New_York daily/4h rollover for a given UTC millisecond timestamp.
 */
export const getNyRolloverOffsetSeconds = (utcMs) => {
  const dayKey = Math.floor(utcMs / 86400000);
  if (nyDayOffsetCache.has(dayKey)) return nyDayOffsetCache.get(dayKey);

  let rolloverHour = 22;
  try {
    const parts = NY_OFFSET_FORMATTER.formatToParts(new Date(utcMs));
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    const match = /GMT([+-]\d+)/.exec(tzPart);
    if (match) {
      const nyUtcOffset = Number(match[1]); // -5 in EST, -4 in EDT
      rolloverHour = (17 - nyUtcOffset + 24) % 24;
    }
  } catch {
    rolloverHour = 22;
  }

  const offsetSec = rolloverHour * 3600;
  nyDayOffsetCache.set(dayKey, offsetSec);
  return offsetSec;
};

/**
 * Check whether a UTC millisecond timestamp falls inside the weekend closure
 * of traditional markets (forex / metals / indices).
 * Never filters W1/MN bars because monthly bars dated on the 1st can land on Sat/Sun.
 */
export const isTraditionalWeekendBar = (utcMs, market, timeframe = 'H1') => {
  const m = String(market || '').toLowerCase();
  if (MARKET_24_7.has(m)) return false;

  const tf = String(timeframe || 'H1').trim().toUpperCase();
  if (['W1', '1W', '1WK', 'MN', '1M', '1MO', '3M', '6M', '12M'].includes(tf)) {
    return false;
  }

  const d = new Date(utcMs);
  if (!Number.isFinite(d.getTime())) return false;

  const day = d.getUTCDay();
  const hour = d.getUTCHours();

  if (day === 6) return true; // Saturday UTC (closed globally)
  const rolloverHour = Math.round(getNyRolloverOffsetSeconds(utcMs) / 3600);
  if (day === 0 && hour < rolloverHour) return true; // Sunday prior to 17:00 NY open (22:00 UTC winter / 21:00 UTC summer)

  const isDaily = tf === 'D1' || tf === '1D' || tf === '1DAY';
  if (!isDaily && day === 5 && hour >= 22) {
    return true; // Friday post-close off-hours / spread spike window
  }

  return false;
};

/**
 * Fix intraday open discontinuities on spot indicative feeds (e.g. Yahoo `=X` forex pairs)
 * that emit `open[i] ≈ close[i]` instead of `close[i - 1]`, turning normal moves into
 * disconnected horizontal dashes ("petites bougies") while preserving real weekend/session gaps.
 */
export const chainIntradayOpens = (
  candles,
  { market = 'forex', timeframe = 'H1', maxGapRatio = 0.0025 } = {}
) => {
  if (!Array.isArray(candles) || candles.length < 2) return candles || [];
  const m = String(market || '').toLowerCase();
  if (MARKET_24_7.has(m)) return candles;

  const tf = String(timeframe || 'H1').trim().toUpperCase();
  const periodSecMap = {
    M1: 60, M2: 120, M3: 180, M5: 300, M15: 900, M30: 1800, M45: 2700,
    H1: 3600, H2: 7200, H3: 10800, H4: 14400,
  };
  const periodMs = (periodSecMap[tf] || 0) * 1000;
  if (!periodMs) return candles; // Never rewrite daily/weekly/monthly opens

  const dp = decimalsForMarketPrice(candles[candles.length - 1]?.close);
  const out = [];
  for (let i = 0; i < candles.length; i += 1) {
    const bar = { ...candles[i] };
    const prev = out[out.length - 1];
    if (prev) {
      const curMs = typeof bar.time === 'number'
        ? (bar.time < 1e11 ? bar.time * 1000 : bar.time)
        : Date.parse(bar.time);
      const prevMs = typeof prev.time === 'number'
        ? (prev.time < 1e11 ? prev.time * 1000 : prev.time)
        : Date.parse(prev.time);

      const elapsed = Number.isFinite(curMs) && Number.isFinite(prevMs) ? curMs - prevMs : Infinity;
      const gap = Math.abs(bar.open - prev.close);
      // Only chain continuous intraday bars when the synthetic gap is spread/quantization scale
      if (elapsed > 0 && elapsed <= periodMs * 4 && gap > 0 && gap <= prev.close * maxGapRatio) {
        bar.open = Number(prev.close.toFixed(dp));
        bar.high = Number(Math.max(bar.high, bar.open).toFixed(dp));
        bar.low = Number(Math.max(0.00001, Math.min(bar.low, bar.open)).toFixed(dp));
      }
    }
    out.push(bar);
  }
  return out;
};

/**
 * Filter invalid OHLC bars, closed-market weekend bars, and stagnant zero-movement
 * flat ticks, strictly keeping authentic broker open/high/low/close values.
 */
export const cleanMarketCandles = (rawCandles, { market = 'forex', timeframe = 'H1' } = {}) => {
  if (!Array.isArray(rawCandles) || rawCandles.length === 0) return [];

  const sorted = [];
  for (const b of rawCandles) {
    if (!b) continue;
    const open = Number(b.open);
    const high = Number(b.high);
    const low = Number(b.low);
    const close = Number(b.close);
    if (
      !Number.isFinite(open) ||
      !Number.isFinite(high) ||
      !Number.isFinite(low) ||
      !Number.isFinite(close) ||
      open <= 0 ||
      close <= 0
    ) {
      continue;
    }

    const ms = typeof b.time === 'number'
      ? (b.time < 1e11 ? b.time * 1000 : b.time)
      : new Date(b.time).getTime();
    if (!Number.isFinite(ms)) continue;
    if (isTraditionalWeekendBar(ms, market, timeframe)) continue;

    sorted.push({
      ms,
      open,
      high: Math.max(high, open, close),
      low: Math.max(0.00001, Math.min(low, open, close)),
      close,
      volume: Number(b.volume) || 0,
    });
  }

  sorted.sort((a, b) => a.ms - b.ms);
  if (sorted.length === 0) return [];

  const dp = decimalsForMarketPrice(sorted[sorted.length - 1].close);
  const minPip = Math.pow(10, -dp);

  const cleaned = [];
  for (const bar of sorted) {
    const prev = cleaned[cleaned.length - 1];
    if (prev && bar.ms <= prev.ms) continue;

    // Drop stagnant zero-volume dead ticks (holiday freezes or empty ticks identical to previous close)
    if (prev && !bar.volume) {
      const range = bar.high - bar.low;
      const body = Math.abs(bar.close - bar.open);
      const closeDiff = Math.abs(bar.close - prev.close);
      const eps = minPip * 0.25;
      const isFlatDeadTick =
        range <= minPip * 2 + eps &&
        body <= minPip + eps &&
        closeDiff <= minPip + eps &&
        Math.abs(bar.open - prev.close) <= minPip + eps;
      if (isFlatDeadTick) continue;
    }

    cleaned.push({
      ms: bar.ms,
      time: new Date(bar.ms).toISOString(),
      open: Number(bar.open.toFixed(dp)),
      high: Number(bar.high.toFixed(dp)),
      low: Number(bar.low.toFixed(dp)),
      close: Number(bar.close.toFixed(dp)),
      volume: bar.volume,
    });
  }

  const finalBars = cleaned.map(({ ms, ...rest }) => rest);
  return clampAnomalousWicks(finalBars, { market, timeframe, dp, minPip });
};

/**
 * Remove isolated rollover / illiquid bad-tick wicks on traditional markets
 * (e.g. a single bar emitting a 100+ pip spike far beyond both adjacent bars
 * and its own candle body), while keeping genuine displacement and sweeps intact.
 */
export const clampAnomalousWicks = (
  candles,
  { market = 'forex', timeframe = 'H1', dp, minPip } = {}
) => {
  if (!Array.isArray(candles) || candles.length < 10) return candles || [];
  const m = String(market || '').toLowerCase();
  if (MARKET_24_7.has(m)) return candles;

  const tf = String(timeframe || 'H1').trim().toUpperCase();
  if (['W1', '1W', '1WK', 'MN', '1M', '1MO', '3M', '6M', '12M'].includes(tf)) {
    return candles;
  }

  const resolvedDp = dp ?? decimalsForMarketPrice(candles[candles.length - 1]?.close);
  const resolvedMinPip = minPip ?? Math.pow(10, -resolvedDp);

  return candles.map((bar, i) => {
    if (i === 0 || i === candles.length - 1) return bar;

    const prev = candles[i - 1];
    const next = candles[i + 1];
    const ranges = [];
    for (let j = Math.max(0, i - 10); j <= Math.min(candles.length - 1, i + 10); j += 1) {
      if (j !== i) ranges.push(candles[j].high - candles[j].low);
    }
    ranges.sort((a, b) => a - b);
    const refRange = Math.max(ranges[Math.floor(ranges.length / 2)] || 0, resolvedMinPip * 10);

    const bodyTop = Math.max(bar.open, bar.close);
    const bodyBottom = Math.min(bar.open, bar.close);
    const bodySize = bodyTop - bodyBottom;
    const neighborHigh = Math.max(prev.high, next.high);
    const neighborLow = Math.min(prev.low, next.low);

    let nextHigh = bar.high;
    let nextLow = bar.low;

    const upperWick = bar.high - bodyTop;
    const upperOut = bar.high - Math.max(bodyTop, neighborHigh);
    if (upperWick > Math.max(refRange * 2.5, bodySize * 2.5) && upperOut > refRange * 1.25) {
      nextHigh = Number((Math.max(bodyTop, neighborHigh) + refRange * 0.2).toFixed(resolvedDp));
    }

    const lowerWick = bodyBottom - bar.low;
    const lowerOut = Math.min(bodyBottom, neighborLow) - bar.low;
    if (lowerWick > Math.max(refRange * 2.5, bodySize * 2.5) && lowerOut > refRange * 1.25) {
      nextLow = Number(
        Math.max(0.00001, Math.min(bodyBottom, neighborLow) - refRange * 0.2).toFixed(resolvedDp)
      );
    }

    if (nextHigh === bar.high && nextLow === bar.low) return bar;
    return {
      ...bar,
      high: Math.max(nextHigh, bodyTop),
      low: Math.min(nextLow, bodyBottom),
    };
  });
};

const INTRADAY_AGG_SECONDS = {
  M3: 180,
  '3m': 180,
  M45: 2700,
  '45m': 2700,
  H2: 7200,
  '2h': 7200,
  H3: 10800,
  '3h': 10800,
  H4: 14400,
  '4h': 14400,
};

const MONTHLY_AGG_FACTORS = {
  '3M': 3,
  '6M': 6,
  '12M': 12,
};

/**
 * Aggregate cleaned base candles by fixed timeframe boundaries rather than naive array index.
 * Traditional H2/H3/H4 buckets align to 17:00 America/New_York rollover (22:00 UTC EST / 21:00 UTC EDT),
 * matching TradingView / institutional FX broker sessions and preventing cross-weekend bar merges.
 */
export const aggregateCandlesByTimeframe = (candles, timeframe, market = 'forex') => {
  if (!Array.isArray(candles) || candles.length === 0) return candles || [];

  const monthFactor = MONTHLY_AGG_FACTORS[timeframe];
  if (monthFactor) {
    const buckets = new Map();
    for (const bar of candles) {
      const d = new Date(bar.time);
      if (!Number.isFinite(d.getTime())) continue;
      const key = Math.floor((d.getUTCFullYear() * 12 + d.getUTCMonth()) / monthFactor) * monthFactor;
      const cur = buckets.get(key);
      if (!cur) {
        buckets.set(key, { ...bar });
      } else {
        cur.high = Math.max(cur.high, bar.high);
        cur.low = Math.min(cur.low, bar.low);
        cur.close = bar.close;
        cur.volume = (cur.volume || 0) + (bar.volume || 0);
      }
    }
    return [...buckets.values()];
  }

  const periodSec = INTRADAY_AGG_SECONDS[timeframe];
  if (!periodSec) return candles;

  const m = String(market || '').toLowerCase();
  const useNySessionAnchor = !MARKET_24_7.has(m) && periodSec >= 3600;
  const buckets = new Map();

  for (const bar of candles) {
    const ms = typeof bar.time === 'number'
      ? (bar.time < 1e11 ? bar.time * 1000 : bar.time)
      : Date.parse(bar.time);
    if (!Number.isFinite(ms)) continue;

    const sec = Math.floor(ms / 1000);
    const offsetSec = useNySessionAnchor ? getNyRolloverOffsetSeconds(ms) : 0;
    const bucketStart = Math.floor((sec - offsetSec) / periodSec) * periodSec + offsetSec;

    const cur = buckets.get(bucketStart);
    if (!cur) {
      buckets.set(bucketStart, {
        time: new Date(bucketStart * 1000).toISOString(),
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
        volume: bar.volume || 0,
      });
    } else {
      cur.high = Math.max(cur.high, bar.high);
      cur.low = Math.min(cur.low, bar.low);
      cur.close = bar.close;
      cur.volume += bar.volume || 0;
    }
  }

  return [...buckets.values()];
};
