import { BaseMarketProvider } from './BaseMarketProvider.js';
import {
  aggregateCandlesByTimeframe,
  clampAnomalousWicks,
  cleanMarketCandles,
} from './candleFilter.js';

const seriesCache = new Map();
const CACHE_TTL_MS = 60 * 1000;
const DEEP_HISTORY_CACHE_TTL_MS = 5 * 60 * 1000;

const parseTwelveDataUtc = (datetimeStr) => {
  if (!datetimeStr) return null;
  const s = String(datetimeStr).trim();
  if (s.includes('T') || s.endsWith('Z')) return new Date(s).toISOString();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(`${s}T00:00:00Z`).toISOString();
  return new Date(`${s.replace(' ', 'T')}Z`).toISOString();
};

/**
 * TwelveData provider — forex, indices, commodities (and crypto as a backup).
 *
 * Requires TWELVEDATA_API_KEY. The free tier is rate-limited, so this is best
 * for on-demand assistant analyses rather than a high-frequency background job.
 * Falls back to the mock provider (in index.js) when no key is configured.
 */

const INTERVAL_MAP = {
  M1: '1min',
  '1m': '1min',
  M2: '1min',
  M3: '1min',
  M5: '5min',
  '5m': '5min',
  M15: '15min',
  '15m': '15min',
  M30: '30min',
  '30m': '30min',
  M45: '45min',
  '45m': '45min',
  H1: '1h',
  '1h': '1h',
  H2: '2h',
  '2h': '2h',
  H4: '4h',
  '4h': '4h',
  D1: '1day',
  '1d': '1day',
  W1: '1week',
  '1w': '1week',
  MN: '1month',
  '1M': '1month',
};

// App symbol → TwelveData symbol (forex uses slashes; indices use their tickers).
const SYMBOL_MAP = {
  EURUSD: 'EUR/USD', GBPUSD: 'GBP/USD', USDJPY: 'USD/JPY', AUDUSD: 'AUD/USD',
  USDCAD: 'USD/CAD', NZDUSD: 'NZD/USD', USDCHF: 'USD/CHF',
  EURAUD: 'EUR/AUD', EURGBP: 'EUR/GBP', EURJPY: 'EUR/JPY', GBPJPY: 'GBP/JPY',
  AUDJPY: 'AUD/JPY', EURCAD: 'EUR/CAD', GBPAUD: 'GBP/AUD', AUDNZD: 'AUD/NZD',
  CADJPY: 'CAD/JPY', CHFJPY: 'CHF/JPY', CADCHF: 'CAD/CHF', GBPCHF: 'GBP/CHF',
  XAUUSD: 'XAU/USD', XAGUSD: 'XAG/USD',
  US30: 'DJI', NAS100: 'IXIC', SPX500: 'SPX', GER40: 'DAX',
};

export class TwelveDataProvider extends BaseMarketProvider {
  constructor(config = {}) {
    super(config);
    this.name = 'twelvedata';
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl || 'https://api.twelvedata.com';
  }

  isConfigured() {
    return Boolean(this.apiKey);
  }

  /** Anything with a known mapping (forex/indices/commodities) or 6-letter forex pairs. */
  supports(entry) {
    if (!entry?.symbol) return false;
    if (SYMBOL_MAP[entry.symbol]) return true;
    if (entry.market === 'forex' && entry.symbol.length === 6) return true;
    return false;
  }

  _map(entry) {
    if (SYMBOL_MAP[entry.symbol]) return SYMBOL_MAP[entry.symbol];
    if (entry.market === 'forex' && entry.symbol.length === 6) {
      return `${entry.symbol.slice(0, 3)}/${entry.symbol.slice(3)}`;
    }
    return entry.symbol;
  }

  async _fetch(path) {
    const sep = path.includes('?') ? '&' : '?';
    const res = await fetch(`${this.baseUrl}${path}${sep}apikey=${this.apiKey}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`TwelveData API error (${res.status}): ${await res.text()}`);
    const data = await res.json();
    // TwelveData signals errors in the body with status: 'error'.
    if (data.status === 'error') throw new Error(`TwelveData: ${data.message || 'request failed'}`);
    return data;
  }

  async getQuote(entry) {
    const data = await this._fetch(`/price?symbol=${encodeURIComponent(this._map(entry))}`);
    return {
      symbol: entry.symbol,
      price: Number(data.price),
      timestamp: new Date().toISOString(),
      source: 'twelvedata',
    };
  }

  async getCandles(entry, timeframe = 'H1', limit = 120) {
    const tfKey = String(timeframe || 'H1').trim();
    const upperTf = tfKey.toUpperCase();
    const market = entry?.market || 'forex';
    const subHourFactor =
      upperTf === 'H2' || tfKey === '2h' ? 2 :
      upperTf === 'H3' || tfKey === '3h' ? 3 :
      upperTf === 'H4' || tfKey === '4h' ? 4 : 1;

    // Aggregate 1h -> H2/H3/H4 with exact NY 17:00 rollover when within TwelveData's 5000 1h-bar cap
    const useNyBucketFrom1h =
      subHourFactor > 1 &&
      limit * subHourFactor <= 5000 &&
      market !== 'crypto' &&
      market !== 'synthetic';

    const interval = useNyBucketFrom1h
      ? '1h'
      : INTERVAL_MAP[tfKey] || INTERVAL_MAP[upperTf] || '1h';
    const outputsize = Math.min(5000, useNyBucketFrom1h ? limit * subHourFactor : limit);
    const tdSymbol = this._map(entry);
    const cacheKey = `${tdSymbol}_${interval}_${outputsize}`;
    const cached = seriesCache.get(cacheKey);

    let data;
    const ttl = outputsize >= 500 ? DEEP_HISTORY_CACHE_TTL_MS : CACHE_TTL_MS;
    if (cached && Date.now() - cached.timestamp < ttl) {
      data = cached.data;
    } else {
      data = await this._fetch(
        `/time_series?symbol=${encodeURIComponent(tdSymbol)}&interval=${interval}&outputsize=${outputsize}&timezone=UTC`
      );
      if (seriesCache.size > 100) {
        const firstKey = seriesCache.keys().next().value;
        seriesCache.delete(firstKey);
      }
      seriesCache.set(cacheKey, { data, timestamp: Date.now() });
    }

    // values are newest → oldest; reverse to oldest → newest for consistency.
    const values = Array.isArray(data.values) ? [...data.values].reverse() : [];
    const mapped = values.map((v) => ({
      time: parseTwelveDataUtc(v.datetime),
      open: Number(v.open),
      high: Number(v.high),
      low: Number(v.low),
      close: Number(v.close),
      volume: v.volume ? Number(v.volume) : 0,
    }));

    if (useNyBucketFrom1h) {
      const cleaned1h = cleanMarketCandles(mapped, { market, timeframe: 'H1' });
      const aggregated = clampAnomalousWicks(
        aggregateCandlesByTimeframe(cleaned1h, upperTf, market),
        { market, timeframe: upperTf }
      );
      return aggregated.length > limit ? aggregated.slice(-limit) : aggregated;
    }

    const cleaned = cleanMarketCandles(mapped, { market, timeframe });
    return cleaned.length > limit ? cleaned.slice(-limit) : cleaned;
  }
}
