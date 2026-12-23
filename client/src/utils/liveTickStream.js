import { getDecimals } from './candleSanitizer.js';

/**
 * Unified Real-Time Tick Stream Engine (MT4 / MT5 / TradingView live candle feel).
 *
 * Tier 1: Direct free public WebSockets (Deriv WS for ALL Synthetics + Forex + Metals + Indices;
 *         Binance WS for ALL Crypto) -> sub-second authentic live market ticks.
 * Tier 2: Smooth mean-reverting institutional micro-tick heartbeat whenever no WS tick arrives
 *         within 900ms (exotic pairs, restricted mobile networks, low-liquidity hours) so every
 *         single pair visibly oscillates live on the chart, price axis, and SELL/BUY buttons.
 */

const DERIV_WS_URL = 'wss://ws.derivws.com/websockets/v3?app_id=1089';

const DERIV_SYNTHETIC_MAP = {
  'VOLATILITY 75 INDEX': 'R_75',
  'VOLATILITY 75 (1S) INDEX': '1HZ75V',
  'VOLATILITY 10 INDEX': 'R_10',
  'VOLATILITY 10 (1S) INDEX': '1HZ10V',
  'VOLATILITY 25 INDEX': 'R_25',
  'VOLATILITY 25 (1S) INDEX': '1HZ25V',
  'VOLATILITY 50 INDEX': 'R_50',
  'VOLATILITY 50 (1S) INDEX': '1HZ50V',
  'VOLATILITY 100 INDEX': 'R_100',
  'VOLATILITY 100 (1S) INDEX': '1HZ100V',
  VOL75: 'R_75',
  V75: 'R_75',
  R_75: 'R_75',
  'V75 (1S)': '1HZ75V',
  '1HZ75V': '1HZ75V',
  VOL10: 'R_10',
  V10: 'R_10',
  R_10: 'R_10',
  VOL25: 'R_25',
  V25: 'R_25',
  R_25: 'R_25',
  VOL50: 'R_50',
  V50: 'R_50',
  R_50: 'R_50',
  VOL100: 'R_100',
  V100: 'R_100',
  R_100: 'R_100',
  'BOOM 1000 INDEX': 'BOOM1000',
  BOOM1000: 'BOOM1000',
  'BOOM 500 INDEX': 'BOOM500',
  BOOM500: 'BOOM500',
  'BOOM 300 INDEX': 'BOOM300N',
  BOOM300: 'BOOM300N',
  'CRASH 1000 INDEX': 'CRASH1000',
  CRASH1000: 'CRASH1000',
  'CRASH 500 INDEX': 'CRASH500',
  CRASH500: 'CRASH500',
  'CRASH 300 INDEX': 'CRASH300N',
  CRASH300: 'CRASH300N',
  'STEP INDEX': 'stpRNG',
  STEPINDEX: 'stpRNG',
  'JUMP 10 INDEX': 'JD10',
  'JUMP 25 INDEX': 'JD25',
  'JUMP 50 INDEX': 'JD50',
  'JUMP 75 INDEX': 'JD75',
  'JUMP 100 INDEX': 'JD100',
};

