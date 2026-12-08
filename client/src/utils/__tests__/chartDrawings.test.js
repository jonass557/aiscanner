import { describe, it, expect } from 'vitest';
import {
  simulatePositionExecution,
  computeLineTextCutout,
  getStretchCursor,
} from '../drawingTextLayout.jsx';
import { MULTI_POINT_PATTERNS, isMultiPointPatternTool } from '../../components/chart/SharedAdvancedDrawings.jsx';
import { generateRealisticCandles, sanitizeCandles } from '../candleSanitizer.js';

describe('simulatePositionExecution', () => {
  const baseCandles = [
    { time: 1000, open: 1.080, high: 1.081, low: 1.079, close: 1.0805 },
    { time: 2000, open: 1.0805, high: 1.082, low: 1.080, close: 1.0815 },
    { time: 3000, open: 1.0815, high: 1.085, low: 1.081, close: 1.084 },
    { time: 4000, open: 1.084, high: 1.089, low: 1.0835, close: 1.088 },
    { time: 5000, open: 1.088, high: 1.092, low: 1.087, close: 1.091 },
  ];

  it('stays pending with entered=false when candles never reach entry price (no premature diagonal)', () => {
    const sim = simulatePositionExecution({
      isLong: false,
      entry: 1.095,
      tp: 1.083,
      sl: 1.099,
      startTime: 1000,
      endTime: 5000,
      candles: baseCandles,
      currentCandleTime: 5000,
    });
    expect(sim.entered).toBe(false);
    expect(sim.hitOutcome).toBe('pending');
    expect(sim.trackTime).toBeNull();
  });

  it('stays open and tracks closing price only AFTER price genuinely crosses entry', () => {
    const sim = simulatePositionExecution({
      isLong: true,
      entry: 1.084,
      tp: 1.095,
      sl: 1.078,
      startTime: 1000,
      endTime: 5000,
      candles: baseCandles,
      currentCandleTime: 4000,
    });
    expect(sim.entered).toBe(true);
    expect(sim.entryTime).toBe(3000);
    expect(sim.hitOutcome).toBe('open');
    expect(sim.trackTime).toBe(4000);
    expect(sim.trackPrice).toBe(1.088);
  });

  it('detects Long TP hit accurately', () => {
    const sim = simulatePositionExecution({
      isLong: true,
      entry: 1.084,
      tp: 1.091,
      sl: 1.078,
      startTime: 2000,
      endTime: 5000,
      candles: baseCandles,
      currentCandleTime: 5000,
    });
    expect(sim.entered).toBe(true);
    expect(sim.hitOutcome).toBe('tp');
    expect(sim.trackTime).toBe(5000);
    expect(sim.trackPrice).toBe(1.091);
  });

  it('detects Short SL hit accurately', () => {
    const sim = simulatePositionExecution({
      isLong: false,
      entry: 1.084,
      tp: 1.075,
      sl: 1.088,
      startTime: 1000,
      endTime: 5000,
      candles: baseCandles,
      currentCandleTime: 5000,
    });
    expect(sim.entered).toBe(true);
    expect(sim.hitOutcome).toBe('sl');
    expect(sim.trackTime).toBe(4000);
    expect(sim.trackPrice).toBe(1.088);
  });

  it('respects replay cut time and ignores future hidden candles', () => {
    const sim = simulatePositionExecution({
      isLong: true,
      entry: 1.0885,
      tp: 1.095,
      sl: 1.085,
      startTime: 1000,
      endTime: 5000,
      candles: baseCandles,
      currentCandleTime: 3000,
    });
    expect(sim.entered).toBe(false);
    expect(sim.hitOutcome).toBe('pending');
  });
});

describe('computeLineTextCutout', () => {
  it('centers text on Middle/Center with an SVG cutout mask', () => {
    const layout = computeLineTextCutout({
      x1: 100,
      y1: 200,
      x2: 300,
      y2: 200,
      text: 'OB+',
      textVAlign: 'Middle',
      textHAlign: 'Center',
      fontSize: 16,
      maskId: 'test-mask',
    });
    expect(layout.hasCutout).toBe(true);
    expect(layout.maskId).toBe('test-mask');
    expect(layout.x).toBe(200);
    expect(layout.y).toBe(200);
    expect(layout.textAnchor).toBe('middle');
    expect(layout.dominantBaseline).toBe('central');
    expect(layout.cutRect.width).toBeGreaterThan(20);
  });

  it('positions text above line without cutout on Top/Left', () => {
    const layout = computeLineTextCutout({
      x1: 100,
      y1: 200,
      x2: 300,
      y2: 200,
      text: 'Supply',
      textVAlign: 'Top',
      textHAlign: 'Left',
      fontSize: 14,
      maskId: 'test-mask-2',
    });
    expect(layout.hasCutout).toBe(false);
    expect(layout.y).toBeLessThan(200);
    expect(layout.textAnchor).toBe('start');
  });
});

