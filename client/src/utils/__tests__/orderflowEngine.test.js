import { describe, it, expect } from 'vitest';
import {
  computeCandleVolumeSeries,
  computeLiquidityHeatmap,
  computeCandleFootprint,
  buildOrderbookSnapshot,
  formatCompactVol,
} from '../orderflowEngine.js';

function makeCandles(count = 80, base = 1.162) {
  const arr = [];
  let p = base;
  const start = 1797500000;
  for (let i = 0; i < count; i += 1) {
    const wave = Math.sin(i * 0.35) * 0.0018 + (i % 7 === 0 ? 0.0009 : -0.0004);
    const open = p;
    const close = Number((open + wave).toFixed(5));
    const high = Number((Math.max(open, close) + 0.0007).toFixed(5));
    const low = Number((Math.min(open, close) - 0.0006).toFixed(5));
    arr.push({ time: start + i * 3600, open, high, low, close, volume: 0 });
    p = close;
  }
  return arr;
}

describe('orderflowEngine — Volume, Liquidity Heatmap, Liquidity Footprint & Orderbook', () => {
  it('computes Volume, Buy/Sell Delta, and 20-bar MA even when FX feeds report volume=0', () => {
    const candles = makeCandles(60);
    const series = computeCandleVolumeSeries(candles);
    expect(series).toHaveLength(60);
    for (const row of series) {
      expect(row.volume).toBeGreaterThan(0);
      expect(row.buyVol + row.sellVol).toBeCloseTo(row.volume, 3);
      expect(row.delta).toBeCloseTo(row.buyVol - row.sellVol, 3);
      expect(row.ma).toBeGreaterThan(0);
    }
  });

  it('detects BSL (ask) and SSL (bid) liquidity heatmap walls with normalized intensities', () => {
    const candles = makeCandles(100, 1.162);
    const mid = candles[candles.length - 1].close;
    const levels = computeLiquidityHeatmap(candles, mid, 16);
    expect(levels.length).toBeGreaterThan(4);
    expect(levels.length).toBeLessThanOrEqual(16);
    for (const lvl of levels) {
      expect(lvl.intensity).toBeGreaterThanOrEqual(0.18);
      expect(lvl.intensity).toBeLessThanOrEqual(1);
      expect(['ask', 'bid']).toContain(lvl.side);
      expect(lvl.label).toMatch(/^(BSL|SSL)\s+\d+\.\dM$/);
    }
  });

  it('builds Bid x Ask Liquidity Footprint clusters with exactly 1 POC and valid netDelta', () => {
    const c = { time: 1797600000, open: 2650.2, high: 2658.4, low: 2648.1, close: 2656.9 };
    const fp = computeCandleFootprint(c, 500, 6);
    expect(fp).not.toBeNull();
    expect(fp.rows).toHaveLength(6);
    const pocRows = fp.rows.filter((r) => r.isPoc);
    expect(pocRows).toHaveLength(1);
    expect(fp.totalVolume).toBeCloseTo(500, 1);
    expect(Number.isFinite(fp.netDelta)).toBe(true);
  });

  it('generates sorted Depth-of-Market Orderbook with positive spread and balanced buyPct/sellPct', () => {
    const book = buildOrderbookSnapshot('EURUSD', 1.16266, 10, 3);
    expect(book.asks).toHaveLength(10);
    expect(book.bids).toHaveLength(10);
    expect(book.spread).toBeGreaterThan(0);
    expect(book.buyPct + book.sellPct).toBe(100);
    // Lowest ask is strictly above highest bid
    const lowestAsk = book.asks[book.asks.length - 1].price;
    const highestBid = book.bids[0].price;
    expect(lowestAsk).toBeGreaterThan(highestBid);
  });

  it('formats compact volume labels cleanly', () => {
    expect(formatCompactVol(1490)).toBe('1.49K');
    expect(formatCompactVol(412)).toBe('412');
    expect(formatCompactVol(24.5)).toBe('24.5');
    expect(formatCompactVol(2500000)).toBe('2.50M');
  });
});