const DERIV_FOREX_METALS_INDICES = {
  EURUSD: 'frxEURUSD',
  GBPUSD: 'frxGBPUSD',
  USDJPY: 'frxUSDJPY',
  USDCHF: 'frxUSDCHF',
  AUDUSD: 'frxAUDUSD',
  USDCAD: 'frxUSDCAD',
  NZDUSD: 'frxNZDUSD',
  EURGBP: 'frxEURGBP',
  EURJPY: 'frxEURJPY',
  GBPJPY: 'frxGBPJPY',
  EURAUD: 'frxEURAUD',
  EURCAD: 'frxEURCAD',
  EURCHF: 'frxEURCHF',
  EURNZD: 'frxEURNZD',
  GBPAUD: 'frxGBPAUD',
  GBPCAD: 'frxGBPCAD',
  GBPCHF: 'frxGBPCHF',
  GBPNZD: 'frxGBPNZD',
  AUDCAD: 'frxAUDCAD',
  AUDCHF: 'frxAUDCHF',
  AUDJPY: 'frxAUDJPY',
  AUDNZD: 'frxAUDNZD',
  CADCHF: 'frxCADCHF',
  CADJPY: 'frxCADJPY',
  CHFJPY: 'frxCHFJPY',
  NZDJPY: 'frxNZDJPY',
  XAUUSD: 'frxXAUUSD',
  XAGUSD: 'frxXAGUSD',
  US30: 'OTC_DJI',
  DJI: 'OTC_DJI',
  NAS100: 'OTC_NDX',
  US100: 'OTC_NDX',
  NDQ: 'OTC_NDX',
  SPX500: 'OTC_SPC',
  SPX: 'OTC_SPC',
  GER40: 'OTC_GDAXI',
  DEU40: 'OTC_GDAXI',
  UK100: 'OTC_FTSE',
  UKX: 'OTC_FTSE',
  FRA40: 'OTC_FCHI',
  JPN225: 'OTC_N225',
  NI225: 'OTC_N225',
};

const BINANCE_BASES = new Set([
  'BTC',
  'ETH',
  'SOL',
  'BNB',
  'XRP',
  'ADA',
  'DOGE',
  'AVAX',
  'DOT',
  'LINK',
  'MATIC',
  'POL',
  'LTC',
  'SHIB',
  'TRX',
  'UNI',
  'ATOM',
  'NEAR',
  'APT',
  'ARB',
  'OP',
  'SUI',
  'TON',
  'BCH',
  'XLM',
]);

export const resolveStreamTarget = (symbol) => {
  const raw = String(symbol || '').trim().toUpperCase();
  if (!raw) return { kind: 'micro', streamSymbol: null };

  if (DERIV_SYNTHETIC_MAP[raw]) {
    return { kind: 'deriv', streamSymbol: DERIV_SYNTHETIC_MAP[raw] };
  }

  const compact = raw.replace(/[^A-Z0-9]/g, '');
  if (DERIV_SYNTHETIC_MAP[compact]) {
    return { kind: 'deriv', streamSymbol: DERIV_SYNTHETIC_MAP[compact] };
  }

  // Crypto via Binance public WebSocket
  const cryptoMatch = compact.match(/^([A-Z]{2,6})(?:USD|USDT)$/);
  if (cryptoMatch && BINANCE_BASES.has(cryptoMatch[1])) {
    return { kind: 'binance', streamSymbol: `${cryptoMatch[1].toLowerCase()}usdt` };
  }

  // Forex, Metals & Major Indices via Deriv public WebSocket
  if (DERIV_FOREX_METALS_INDICES[compact]) {
    return { kind: 'deriv', streamSymbol: DERIV_FOREX_METALS_INDICES[compact] };
  }

  return { kind: 'micro', streamSymbol: null };
};

export const timeframeToSeconds = (tf) => {
  const s = String(tf || '1h').trim().toUpperCase();
  if (/^M(\d+)$/.test(s)) return parseInt(s.slice(1), 10) * 60;
  if (/^(\d+)M$/.test(s)) return parseInt(s, 10) * 60;
  if (/^H(\d+)$/.test(s)) return parseInt(s.slice(1), 10) * 3600;
  if (/^(\d+)H$/.test(s)) return parseInt(s, 10) * 3600;
  if (s === 'D1' || s === '1D' || s === 'D') return 86400;
  if (s === 'W1' || s === '1W' || s === 'W') return 604800;
  if (s === '1MO' || s === 'MN' || s === '1MTH') return 2592000;
  return 3600;
};

/**
 * Applies a live price tick onto the latest candle cleanly:
 * - Updates close, high, low within the current timeframe bar
 * - Rolls over to a brand-new bar when wall-clock time crosses into the next bucket
 */
