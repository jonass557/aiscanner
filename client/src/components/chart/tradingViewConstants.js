// TradingView-parity constants, providers, timeframes, chart types, and default settings

export const DATA_PROVIDERS = [
  { id: 'ICE', name: 'ICE', badge: '+43', color: '#1e3a5f', short: 'ICE' },
  { id: 'OANDA', name: 'OANDA', color: '#0f172a', short: 'OANDA' },
  { id: 'FXCM', name: 'FXCM', color: '#1d4ed8', short: 'FXCM' },
  { id: 'FOREXCOM', name: 'FOREXCOM', color: '#16a34a', short: 'FXC' },
  { id: 'Pepperstone', name: 'Pepperstone', color: '#2563eb', short: 'PEP' },
  { id: 'IC', name: 'IC Markets', color: '#15803d', short: 'IC' },
  { id: 'CMC Markets', name: 'CMC Markets', color: '#111827', short: 'CMC' },
  { id: 'Eightcap', name: 'Eightcap', color: '#059669', short: '8' },
  { id: 'Fusion Markets', name: 'Fusion Markets', color: '#7c3aed', short: 'FM' },
];

export const TV_RECENT_SYMBOLS = [
  // FOREX — Majeures, Mineures & Exotiques
  { symbol: 'EURUSD', name: 'EUR/USD · Euro / Dollar US', category: 'FOREX', provider: 'OANDA', base: 1.0865, badgeColor: '#2563eb' },
  { symbol: 'GBPUSD', name: 'GBP/USD · Livre Sterling / Dollar US', category: 'FOREX', provider: 'OANDA', base: 1.271, badgeColor: '#1d4ed8' },
  { symbol: 'USDJPY', name: 'USD/JPY · Dollar US / Yen Japonais', category: 'FOREX', provider: 'FXCM', base: 156.2, badgeColor: '#dc2626' },
  { symbol: 'USDCHF', name: 'USD/CHF · Dollar US / Franc Suisse', category: 'FOREX', provider: 'OANDA', base: 0.904, badgeColor: '#dc2626' },
  { symbol: 'AUDUSD', name: 'AUD/USD · Dollar Australien / Dollar US', category: 'FOREX', provider: 'IC', base: 0.664, badgeColor: '#15803d' },
  { symbol: 'USDCAD', name: 'USD/CAD · Dollar US / Dollar Canadien', category: 'FOREX', provider: 'FXCM', base: 1.368, badgeColor: '#1d4ed8' },
  { symbol: 'NZDUSD', name: 'NZD/USD · Dollar Néo-Zélandais / Dollar US', category: 'FOREX', provider: 'Pepperstone', base: 0.61, badgeColor: '#2563eb' },
  { symbol: 'EURGBP', name: 'EUR/GBP · Euro / Livre Sterling', category: 'FOREX', provider: 'OANDA', base: 0.855, badgeColor: '#2563eb' },
  { symbol: 'EURJPY', name: 'EUR/JPY · Euro / Yen Japonais', category: 'FOREX', provider: 'OANDA', base: 169.7, badgeColor: '#2563eb' },
  { symbol: 'GBPJPY', name: 'GBP/JPY · Livre Sterling / Yen Japonais', category: 'FOREX', provider: 'FXCM', base: 198.4, badgeColor: '#1d4ed8' },
  { symbol: 'EURAUD', name: 'EUR/AUD · Euro / Dollar Australien', category: 'FOREX', provider: 'IC', base: 1.636, badgeColor: '#15803d' },
  { symbol: 'EURCAD', name: 'EUR/CAD · Euro / Dollar Canadien', category: 'FOREX', provider: 'FXCM', base: 1.486, badgeColor: '#1d4ed8' },
  { symbol: 'EURCHF', name: 'EUR/CHF · Euro / Franc Suisse', category: 'FOREX', provider: 'OANDA', base: 0.982, badgeColor: '#2563eb' },
  { symbol: 'EURNZD', name: 'EUR/NZD · Euro / Dollar Néo-Zélandais', category: 'FOREX', provider: 'Pepperstone', base: 1.778, badgeColor: '#2563eb' },
  { symbol: 'GBPAUD', name: 'GBP/AUD · Livre Sterling / Dollar Australien', category: 'FOREX', provider: 'IC', base: 1.913, badgeColor: '#15803d' },
  { symbol: 'GBPCAD', name: 'GBP/CAD · Livre Sterling / Dollar Canadien', category: 'FOREX', provider: 'FXCM', base: 1.738, badgeColor: '#1d4ed8' },
  { symbol: 'GBPCHF', name: 'GBP/CHF · Livre Sterling / Franc Suisse', category: 'FOREX', provider: 'OANDA', base: 1.148, badgeColor: '#1d4ed8' },
  { symbol: 'GBPNZD', name: 'GBP/NZD · Livre Sterling / Dollar Néo-Zélandais', category: 'FOREX', provider: 'Pepperstone', base: 2.082, badgeColor: '#2563eb' },
  { symbol: 'AUDCAD', name: 'AUD/CAD · Dollar Australien / Canadien', category: 'FOREX', provider: 'IC', base: 0.908, badgeColor: '#15803d' },
  { symbol: 'AUDCHF', name: 'AUD/CHF · Dollar Australien / Franc Suisse', category: 'FOREX', provider: 'OANDA', base: 0.601, badgeColor: '#15803d' },
  { symbol: 'AUDJPY', name: 'AUD/JPY · Dollar Australien / Yen', category: 'FOREX', provider: 'FXCM', base: 103.7, badgeColor: '#15803d' },
  { symbol: 'AUDNZD', name: 'AUD/NZD · Dollar Australien / Kiwi', category: 'FOREX', provider: 'Pepperstone', base: 1.088, badgeColor: '#15803d' },
  { symbol: 'CADCHF', name: 'CAD/CHF · Dollar Canadien / Franc Suisse', category: 'FOREX', provider: 'ICE', base: 0.642, badgeColor: '#dc2626' },
  { symbol: 'CADJPY', name: 'CAD/JPY · Dollar Canadien / Yen', category: 'FOREX', provider: 'FXCM', base: 114.2, badgeColor: '#1d4ed8' },
  { symbol: 'CHFJPY', name: 'CHF/JPY · Franc Suisse / Yen', category: 'FOREX', provider: 'OANDA', base: 172.8, badgeColor: '#dc2626' },
  { symbol: 'NZDCAD', name: 'NZD/CAD · Dollar NZ / Canadien', category: 'FOREX', provider: 'Pepperstone', base: 0.835, badgeColor: '#2563eb' },
  { symbol: 'NZDCHF', name: 'NZD/CHF · Dollar NZ / Franc Suisse', category: 'FOREX', provider: 'OANDA', base: 0.552, badgeColor: '#2563eb' },
  { symbol: 'NZDJPY', name: 'NZD/JPY · Dollar NZ / Yen', category: 'FOREX', provider: 'FXCM', base: 95.3, badgeColor: '#2563eb' },
  { symbol: 'USDZAR', name: 'USD/ZAR · Dollar US / Rand Sud-Africain', category: 'FOREX', provider: 'OANDA', base: 18.25, badgeColor: '#059669' },
  { symbol: 'USDMXN', name: 'USD/MXN · Dollar US / Peso Mexicain', category: 'FOREX', provider: 'FXCM', base: 19.85, badgeColor: '#059669' },
  { symbol: 'USDTRY', name: 'USD/TRY · Dollar US / Livre Turque', category: 'FOREX', provider: 'OANDA', base: 34.25, badgeColor: '#dc2626' },
  { symbol: 'USDBRL', name: 'USD/BRL · Dollar US / Real Brésilien', category: 'FOREX', provider: 'ICE', base: 5.65, badgeColor: '#16a34a' },
  { symbol: 'USDSEK', name: 'USD/SEK · Dollar US / Couronne Suédoise', category: 'FOREX', provider: 'OANDA', base: 10.42, badgeColor: '#2563eb' },
  { symbol: 'USDNOK', name: 'USD/NOK · Dollar US / Couronne Norvégienne', category: 'FOREX', provider: 'OANDA', base: 10.88, badgeColor: '#1d4ed8' },
  { symbol: 'USDPLN', name: 'USD/PLN · Dollar US / Zloty Polonais', category: 'FOREX', provider: 'FXCM', base: 3.96, badgeColor: '#dc2626' },
  { symbol: 'USDSGD', name: 'USD/SGD · Dollar US / Dollar Singapour', category: 'FOREX', provider: 'OANDA', base: 1.312, badgeColor: '#2563eb' },
  { symbol: 'USDHKD', name: 'USD/HKD · Dollar US / Dollar Hong Kong', category: 'FOREX', provider: 'OANDA', base: 7.77, badgeColor: '#dc2626' },
  { symbol: 'USDCNH', name: 'USD/CNH · Dollar US / Yuan Offshore', category: 'FOREX', provider: 'FXCM', base: 7.12, badgeColor: '#dc2626' },
  { symbol: 'EURTRY', name: 'EUR/TRY · Euro / Livre Turque', category: 'FOREX', provider: 'OANDA', base: 37.2, badgeColor: '#dc2626' },
  { symbol: 'EURZAR', name: 'EUR/ZAR · Euro / Rand Sud-Africain', category: 'FOREX', provider: 'OANDA', base: 19.82, badgeColor: '#059669' },
  { symbol: 'GBPZAR', name: 'GBP/ZAR · Livre / Rand Sud-Africain', category: 'FOREX', provider: 'OANDA', base: 23.2, badgeColor: '#059669' },

  // COMMODITY — Métaux Précieux & Matières Premières
  { symbol: 'XAUUSD', name: 'Or (Gold Spot / XAUUSD)', category: 'COMMODITY', provider: 'OANDA', base: 2658.5, badgeColor: '#d97706', badgeText: 'AU' },
  { symbol: 'XAGUSD', name: 'Argent (Silver Spot / XAGUSD)', category: 'COMMODITY', provider: 'OANDA', base: 31.8, badgeColor: '#64748b', badgeText: 'AG' },
  { symbol: 'USOIL', name: 'Pétrole Brut WTI (USOIL)', category: 'COMMODITY', provider: 'FXCM', base: 74.5, badgeColor: '#1e293b', badgeText: 'WTI' },
  { symbol: 'UKOIL', name: 'Pétrole Brent Mer du Nord (UKOIL)', category: 'COMMODITY', provider: 'FXCM', base: 78.2, badgeColor: '#334155', badgeText: 'BR' },
  { symbol: 'NATGAS', name: 'Gaz Naturel (Natural Gas)', category: 'COMMODITY', provider: 'ICE', base: 2.85, badgeColor: '#0284c7', badgeText: 'NG' },
  { symbol: 'COPPER', name: 'Cuivre (Copper HG)', category: 'COMMODITY', provider: 'ICE', base: 4.35, badgeColor: '#b45309', badgeText: 'CU' },

  // INDEX — Indices Mondiaux
  { symbol: 'US30', name: 'Dow Jones Industrial (US30)', category: 'INDEX', provider: 'FXCM', base: 44120, badgeColor: '#0284c7', badgeText: '30' },
  { symbol: 'NAS100', name: 'Nasdaq 100 (NAS100)', category: 'INDEX', provider: 'FXCM', base: 20950, badgeColor: '#0284c7', badgeText: '100' },
  { symbol: 'SPX500', name: 'S&P 500 Index (SPX500)', category: 'INDEX', provider: 'OANDA', base: 5980, badgeColor: '#dc2626', badgeText: '500' },
  { symbol: 'GER40', name: 'DAX 40 Allemagne (GER40)', category: 'INDEX', provider: 'IC', base: 19450, badgeColor: '#1d4ed8', badgeText: '40' },
  { symbol: 'UK100', name: 'FTSE 100 Royaume-Uni (UK100)', category: 'INDEX', provider: 'IC', base: 8280, badgeColor: '#7f1d1d', badgeText: '100' },
  { symbol: 'FRA40', name: 'CAC 40 France (FRA40)', category: 'INDEX', provider: 'OANDA', base: 7520, badgeColor: '#1e3a8a', badgeText: '40' },
  { symbol: 'JPN225', name: 'Nikkei 225 Japon (JPN225)', category: 'INDEX', provider: 'OANDA', base: 38900, badgeColor: '#1e40af', badgeText: '225' },

  // CRYPTO — Crypto-Monnaies
  { symbol: 'BTCUSD', name: 'Bitcoin (BTC/USD)', category: 'CRYPTO', provider: 'Binance', base: 96500, badgeColor: '#f59e0b', badgeText: '₿' },
  { symbol: 'ETHUSD', name: 'Ethereum (ETH/USD)', category: 'CRYPTO', provider: 'Binance', base: 3420, badgeColor: '#6366f1', badgeText: 'Ξ' },
  { symbol: 'SOLUSD', name: 'Solana (SOL/USD)', category: 'CRYPTO', provider: 'Binance', base: 185, badgeColor: '#14b8a6', badgeText: 'SOL' },
  { symbol: 'XRPUSD', name: 'Ripple XRP (XRP/USD)', category: 'CRYPTO', provider: 'Binance', base: 1.45, badgeColor: '#334155', badgeText: 'XRP' },
  { symbol: 'BNBUSD', name: 'Binance Coin (BNB/USD)', category: 'CRYPTO', provider: 'Binance', base: 640, badgeColor: '#eab308', badgeText: 'BNB' },
  { symbol: 'ADAUSD', name: 'Cardano (ADA/USD)', category: 'CRYPTO', provider: 'Binance', base: 0.78, badgeColor: '#2563eb', badgeText: 'ADA' },
  { symbol: 'DOGEUSD', name: 'Dogecoin (DOGE/USD)', category: 'CRYPTO', provider: 'Binance', base: 0.32, badgeColor: '#d97706', badgeText: 'DG' },
  { symbol: 'AVAXUSD', name: 'Avalanche (AVAX/USD)', category: 'CRYPTO', provider: 'Binance', base: 38.5, badgeColor: '#dc2626', badgeText: 'AVX' },
  { symbol: 'DOTUSD', name: 'Polkadot (DOT/USD)', category: 'CRYPTO', provider: 'Binance', base: 7.2, badgeColor: '#db2777', badgeText: 'DOT' },
  { symbol: 'LINKUSD', name: 'Chainlink (LINK/USD)', category: 'CRYPTO', provider: 'Binance', base: 18.4, badgeColor: '#1d4ed8', badgeText: 'LNK' },

  // SYNTHETIC — Indices Synthétiques (Deriv)
  { symbol: 'Volatility 75 Index', name: 'Volatility 75 Index (V75)', category: 'SYNTHETIC', provider: 'Deriv', base: 325400, badgeColor: '#ef4444', badgeText: 'V75' },
  { symbol: 'Volatility 100 Index', name: 'Volatility 100 Index (V100)', category: 'SYNTHETIC', provider: 'Deriv', base: 1840, badgeColor: '#dc2626', badgeText: 'V100' },
  { symbol: 'Volatility 50 Index', name: 'Volatility 50 Index (V50)', category: 'SYNTHETIC', provider: 'Deriv', base: 412.5, badgeColor: '#f97316', badgeText: 'V50' },
  { symbol: 'Volatility 25 Index', name: 'Volatility 25 Index (V25)', category: 'SYNTHETIC', provider: 'Deriv', base: 2450, badgeColor: '#ea580c', badgeText: 'V25' },
  { symbol: 'Volatility 10 Index', name: 'Volatility 10 Index (V10)', category: 'SYNTHETIC', provider: 'Deriv', base: 1250, badgeColor: '#eab308', badgeText: 'V10' },
  { symbol: 'Boom 1000 Index', name: 'Boom 1000 Index (Deriv)', category: 'SYNTHETIC', provider: 'Deriv', base: 12500, badgeColor: '#10b981', badgeText: 'B1K' },
  { symbol: 'Crash 1000 Index', name: 'Crash 1000 Index (Deriv)', category: 'SYNTHETIC', provider: 'Deriv', base: 6400, badgeColor: '#ef4444', badgeText: 'C1K' },
  { symbol: 'Boom 500 Index', name: 'Boom 500 Index (Deriv)', category: 'SYNTHETIC', provider: 'Deriv', base: 4820, badgeColor: '#059669', badgeText: 'B500' },
  { symbol: 'Crash 500 Index', name: 'Crash 500 Index (Deriv)', category: 'SYNTHETIC', provider: 'Deriv', base: 3910, badgeColor: '#dc2626', badgeText: 'C500' },
  { symbol: 'Boom 300 Index', name: 'Boom 300 Index (Deriv)', category: 'SYNTHETIC', provider: 'Deriv', base: 3200, badgeColor: '#16a34a', badgeText: 'B300' },
  { symbol: 'Crash 300 Index', name: 'Crash 300 Index (Deriv)', category: 'SYNTHETIC', provider: 'Deriv', base: 2800, badgeColor: '#b91c1c', badgeText: 'C300' },
  { symbol: 'Step Index', name: 'Step Index (Deriv)', category: 'SYNTHETIC', provider: 'Deriv', base: 8420, badgeColor: '#6366f1', badgeText: 'STP' },
];

