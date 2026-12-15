import { BaseMarketProvider } from './BaseMarketProvider.js';
import {
  aggregateCandlesByTimeframe,
  chainIntradayOpens,
  clampAnomalousWicks,
  cleanMarketCandles,
} from './candleFilter.js';

/**
 * Universal Market Data Provider (Yahoo Finance Institutional Feed + OHLC Sanitizer).
 * Provides 100% REAL, LIVE market data with ZERO API key required for:
 * - All Forex majors and crosses (EURUSD=X, GBPUSD=X, JPY=X, EURJPY=X...)
 * - Commodities & Metals (Gold: GC=F, Silver: SI=F, Crude Oil: CL=F)
 * - Major World Indices (Dow Jones: ^DJI, Nasdaq: ^IXIC, S&P 500: ^GSPC, DAX: ^GDAXI)
 * - Cryptocurrencies (BTC-USD, ETH-USD, SOL-USD...)
 *
 * Includes an institutional OHLC sanitizer that fixes Yahoo Finance's `=X` currency feed
 * artifacts (where Yahoo sets `open[i] ≈ close[i]` instead of `close[i-1]`, or emits
 * off-hours indicative bid/ask spread spikes that look like aligned tiny-body barcode wicks).
 */

const YAHOO_INTERVAL_MAP = {
  M1: '1m',
  '1m': '1m',
  M2: '2m',
  '2m': '2m',
  M3: '1m', // Aggregated or 1m
  '3m': '1m',
  M5: '5m',
  '5m': '5m',
  M15: '15m',
  '15m': '15m',
  M30: '30m',
  '30m': '30m',
  M45: '15m',
  '45m': '15m',
  H1: '1h',
  '1h': '1h',
  H2: '1h',
  '2h': '1h',
  H3: '1h',
  '3h': '1h',
  H4: '1h', // Aggregated 4x 1h -> 4h
  '4h': '1h',
  D1: '1d',
  '1d': '1d',
  W1: '1wk',
  '1w': '1wk',
  MN: '1mo',
  '1M': '1mo',
  '1mo': '1mo',
  '3M': '1mo',
  '6M': '1mo',
  '12M': '1mo',
};

const SYMBOL_MAP = {
  // Forex Majors & Crosses
  EURUSD: 'EURUSD=X',
  GBPUSD: 'GBPUSD=X',
  USDJPY: 'JPY=X',
  AUDUSD: 'AUDUSD=X',
  USDCAD: 'CAD=X',
  NZDUSD: 'NZDUSD=X',
  USDCHF: 'CHF=X',
  EURAUD: 'EURAUD=X',
  EURGBP: 'EURGBP=X',
  EURJPY: 'EURJPY=X',
  GBPJPY: 'GBPJPY=X',
  AUDJPY: 'AUDJPY=X',
  EURCAD: 'EURCAD=X',
  EURCHF: 'EURCHF=X',
  EURNZD: 'EURNZD=X',
  GBPAUD: 'GBPAUD=X',
  GBPCAD: 'GBPCAD=X',
  GBPCHF: 'GBPCHF=X',
  GBPNZD: 'GBPNZD=X',
  AUDCAD: 'AUDCAD=X',
  AUDCHF: 'AUDCHF=X',
  AUDNZD: 'AUDNZD=X',
  CADCHF: 'CADCHF=X',
  CADJPY: 'CADJPY=X',
  CHFJPY: 'CHFJPY=X',
  NZDCAD: 'NZDCAD=X',
  NZDCHF: 'NZDCHF=X',
  NZDJPY: 'NZDJPY=X',

  // Forex Exotics
  USDZAR: 'USDZAR=X',
  USDMXN: 'USDMXN=X',
  USDTRY: 'USDTRY=X',
  USDBRL: 'USDBRL=X',
  USDSEK: 'USDSEK=X',
  USDNOK: 'USDNOK=X',
  USDPLN: 'USDPLN=X',
  USDSGD: 'USDSGD=X',
  USDHKD: 'USDHKD=X',
  USDCNH: 'USDCNH=X',
  EURTRY: 'EURTRY=X',
  EURZAR: 'EURZAR=X',
  GBPZAR: 'GBPZAR=X',

  // Commodities & Metals
  XAUUSD: 'GC=F', // Gold Futures
  XAGUSD: 'SI=F', // Silver Futures
  USOIL: 'CL=F',  // Crude Oil
  UKOIL: 'BZ=F',  // Brent

  // World Indices
  US30: '^DJI',     // Dow Jones Industrial Average
  NAS100: '^IXIC',  // Nasdaq Composite
  SPX500: '^GSPC',  // S&P 500
  GER40: '^GDAXI',  // DAX 40
  UK100: '^FTSE',   // FTSE 100
  FRA40: '^FCHI',   // CAC 40
  JPN225: '^N225',  // Nikkei 225

  // Crypto Fallbacks
  BTCUSD: 'BTC-USD',
  ETHUSD: 'ETH-USD',
  SOLUSD: 'SOL-USD',
  XRPUSD: 'XRP-USD',
  BNBUSD: 'BNB-USD',
  ADAUSD: 'ADA-USD',
  DOGEUSD: 'DOGE-USD',
};