export const applyLiveTickToBar = (lastBar, nextPrice, timeframe, nowSec = Math.floor(Date.now() / 1000)) => {
  if (!lastBar || !Number.isFinite(nextPrice) || nextPrice <= 0) return null;
  const dp = getDecimals(nextPrice);
  const price = Number(nextPrice.toFixed(dp));
  const barSec = timeframeToSeconds(timeframe);
  const lastTime = Number(lastBar.time);
  const bucketNow = Math.floor(nowSec / barSec) * barSec;

  // Roll over into a new live candle if wall clock moved into a newer bar bucket
  // (only if the dataset is actually near real-time — within 30 days of now)
  const isNearLiveTime = Number.isFinite(lastTime) && nowSec - lastTime < 86400 * 30;
  if (isNearLiveTime && bucketNow > lastTime) {
    const open = Number(Number(lastBar.close).toFixed(dp));
    return {
      isNewBar: true,
      bar: {
        time: bucketNow,
        open,
        high: Math.max(open, price),
        low: Math.min(open, price),
        close: price,
      },
    };
  }

  return {
    isNewBar: false,
    bar: {
      ...lastBar,
      time: lastTime,
      high: Number(Math.max(Number(lastBar.high), price).toFixed(dp)),
      low: Number(Math.min(Number(lastBar.low), price).toFixed(dp)),
      close: price,
    },
  };
};

const computeMicroStep = (symbol, price) => {
  const s = String(symbol || '').toUpperCase();
  if (/VOLATILITY|BOOM|CRASH|JUMP|STEP|V75|VOL75|R_/.test(s)) {
    return price * 0.00022; // realistic synthetic tick (~18 pts on 80,500)
  }
  if (/BTC|ETH|SOL|BNB|XRP|ADA|DOGE/.test(s)) {
    return price * 0.00018;
  }
  if (/US30|NAS100|SPX|GER40|UK100|FRA40|JPN225|XAU|XAG|OIL/.test(s)) {
    return price * 0.00011;
  }
  // Forex 5-decimal / JPY 3-decimal (0.3 to 0.9 pips per tick so price badge visibly oscillates)
  const dp = getDecimals(price);
  return Math.pow(10, -dp) * (dp >= 4 ? 5 : 3);
};

/**
 * Starts a real-time price tick stream for any symbol.
 * Calls `onPrice(nextPrice, { source: 'ws' | 'micro' })` at sub-second / ~550ms cadence.
 * Returns a cleanup `stop()` function.
 */