export const TV_TIMEFRAME_GROUPS = [
  {
    key: 'TICKS',
    label: 'TICKS',
    items: [
      { id: '1t', label: '1 tick', short: '1t', chartTf: '1m' },
      { id: '10t', label: '10 ticks', short: '10t', chartTf: '1m' },
      { id: '100t', label: '100 ticks', short: '100t', chartTf: '1m' },
      { id: '1000t', label: '1000 ticks', short: '1000t', chartTf: '5m' },
    ],
  },
  {
    key: 'SECONDS',
    label: 'SECONDS',
    items: [
      { id: '1s', label: '1 second', short: '1s', chartTf: '1m' },
      { id: '5s', label: '5 seconds', short: '5s', chartTf: '1m' },
      { id: '10s', label: '10 seconds', short: '10s', chartTf: '1m' },
      { id: '15s', label: '15 seconds', short: '15s', chartTf: '1m' },
      { id: '30s', label: '30 seconds', short: '30s', chartTf: '1m' },
      { id: '45s', label: '45 seconds', short: '45s', chartTf: '1m' },
    ],
  },
  {
    key: 'MINUTES',
    label: 'MINUTES',
    items: [
      { id: 'M1', label: '1 minute', short: '1m', chartTf: '1m' },
      { id: 'M2', label: '2 minutes', short: '2m', chartTf: '2m' },
      { id: 'M3', label: '3 minutes', short: '3m', chartTf: '3m' },
      { id: 'M5', label: '5 minutes', short: '5m', chartTf: '5m' },
      { id: 'M10', label: '10 minutes', short: '10m', chartTf: '10m' },
      { id: 'M15', label: '15 minutes', short: '15m', chartTf: '15m' },
      { id: 'M30', label: '30 minutes', short: '30m', chartTf: '30m' },
      { id: 'M45', label: '45 minutes', short: '45m', chartTf: '45m' },
    ],
  },
  {
    key: 'HOURS',
    label: 'HOURS',
    items: [
      { id: 'H1', label: '1 hour', short: '1h', chartTf: '1h' },
      { id: 'H2', label: '2 hours', short: '2h', chartTf: '2h' },
      { id: 'H3', label: '3 hours', short: '3h', chartTf: '3h' },
      { id: 'H4', label: '4 hours', short: '4h', chartTf: '4h' },
    ],
  },
  {
    key: 'DAYS',
    label: 'DAYS',
    items: [
      { id: 'D1', label: '1 day', short: 'D', chartTf: '1d' },
      { id: 'W1', label: '1 week', short: 'W', chartTf: '1w' },
      { id: 'MN', label: '1 month', short: 'M', chartTf: '1M' },
      { id: '3M', label: '3 months', short: '3M', chartTf: '3M' },
      { id: '6M', label: '6 months', short: '6M', chartTf: '6M' },
      { id: '12M', label: '12 months', short: '12M', chartTf: '12M' },
    ],
  },
];

