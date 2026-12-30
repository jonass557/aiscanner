/**
 * Pure, deterministic chart coordinate mapping & viewport/replay persistence helpers.
 *
 * Guarantees that every chart drawing (Trendline, Rectangle, Fibonacci, Long/Short Position,
 * Elliott Waves, XABCD, Text) stays 100% anchored to its exact market timestamps across:
 *  - Page refreshes (F5)
 *  - Live candle reloads & live tick updates
 *  - Timeframe switches (M1 / M5 / M15 / H1 / H4 / D1 / W1)
 *  - Replay Cut / Step / Play / Reset
 *  - Multi-chart layout resizing & sidebar toggles
 */

export const TF_SECONDS_MAP = {
  M1: 60,
  '1m': 60,
  M2: 120,
  '2m': 120,
  M3: 180,
  '3m': 180,
  M5: 300,
  '5m': 300,
  M15: 900,
  '15m': 900,
  M30: 1800,
  '30m': 1800,
  M45: 2700,
  '45m': 2700,
  H1: 3600,
  '1h': 3600,
  H2: 7200,
  '2h': 7200,
  H3: 10800,
  '3h': 10800,
  H4: 14400,
  '4h': 14400,
  D1: 86400,
  '1d': 86400,
  W1: 604800,
  '1w': 604800,
  MN: 2592000,
  '1M': 2592000,
};

/**
 * Normalize any supported time representation (Unix seconds, Unix ms,
 * Lightweight Charts BusinessDay object, or ISO string) into numeric Unix seconds.
 * Preserves fractional sub-bar precision for 0px drag alignment.
 */
export function toUnixSec(t) {
  if (t == null) return null;
  if (typeof t === 'number') {
    if (!Number.isFinite(t)) return null;
    return t > 1e11 ? t / 1000 : t;
  }
  if (typeof t === 'object' && t.year) {
    return Math.floor(Date.UTC(t.year, (t.month || 1) - 1, t.day || 1) / 1000);
  }
  const ms = new Date(t).getTime();
  return Number.isFinite(ms) ? ms / 1000 : null;
}

/**
 * Infer exact bar interval in seconds from the ACTUALLY LOADED bars array first,
 * falling back to TF_SECONDS_MAP[timeframe] only when bars has < 3 entries.
 *
 * Measuring from the loaded bars prevents race-condition corruption during async
 * timeframe switches (when `timeframe` state has already changed to '4h' while
 * `bars` still holds '1h' candles for ~200ms).
 */
export function inferBarIntervalSec(bars, timeframe = 'H1') {
  if (Array.isArray(bars) && bars.length >= 3) {
    const diffs = [];
    const start = Math.max(1, bars.length - 60);
    for (let i = start; i < bars.length; i += 1) {
      const prev = toUnixSec(bars[i - 1]?.time);
      const curr = toUnixSec(bars[i]?.time);
      if (prev != null && curr != null) {
        const d = curr - prev;
        if (d > 0 && Number.isFinite(d)) diffs.push(d);
      }
    }
    if (diffs.length > 0) {
      diffs.sort((a, b) => a - b);
      // Lower quartile avoids 48h weekend gaps & holiday gaps cleanly
      const pick = diffs[Math.floor(diffs.length * 0.25)];
      if (Number.isFinite(pick) && pick > 0) return pick;
    }
  }
  return TF_SECONDS_MAP[timeframe] || TF_SECONDS_MAP[String(timeframe || '').toUpperCase()] || 3600;
}

/**
 * Map a Unix-second timestamp onto Lightweight Charts' continuous logical bar index.
 * - Uses exact binary search inside [firstT, lastT] so 48h Forex weekend gaps never
 *   cause horizontal drift or collapse.
 * - Extrapolates smoothly to the left of firstT or right of lastT using `barSec`.
 */
export function timeToLogical(sec, bars, barSec = 3600) {
  if (!Number.isFinite(sec) || !Array.isArray(bars) || bars.length === 0) return null;
  const safeBarSec = Number.isFinite(barSec) && barSec > 0 ? barSec : 3600;
  const totalLastIdx = bars.length - 1;
  const firstT = toUnixSec(bars[0]?.time);
  const lastT = toUnixSec(bars[totalLastIdx]?.time);
  if (firstT == null || lastT == null) return null;

  if (sec >= lastT) {
    return totalLastIdx + (sec - lastT) / safeBarSec;
  }
  if (sec <= firstT) {
    return (sec - firstT) / safeBarSec;
  }

  let lo = 0;
  let hi = totalLastIdx;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    const tMid = toUnixSec(bars[mid]?.time);
    if (tMid != null && tMid <= sec) lo = mid;
    else hi = mid;
  }

  const tLo = toUnixSec(bars[lo]?.time) ?? firstT;
  const tHi = toUnixSec(bars[hi]?.time) ?? tLo;
  const rawSpan = tHi > tLo ? tHi - tLo : safeBarSec;
  // Cap weekend/holiday gaps to 1 bar width so sub-bar fractions stay smooth and invertible
  const effSpan = rawSpan > safeBarSec * 2 ? safeBarSec : rawSpan;
  const frac = Math.max(0, Math.min(1, (sec - tLo) / effSpan));
  return lo + frac;
}

