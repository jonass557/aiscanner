/**
 * Closed-market & stagnant-tick filter shared by market data providers.
 *
 * Non-24/7 markets (forex, commodities, indices) sometimes emit off-hours /
 * weekend indicative spread quotes (Friday 22:00 UTC through Sunday 20:59 UTC,
 * plus Saturday/Sunday daily duplicates) where price barely moves inside a static
 * spread band. Dropping those bars prevents flat stacked "barcode" candles
 * while preserving 24/7 markets (crypto, Deriv synthetics) intact.
 */

const MARKET_24_7 = new Set(['crypto', 'synthetic']);

export const decimalsForMarketPrice = (price) => {
  if (!price || !Number.isFinite(price)) return 5;
  if (price < 10) return 5;
  if (price < 500) return 3;
  return 2;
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
  if (day === 0 && hour < 21) return true; // Sunday prior to 21:00 UTC open

  const isDaily = tf === 'D1' || tf === '1D' || tf === '1DAY';
  if (!isDaily && day === 5 && hour >= 22) {
    return true; // Friday post-close off-hours / spread spike window
  }

  return false;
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

    // Drop stagnant zero-volume dead ticks (holiday freezes or Sunday pre-open empty ticks)
    if (prev && !bar.volume) {
      const range = bar.high - bar.low;
      const body = Math.abs(bar.close - bar.open);
      const closeDiff = Math.abs(bar.close - prev.close);
      const isFlatDeadTick =
        (range <= minPip * 2 && closeDiff <= minPip * 2) ||
        (body <= minPip && closeDiff <= minPip && Math.abs(bar.open - prev.close) <= minPip);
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

  return cleaned.map(({ ms, ...rest }) => rest);
};
