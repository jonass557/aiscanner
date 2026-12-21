import { describe, it, expect } from 'vitest';
import {
  resolveStreamTarget,
  timeframeToSeconds,
  applyLiveTickToBar,
} from '../liveTickStream.js';

describe('liveTickStream — real-time WebSocket mapping & live candle ticks', () => {
  it('maps Volatility 75, Forex, Gold, Indices, and Crypto to live WebSocket feeds', () => {
    expect(resolveStreamTarget('Volatility 75 Index')).toEqual({ kind: 'deriv', streamSymbol: 'R_75' });
    expect(resolveStreamTarget('VOL75')).toEqual({ kind: 'deriv', streamSymbol: 'R_75' });
    expect(resolveStreamTarget('EURUSD')).toEqual({ kind: 'deriv', streamSymbol: 'frxEURUSD' });
    expect(resolveStreamTarget('EUR/USD')).toEqual({ kind: 'deriv', streamSymbol: 'frxEURUSD' });
    expect(resolveStreamTarget('XAUUSD')).toEqual({ kind: 'deriv', streamSymbol: 'frxXAUUSD' });
    expect(resolveStreamTarget('US30')).toEqual({ kind: 'deriv', streamSymbol: 'OTC_DJI' });
    expect(resolveStreamTarget('BTCUSD')).toEqual({ kind: 'binance', streamSymbol: 'btcusdt' });
    expect(resolveStreamTarget('ETH/USD')).toEqual({ kind: 'binance', streamSymbol: 'ethusdt' });
  });

  it('updates live candle close, high, low in-place and rolls over on new timeframe bucket', () => {
    expect(timeframeToSeconds('H2')).toBe(7200);
    expect(timeframeToSeconds('15m')).toBe(900);

    const baseBar = { time: 1700006400, open: 1.08500, high: 1.08550, low: 1.08480, close: 1.08510 };
    // Tick within same H1 bucket pushes high & close up
    const res1 = applyLiveTickToBar(baseBar, 1.08612, 'H1', 1700006400 + 1200);
    expect(res1.isNewBar).toBe(false);
    expect(res1.bar.close).toBe(1.08612);
    expect(res1.bar.high).toBe(1.08612);
    expect(res1.bar.low).toBe(1.08480);

    // Tick after crossing next H1 bucket rolls over cleanly to a new bar
    const res2 = applyLiveTickToBar(res1.bar, 1.08635, 'H1', 1700006400 + 3660);
    expect(res2.isNewBar).toBe(true);
    expect(res2.bar.time).toBe(1700006400 + 3600);
    expect(res2.bar.open).toBe(1.08612);
    expect(res2.bar.close).toBe(1.08635);
    expect(res2.bar.high).toBe(1.08635);
    expect(res2.bar.low).toBe(1.08612);
  });
});
