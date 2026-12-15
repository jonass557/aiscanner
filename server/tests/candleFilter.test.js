import {
  aggregateCandlesByTimeframe,
  chainIntradayOpens,
  clampAnomalousWicks,
  cleanMarketCandles,
  isTraditionalWeekendBar,
} from '../src/services/marketData/candleFilter.js';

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

  it('aligns forex H4 candles to 17:00 New York rollover without merging across weekend gaps or shifting buckets', () => {
    const hourly = [
      // Friday partial close session: 19:00 & 20:00 UTC -> bucket 18:00 UTC (EST winter)
      { time: '2026-12-04T19:00:00.000Z', open: 2.010, high: 2.012, low: 2.009, close: 2.011, volume: 0 },
      { time: '2026-12-04T20:00:00.000Z', open: 2.011, high: 2.013, low: 2.010, close: 2.0115, volume: 0 },
      // Sunday open 22:00 UTC + Monday 00:00 UTC -> bucket 22:00 UTC (never merged with Friday!)
      { time: '2026-12-06T22:00:00.000Z', open: 2.0119, high: 2.0149, low: 2.0108, close: 2.0130, volume: 0 },
      { time: '2026-12-07T00:00:00.000Z', open: 2.0130, high: 2.0142, low: 2.0121, close: 2.0133, volume: 0 },
      // Next H4 bucket starts cleanly at 02:00 UTC even though 23:00 and 01:00 were missing
      { time: '2026-12-07T02:00:00.000Z', open: 2.0132, high: 2.0143, low: 2.0111, close: 2.0122, volume: 0 },
    ];

    const h4Forex = aggregateCandlesByTimeframe(hourly, 'H4', 'forex');
    expect(h4Forex.map((b) => b.time)).toEqual([
      '2026-12-04T18:00:00.000Z',
      '2026-12-06T22:00:00.000Z',
      '2026-12-07T02:00:00.000Z',
    ]);
    expect(h4Forex[0].close).toBe(2.0115);
    expect(h4Forex[1].open).toBe(2.0119);
    expect(h4Forex[1].close).toBe(2.0133);

    // Crypto H4 must remain aligned to UTC 00:00 / 04:00 / 20:00
    const h4Crypto = aggregateCandlesByTimeframe(hourly, 'H4', 'crypto');
    expect(h4Crypto.map((b) => b.time)).toEqual([
      '2026-12-04T16:00:00.000Z',
      '2026-12-04T20:00:00.000Z',
      '2026-12-06T20:00:00.000Z',
      '2026-12-07T00:00:00.000Z',
    ]);
  });

  it('clamps isolated rollover needle spikes while preserving real impulsive closes and reversals', () => {
    const base = Array.from({ length: 10 }, (_, idx) => ({
      time: new Date(Date.parse('2026-12-01T02:00:00Z') + idx * 4 * 3600 * 1000).toISOString(),
      open: 2.0100,
      high: 2.0125,
      low: 2.0085,
      close: 2.0110,
      volume: 100,
    }));

    // Insert an unconfirmed 150-pip lower rollover needle and upper rollover needle
    base[4] = {
      time: base[4].time,
      open: 2.01209,
      high: 2.0145,
      low: 1.99189,
      close: 2.0095,
      volume: 100,
    };
    base[5] = {
      time: base[5].time,
      open: 2.0095,
      high: 2.02533,
      low: 2.0080,
      close: 2.0112,
      volume: 100,
    };
    // Real bearish displacement candle followed by continuation must NOT be clamped
    base[7] = {
      time: base[7].time,
      open: 2.0068,
      high: 2.01265,
      low: 1.99446,
      close: 1.99475,
      volume: 100,
    };
    base[8] = {
      time: base[8].time,
      open: 1.99475,
      high: 2.00389,
      low: 1.99433,
      close: 2.00272,
      volume: 100,
    };

    const clamped = clampAnomalousWicks(base, { market: 'forex', timeframe: 'H4', dp: 5 });
    expect(clamped[4].low).toBeGreaterThan(2.005);
    expect(clamped[5].high).toBeLessThan(2.018);
    expect(clamped[7].low).toBe(1.99446);
    expect(clamped[8].open).toBe(1.99475);
  });

  it('chains broken Yahoo =X intraday opens without altering weekend gaps and filters winter Sunday 21:00Z pre-open', () => {
    // EST winter NY rollover is 22:00 UTC -> Sunday 21:00 UTC is still pre-open
    expect(isTraditionalWeekendBar(Date.parse('2026-12-13T21:00:00Z'), 'forex', 'H1')).toBe(true);
    expect(isTraditionalWeekendBar(Date.parse('2026-12-13T22:00:00Z'), 'forex', 'H1')).toBe(false);

    const chained = chainIntradayOpens(
      [
        { time: '2026-12-14T23:30:00.000Z', open: 1.07469, high: 1.07481, low: 1.07458, close: 1.07458, volume: 0 },
        // Broken Yahoo =X dash where open === close instead of prev.close
        { time: '2026-12-14T23:45:00.000Z', open: 1.07446, high: 1.07458, low: 1.07434, close: 1.07446, volume: 0 },
        { time: '2026-12-15T00:00:00.000Z', open: 1.07423, high: 1.07434, low: 1.07411, close: 1.07423, volume: 0 },
        // Weekend/large gap (> 4 periods) must NOT be rewritten
        { time: '2026-12-18T00:00:00.000Z', open: 1.0765, high: 1.0770, low: 1.0760, close: 1.0768, volume: 0 },
      ],
      { market: 'forex', timeframe: 'M15' }
    );

    expect(chained[1].open).toBe(1.07458);
    expect(chained[1].close).toBe(1.07446);
    expect(chained[2].open).toBe(1.07446);
    expect(chained[2].close).toBe(1.07423);
    expect(chained[3].open).toBe(1.0765);
  });
});
