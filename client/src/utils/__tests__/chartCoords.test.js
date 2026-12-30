import { describe, it, expect, beforeEach } from 'vitest';
import {
  toUnixSec,
  inferBarIntervalSec,
  timeToLogical,
  logicalToTime,
  logicalToExactCoordinate,
  normalizePositionTimes,
  loadReplayStateForSymbol,
  saveReplayStateForSymbol,
  clearReplayStateForSymbol,
  loadViewportState,
  saveViewportState,
  resolveLogicalRangeFromViewport,
} from '../chartCoords.js';

/** Build realistic Forex bars with a 48h weekend gap between Friday 21:00 and Sunday 21:00 */
function buildForexSeries(startIso, count, stepSec) {
  const startSec = Math.floor(new Date(startIso).getTime() / 1000);
  const bars = [];
  let t = startSec;
  while (bars.length < count) {
    const d = new Date(t * 1000);
    const day = d.getUTCDay();
    const hour = d.getUTCHours();
    const isClosed = day === 6 || (day === 0 && hour < 21) || (day === 5 && hour >= 22);
    if (!isClosed) {
      bars.push({ time: t, open: 2.39, high: 2.405, low: 2.38, close: 2.395 });
    }
    t += stepSec;
  }
  return bars;
}

describe('chartCoords — drawing anchor invariance across refresh, weekends & timeframe switches', () => {
  beforeEach(() => {
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
    };
  });

  it('infers exact bar interval from loaded bars even when timeframe state has already switched asynchronously', () => {
    const h1Bars = buildForexSeries('2026-12-01T00:00:00Z', 120, 3600);
    const h4Bars = buildForexSeries('2026-12-01T00:00:00Z', 80, 14400);

    // Even if React `timeframe` just switched to '4h' while h1Bars is still loaded, interval stays 3600s!
    expect(inferBarIntervalSec(h1Bars, '4h')).toBe(3600);
    expect(inferBarIntervalSec(h4Bars, '1h')).toBe(14400);
    // Falls back to timeframe map when bars not yet loaded
    expect(inferBarIntervalSec([], 'H4')).toBe(14400);
    expect(inferBarIntervalSec([], '15m')).toBe(900);
  });

  it('maintains 0-error logicalToTime <-> timeToLogical round-trip inside bars, across weekends, and in future whitespace', () => {
    const h1Bars = buildForexSeries('2026-12-14T00:00:00Z', 180, 3600);
    const barSec = inferBarIntervalSec(h1Bars, 'H1');

    // Interior fractional bar, exact bar, pre-history, and future whitespace (+25 bars)
    const testLogicals = [0, 12.35, 50, 96.7, h1Bars.length - 1, h1Bars.length + 24.5, -6.25];
    for (const lg of testLogicals) {
      const t = logicalToTime(lg, h1Bars, barSec);
      const back = timeToLogical(t, h1Bars, barSec);
      expect(back).toBeCloseTo(lg, 5);
    }
  });

  it('keeps Rectangle, Trendline, and Short Position anchored to the same market dates when switching H1 -> H4 -> H1', () => {
    const h1Bars = buildForexSeries('2026-11-15T21:00:00Z', 600, 3600);
    const h4Bars = buildForexSeries('2026-11-15T21:00:00Z', 150, 14400);

    // User places Short Position on H1 near bar 480 extending 18 H1 bars
    const entryT = h1Bars[480].time;
    const endT = h1Bars[498].time;

    const h4StartLog = timeToLogical(entryT, h4Bars, 14400);
    const h4EndLog = timeToLogical(endT, h4Bars, 14400);

    // On H4, 18 H1 hours must span ~4.5 H4 bars (never collapsing to 0 or stretching across a month!)
    const h4BarSpan = h4EndLog - h4StartLog;
    expect(h4BarSpan).toBeGreaterThan(3);
    expect(h4BarSpan).toBeLessThan(7);

    // Switching back to H1 maps to the exact original indices 480 and 498
    expect(timeToLogical(entryT, h1Bars, 3600)).toBeCloseTo(480, 5);
    expect(timeToLogical(endT, h1Bars, 3600)).toBeCloseTo(498, 5);
  });

  it('prevents Short/Long position time2 inversion or collapse via normalizePositionTimes', () => {
    const t1 = 1797500000;
    expect(normalizePositionTimes(t1, t1 - 7200, 3600)).toEqual({ time: t1, time2: t1 + 3600 });
    expect(normalizePositionTimes(t1, null, 14400)).toEqual({ time: t1, time2: t1 + 14400 });
    expect(normalizePositionTimes(t1, t1 + 36000, 3600)).toEqual({ time: t1, time2: t1 + 36000 });
  });

  it('persists Replay state per symbol without cross-symbol clobbering', () => {
    saveReplayStateForSymbol('GBPNZD', { timeframe: 'H1', replayTime: 1797500000, cutTime: 1797400000 });
    saveReplayStateForSymbol('EURUSD', { timeframe: 'H4', replayTime: 1796000000, cutTime: 1795900000 });

    expect(loadReplayStateForSymbol('GBPNZD')?.replayTime).toBe(1797500000);
    expect(loadReplayStateForSymbol('EURUSD')?.replayTime).toBe(1796000000);

    clearReplayStateForSymbol('EURUSD');
    expect(loadReplayStateForSymbol('EURUSD')).toBeNull();
    expect(loadReplayStateForSymbol('GBPNZD')?.replayTime).toBe(1797500000);
  });

  it('persists and safely restores viewport range across F5 refresh & timeframe switches without blanking chart', () => {
    const h1Bars = buildForexSeries('2026-11-15T21:00:00Z', 400, 3600);
    const h4Bars = buildForexSeries('2026-11-15T21:00:00Z', 100, 14400);

    // User is looking at bars 250..320 on H1
    saveViewportState('GBPNZD', {
      fromTime: h1Bars[250].time,
      toTime: h1Bars[320].time,
    });
    const loaded = loadViewportState('GBPNZD');
    expect(loaded).not.toBeNull();

    // Restoring on H1 lands right back on 250..320
    const rH1 = resolveLogicalRangeFromViewport(loaded, h1Bars, 3600);
    expect(rH1.from).toBeCloseTo(250, 1);
    expect(rH1.to).toBeCloseTo(320, 1);

    // Restoring on H4 keeps the exact same dates centered in the H4 viewport
    const rH4 = resolveLogicalRangeFromViewport(loaded, h4Bars, 14400);
    expect(rH4).not.toBeNull();
    expect(rH4.to).toBeGreaterThan(rH4.from + 5);

    // Out-of-range viewport returns null so caller safely falls back to tail (never blank!)
    const staleRange = resolveLogicalRangeFromViewport(
      { fromTime: 1000000000, toTime: 1000086400 },
      h1Bars,
      3600
    );
    expect(staleRange).toBeNull();
  });

  it('normalizes seconds, milliseconds, BusinessDay objects, and ISO dates cleanly in toUnixSec', () => {
    expect(toUnixSec(1797500000)).toBe(1797500000);
    expect(toUnixSec(1797500000000)).toBe(1797500000);
    expect(toUnixSec({ year: 2026, month: 12, day: 18 })).toBe(Date.UTC(2026, 11, 18) / 1000);
    expect(toUnixSec('2026-12-18T00:00:00Z')).toBe(Date.UTC(2026, 11, 18) / 1000);
  });

  it('never collapses fractional logical indices to x=0 under Lightweight Charts v5 integer-only logicalToCoordinate', () => {
    // Exact replica of Lightweight Charts v5 `_internal_indexToCoordinate`:
    // non-integer logical indices silently return 0!
    const baseIndex = 4372;
    const rightOffset = 5;
    const width = 900;
    const barSpacing = 6;
    const lwcV5TimeScale = {
      logicalToCoordinate(idx) {
        if (!Number.isInteger(idx)) return 0;
        const deltaFromRight = baseIndex + rightOffset - idx;
        return width - (deltaFromRight + 0.5) * barSpacing - 1;
      },
    };

    const exactFormula = (idx) => width - (baseIndex + rightOffset - idx + 0.5) * barSpacing - 1;

    // Confirm raw Lightweight Charts returns 0 for fractional indices (the root bug!)
    expect(lwcV5TimeScale.logicalToCoordinate(4349.5)).toBe(0);
    expect(lwcV5TimeScale.logicalToCoordinate(4262.5)).toBe(0);

    // Confirm logicalToExactCoordinate matches exact sub-pixel math for every fractional & integer index
    for (const lg of [4222.5, 4262.5, 4303.5, 4349.5, 4371, 4372, 4380.25, -4.75]) {
      const x = logicalToExactCoordinate(lwcV5TimeScale, lg);
      expect(x).toBeCloseTo(exactFormula(lg), 5);
    }

    // Long Position (4349.5 -> 4372) stays ~22.5 bars wide (~135px), NEVER stretched to x=0 (~860px)!
    const longStartX = logicalToExactCoordinate(lwcV5TimeScale, 4349.5);
    const longEndX = logicalToExactCoordinate(lwcV5TimeScale, 4372);
    expect(longEndX - longStartX).toBeCloseTo(22.5 * barSpacing, 5);
  });
});
