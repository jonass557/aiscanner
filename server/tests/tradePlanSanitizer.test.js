import {
  getPriceDecimals,
  roundPrice,
  computeRealAtr,
  sanitizeAssistantTradePlan,
} from '../src/services/ai/tradePlanSanitizer.js';

const buildRealisticCandles = (basePrice, step, count = 50) => {
  const candles = [];
  let p = basePrice - step * 4;
  for (let i = 0; i < count; i += 1) {
    const wave = Math.sin(i * 0.45) * step * 1.4;
    const open = p;
    const close = i === count - 1 ? basePrice : p + wave * 0.45 + (i % 2 === 0 ? step * 0.35 : -step * 0.25);
    const high = Math.max(open, close) + step * 0.65;
    const low = Math.min(open, close) - step * 0.65;
    candles.push({
      time: 1700000000 + i * 3600,
      open,
      high,
      low,
      close,
    });
    p = close;
  }
  return candles;
};

describe('tradePlanSanitizer', () => {
  test('detects exact asset decimal precision across Forex, JPY, Gold and Indices', () => {
    expect(getPriceDecimals(1.96254, 'GBPAUD')).toBe(5);
    expect(getPriceDecimals(1.08421, 'EURUSD')).toBe(5);
    expect(getPriceDecimals(153.425, 'USDJPY')).toBe(3);
    expect(getPriceDecimals(2685.45, 'XAUUSD')).toBe(2);
    expect(getPriceDecimals(43250.5, 'US30')).toBe(2);
    expect(roundPrice(1.962547, 5)).toBe(1.96255);
  });

  test('fixes oversized GBPAUD SELL Stop Loss (600 pips) and produces exact 1:3.0 TP on-chart', () => {
    const realPrice = 1.96250;
    const candles = buildRealisticCandles(realPrice, 0.0022, 50); // realistic ~22-pip H1 volatility
    const atr = computeRealAtr(candles, 14);
    expect(atr).toBeGreaterThan(0.001);
    expect(atr).toBeLessThan(0.008);

    const analysis = {
      symbol: 'GBPAUD',
      decision: 'SELL',
      currentPrice: 1.96,
      tradePlan: {
        entry: 1.95,
        stopLoss: 2.01, // absurd 600-pip SL from LLM
        takeProfit1: null, // missing TP
        riskRewardRatio: '1:3.0',
      },
    };

    const result = sanitizeAssistantTradePlan({
      analysis,
      snapshot: {
        symbol: 'GBPAUD',
        quote: { price: realPrice },
        candles,
      },
      minRR: 3,
    });

    const { entry, stopLoss, takeProfit1, takeProfit2, takeProfit3, riskRewardRatio } = result.tradePlan;

    // 1. Anchored to real GBPAUD price with 5-decimal precision
    expect(result.currentPrice).toBe(1.9625);
    expect(Math.abs(entry - realPrice)).toBeLessThan(0.01);

    // 2. Strict SELL orientation: SL > Entry > TP1 > TP2 > TP3
    expect(stopLoss).toBeGreaterThan(entry);
    expect(takeProfit1).toBeLessThan(entry);
    expect(takeProfit2).toBeLessThan(takeProfit1);
    expect(takeProfit3).toBeLessThan(takeProfit2);

    // 3. Realistic Stop Loss (NOT 600 pips!)
    const slDist = stopLoss - entry;
    expect(slDist).toBeLessThan(0.015); // < 150 pips, never 600 pips!
    expect(slDist).toBeGreaterThan(0.0008);

    // 4. Exact 1:3.0 R:R ratio
    const actualRR = (entry - takeProfit1) / slDist;
    expect(actualRR).toBeGreaterThanOrEqual(2.95);
    expect(actualRR).toBeLessThanOrEqual(3.05);
    expect(riskRewardRatio).toBe('1:3.0');
  });

  test('enforces strict BUY orientation (SL < Entry < TP1 < TP2 < TP3) on EURUSD', () => {
    const realPrice = 1.08425;
    const candles = buildRealisticCandles(realPrice, 0.0012, 50);

    const analysis = {
      symbol: 'EURUSD',
      decision: 'BUY',
      currentPrice: 1.08,
      tradePlan: {
        entry: 1.08400,
        stopLoss: 1.09500, // wrong side for BUY!
        takeProfit1: 1.07000, // wrong side for BUY!
      },
    };

    const result = sanitizeAssistantTradePlan({
      analysis,
      snapshot: { symbol: 'EURUSD', quote: { price: realPrice }, candles },
      minRR: 3,
    });

    const { entry, stopLoss, takeProfit1, takeProfit2, takeProfit3, riskRewardRatio } = result.tradePlan;
    expect(stopLoss).toBeLessThan(entry);
    expect(takeProfit1).toBeGreaterThan(entry);
    expect(takeProfit2).toBeGreaterThan(takeProfit1);
    expect(takeProfit3).toBeGreaterThan(takeProfit2);
    expect(riskRewardRatio).toBe('1:3.0');
  });

  test('preserves valid LLM plan when already properly oriented and within ATR bounds', () => {
    const realPrice = 2685.40;
    const candles = buildRealisticCandles(realPrice, 5.5, 50);

    const analysis = {
      symbol: 'XAUUSD',
      decision: 'BUY',
      currentPrice: 2685.4,
      tradePlan: {
        entry: 2684.50,
        stopLoss: 2676.50, // $8 risk, well within ATR bounds
        takeProfit1: 2710.50, // $26 reward -> 1:3.25
        takeProfit2: 2720.50,
        takeProfit3: 2730.50,
      },
    };

    const result = sanitizeAssistantTradePlan({
      analysis,
      snapshot: { symbol: 'XAUUSD', quote: { price: realPrice }, candles },
      minRR: 3,
    });

    expect(result.tradePlan.entry).toBe(2684.5);
    expect(result.tradePlan.stopLoss).toBe(2676.5);
    expect(result.tradePlan.takeProfit1).toBe(2710.5);
    expect(result.tradePlan.riskRewardRatio).toBe('1:3.3');
  });

  test('keeps WAIT decision intact while clamping out-of-range entry to real price', () => {
    const realPrice = 153.425;
    const candles = buildRealisticCandles(realPrice, 0.25, 40);

    const analysis = {
      symbol: 'USDJPY',
      decision: 'WAIT',
      currentPrice: 120,
      tradePlan: {
        entry: 120.0, // > 8% away from real price
      },
    };

    const result = sanitizeAssistantTradePlan({
      analysis,
      snapshot: { symbol: 'USDJPY', quote: { price: realPrice }, candles },
      minRR: 3,
    });

    expect(result.currentPrice).toBe(153.425);
    expect(result.tradePlan.entry).toBe(153.425);
  });
});