/**
 * Continuous inverse of `timeToLogical`: maps a Lightweight Charts logical bar index
 * back to its exact Unix-second timestamp (supporting whitespace & weekend gaps).
 */
export function logicalToTime(logical, bars, barSec = 3600) {
  if (!Number.isFinite(logical) || !Array.isArray(bars) || bars.length === 0) return null;
  const safeBarSec = Number.isFinite(barSec) && barSec > 0 ? barSec : 3600;
  const totalLastIdx = bars.length - 1;
  const firstT = toUnixSec(bars[0]?.time);
  const lastT = toUnixSec(bars[totalLastIdx]?.time);
  if (firstT == null || lastT == null) return null;

  if (logical >= totalLastIdx) {
    return lastT + (logical - totalLastIdx) * safeBarSec;
  }
  if (logical <= 0) {
    return firstT + logical * safeBarSec;
  }

  const lo = Math.floor(logical);
  const hi = Math.min(totalLastIdx, lo + 1);
  const frac = logical - lo;
  const tLo = toUnixSec(bars[lo]?.time) ?? firstT;
  const tHi = toUnixSec(bars[hi]?.time) ?? tLo;
  const rawSpan = tHi > tLo ? tHi - tLo : safeBarSec;
  const effSpan = rawSpan > safeBarSec * 2 ? safeBarSec : rawSpan;
  return tLo + frac * effSpan;
}

/**
 * Exact continuous wrapper around Lightweight Charts v5 `timeScale.logicalToCoordinate()`.
 *
 * CRITICAL: Lightweight Charts v5 internally checks `if (!Number.isInteger(index)) return 0;`
 * inside `_internal_indexToCoordinate`, which silently collapses ANY fractional logical index
 * (such as sub-bar timestamps, NY-vs-UTC 4h alignment, or cross-timeframe drawings) to x = 0px!
 *
 * By evaluating `logicalToCoordinate` strictly at integer neighbors `lo = Math.floor(logical)`
 * and `lo + 1`, then linearly interpolating by `frac = logical - lo`, this guarantees exact
 * sub-pixel positioning across all zooms, refreshes, providers, and timeframes.
 */
export function logicalToExactCoordinate(timeScale, logical) {
  if (!timeScale || typeof timeScale.logicalToCoordinate !== 'function' || !Number.isFinite(logical)) {
    return null;
  }
  const lo = Math.floor(logical);
  const frac = logical - lo;
  const xLo = timeScale.logicalToCoordinate(lo);
  if (xLo == null || !Number.isFinite(xLo)) return null;
  if (Math.abs(frac) < 1e-6) return xLo;
  const xHi = timeScale.logicalToCoordinate(lo + 1);
  if (xHi == null || !Number.isFinite(xHi)) return xLo;
  return xLo + frac * (xHi - xLo);
}

/**
 * Guarantee Long/Short position start & end timestamps remain strictly ordered
 * and never collapse or invert during drags or timeframe switches.
 */
export function normalizePositionTimes(time1, time2, barSec = 3600, minBars = 1) {
  const safeBarSec = Number.isFinite(barSec) && barSec > 0 ? barSec : 3600;
  const t1 = toUnixSec(time1);
  const t2 = toUnixSec(time2);
  if (t1 == null) return { time: time1, time2: time2 ?? time1 };
  const minSpan = safeBarSec * Math.max(1, minBars);
  if (t2 == null || !Number.isFinite(t2) || t2 < t1 + minSpan) {
    return { time: t1, time2: t1 + minSpan };
  }
  return { time: t1, time2: t2 };
}

// ---------------------------------------------------------------------------
// Per-symbol Replay & Viewport persistence (survives F5 & timeframe switches)
// ---------------------------------------------------------------------------

const REPLAY_STATE_V2_KEY = 'backtest_replay_state_v2';
const LEGACY_REPLAY_STATE_KEY = 'backtest_replay_state';
const VIEWPORT_STATE_KEY = 'backtest_viewport_state_v1';

const normSym = (s) => String(s || '').replace('/', '').toUpperCase().trim();