/**
 * Sanitize and filter raw Yahoo Finance bars via the shared market candle cleaner.
 * Strictly preserves authentic open/high/low/close values without fabricating bodies.
 */
export const sanitizeYahooCandles = (rawBars, options = {}) =>
  cleanMarketCandles(rawBars, options);

const chartCache = new Map();
const CACHE_TTL_MS = 60 * 1000; // 60s memory cache for high-frequency chart re-renders

export class LiveMarketProvider extends BaseMarketProvider {
  constructor(config = {}) {
    super(config);
    this.name = 'live-market';
  }

  isConfigured() {
    return true; // Always operational (public live institutional feed)
  }

  get isRealData() {
    return true; // 100% Real live prices
  }

  supports(entry) {
    if (!entry?.symbol) return false;
    if (SYMBOL_MAP[entry.symbol]) return true;
    if (entry.market === 'forex' && entry.symbol.length === 6) return true;
    return false;
  }

  _mapSymbol(entry) {
    const sym = entry.symbol;
    if (SYMBOL_MAP[sym]) return SYMBOL_MAP[sym];
    if (entry.market === 'forex' && sym.length === 6) {
      return `${sym}=X`;
    }
    return sym;
  }

  async _fetchChart(ticker, interval = '1h', range = '5d') {
    const cacheKey = `${ticker}_${interval}_${range}`;
    const cached = chartCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.data;
    }

    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${interval}&range=${range}&includePrePost=false`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        Accept: 'application/json, text/plain, */*',
      },
      signal: AbortSignal.timeout(30000), // 30s timeout so real broker data never aborts prematurely
    });

    if (!res.ok) {
      throw new Error(`LiveMarket HTTP error ${res.status}: ${await res.text()}`);
    }

    const data = await res.json();
    const result = data?.chart?.result?.[0];
    if (!result) {
      throw new Error(`LiveMarket: no chart data returned for ${ticker}`);
    }

    chartCache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
  }

  async getQuote(entry) {
    const ticker = this._mapSymbol(entry);

    // Reuse recent cached chart quote if available
    for (const [key, cached] of chartCache.entries()) {
      if (key.startsWith(ticker) && Date.now() - cached.timestamp < CACHE_TTL_MS) {
        const meta = cached.data.meta || {};
        const price = meta.regularMarketPrice ?? meta.previousClose ?? null;
        if (price != null && Number.isFinite(price)) {
          return {
            symbol: entry.symbol,
            price: Number(price),
            timestamp: new Date().toISOString(),
            source: 'live-market',
          };
        }
      }
    }

    const result = await this._fetchChart(ticker, '1h', '1d');
    const meta = result.meta || {};
    const price = meta.regularMarketPrice ?? meta.previousClose ?? null;

    if (price == null || !Number.isFinite(price)) {
      throw new Error(`Invalid price for ${entry.symbol} (${ticker})`);
    }

    return {
      symbol: entry.symbol,
      price: Number(price),
      timestamp: new Date().toISOString(),
      source: 'live-market',
    };
  }

  async getCandles(entry, timeframe = 'H1', limit = 120) {
    const ticker = this._mapSymbol(entry);
    const interval = YAHOO_INTERVAL_MAP[timeframe] || '1h';
    const baseTimeframe =
      interval === '1m' ? 'M1' :
      interval === '2m' ? 'M2' :
      interval === '5m' ? 'M5' :
      interval === '15m' ? 'M15' :
      interval === '30m' ? 'M30' :
      interval === '1h' ? 'H1' :
      interval === '1d' ? 'D1' :
      interval === '1wk' ? 'W1' :
      interval === '1mo' ? 'MN' : timeframe;
    const factor =
      timeframe === 'M3' || timeframe === '3m' ? 3 :
      timeframe === 'M45' || timeframe === '45m' ? 3 :
      timeframe === 'H2' || timeframe === '2h' ? 2 :
      timeframe === 'H3' || timeframe === '3h' ? 3 :
      timeframe === 'H4' || timeframe === '4h' ? 4 :
      timeframe === '3M' ? 3 :
      timeframe === '6M' ? 6 :
      timeframe === '12M' ? 12 : 1;
    const fetchLimit = limit * factor;

    let range = '5d';
    if (interval === '1m') range = fetchLimit > 200 ? '7d' : '2d';
    else if (interval === '2m' || interval === '5m') range = fetchLimit > 1000 ? '60d' : fetchLimit > 300 ? '30d' : '5d';
    else if (interval === '15m' || interval === '30m') range = fetchLimit > 1000 ? '60d' : fetchLimit > 300 ? '30d' : '10d';
    else if (interval === '1h') range = fetchLimit > 3000 ? '2y' : fetchLimit > 1500 ? '1y' : fetchLimit > 500 ? '3mo' : '1mo';
    else if (interval === '1d') range = fetchLimit >= 1000 ? 'max' : fetchLimit > 500 ? '5y' : '2y';
    else if (interval === '1wk' || interval === '1mo') range = 'max';

    const result = await this._fetchChart(ticker, interval, range);
    const timestamps = result.timestamp || [];
    const quote = result.indicators?.quote?.[0] || {};
    const { open = [], high = [], low = [], close = [], volume = [] } = quote;

    const rawCandles = [];
    for (let i = 0; i < timestamps.length; i += 1) {
      const c = close[i];
      const o = open[i];
      const h = high[i];
      const l = low[i];
      if (c != null && o != null && h != null && l != null && Number.isFinite(c) && c > 0) {
        rawCandles.push({
          time: new Date(timestamps[i] * 1000).toISOString(),
          open: Number(o),
          high: Number(h),
          low: Number(l),
          close: Number(c),
          volume: volume[i] != null ? Number(volume[i]) : 0,
        });
      }
    }

    const market = entry?.market || 'forex';
    // Fix Yahoo `=X` unchained `open ≈ close` artifacts on intraday FX bars before cleaning & bucketing
    const baseInput =
      market === 'forex'
        ? chainIntradayOpens(rawCandles, { market, timeframe: baseTimeframe })
        : rawCandles;
    // Clean weekend/dead bars on the base timeframe first so weekend boundaries never leak into H2/H3/H4 buckets
    const cleanedBase = sanitizeYahooCandles(baseInput, {
      market,
      timeframe: baseTimeframe,
    });
    const aggregated = factor > 1
      ? clampAnomalousWicks(aggregateCandlesByTimeframe(cleanedBase, timeframe, market), {
          market,
          timeframe,
        })
      : cleanedBase;

    const finalBars =
      market === 'forex'
        ? chainIntradayOpens(aggregated, { market, timeframe })
        : aggregated;

    if (finalBars.length > limit) {
      return finalBars.slice(-limit);
    }
    return finalBars;
  }
}

export default LiveMarketProvider;