export const TV_CHART_TYPES = [
  { id: 'bar', label: 'Bars', group: 1 },
  { id: 'candlestick', label: 'Candles', group: 1 },
  { id: 'hollow_candles', label: 'Hollow candles', group: 1 },
  { id: 'volume_candles', label: 'Volume candles', group: 1 },
  { id: 'line', label: 'Line', group: 2 },
  { id: 'line_markers', label: 'Line with markers', group: 2 },
  { id: 'step_line', label: 'Step line', group: 2 },
  { id: 'area', label: 'Area', group: 3 },
  { id: 'hlc_area', label: 'HLC area', group: 3 },
  { id: 'baseline', label: 'Baseline', group: 3 },
  { id: 'columns', label: 'Columns', group: 4 },
  { id: 'high_low', label: 'High-low', group: 4 },
  { id: 'volume_footprint', label: 'Volume footprint', group: 5 },
  { id: 'tpo', label: 'Time price opportunity', group: 5 },
  { id: 'session_vp', label: 'Session volume profile', group: 5 },
];

export const TV_INDICATORS_LIST = [
  { id: 'ichimoku', name: 'Ichimoku cloud', category: 'Trend', favorite: true },
  { id: 'rsi', name: 'Relative strength index', category: 'Oscillators', favorite: true },
  { id: 'ema9', name: 'EMA 9 (Exponential Moving Average)', category: 'Moving Averages', favorite: false },
  { id: 'ema21', name: 'EMA 21 (Exponential Moving Average)', category: 'Moving Averages', favorite: false },
  { id: 'ema50', name: 'EMA 50 (Exponential Moving Average)', category: 'Moving Averages', favorite: false },
  { id: 'ema200', name: 'EMA 200 (Exponential Moving Average)', category: 'Moving Averages', favorite: false },
  { id: 'sma20', name: 'SMA 20 (Simple Moving Average)', category: 'Moving Averages', favorite: false },
  { id: 'sma50', name: 'SMA 50 (Simple Moving Average)', category: 'Moving Averages', favorite: false },
  { id: 'bollinger', name: 'Bollinger Bands (20, 2)', category: 'Volatility', favorite: false },
  { id: 'macd', name: 'MACD (12, 26, 9)', category: 'Momentum', favorite: false },
  { id: 'volume', name: 'Volume', category: 'Volume', favorite: false },
];