describe('getStretchCursor', () => {
  it('returns directional resize cursors and never crosshair', () => {
    expect(getStretchCursor({ x: 100, y: 100 }, { x: 200, y: 100 })).toBe('ew-resize');
    expect(getStretchCursor({ x: 100, y: 100 }, { x: 100, y: 200 })).toBe('ns-resize');
    expect(getStretchCursor({ x: 100, y: 100 }, { x: 200, y: 200 })).toBe('nwse-resize');
    expect(getStretchCursor({ x: 100, y: 200 }, { x: 200, y: 100 })).toBe('nesw-resize');
  });
});

describe('generateRealisticCandles', () => {
  it('produces valid chronological OHLC bars without gaps or NaN', () => {
    const candles = generateRealisticCandles(1.085, 'H1', 120);
    expect(candles.length).toBe(120);
    for (let i = 0; i < candles.length; i += 1) {
      const c = candles[i];
      expect(Number.isFinite(c.open)).toBe(true);
      expect(Number.isFinite(c.high)).toBe(true);
      expect(Number.isFinite(c.low)).toBe(true);
      expect(Number.isFinite(c.close)).toBe(true);
      expect(c.high).toBeGreaterThanOrEqual(Math.max(c.open, c.close));
      expect(c.low).toBeLessThanOrEqual(Math.min(c.open, c.close));
      if (i > 0) {
        expect(c.time).toBeGreaterThan(candles[i - 1].time);
      }
    }
  });
});

describe('MULTI_POINT_PATTERNS (Elliott & Harmonics)', () => {
  it('defines step-by-step vertex counts >= 4 for Elliott waves and XABCD', () => {
    expect(isMultiPointPatternTool('elliott_correction')).toBe(true);
    expect(MULTI_POINT_PATTERNS.elliott_correction.maxPoints).toBe(4);
    expect(MULTI_POINT_PATTERNS.elliott_correction.labels).toEqual(['', '(A)', '(B)', '(C)']);
    expect(MULTI_POINT_PATTERNS.elliott_impulse.maxPoints).toBe(6);
    expect(MULTI_POINT_PATTERNS.elliott_impulse.labels).toEqual(['', '(1)', '(2)', '(3)', '(4)', '(5)']);
    expect(MULTI_POINT_PATTERNS.xabcd.maxPoints).toBe(5);
    expect(MULTI_POINT_PATTERNS.xabcd.labels).toEqual(['X', 'A', 'B', 'C', 'D']);
    expect(isMultiPointPatternTool('trendline')).toBe(false);
  });
});

describe('sanitizeCandles (authentic OHLC & weekend closure filter)', () => {
  it('strips weekend forex bars while preserving authentic doji shapes and 24/7 crypto bars', () => {
    const fridayActive = '2026-12-04T15:00:00.000Z';
    const fridayPostClose = '2026-12-04T23:00:00.000Z';
    const saturdayClosed = '2026-12-05T14:00:00.000Z';
    const sundayClosed = '2026-12-06T12:00:00.000Z';
    const mondayDoji = '2026-12-07T08:00:00.000Z';

    const raw = [
      { time: fridayActive, open: 1.081, high: 1.0825, low: 1.0805, close: 1.082, volume: 0 },
      { time: fridayPostClose, open: 1.08029, high: 1.08568, low: 1.07997, close: 1.08336, volume: 0 },
      { time: saturdayClosed, open: 1.08274, high: 1.08344, low: 1.08267, close: 1.08272, volume: 0 },
      { time: sundayClosed, open: 1.08311, high: 1.08339, low: 1.08253, close: 1.083, volume: 0 },
      // Real Monday doji must keep its small authentic body rather than fabricating a 50% block
      { time: mondayDoji, open: 1.084, high: 1.0855, low: 1.083, close: 1.08402, volume: 0 },
    ];

    const forexClean = sanitizeCandles(raw, 1.085, 'forex', 'H1');
    expect(forexClean).toHaveLength(2);
    expect(forexClean[1].open).toBe(1.084);
    expect(forexClean[1].close).toBe(1.08402);

    const cryptoClean = sanitizeCandles(raw, 1.085, 'crypto', 'H1');
    expect(cryptoClean).toHaveLength(5);
  });
});
