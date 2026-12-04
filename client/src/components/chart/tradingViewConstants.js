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
  { symbol: 'EURCAD', name: 'Euro vs. Canadian Dollar', category: 'FOREX', provider: 'FXCM', base: 1.486, badgeColor: '#1d4ed8' },
  { symbol: 'USDCAD', name: 'US Dollar vs. Canadian Dollar', category: 'FOREX', provider: 'FXCM', base: 1.368, badgeColor: '#1d4ed8' },
  { symbol: 'CADCHF', name: 'Canadian Dollar / Swiss Franc', category: 'FOREX', provider: 'ICE', base: 0.642, badgeColor: '#dc2626' },
  { symbol: 'EURUSD', name: 'Euro / US Dollar', category: 'FOREX', provider: 'OANDA', base: 1.0865, badgeColor: '#2563eb' },
  { symbol: 'GBPUSD', name: 'British Pound / US Dollar', category: 'FOREX', provider: 'OANDA', base: 1.271, badgeColor: '#1d4ed8' },
  { symbol: 'USDJPY', name: 'US Dollar / Japanese Yen', category: 'FOREX', provider: 'FXCM', base: 156.2, badgeColor: '#dc2626' },
  { symbol: 'XAUUSD', name: 'Gold Spot / US Dollar', category: 'COMMODITY', provider: 'OANDA', base: 2658.5, badgeColor: '#d97706' },
  { symbol: 'SPX', name: 'S&P 500', category: 'INDEX', provider: 'SP', base: 5980, badgeColor: '#dc2626', badgeText: '500' },
  { symbol: 'NDQ', name: 'US 100 Index', category: 'INDEX', provider: 'TVC', base: 20950, badgeColor: '#0284c7', badgeText: '100' },
  { symbol: 'DJI', name: 'Dow Jones Industrial Average', category: 'INDEX', provider: 'DJ', base: 44120, badgeColor: '#0284c7', badgeText: '30' },
  { symbol: 'NI225', name: 'Japan 225 Index', category: 'INDEX', provider: 'TVC', base: 38900, badgeColor: '#1e40af', badgeText: '225' },
  { symbol: 'DEU40', name: 'GERMAN STOCK INDEX (DAX)', category: 'INDEX', provider: 'XETR', base: 19450, badgeColor: '#1d4ed8', badgeText: 'X' },
  { symbol: 'UKX', name: 'UK 100 INDEX', category: 'INDEX', provider: 'FTSE', base: 8280, badgeColor: '#7f1d1d', badgeText: '100' },
  { symbol: 'BTCUSD', name: 'Bitcoin / US Dollar', category: 'CRYPTO', provider: 'Binance', base: 96500, badgeColor: '#f59e0b', badgeText: '₿' },
  { symbol: 'ETHUSD', name: 'Ethereum / US Dollar', category: 'CRYPTO', provider: 'Binance', base: 3420, badgeColor: '#6366f1', badgeText: 'Ξ' },
  { symbol: 'VOL75', name: 'Volatility 75 Index', category: 'SYNTHETIC', provider: 'Deriv', base: 316540, badgeColor: '#ef4444', badgeText: '75' },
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
    bodyUpColor: '#089981',
    bodyDownColor: '#f23645',
    bordersEnabled: true,
    borderUpColor: '#089981',
    borderDownColor: '#f23645',
    wickEnabled: true,
    wickUpColor: '#089981',
    wickDownColor: '#f23645',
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
    backgroundColor: '#ffffff',
    verticalGridLines: true,
    verticalGridColor: '#f0f3fa',
    horizontalGridLines: true,
    horizontalGridColor: '#f0f3fa',
    crosshairColor: '#9598a1',
    watermark: 'Replay mode',
    watermarkColor: '#e0e3eb',
    scalesTextColor: '#787b86',
    scalesTextSize: '12',
    scalesLinesColor: '#e0e3eb',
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
