import { cleanMarketCandles, isTraditionalWeekendBar } from '../src/services/marketData/candleFilter.js';

describe('marketData candleFilter', () => {
  it('flags forex weekend and Friday post-close hours while preserving 24/7 markets and monthly bars', () => {
    expect(isTraditionalWeekendBar(Date.parse('2026-12-04T21:00:00Z'), 'forex', 'H1')).toBe(false);
    expect(isTraditionalWeekendBar(Date.parse('2026-12-04T23:00:00Z'), 'forex', 'H1')).toBe(true);
    expect(isTraditionalWeekendBar(Date.parse('2026-12-05T12:00:00Z'), 'forex', 'H1')).toBe(true);
    expect(isTraditionalWeekendBar(Date.parse('2026-12-06T18:00:00Z'), 'commodities', 'H1')).toBe(true);
    expect(isTraditionalWeekendBar(Date.parse('2026-12-06T22:00:00Z'), 'forex', 'H1')).toBe(false);

    // 24/7 markets and monthly bars must not be removed
    expect(isTraditionalWeekendBar(Date.parse('2026-12-05T12:00:00Z'), 'crypto', 'H1')).toBe(false);
    expect(isTraditionalWeekendBar(Date.parse('2026-12-05T12:00:00Z'), 'synthetic', 'H1')).toBe(false);
    expect(isTraditionalWeekendBar(Date.parse('2026-11-01T00:00:00Z'), 'forex', 'MN')).toBe(false);
  });

  it('drops Sat/Sun forex bars and stagnant zero-volume duplicate ticks while keeping real dojis', () => {
    const cleaned = cleanMarketCandles(
      [
        { time: '2026-12-04T18:00:00Z', open: 1.081, high: 1.0825, low: 1.0808, close: 1.082, volume: 0 },
        { time: '2026-12-05T14:00:00Z', open: 1.08274, high: 1.08344, low: 1.08267, close: 1.08272, volume: 0 },
        { time: '2026-12-06T14:00:00Z', open: 1.08301, high: 1.08338, low: 1.08295, close: 1.08301, volume: 0 },
        { time: '2026-12-07T08:00:00Z', open: 1.0825, high: 1.084, low: 1.0821, close: 1.08253, volume: 0 },
        { time: '2026-12-07T09:00:00Z', open: 1.08253, high: 1.08254, low: 1.08252, close: 1.08253, volume: 0 },
      ],
      { market: 'forex', timeframe: 'H1' }
    );

    expect(cleaned).toHaveLength(2);
    expect(cleaned[0].time).toBe('2026-12-04T18:00:00.000Z');
    expect(cleaned[1]).toEqual({
      time: '2026-12-07T08:00:00.000Z',
      open: 1.0825,
      high: 1.084,
      low: 1.0821,
      close: 1.08253,
      volume: 0,
    });
  });
});