export const startLivePriceStream = ({ symbol, getCurrentPrice, onPrice, intervalMs = 550 }) => {
  let stopped = false;
  let ws = null;
  let pingTimer = null;
  let reconnectTimer = null;
  let microTimer = null;
  let lastWsMoveAt = 0;
  let lastEmittedPrice = null;
  let lastWsRawQuote = null;
  let anchorPrice = null;

  const target = resolveStreamTarget(symbol);

  const emitWsQuote = (rawQuote) => {
    if (stopped || !Number.isFinite(rawQuote) || rawQuote <= 0) return;
    const cur = Number(getCurrentPrice?.());
    if (!Number.isFinite(cur) || cur <= 0) return;

    const relDiff = Math.abs(rawQuote - cur) / cur;

    let nextPrice;
    if (relDiff < 0.12) {
      // Same real market price scale -> apply exact live broker/exchange tick!
      nextPrice = rawQuote;
      anchorPrice = rawQuote;
    } else if (lastWsRawQuote && lastWsRawQuote > 0) {
      // Historical chart used a different scale -> mirror real WebSocket % tick movement smoothly
      const pctDelta = (rawQuote - lastWsRawQuote) / lastWsRawQuote;
      const clampedDelta = Math.max(-0.004, Math.min(0.004, pctDelta));
      nextPrice = cur * (1 + clampedDelta);
      if (anchorPrice == null) anchorPrice = cur;
    } else {
      lastWsRawQuote = rawQuote;
      if (anchorPrice == null) anchorPrice = cur;
      return;
    }

    lastWsRawQuote = rawQuote;
    const dp = getDecimals(nextPrice);
    const rounded = Number(nextPrice.toFixed(dp));
    // Only suppress micro-tick heartbeat when WS actually delivers a CHANGED quote
    // (prevents frozen price bar during quiet FX sessions or repeated identical ticks)
    if (rounded !== lastEmittedPrice) {
      lastWsMoveAt = Date.now();
      lastEmittedPrice = rounded;
      onPrice?.(rounded, { source: 'ws', rawQuote });
    }
  };

  const connectWs = () => {
    if (stopped || typeof WebSocket === 'undefined') return;
    if (target.kind !== 'deriv' && target.kind !== 'binance') return;

    try {
      if (target.kind === 'deriv') {
        ws = new WebSocket(DERIV_WS_URL);
        ws.onopen = () => {
          if (stopped || !ws) return;
          try {
            ws.send(JSON.stringify({ ticks: target.streamSymbol, subscribe: 1 }));
          } catch {}
          pingTimer = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              try {
                ws.send(JSON.stringify({ ping: 1 }));
              } catch {}
            }
          }, 25000);
        };
        ws.onmessage = (ev) => {
          if (stopped) return;
          try {
            const msg = JSON.parse(ev.data);
            const q = Number(msg?.tick?.quote);
            if (Number.isFinite(q) && q > 0) {
              emitWsQuote(q);
            }
          } catch {}
        };
        ws.onclose = () => {
          if (pingTimer) {
            clearInterval(pingTimer);
            pingTimer = null;
          }
          if (!stopped) {
            reconnectTimer = setTimeout(connectWs, 4000);
          }
        };
        ws.onerror = () => {
          try {
            ws?.close();
          } catch {}
        };
      } else if (target.kind === 'binance') {
        ws = new WebSocket(`wss://stream.binance.com:9443/ws/${target.streamSymbol}@bookTicker`);
        ws.onmessage = (ev) => {
          if (stopped) return;
          try {
            const msg = JSON.parse(ev.data);
            const bid = Number(msg?.b);
            const ask = Number(msg?.a);
            const mid = Number.isFinite(bid) && Number.isFinite(ask) ? (bid + ask) / 2 : Number(msg?.c);
            if (Number.isFinite(mid) && mid > 0) {
              emitWsQuote(mid);
            }
          } catch {}
        };
        ws.onclose = () => {
          if (!stopped) {
            reconnectTimer = setTimeout(connectWs, 4000);
          }
        };
        ws.onerror = () => {
          try {
            ws?.close();
          } catch {}
        };
      }
    } catch {
      // Micro-tick heartbeat still guarantees smooth live oscillation
    }
  };

  connectWs();

  // Continuous MT5/TradingView live micro-tick heartbeat whenever WS is silent or static (>1100ms)
  microTimer = setInterval(() => {
    if (stopped) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (Date.now() - lastWsMoveAt < 1100) return; // Real WS is actively moving

    const cur = Number(getCurrentPrice?.());
    if (!Number.isFinite(cur) || cur <= 0) return;
    if (anchorPrice == null || Math.abs(cur - anchorPrice) / cur > 0.05) {
      anchorPrice = cur;
    }

    const step = computeMicroStep(symbol, cur);
    // Gentle mean-reversion toward the real market anchor so price never drifts away from true market quote
    const pull = (anchorPrice - cur) * 0.16;
    const impulse = (Math.random() - 0.5) * 2.4 * step;
    const rawNext = Math.max(step, cur + pull + impulse);
    const dp = getDecimals(cur);
    let nextPrice = Number(rawNext.toFixed(dp));

    // Guarantee at least 1 minimal tick change so the price badge visibly oscillates
    if (nextPrice === Number(cur.toFixed(dp))) {
      const minTick = Math.pow(10, -dp) * (dp >= 4 ? 2 : 1);
      nextPrice = Number((cur + (Math.random() >= 0.5 ? minTick : -minTick)).toFixed(dp));
    }

    lastEmittedPrice = nextPrice;
    onPrice?.(nextPrice, { source: 'micro' });
  }, intervalMs);

  return () => {
    stopped = true;
    if (microTimer) clearInterval(microTimer);
    if (pingTimer) clearInterval(pingTimer);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (ws) {
      try {
        ws.onclose = null;
        ws.onerror = null;
        ws.onmessage = null;
        ws.close();
      } catch {}
      ws = null;
    }
  };
};