export function loadReplayStateForSymbol(symbol) {
  const key = normSym(symbol);
  if (!key) return null;
  try {
    const rawV2 = localStorage.getItem(REPLAY_STATE_V2_KEY);
    if (rawV2) {
      const map = JSON.parse(rawV2);
      if (map && typeof map === 'object' && map[key]?.replayTime) {
        return map[key];
      }
    }
    const rawLegacy = localStorage.getItem(LEGACY_REPLAY_STATE_KEY);
    if (rawLegacy) {
      const parsed = JSON.parse(rawLegacy);
      if (parsed && normSym(parsed.symbol) === key && parsed.replayTime) {
        return parsed;
      }
    }
  } catch {}
  return null;
}

export function saveReplayStateForSymbol(symbol, state) {
  const key = normSym(symbol);
  if (!key || !state?.replayTime) return;
  try {
    let map = {};
    const rawV2 = localStorage.getItem(REPLAY_STATE_V2_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (parsed && typeof parsed === 'object') map = parsed;
    }
    const entry = {
      symbol: key,
      timeframe: state.timeframe || 'H1',
      replayTime: Number(state.replayTime),
      cutTime: Number(state.cutTime || state.replayTime),
      updatedAt: Date.now(),
    };
    map[key] = entry;
    localStorage.setItem(REPLAY_STATE_V2_KEY, JSON.stringify(map));
    localStorage.setItem(LEGACY_REPLAY_STATE_KEY, JSON.stringify(entry));
  } catch {}
}

export function clearReplayStateForSymbol(symbol) {
  const key = normSym(symbol);
  if (!key) return;
  try {
    const rawV2 = localStorage.getItem(REPLAY_STATE_V2_KEY);
    if (rawV2) {
      const map = JSON.parse(rawV2);
      if (map && typeof map === 'object' && key in map) {
        delete map[key];
        localStorage.setItem(REPLAY_STATE_V2_KEY, JSON.stringify(map));
      }
    }
    const rawLegacy = localStorage.getItem(LEGACY_REPLAY_STATE_KEY);
    if (rawLegacy) {
      const parsed = JSON.parse(rawLegacy);
      if (parsed && normSym(parsed.symbol) === key) {
        localStorage.removeItem(LEGACY_REPLAY_STATE_KEY);
      }
    }
  } catch {}
}

export function loadViewportState(symbol) {
  const key = normSym(symbol);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(VIEWPORT_STATE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw);
    const entry = map?.[key];
    if (entry && Number.isFinite(entry.fromTime) && Number.isFinite(entry.toTime) && entry.toTime > entry.fromTime) {
      return entry;
    }
  } catch {}
  return null;
}

export function saveViewportState(symbol, { fromTime, toTime, rightMarginBars = 0 }) {
  const key = normSym(symbol);
  if (!key || !Number.isFinite(fromTime) || !Number.isFinite(toTime) || toTime <= fromTime) return;
  try {
    let map = {};
    const raw = localStorage.getItem(VIEWPORT_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') map = parsed;
    }
    map[key] = {
      fromTime: Number(fromTime),
      toTime: Number(toTime),
      rightMarginBars: Number.isFinite(rightMarginBars) ? Number(rightMarginBars) : 0,
      updatedAt: Date.now(),
    };
    // Keep map bounded to 40 most recent symbols
    const entries = Object.entries(map);
    if (entries.length > 40) {
      entries.sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0));
      map = Object.fromEntries(entries.slice(0, 40));
    }
    localStorage.setItem(VIEWPORT_STATE_KEY, JSON.stringify(map));
  } catch {}
}

/**
 * Compute a safe Lightweight Charts logical range matching a saved { fromTime, toTime }
 * inside the currently visible bars slice. Returns null if the saved range does not
 * overlap the loaded bars (in which case callers fall back to focusing the tail).
 */
export function resolveLogicalRangeFromViewport(viewport, visibleBars, barSec = 3600) {
  if (!viewport || !Array.isArray(visibleBars) || visibleBars.length < 5) return null;
  const firstT = toUnixSec(visibleBars[0]?.time);
  const lastT = toUnixSec(visibleBars[visibleBars.length - 1]?.time);
  if (firstT == null || lastT == null) return null;
  // Require meaningful overlap with currently visible candles so the viewport is never blank
  if (viewport.toTime < firstT || viewport.fromTime > lastT + barSec * 120) return null;

  const fromLog = timeToLogical(viewport.fromTime, visibleBars, barSec);
  const toLog = timeToLogical(viewport.toTime, visibleBars, barSec);
  if (fromLog == null || toLog == null || toLog - fromLog < 5) return null;

  const lastIdx = visibleBars.length - 1;
  // Ensure at least 5 real candles remain visible inside the viewport
  if (toLog < 4 || fromLog > lastIdx - 2) return null;

  const clampedFrom = Math.max(-5, Math.min(lastIdx - 5, fromLog));
  const clampedTo = Math.max(clampedFrom + 10, Math.min(lastIdx + 80, toLog));
  return { from: clampedFrom, to: clampedTo };
}