export const TV_BROKERS = [
  { id: 'aiscanner_paper', name: 'AIscanner Paper Trading', desc: 'Simulateur intégré temps réel & backtesting', badge: 'Connecté', color: '#10b981' },
  { id: 'oanda', name: 'OANDA', desc: 'Forex & CFDs · Exécution institutionnelle', badge: 'Populaire', color: '#0f172a' },
  { id: 'pepperstone', name: 'Pepperstone', desc: 'Spreads Razor dès 0.0 pips · MT4/MT5', badge: 'ECN', color: '#2563eb' },
  { id: 'icmarkets', name: 'IC Markets', desc: 'Liquidité Raw Spread · Forex & Indices', badge: 'ECN', color: '#16a34a' },
  { id: 'fxcm', name: 'FXCM', desc: 'Broker Forex régulé & flux multi-actifs', badge: 'Forex', color: '#1d4ed8' },
  { id: 'deriv', name: 'Deriv', desc: 'Indices Synthétiques (Vol 75, Boom/Crash)', badge: 'Synthétiques', color: '#ef4444' },
];

export const DEFAULT_TV_SETTINGS = {
  symbol: {
    colorBarsOnPrevClose: false,
    bodyEnabled: true,
    bodyUpColor: '#10b981',
    bodyDownColor: '#ef4444',
    bordersEnabled: true,
    borderUpColor: '#10b981',
    borderDownColor: '#ef4444',
    wickEnabled: true,
    wickUpColor: '#10b981',
    wickDownColor: '#ef4444',
    precision: 'Default',
    timezone: '(UTC-5) New York',
  },
  statusLine: {
    logo: true,
    title: true,
    titleMode: 'Name',
    openMarketStatus: true,
    chartValues: true,
    barChangeValues: true,
    volume: false,
    lastDayChangeValues: false,
    buySellButtons: true,
    backgroundEnabled: true,
    backgroundOpacity: 50,
  },
  scalesAndLines: {
    currencyAndUnit: 'Always visible',
    scaleModes: 'Visible on mouse over',
    lockPriceToBarRatio: false,
    priceToBarRatio: '0.0015713',
    scalesPlacement: 'Auto',
    noOverlappingLabels: true,
    plusButton: true,
    countdownToBarClose: true,
    symbolLabelMode: 'Name, value, line',
    symbolLineColor: '#089981',
  },
  canvas: {
    backgroundType: 'Solid',
    backgroundColor: '#090d16',
    verticalGridLines: true,
    verticalGridColor: '#1e293b',
    horizontalGridLines: true,
    horizontalGridColor: '#1e293b',
    crosshairColor: '#64748b',
    watermark: 'Replay mode',
    watermarkColor: '#334155',
    scalesTextColor: '#94a3b8',
    scalesTextSize: '12',
    scalesLinesColor: '#334155',
  },
  trading: {
    buySellButtons: true,
    oneClickTrading: false,
    executionSound: false,
    executionSoundVolume: 65,
    executionSoundType: 'Alarm Clock',
    showOnlyRejectionNotifications: false,
    positionsAndOrders: true,
    reversePositionButton: true,
  },
  alerts: {
    alertLines: true,
    alertVolume: 70,
    onlyActiveAlerts: false,
    popupNotifications: true,
  },
  events: {
    ideas: false,
    ideasFilter: 'All ideas',
    economicEvents: true,
    onlyFutureEvents: true,
    eventsBreaks: false,
    latestNews: true,
    newsNotification: false,
  },
};

export function getProviderRowsForSymbol(symbol, baseName) {
  const clean = (symbol || 'EURUSD').replace('/', '').toUpperCase();
  const displayPair = clean.length === 6 ? `${clean.slice(0, 3)} / ${clean.slice(3)}` : clean;
  const label = baseName || displayPair;
  return DATA_PROVIDERS.map((prov, idx) => ({
    symbol: clean,
    description:
      idx === 0
        ? label.toUpperCase()
        : idx === 1
        ? displayPair.replace(' ', '')
        : label,
    provider: prov.id,
    providerName: prov.name,
    badge: prov.badge || null,
    color: prov.color,
    short: prov.short,
  }));
}
