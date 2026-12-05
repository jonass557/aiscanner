import { Component, useState, useEffect, useRef, useMemo, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  createChart,
  CandlestickSeries,
  BarSeries,
  LineSeries,
  AreaSeries,
  BaselineSeries,
  HistogramSeries,
  createSeriesMarkers,
  ColorType,
  CrosshairMode,
  LineStyle,
} from 'lightweight-charts';
import {
  Play,
  Pause,
  SkipForward,
  SkipBack,
  RotateCcw,
  Scissors,
  TrendingUp,
  TrendingDown,
  Sliders,
  Zap,
  Activity,
  Layers,
  CheckCircle,
  Settings,
  Plus,
  Minus,
  DollarSign,
  Maximize2,
  Minimize2,
  Trash2,
  RefreshCw,
  Wallet,
  Clock,
  Briefcase,
  ListOrdered,
  History as HistoryIcon,
  LineChart as LineChartIcon,
  ChevronRight,
  ChevronDown,
  ShieldAlert,
  Target,
  PlusCircle,
  PenTool,
  MousePointer,
  HelpCircle,
  ArrowUpRight,
  ArrowDownRight,
  Ruler,
  Eye,
  X,
  CandlestickChart,
  Sparkles,
  Calendar,
  Type,
} from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { marketApi } from '../../services/endpoints.js';
import { formatPrice } from '../../utils/format.js';
import { sanitizeCandles, generateRealisticCandles, getDecimals } from '../../utils/candleSanitizer.js';
import { useLanguage } from '../../context/LanguageContext.jsx';
import TradingViewNavbar from '../../components/chart/TradingViewNavbar.jsx';
import TradingViewLeftSidebar from '../../components/chart/TradingViewLeftSidebar.jsx';
import TradingViewStatusOverlay from '../../components/chart/TradingViewStatusOverlay.jsx';
import TradingViewBottomBar from '../../components/chart/TradingViewBottomBar.jsx';
import TradingViewRightSidebar from '../../components/chart/TradingViewRightSidebar.jsx';
import TradingViewDrawingToolbar, { isDrawingVisibleOnTimeframe } from '../../components/chart/TradingViewDrawingToolbar.jsx';
import TradingViewContextMenu, { ChartTableViewModal, ChartObjectTreeModal } from '../../components/chart/TradingViewContextMenu.jsx';
import TradingViewSettingsModal from '../../components/chart/TradingViewSettingsModal.jsx';
import { DEFAULT_TV_SETTINGS } from '../../components/chart/tradingViewConstants.js';
import { renderAdvancedDrawing, ADVANCED_1PT_TOOLS, ADVANCED_LINE_TYPES } from '../../components/chart/SharedAdvancedDrawings.jsx';

const INITIAL_CAPITAL = 10000;

const ASSET_CATEGORIES = [
  { id: 'forex', labelFr: 'Forex', labelEn: 'Forex' },
  { id: 'commodities', labelFr: 'Matières & Métaux', labelEn: 'Commodities & Metals' },
  { id: 'indices', labelFr: 'Indices Mondiaux', labelEn: 'World Indices' },
  { id: 'crypto', labelFr: 'Crypto (Binance)', labelEn: 'Crypto (Binance)' },
  { id: 'synthetic', labelFr: 'Indices Synthétiques', labelEn: 'Synthetics' },
];

const ALL_PAIRS = [
  // Forex - Paires Majeures
  { symbol: 'EURUSD', category: 'forex', subgroup: 'Majeures', label: 'EUR/USD · Euro / Dollar US', base: 1.0865 },
  { symbol: 'GBPUSD', category: 'forex', subgroup: 'Majeures', label: 'GBP/USD · Livre / Dollar US', base: 1.271 },
  { symbol: 'USDJPY', category: 'forex', subgroup: 'Majeures', label: 'USD/JPY · Dollar US / Yen', base: 156.2 },
  { symbol: 'USDCHF', category: 'forex', subgroup: 'Majeures', label: 'USD/CHF · Dollar US / Franc Suisse', base: 0.904 },
  { symbol: 'AUDUSD', category: 'forex', subgroup: 'Majeures', label: 'AUD/USD · Dollar Australien / US', base: 0.664 },
  { symbol: 'USDCAD', category: 'forex', subgroup: 'Majeures', label: 'USD/CAD · Dollar US / Canadien', base: 1.368 },
  { symbol: 'NZDUSD', category: 'forex', subgroup: 'Majeures', label: 'NZD/USD · Dollar NZ / Dollar US', base: 0.61 },

  // Forex - Paires Mineures (Crosses)
  { symbol: 'EURGBP', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'EUR/GBP · Euro / Livre', base: 0.855 },
  { symbol: 'EURJPY', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'EUR/JPY · Euro / Yen', base: 169.7 },
  { symbol: 'GBPJPY', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'GBP/JPY · Livre / Yen', base: 198.4 },
  { symbol: 'EURAUD', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'EUR/AUD · Euro / Aussie', base: 1.636 },
  { symbol: 'EURCAD', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'EUR/CAD · Euro / Dollar Canadien', base: 1.486 },
  { symbol: 'EURCHF', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'EUR/CHF · Euro / Franc Suisse', base: 0.982 },
  { symbol: 'EURNZD', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'EUR/NZD · Euro / Dollar NZ', base: 1.778 },
  { symbol: 'GBPAUD', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'GBP/AUD · Livre / Aussie', base: 1.913 },
  { symbol: 'GBPCAD', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'GBP/CAD · Livre / Dollar Canadien', base: 1.738 },
  { symbol: 'GBPCHF', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'GBP/CHF · Livre / Franc Suisse', base: 1.148 },
  { symbol: 'GBPNZD', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'GBP/NZD · Livre / Dollar NZ', base: 2.082 },
  { symbol: 'AUDCAD', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'AUD/CAD · Aussie / Dollar Canadien', base: 0.908 },
  { symbol: 'AUDCHF', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'AUD/CHF · Aussie / Franc Suisse', base: 0.601 },
  { symbol: 'AUDJPY', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'AUD/JPY · Aussie / Yen', base: 103.7 },
  { symbol: 'AUDNZD', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'AUD/NZD · Aussie / Kiwi', base: 1.088 },
  { symbol: 'CADCHF', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'CAD/CHF · Dollar Canadien / Franc', base: 0.661 },
  { symbol: 'CADJPY', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'CAD/JPY · Dollar Canadien / Yen', base: 114.2 },
  { symbol: 'CHFJPY', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'CHF/JPY · Franc Suisse / Yen', base: 172.8 },
  { symbol: 'NZDCAD', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'NZD/CAD · Kiwi / Dollar Canadien', base: 0.835 },
  { symbol: 'NZDCHF', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'NZD/CHF · Kiwi / Franc Suisse', base: 0.552 },
  { symbol: 'NZDJPY', category: 'forex', subgroup: 'Mineures (Crosses)', label: 'NZD/JPY · Kiwi / Yen', base: 95.3 },

  // Forex - Paires Exotiques
  { symbol: 'USDZAR', category: 'forex', subgroup: 'Exotiques', label: 'USD/ZAR · Dollar / Rand Sud-Africain', base: 18.25 },
  { symbol: 'USDMXN', category: 'forex', subgroup: 'Exotiques', label: 'USD/MXN · Dollar / Peso Mexicain', base: 19.85 },
  { symbol: 'USDTRY', category: 'forex', subgroup: 'Exotiques', label: 'USD/TRY · Dollar / Livre Turque', base: 34.25 },
  { symbol: 'USDBRL', category: 'forex', subgroup: 'Exotiques', label: 'USD/BRL · Dollar / Real Brésilien', base: 5.65 },
  { symbol: 'USDSEK', category: 'forex', subgroup: 'Exotiques', label: 'USD/SEK · Dollar / Couronne Suédoise', base: 10.42 },
  { symbol: 'USDNOK', category: 'forex', subgroup: 'Exotiques', label: 'USD/NOK · Dollar / Couronne Norvégienne', base: 10.88 },
  { symbol: 'USDPLN', category: 'forex', subgroup: 'Exotiques', label: 'USD/PLN · Dollar / Zloty Polonais', base: 3.96 },
  { symbol: 'USDSGD', category: 'forex', subgroup: 'Exotiques', label: 'USD/SGD · Dollar / Dollar Singapour', base: 1.312 },
  { symbol: 'USDHKD', category: 'forex', subgroup: 'Exotiques', label: 'USD/HKD · Dollar / Dollar Hong Kong', base: 7.77 },
  { symbol: 'USDCNH', category: 'forex', subgroup: 'Exotiques', label: 'USD/CNH · Dollar / Yuan Offshore', base: 7.12 },
  { symbol: 'EURTRY', category: 'forex', subgroup: 'Exotiques', label: 'EUR/TRY · Euro / Livre Turque', base: 37.2 },
  { symbol: 'EURZAR', category: 'forex', subgroup: 'Exotiques', label: 'EUR/ZAR · Euro / Rand Sud-Africain', base: 19.82 },
  { symbol: 'GBPZAR', category: 'forex', subgroup: 'Exotiques', label: 'GBP/ZAR · Livre / Rand Sud-Africain', base: 23.2 },

  // Commodities & Métaux
  { symbol: 'XAUUSD', category: 'commodities', label: 'Or (Gold / XAUUSD)', base: 2685.0 },
  { symbol: 'XAGUSD', category: 'commodities', label: 'Argent (Silver / XAGUSD)', base: 31.8 },
  { symbol: 'USOIL', category: 'commodities', label: 'Pétrole Brut (WTI)', base: 74.5 },
  { symbol: 'UKOIL', category: 'commodities', label: 'Pétrole Brent', base: 78.2 },

  // Indices Mondiaux
  { symbol: 'US30', category: 'indices', label: 'Dow Jones (US30)', base: 43250 },
  { symbol: 'NAS100', category: 'indices', label: 'Nasdaq 100 (NAS100)', base: 20450 },
  { symbol: 'SPX500', category: 'indices', label: 'S&P 500 (SPX500)', base: 5860 },
  { symbol: 'GER40', category: 'indices', label: 'DAX 40 (Allemagne)', base: 19550 },
  { symbol: 'UK100', category: 'indices', label: 'FTSE 100 (UK100)', base: 8250 },
  { symbol: 'FRA40', category: 'indices', label: 'CAC 40 (FRA40)', base: 7520 },
  { symbol: 'JPN225', category: 'indices', label: 'Nikkei 225 (JPN225)', base: 38950 },

  // Crypto (Binance)
  { symbol: 'BTCUSD', category: 'crypto', label: 'Bitcoin (BTC/USD)', base: 68400 },
  { symbol: 'ETHUSD', category: 'crypto', label: 'Ethereum (ETH/USD)', base: 2640 },
  { symbol: 'SOLUSD', category: 'crypto', label: 'Solana (SOL/USD)', base: 158.0 },
  { symbol: 'XRPUSD', category: 'crypto', label: 'XRP (XRP/USD)', base: 0.548 },
  { symbol: 'BNBUSD', category: 'crypto', label: 'BNB (BNB/USD)', base: 595 },
  { symbol: 'ADAUSD', category: 'crypto', label: 'Cardano (ADA/USD)', base: 0.355 },
  { symbol: 'DOGEUSD', category: 'crypto', label: 'Dogecoin (DOGE/USD)', base: 0.142 },

  // Indices Synthétiques (Deriv)
  { symbol: 'Volatility 75 Index', category: 'synthetic', label: 'Volatility 75 Index (V75)', base: 325400 },
  { symbol: 'Volatility 100 Index', category: 'synthetic', label: 'Volatility 100 Index (V100)', base: 1840 },
  { symbol: 'Volatility 50 Index', category: 'synthetic', label: 'Volatility 50 Index (V50)', base: 412.5 },
  { symbol: 'Volatility 25 Index', category: 'synthetic', label: 'Volatility 25 Index (V25)', base: 2450 },
  { symbol: 'Volatility 10 Index', category: 'synthetic', label: 'Volatility 10 Index (V10)', base: 1250 },
  { symbol: 'Boom 1000 Index', category: 'synthetic', label: 'Boom 1000 Index', base: 12500 },
  { symbol: 'Crash 1000 Index', category: 'synthetic', label: 'Crash 1000 Index', base: 6400 },
  { symbol: 'Boom 500 Index', category: 'synthetic', label: 'Boom 500 Index', base: 4820 },
  { symbol: 'Crash 500 Index', category: 'synthetic', label: 'Crash 500 Index', base: 3910 },
  { symbol: 'Boom 300 Index', category: 'synthetic', label: 'Boom 300 Index', base: 3200 },
  { symbol: 'Crash 300 Index', category: 'synthetic', label: 'Crash 300 Index', base: 2800 },
  { symbol: 'Step Index', category: 'synthetic', label: 'Step Index Deriv', base: 8420 },
];

const TEXT_TOOL_TYPES = [
  'text',
  'anchored_text',
  'note',
  'price_note',
  'pin',
  'callout',
  'comment',
  'price_label',
  'signpost',
  'flag_mark',
  'idea_note',
  'post',
];

class BacktestErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err) {
    console.error('Backtest UI boundary caught error:', err);
  }
  render() {
    if (this.state.hasError) {
      if (this.props.compact) return null;
      return (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#090d16]/85 text-slate-200 p-6 gap-3">
          <p className="text-sm font-bold text-rose-400">Une erreur d'affichage du tracé a été interceptée.</p>
          <button
            type="button"
            onClick={() => {
              this.props.onRecover?.();
              this.setState({ hasError: false });
            }}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-500"
          >
            Réinitialiser l'outil actif
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export const DRAWING_TOOLS_CATEGORIES = [
  {
    id: 'lines',
    nameFr: 'Catégorie Lignes (Lines)',
    nameEn: 'Lines',
    tools: [
      { id: 'trendline', symbol: '↗', nameFr: 'Trendline (Ligne de tendance)', nameEn: 'Trendline', points: 2 },
      { id: 'ray', symbol: '➔', nameFr: 'Ray (Rayon)', nameEn: 'Ray', points: 2 },
      { id: 'horizontal', symbol: '⎯⎯', nameFr: 'Horizontal line (Ligne horizontale)', nameEn: 'Horizontal Line', points: 1 },
      { id: 'vertical', symbol: '⎪', nameFr: 'Vertical line (Ligne verticale)', nameEn: 'Vertical Line', points: 1 },
    ],
  },
  {
    id: 'shapes',
    nameFr: 'Catégorie Formes & Zones',
    nameEn: 'Shapes & Zones',
    tools: [
      { id: 'rectangle', symbol: '▭', nameFr: 'Rectangle (Zone OB / Supply / Demand)', nameEn: 'Rectangle Zone', points: 2 },
    ],
  },
  {
    id: 'fibonacci',
    nameFr: 'Catégorie Fibonacci & Gann',
    nameEn: 'Fibonacci & Gann',
    tools: [
      { id: 'fibonacci', symbol: '𝛗', nameFr: 'Fib retracement (Retracement Fibonacci)', nameEn: 'Fib Retracement', points: 2 },
      { id: 'gann_box', symbol: '⊞', nameFr: 'Gann box (Boîte de Gann)', nameEn: 'Gann Box', points: 2 },
      { id: 'fib_channel', symbol: '⫽', nameFr: 'Fib channel (Canal de Fibonacci)', nameEn: 'Fib Channel', points: 2 },
    ],
  },
  {
    id: 'forecasting',
    nameFr: 'Catégorie Forecasting (Positions)',
    nameEn: 'Forecasting',
    tools: [
      { id: 'long_position', symbol: '📈', nameFr: 'Long position (Position Longue)', nameEn: 'Long Position', points: 1 },
      { id: 'short_position', symbol: '📉', nameFr: 'Short position (Position Courte)', nameEn: 'Short Position', points: 1 },
    ],
  },
  {
    id: 'annotations',
    nameFr: 'Catégorie Texte & Annotations',
    nameEn: 'Text & Annotations',
    tools: [
      { id: 'text', symbol: 'T', nameFr: 'Texte (Annotation sur graphique)', nameEn: 'Text Annotation', points: 1 },
    ],
  },
];

// Extended Timeframes list including M2, M3, M30, M45, H2, H3, 3 months, 6 months, 12 months
const ALL_TIMEFRAMES = [
  { value: 'M1', label: '1m', group: 'Minutes' },
  { value: 'M2', label: '2m', group: 'Minutes' },
  { value: 'M3', label: '3m', group: 'Minutes' },
  { value: 'M5', label: '5m', group: 'Minutes' },
  { value: 'M15', label: '15m', group: 'Minutes' },
  { value: 'M30', label: '30m', group: 'Minutes' },
  { value: 'M45', label: '45m', group: 'Minutes' },
  { value: 'H1', label: '1h', group: 'Heures' },
  { value: 'H2', label: '2h', group: 'Heures' },
  { value: 'H3', label: '3h', group: 'Heures' },
  { value: 'H4', label: '4h', group: 'Heures' },
  { value: 'D1', label: '1j', group: 'Jours' },
  { value: 'W1', label: '1s', group: 'Semaines' },
  { value: 'MN', label: 'Monthly', group: 'Mois' },
  { value: '3M', label: '3 mois', group: 'Mois' },
  { value: '6M', label: '6 mois', group: 'Mois' },
  { value: '12M', label: '12 mois', group: 'Mois' },
];

const QUICK_TIMEFRAMES = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1', 'MN'];

const CHART_TYPES = [
  { id: 'candlestick', labelFr: 'Bougies Japonaises', labelEn: 'Candlesticks' },
  { id: 'bar', labelFr: 'Barres OHLC', labelEn: 'OHLC Bars' },
  { id: 'line', labelFr: 'Ligne', labelEn: 'Line Chart' },
  { id: 'area', labelFr: 'Surface (Area)', labelEn: 'Area Chart' },
];

const THEME_COLORS = [
  { id: 'dark', label: 'Dark Pro (TradingView)', bg: '#090d16', text: '#94a3b8', grid: 'rgba(30, 41, 59, 0.4)', up: '#10b981', down: '#ef4444' },
  { id: 'black', label: 'OLED Black Pure', bg: '#000000', text: '#9ca3af', grid: '#111827', up: '#00e676', down: '#ff1744' },
  { id: 'cyber', label: 'Cyberpunk Neon', bg: '#0a0a14', text: '#c084fc', grid: 'rgba(76, 29, 149, 0.3)', up: '#06b6d4', down: '#ec4899' },
  { id: 'navy', label: 'Institutional Navy', bg: '#0b1329', text: '#93c5fd', grid: 'rgba(30, 58, 138, 0.3)', up: '#3b82f6', down: '#f97316' },
  { id: 'slate', label: 'Monochrome Minimal', bg: '#0f172a', text: '#94a3b8', grid: 'rgba(51, 65, 85, 0.3)', up: '#f8fafc', down: '#475569' },
  { id: 'light', label: 'Light Clean Pro', bg: '#ffffff', text: '#191919', grid: '#f0f3fa', up: '#16a34a', down: '#dc2626' },
];

// Return lot step, minimum and contract specifications per category
const getLotConfig = (category, symbol) => {
  switch (category) {
    case 'forex':
      return { min: 0.01, step: 0.01, default: 0.1, label: '0.01 - 100 Lots (1 pip ≈ $10/lot)' };
    case 'commodities':
      if (symbol === 'XAUUSD') return { min: 0.01, step: 0.01, default: 0.1, label: '0.01 - 50 Lots ($1 = $100/lot)' };
      if (symbol === 'XAGUSD') return { min: 0.01, step: 0.01, default: 0.1, label: '0.01 - 20 Lots ($1 = $5000/lot)' };
      return { min: 0.01, step: 0.01, default: 0.1, label: '0.01 - 50 Lots ($1 = $1000/lot)' };
    case 'indices':
      return { min: 0.1, step: 0.1, default: 1.0, label: '0.1 - 50 Contrats ($1/pt)' };
    case 'crypto':
      return { min: 0.001, step: 0.001, default: 0.05, label: '0.001 - 10 Coins' };
    case 'synthetic':
      return { min: 0.1, step: 0.1, default: 0.5, label: '0.1 - 20 Lots' };
    default:
      return { min: 0.01, step: 0.01, default: 0.1, label: '0.01 - 10 Lots' };
  }
};

// Calculate realistic P&L for a closed or floating trade
const calculateTradePnl = (pos, currentPrice) => {
  const multiplier = pos.type === 'BUY' ? 1 : -1;
  const diff = (currentPrice - pos.entry) * multiplier;
  const lots = Number(pos.lots) || 0.1;
  const sym = pos.symbol;
  const cat = pos.category;

  let pnl = 0;
  if (cat === 'forex') {
    if (sym && sym.includes('JPY')) {
      pnl = (diff / currentPrice) * lots * 100000;
    } else {
      pnl = diff * lots * 100000;
    }
  } else if (cat === 'commodities') {
    if (sym === 'XAUUSD') pnl = diff * lots * 100;
    else if (sym === 'XAGUSD') pnl = diff * lots * 5000;
    else pnl = diff * lots * 1000;
  } else if (cat === 'indices') {
    pnl = diff * lots * 1;
  } else if (cat === 'crypto') {
    pnl = diff * lots;
  } else if (cat === 'synthetic') {
    pnl = diff * lots * 5;
  } else {
    pnl = diff * lots * 100;
  }

  return Math.round(pnl * 100) / 100;
};

export default function Backtesting() {
  const { t, lang } = useLanguage();
  const isEn = lang === 'en';

  // Active drawer overlay: null | 'order' | 'positions' | 'history' | 'indicators' | 'tools' | 'settings' | 'speed'
  const [activeDrawer, setActiveDrawer] = useState(null);

  // Pair & Category dropdown state (persisted across sessions & reloads)
  const [selectedCategory, setSelectedCategory] = useState(() => {
    return localStorage.getItem('backtest_category') || 'forex';
  });
  const [selectedPair, setSelectedPair] = useState(() => {
    const saved = localStorage.getItem('backtest_pair');
    if (saved) {
      const found = ALL_PAIRS.find((p) => p.symbol === saved);
      if (found) return found;
    }
    return ALL_PAIRS[0];
  });
  const [timeframe, setTimeframe] = useState(() => {
    return localStorage.getItem('backtest_timeframe') || 'H1';
  });
  const [candleLimit, setCandleLimit] = useState(15000); // 15000 deep multi-year historical bars spanning from 2000 to present

  useEffect(() => {
    localStorage.setItem('backtest_category', selectedCategory);
  }, [selectedCategory]);

  useEffect(() => {
    if (selectedPair?.symbol) {
      localStorage.setItem('backtest_pair', selectedPair.symbol);
    }
  }, [selectedPair]);

  useEffect(() => {
    localStorage.setItem('backtest_timeframe', timeframe);
  }, [timeframe]);

  // Raw dataset and replay pointer
  const [allCandles, setAllCandles] = useState([]);
  const [replayIndex, setReplayIndex] = useState(0); // number of bars currently revealed
  const [cutIndex, setCutIndex] = useState(0); // where the cut was placed
  const [cutMode, setCutMode] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [loading, setLoading] = useState(true);

  // Historical Backtest Start Date (Cut Replay exact start)
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 6);
    return d.toISOString().slice(0, 10);
  });
  const [showDateRangeModal, setShowDateRangeModal] = useState(false);
  const [modalStartDate, setModalStartDate] = useState(startDate);

  useEffect(() => {
    setModalStartDate(startDate);
  }, [startDate]);

  // Chart Customization State & Local Storage Persistence
  const [chartType, setChartType] = useState('candlestick');
  const [chartTheme, setChartTheme] = useState(THEME_COLORS[0]);
  const [customChartColors, setCustomChartColors] = useState(() => {
    try {
      const saved = localStorage.getItem('tv_backtest_chart_colors_v3');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [upColor, setUpColor] = useState(() => customChartColors?.upColor || '#10b981');
  const [downColor, setDownColor] = useState(() => customChartColors?.downColor || '#ef4444');
  const [wickUpColor, setWickUpColor] = useState(() => customChartColors?.wickUpColor || '#10b981');
  const [wickDownColor, setWickDownColor] = useState(() => customChartColors?.wickDownColor || '#ef4444');
  const [chartBg, setChartBg] = useState(() => customChartColors?.chartBg || '#090d16');
  const [gridColor, setGridColor] = useState(() => customChartColors?.gridColor || 'rgba(30, 41, 59, 0.4)');
  const [showGrid, setShowGrid] = useState(() => customChartColors?.showGrid !== false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    localStorage.setItem(
      'tv_backtest_chart_colors_v3',
      JSON.stringify({
        upColor,
        downColor,
        wickUpColor,
        wickDownColor,
        chartBg,
        gridColor,
        showGrid,
      })
    );
  }, [upColor, downColor, wickUpColor, wickDownColor, chartBg, gridColor, showGrid]);

  // Active Indicators
  const [showEMA9, setShowEMA9] = useState(false);
  const [showEMA21, setShowEMA21] = useState(false);
  const [showEMA50, setShowEMA50] = useState(false);
  const [showEMA200, setShowEMA200] = useState(false);
  const [showSMA20, setShowSMA20] = useState(false);
  const [showSMA50, setShowSMA50] = useState(false);
  const [showBollinger, setShowBollinger] = useState(false);
  const [activeProvider, setActiveProvider] = useState('ICE');
  const [activeBroker, setActiveBroker] = useState('aiscanner_paper');
  const [tvAlerts, setTvAlerts] = useState([]);
  const [redoDrawings, setRedoDrawings] = useState([]);
  const [cursorMode, setCursorMode] = useState('cross');
  const [magnetMode, setMagnetMode] = useState('off');
  const [keepDrawing, setKeepDrawing] = useState(false);
  const [lockState, setLockState] = useState({ drawings: false, indicators: false });
  const [hideState, setHideState] = useState({ drawings: false, indicators: false, positions: false });
  const [alwaysRemoveDrawings, setAlwaysRemoveDrawings] = useState(false);
  const [activeRange, setActiveRange] = useState('1Y');
  const [rightPanel, setRightPanel] = useState(null);
  const [copiedDrawing, setCopiedDrawing] = useState(null);
  const [contextMenu, setContextMenu] = useState({ open: false, x: 0, y: 0, price: 0, time: null });
  const [lockVerticalCursor, setLockVerticalCursor] = useState(false);
  const lockVerticalCursorRef = useRef(false);
  useEffect(() => { lockVerticalCursorRef.current = lockVerticalCursor; }, [lockVerticalCursor]);
  const [lockedCursorTime, setLockedCursorTime] = useState(null);
  const [tableViewOpen, setTableViewOpen] = useState(false);
  const [objectTreeOpen, setObjectTreeOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const lastHoverPriceRef = useRef(null);
  const [draftToolConfig, setDraftToolConfig] = useState({
    id: '__draft__',
    type: 'fibonacci',
    color: '#2962ff',
    lineWidth: 2,
    lineStyle: 'solid',
    fillOpacity: 0.16,
    lineOpacity: 1,
    fibLevels: [0, 0.5, 0.62, 0.705, 0.79, 1.0],
  });
  const draftToolConfigRef = useRef(draftToolConfig);
  useEffect(() => {
    draftToolConfigRef.current = draftToolConfig;
  }, [draftToolConfig]);
  const [tvSettings, setTvSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('tv_chart_settings_backtest');
      return saved ? JSON.parse(saved) : DEFAULT_TV_SETTINGS;
    } catch {
      return DEFAULT_TV_SETTINGS;
    }
  });

  const handleApplyTvSettings = useCallback((nextSettings) => {
    setTvSettings(nextSettings);
    localStorage.setItem('tv_chart_settings_backtest', JSON.stringify(nextSettings));
    if (nextSettings?.symbol) {
      setUpColor(nextSettings.symbol.bodyUpColor || '#089981');
      setDownColor(nextSettings.symbol.bodyDownColor || '#f23645');
      setWickUpColor(nextSettings.symbol.wickUpColor || '#089981');
      setWickDownColor(nextSettings.symbol.wickDownColor || '#f23645');
    }
    if (nextSettings?.canvas) {
      setChartBg(nextSettings.canvas.backgroundColor || '#090d16');
      setShowGrid(
        Boolean(nextSettings.canvas.verticalGridLines || nextSettings.canvas.horizontalGridLines)
      );
      setGridColor(nextSettings.canvas.verticalGridColor || 'rgba(30, 41, 59, 0.4)');
      if (chartInstanceRef.current) {
        try {
          chartInstanceRef.current.applyOptions({
            layout: {
              background: { type: ColorType.Solid, color: nextSettings.canvas.backgroundColor || '#090d16' },
              textColor: nextSettings.canvas.scalesTextColor || '#94a3b8',
              fontSize: Number(nextSettings.canvas.scalesTextSize) || 12,
            },
            grid: {
              vertLines: {
                visible: Boolean(nextSettings.canvas.verticalGridLines),
                color: nextSettings.canvas.verticalGridColor || '#1e293b',
              },
              horzLines: {
                visible: Boolean(nextSettings.canvas.horizontalGridLines),
                color: nextSettings.canvas.horizontalGridColor || '#1e293b',
              },
            },
          });
        } catch {}
      }
    }
    toast.success('Paramètres TradingView appliqués');
  }, []);

  const handleTakeSnapshot = useCallback(() => {
    try {
      if (chartInstanceRef.current && typeof chartInstanceRef.current.takeScreenshot === 'function') {
        const canvas = chartInstanceRef.current.takeScreenshot();
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = `aiscanner_${selectedPair.symbol}_${timeframe}_snapshot.png`;
        a.click();
        toast.success('Snapshot PNG téléchargé !');
        return;
      }
    } catch {}
    toast.error('Impossible de capturer le graphique');
  }, [selectedPair.symbol, timeframe]);

  const handleToggleTvIndicator = useCallback((indId) => {
    if (indId === 'ema9') setShowEMA9((v) => !v);
    else if (indId === 'ema21') setShowEMA21((v) => !v);
    else if (indId === 'ema50') setShowEMA50((v) => !v);
    else if (indId === 'ema200') setShowEMA200((v) => !v);
    else if (indId === 'sma20') setShowSMA20((v) => !v);
    else if (indId === 'sma50') setShowSMA50((v) => !v);
    else if (indId === 'bollinger') setShowBollinger((v) => !v);
    else toast.success(`Indicateur "${indId}" activé sur le graphique`);
  }, []);

  // TradingView Drawing Tools state (persisted across sessions & reloads)
  const [activeDrawingTool, setActiveDrawingTool] = useState('none');
  const [pendingPoints, setPendingPoints] = useState([]);
  const [selectedDrawingId, setSelectedDrawingId] = useState(null);
  const [editingTextId, setEditingTextId] = useState(null);
  const [editingTextDraft, setEditingTextDraft] = useState('');
  const didDragTextRef = useRef(false);
  const [snapToIndicators, setSnapToIndicators] = useState(false);
  const [longPressTooltip, setLongPressTooltip] = useState(true);
  const [isBrushing, setIsBrushing] = useState(false);
  const [brushPoints, setBrushPoints] = useState([]);
  const [laserPos, setLaserPos] = useState(null);
  const [showToolSettings, setShowToolSettings] = useState(false);
  const [toolbarPos, setToolbarPos] = useState(null); // { x, y } when dragged by mouse or finger
  const [toolbarDrag, setToolbarDrag] = useState(null);
  const [drawings, setDrawings] = useState(() => {
    try {
      const saved = localStorage.getItem('backtest_drawings');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  }); // [{ id, type, price, time, ... }]
  const [renderTick, setRenderTick] = useState(0);

  // Crosshair hover candle inspector (full date & time display)
  const [crosshairData, setCrosshairData] = useState(null);

  // SVG Drawing Drag-and-Drop & Stretch state
  const [dragState, setDragState] = useState(null); // { drawingId, handle: 'p1'|'p2'|'tp'|'sl'|'entry'|'width'|'body'|'text', startX, startY, initialDrawing }
  const dragStateRef = useRef(null);
  useEffect(() => {
    dragStateRef.current = dragState;
  }, [dragState]);

  // Persist drawings (skip synchronous JSON serialization mid-drag to guarantee 60fps smooth stretching)
  useEffect(() => {
    if (dragState) return;
    try {
      localStorage.setItem('backtest_drawings', JSON.stringify(drawings));
    } catch (e) {
      console.warn('Failed to save backtest drawings:', e);
    }
  }, [drawings, dragState]);

  // Account Capital & Realistic Trade Simulation ($10,000 initial balance)
  const [balance, setBalance] = useState(() => {
    const saved = localStorage.getItem('backtest_balance');
    return saved ? Number(saved) : INITIAL_CAPITAL;
  });

  // Lot size dynamically initialized per category (0.01 for forex, etc.)
  const lotConfig = useMemo(
    () => getLotConfig(selectedPair.category, selectedPair.symbol),
    [selectedPair]
  );
  const [lotSize, setLotSize] = useState(lotConfig.default);

  // Order Placement Inputs
  const [orderType, setOrderType] = useState('BUY'); // BUY, SELL, BUY_LIMIT, SELL_LIMIT, BUY_STOP, SELL_STOP
  const [customEntry, setCustomEntry] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');

  // Active positions & Pending Orders & Execution Logs (persisted)
  const [activePositions, setActivePositions] = useState(() => {
    try {
      const saved = localStorage.getItem('backtest_positions');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [pendingOrders, setPendingOrders] = useState([]);
  const [tradeLogs, setTradeLogs] = useState(() => {
    try {
      const saved = localStorage.getItem('backtest_trade_logs');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('backtest_positions', JSON.stringify(activePositions));
    } catch (e) {
      console.warn('Failed to save backtest positions:', e);
    }
  }, [activePositions]);

  useEffect(() => {
    try {
      localStorage.setItem('backtest_trade_logs', JSON.stringify(tradeLogs));
    } catch (e) {
      console.warn('Failed to save backtest trade logs:', e);
    }
  }, [tradeLogs]);

  // Chart container refs
  const chartContainerRef = useRef(null);
  const chartWrapperRef = useRef(null);
  const chartInstanceRef = useRef(null);
  const mainSeriesRef = useRef(null);
  const ema9SeriesRef = useRef(null);
  const ema21SeriesRef = useRef(null);
  const ema50SeriesRef = useRef(null);
  const ema200SeriesRef = useRef(null);
  const sma20SeriesRef = useRef(null);
  const sma50SeriesRef = useRef(null);
  const priceLinesRef = useRef([]);
  const drawingPriceLinesRef = useRef([]);
  const markersPluginRef = useRef(null);

  // Refs for persistent event handling
  const activeDrawingToolRef = useRef(activeDrawingTool);
  useEffect(() => { activeDrawingToolRef.current = activeDrawingTool; }, [activeDrawingTool]);

  const keepDrawingRef = useRef(keepDrawing);
  useEffect(() => { keepDrawingRef.current = keepDrawing; }, [keepDrawing]);

  const lockStateRef = useRef(lockState);
  useEffect(() => { lockStateRef.current = lockState; }, [lockState]);

  const magnetModeRef = useRef(magnetMode);
  useEffect(() => { magnetModeRef.current = magnetMode; }, [magnetMode]);

  const pendingPointsRef = useRef(pendingPoints);
  useEffect(() => { pendingPointsRef.current = pendingPoints; }, [pendingPoints]);

  const replayIndexRef = useRef(replayIndex);
  useEffect(() => { replayIndexRef.current = replayIndex; }, [replayIndex]);

  const allCandlesRef = useRef([]);
  useEffect(() => { allCandlesRef.current = allCandles; }, [allCandles]);

  const cutModeRef = useRef(false);
  useEffect(() => { cutModeRef.current = cutMode; }, [cutMode]);

  // Filtered pairs according to category
  const filteredPairs = useMemo(() => {
    return ALL_PAIRS.filter((p) => p.category === selectedCategory);
  }, [selectedCategory]);

  // Adjust lot size default whenever selectedPair changes
  useEffect(() => {
    setLotSize(lotConfig.default);
  }, [lotConfig]);

  // Visible slice of candles up to current replay index (used by overlays, HUD, and coordinate index mapping)
  const visibleCandles = useMemo(() => {
    if (!allCandles.length || replayIndex <= 0) return [];
    return allCandles.slice(0, replayIndex);
  }, [allCandles, replayIndex]);

  // Current replay bar price
  const currentCandle = useMemo(() => {
    if (!visibleCandles.length) return null;
    return visibleCandles[visibleCandles.length - 1];
  }, [visibleCandles]);

  const currentPrice = currentCandle ? currentCandle.close : selectedPair.base;

  // Real-time Account Metrics
  const floatingPnl = useMemo(() => {
    return Math.round(activePositions.reduce((acc, pos) => acc + (pos.pnl || 0), 0) * 100) / 100;
  }, [activePositions]);

  const equity = useMemo(() => {
    return Math.round((balance + floatingPnl) * 100) / 100;
  }, [balance, floatingPnl]);

  // Load candle data from server or clean continuous generator with timeframe persistence
  const fetchCandles = useCallback(
    async (preserveCurrentTime = false) => {
      setLoading(true);
      setIsPlaying(false);
      try {
        const curTimestamp = allCandlesRef.current[replayIndexRef.current - 1]?.time || null;
        const snap = await marketApi.snapshot(selectedPair.symbol, timeframe, candleLimit);
        const rawBars = snap.data?.data?.market?.candles || snap.data?.data?.candles || [];
        const sorted =
          rawBars.length > 0
            ? sanitizeCandles(rawBars, selectedPair.base)
            : generateRealisticCandles(selectedPair.base, timeframe, 5000);

        if (sorted.length > 0) {
          setAllCandles(sorted);

          let newIdx = sorted.length;
          if (preserveCurrentTime && curTimestamp) {
            let closestIdx = -1;
            let minDiff = Infinity;
            for (let i = 0; i < sorted.length; i++) {
              const diff = Math.abs(sorted[i].time - curTimestamp);
              if (diff < minDiff) {
                minDiff = diff;
                closestIdx = i;
              }
            }
            if (closestIdx !== -1 && minDiff < 86400 * 7) {
              newIdx = Math.max(15, closestIdx + 1);
            } else {
              newIdx = sorted.length;
              setCutIndex(0);
            }
          } else {
            newIdx = sorted.length;
            setCutIndex(0);
          }
          setReplayIndex(newIdx);

          if (mainSeriesRef.current) {
            const dp = getDecimals(sorted[sorted.length - 1]?.close || selectedPair.base);
            mainSeriesRef.current.applyOptions({
              priceFormat: {
                type: 'price',
                precision: dp,
                minMove: Math.pow(10, -dp),
              },
            });
            const visible = sorted.slice(0, newIdx);
            if (chartType === 'line' || chartType === 'area') {
              mainSeriesRef.current.setData(visible.map((c) => ({ time: c.time, value: c.close })));
            } else {
              mainSeriesRef.current.setData(visible);
            }
          }
        }
      } catch (err) {
        console.warn('Backtest snapshot fetch error, using realistic fallback:', err);
        const fallback = generateRealisticCandles(selectedPair.base, timeframe, 5000);
        setAllCandles(fallback);
        setCutIndex(0);
        setReplayIndex(fallback.length);
      } finally {
        setLoading(false);
      }
    },
    [selectedPair, timeframe, candleLimit, chartType]
  );

  // Timeframe change without losing backtest progress
  const handleTimeframeChange = (newTf) => {
    if (newTf === timeframe) return;
    setTimeframe(newTf);
  };

  const initialLoadRef = useRef(true);
  useEffect(() => {
    if (initialLoadRef.current) {
      initialLoadRef.current = false;
      fetchCandles(false);
    } else {
      fetchCandles(true);
    }
  }, [timeframe]);

  useEffect(() => {
    if (!initialLoadRef.current) {
      fetchCandles(false);
    }
  }, [selectedPair]);

  // Start-date Cut Replay application: places the cut strictly at start date so Replay runs forward to present
  const handleApplyDateRange = (sDate) => {
    if (!sDate) return;
    setStartDate(sDate);
    setIsPlaying(false);
    setCutMode(false);
    const startSec = Math.floor(new Date(`${sDate}T00:00:00Z`).getTime() / 1000);
    const nowSec = Math.floor(Date.now() / 1000);

    const applyStartCutData = (bars) => {
      // Keep ALL historical candles up to present so prior periods stay visible and Replay advances freely
      const bounded = bars.filter((c) => c.time <= nowSec);
      const startIdx = bounded.findIndex((c) => c.time >= startSec);
      const hasFutureToReplay = startIdx > 0 && bounded.length - startIdx >= 1;
      if (hasFutureToReplay) {
        setAllCandles(bounded);
        setCutIndex(startIdx);
        setReplayIndex(startIdx);
        setShowDateRangeModal(false);
        if (mainSeriesRef.current) {
          const visible = bounded.slice(0, startIdx);
          if (chartType === 'line' || chartType === 'area') {
            mainSeriesRef.current.setData(visible.map((c) => ({ time: c.time, value: c.close })));
          } else {
            mainSeriesRef.current.setData(visible);
          }
          setTimeout(() => {
            try {
              chartInstanceRef.current?.timeScale().scrollToRealTime();
            } catch {}
          }, 60);
        }
        toast.success(
          isEn
            ? `Cut placed on ${sDate}. Press Replay to start backtesting from this exact date.`
            : `Cut positionné exactement au ${sDate}. Lancez le Replay pour démarrer votre analyse.`
        );
        return true;
      }
      return false;
    };

    // Only reuse in-memory candles if they include history before startSec AND candles at/after startSec
    const hasValidWindowInMemory =
      allCandles.length > 0 &&
      allCandles[0].time < startSec &&
      allCandles[allCandles.length - 1].time >= startSec;
    if (hasValidWindowInMemory && applyStartCutData(allCandles)) return;

    const historyStartSec = startSec - 90 * 86400; // ensure at least 90 days of prior candles for context
    marketApi
      .snapshot(selectedPair.symbol, timeframe, 25000)
      .then(({ data }) => {
        const raw = data?.data?.market?.candles || data?.data?.candles || [];
        const sorted =
          raw.length > 0
            ? sanitizeCandles(raw, selectedPair.base)
            : generateRealisticCandles(selectedPair.base, timeframe, 15000, historyStartSec, nowSec);
        if (!applyStartCutData(sorted)) {
          const continuous = generateRealisticCandles(selectedPair.base, timeframe, 15000, historyStartSec, nowSec);
          applyStartCutData(continuous);
        }
      })
      .catch(() => {
        const continuous = generateRealisticCandles(selectedPair.base, timeframe, 15000, historyStartSec, nowSec);
        applyStartCutData(continuous);
      });
  };

  // Reset Capital function ($10,000)
  const handleResetCapital = () => {
    setBalance(INITIAL_CAPITAL);
    localStorage.setItem('backtest_balance', INITIAL_CAPITAL);
    setActivePositions([]);
    setPendingOrders([]);
    toast.success(
      isEn
        ? `Account balance reset to $${INITIAL_CAPITAL.toLocaleString()}!`
        : `Solde réinitialisé à $${INITIAL_CAPITAL.toLocaleString()} !`
    );
  };

  // Calculate EMA / SMA helpers
  const calculateEMA = (candlesData, period) => {
    if (candlesData.length < period) return [];
    const k = 2 / (period + 1);
    let ema = candlesData[0].close;
    const res = [];
    for (let i = 0; i < candlesData.length; i++) {
      const c = candlesData[i];
      if (i === 0) ema = c.close;
      else ema = c.close * k + ema * (1 - k);
      if (i >= period - 1) res.push({ time: c.time, value: parseFloat(ema.toFixed(5)) });
    }
    return res;
  };

  const calculateSMA = (candlesData, period) => {
    if (candlesData.length < period) return [];
    const res = [];
    for (let i = period - 1; i < candlesData.length; i++) {
      let sum = 0;
      for (let j = 0; j < period; j++) sum += candlesData[i - j].close;
      res.push({ time: candlesData[i].time, value: parseFloat((sum / period).toFixed(5)) });
    }
    return res;
  };

  // Initialize Lightweight Charts v5 Instance (Single Persistent Instance, identical to ChartVision)
  useEffect(() => {
    if (!chartContainerRef.current) return;

    if (!chartInstanceRef.current) {
      const chart = createChart(chartContainerRef.current, {
        width: chartContainerRef.current.clientWidth,
        height: chartContainerRef.current.clientHeight || 740,
        layout: {
          background: { type: ColorType.Solid, color: chartBg },
          textColor: chartBg === '#ffffff' ? '#191919' : '#94a3b8',
          fontSize: 12,
        },
        watermark: {
          visible: false,
        },
        grid: {
          vertLines: { color: showGrid ? gridColor : 'transparent' },
          horzLines: { color: showGrid ? gridColor : 'transparent' },
        },
        crosshair: {
          mode: CrosshairMode.Normal,
        },
        rightPriceScale: {
          borderColor: gridColor,
          scaleMargins: { top: 0.1, bottom: 0.1 },
          autoScale: true,
        },
        timeScale: {
          borderColor: gridColor,
          timeVisible: true,
          secondsVisible: false,
          barSpacing: 8,
          minBarSpacing: 1,
        },
      });

      chartInstanceRef.current = chart;

      const baseDec = getDecimals(selectedPair.base);
      const series = chart.addSeries(CandlestickSeries, {
        upColor: upColor,
        downColor: downColor,
        borderVisible: false,
        wickUpColor: wickUpColor || upColor,
        wickDownColor: wickDownColor || downColor,
        priceFormat: {
          type: 'price',
          precision: baseDec,
          minMove: Math.pow(10, -baseDec),
        },
      });
      mainSeriesRef.current = series;

      // Replay Bar-Cut mode, vertical cursor lock, & click empty chart deselection
      chart.subscribeClick((param) => {
        setContextMenu((cm) => (cm.open ? { ...cm, open: false } : cm));

        if (!cutModeRef.current && activeDrawingToolRef.current === 'none') {
          setSelectedDrawingId(null);
          setEditingTextId(null);
        }

        if (lockVerticalCursorRef.current && param?.time) {
          const sec =
            typeof param.time === 'number'
              ? param.time
              : param.time?.year
              ? Math.floor(Date.UTC(param.time.year, (param.time.month || 1) - 1, param.time.day || 1) / 1000)
              : null;
          if (sec) setLockedCursorTime(sec);
        }

        if (!param || !param.time) return;

        // 1. Cut Mode: set replay cut point (hides future bars, keeps history)
        if (cutModeRef.current) {
          const clickedTime = param.time;
          let targetSec = null;
          if (typeof clickedTime === 'number') {
            targetSec = clickedTime;
          } else if (clickedTime && typeof clickedTime === 'object' && clickedTime.year) {
            targetSec = Math.floor(Date.UTC(clickedTime.year, clickedTime.month - 1, clickedTime.day) / 1000);
          }
          if (targetSec == null && param.point) {
            const timeFromScale = chart.timeScale().coordinateToTime(param.point.x);
            if (typeof timeFromScale === 'number') targetSec = timeFromScale;
          }

          if (targetSec != null && allCandlesRef.current.length > 0) {
            let bestIdx = -1;
            let minDiff = Infinity;
            for (let i = 0; i < allCandlesRef.current.length; i++) {
              const diff = Math.abs(allCandlesRef.current[i].time - targetSec);
              if (diff < minDiff) {
                minDiff = diff;
                bestIdx = i;
              }
            }
            if (bestIdx !== -1) {
              const newCut = bestIdx + 1;
              setCutIndex(newCut);
              setReplayIndex(newCut);
              setCutMode(false);
              toast.success(
                isEn
                  ? `Chart cut at bar #${newCut}. Replay initialized!`
                  : `Graphique découpé à la bougie #${newCut} : bougies futures masquées, prêt pour le replay !`
              );
            }
          }
          return;
        }
      });

      // Candle Hover Inspector: displays exact full date & creation time (e.g. Samedi 28 juin 2026 à 14:00:00)
      chart.subscribeCrosshairMove((param) => {
        if (!param || !param.time || !param.point) {
          setCrosshairData(null);
          return;
        }

        let timeSec = null;
        if (typeof param.time === 'number') {
          timeSec = param.time;
        } else if (typeof param.time === 'object' && param.time.year) {
          timeSec = Math.floor(Date.UTC(param.time.year, param.time.month - 1, param.time.day) / 1000);
        }

        let bar = null;
        if (param.seriesData && mainSeriesRef.current) {
          bar = param.seriesData.get(mainSeriesRef.current);
        }
        if (!bar && timeSec && allCandlesRef.current.length > 0) {
          bar = allCandlesRef.current.find((c) => c.time === timeSec);
        }

        if (bar && timeSec) {
          if (bar.close != null) lastHoverPriceRef.current = bar.close;
          const d = new Date(timeSec * 1000);
          const dateFormatted = d.toLocaleDateString('fr-FR', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          });
          const timeFormatted = d.toLocaleTimeString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
          setCrosshairData({
            time: timeSec,
            fullDateTime: `${dateFormatted.charAt(0).toUpperCase() + dateFormatted.slice(1)} à ${timeFormatted}`,
            open: bar.open,
            high: bar.high,
            low: bar.low,
            close: bar.close || bar.value,
          });
        }
      });

      chart.timeScale().subscribeVisibleTimeRangeChange(() => {
        setRenderTick((t) => t + 1);
      });
      chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
        setRenderTick((t) => t + 1);
      });

      const handleResize = () => {
        if (chartContainerRef.current && chartInstanceRef.current) {
          chartInstanceRef.current.applyOptions({
            width: chartContainerRef.current.clientWidth,
            height: chartContainerRef.current.clientHeight || 740,
          });
        }
      };
      window.addEventListener('resize', handleResize);

      return () => {
        window.removeEventListener('resize', handleResize);
        if (chartInstanceRef.current) {
          chartInstanceRef.current.remove();
          chartInstanceRef.current = null;
          mainSeriesRef.current = null;
          markersPluginRef.current = null;
        }
      };
    }
  }, []);

  // Update Chart Theme dynamically without destroying chart
  useEffect(() => {
    if (!chartInstanceRef.current) return;
    const isLight = chartBg.toLowerCase() === '#ffffff' || chartBg.toLowerCase() === '#fff';
    chartInstanceRef.current.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: chartBg },
        textColor: isLight ? '#191919' : '#94a3b8',
      },
      grid: {
        vertLines: { color: showGrid ? gridColor : 'transparent' },
        horzLines: { color: showGrid ? gridColor : 'transparent' },
      },
      rightPriceScale: {
        borderColor: gridColor,
      },
      timeScale: {
        borderColor: gridColor,
      },
    });
  }, [chartBg, gridColor, showGrid]);

  // Update Main Series Type or Colors dynamically without destroying chart
  useEffect(() => {
    if (!chartInstanceRef.current) return;
    const chart = chartInstanceRef.current;
    if (mainSeriesRef.current) {
      try {
        chart.removeSeries(mainSeriesRef.current);
      } catch {}
      mainSeriesRef.current = null;
      markersPluginRef.current = null;
    }

    const baseDec = getDecimals(selectedPair.base);
    const priceFmt = {
      type: 'price',
      precision: baseDec,
      minMove: Math.pow(10, -baseDec),
    };
    const isLineLike = ['line', 'line_markers', 'step_line', 'area', 'hlc_area', 'baseline', 'columns'].includes(chartType);
    let series;
    if (chartType === 'candlestick' || chartType === 'volume_candles' || chartType === 'volume_footprint' || chartType === 'tpo' || chartType === 'session_vp') {
      series = chart.addSeries(CandlestickSeries, {
        upColor,
        downColor,
        borderVisible: false,
        wickUpColor: wickUpColor || upColor,
        wickDownColor: wickDownColor || downColor,
        priceFormat: priceFmt,
      });
    } else if (chartType === 'hollow_candles') {
      series = chart.addSeries(CandlestickSeries, {
        upColor: 'transparent',
        downColor,
        borderVisible: true,
        borderUpColor: upColor,
        borderDownColor: downColor,
        wickUpColor: wickUpColor || upColor,
        wickDownColor: wickDownColor || downColor,
        priceFormat: priceFmt,
      });
    } else if (chartType === 'bar' || chartType === 'high_low') {
      series = chart.addSeries(BarSeries, {
        upColor,
        downColor,
        priceFormat: priceFmt,
      });
    } else if (chartType === 'line' || chartType === 'line_markers' || chartType === 'step_line') {
      series = chart.addSeries(LineSeries, {
        color: '#2563eb',
        lineWidth: 2,
        lineType: chartType === 'step_line' ? 1 : 0,
        pointMarkersVisible: chartType === 'line_markers',
        priceFormat: priceFmt,
      });
    } else if (chartType === 'baseline') {
      const visibleRef = allCandlesRef.current.slice(0, replayIndexRef.current);
      const baseVal = visibleRef.length > 0 ? visibleRef[0].close : selectedPair.base;
      series = chart.addSeries(BaselineSeries, {
        baseValue: { type: 'price', price: baseVal },
        topLineColor: upColor,
        bottomLineColor: downColor,
        priceFormat: priceFmt,
      });
    } else if (chartType === 'columns') {
      series = chart.addSeries(HistogramSeries, {
        color: '#2563eb',
        priceFormat: priceFmt,
      });
    } else {
      series = chart.addSeries(AreaSeries, {
        topColor: 'rgba(37, 99, 235, 0.4)',
        bottomColor: 'rgba(37, 99, 235, 0.0)',
        lineColor: '#2563eb',
        lineWidth: 2,
        priceFormat: priceFmt,
      });
    }
    mainSeriesRef.current = series;

    const visibleData = allCandlesRef.current.slice(0, replayIndexRef.current);
    if (visibleData.length > 0) {
      if (isLineLike) {
        series.setData(visibleData.map((c) => ({ time: c.time, value: c.close })));
      } else {
        series.setData(visibleData);
      }
    }
  }, [chartType, upColor, downColor, wickUpColor, wickDownColor]);

  // Handle Indicator Series dynamically without destroying chart
  useEffect(() => {
    if (!chartInstanceRef.current) return;
    const chart = chartInstanceRef.current;

    // EMA 9
    if (showEMA9 && !ema9SeriesRef.current) {
      ema9SeriesRef.current = chart.addSeries(LineSeries, { color: '#eab308', lineWidth: 1.5, title: 'EMA 9' });
    } else if (!showEMA9 && ema9SeriesRef.current) {
      try { chart.removeSeries(ema9SeriesRef.current); } catch {}
      ema9SeriesRef.current = null;
    }

    // EMA 21
    if (showEMA21 && !ema21SeriesRef.current) {
      ema21SeriesRef.current = chart.addSeries(LineSeries, { color: '#f97316', lineWidth: 1.5, title: 'EMA 21' });
    } else if (!showEMA21 && ema21SeriesRef.current) {
      try { chart.removeSeries(ema21SeriesRef.current); } catch {}
      ema21SeriesRef.current = null;
    }

    // EMA 50
    if (showEMA50 && !ema50SeriesRef.current) {
      ema50SeriesRef.current = chart.addSeries(LineSeries, { color: '#06b6d4', lineWidth: 1.5, title: 'EMA 50' });
    } else if (!showEMA50 && ema50SeriesRef.current) {
      try { chart.removeSeries(ema50SeriesRef.current); } catch {}
      ema50SeriesRef.current = null;
    }

    // EMA 200
    if (showEMA200 && !ema200SeriesRef.current) {
      ema200SeriesRef.current = chart.addSeries(LineSeries, { color: '#a855f7', lineWidth: 2, title: 'EMA 200' });
    } else if (!showEMA200 && ema200SeriesRef.current) {
      try { chart.removeSeries(ema200SeriesRef.current); } catch {}
      ema200SeriesRef.current = null;
    }

    // SMA 20
    if (showSMA20 && !sma20SeriesRef.current) {
      sma20SeriesRef.current = chart.addSeries(LineSeries, { color: '#3b82f6', lineWidth: 1.5, title: 'SMA 20' });
    } else if (!showSMA20 && sma20SeriesRef.current) {
      try { chart.removeSeries(sma20SeriesRef.current); } catch {}
      sma20SeriesRef.current = null;
    }

    // SMA 50
    if (showSMA50 && !sma50SeriesRef.current) {
      sma50SeriesRef.current = chart.addSeries(LineSeries, { color: '#10b981', lineWidth: 1.5, title: 'SMA 50' });
    } else if (!showSMA50 && sma50SeriesRef.current) {
      try { chart.removeSeries(sma50SeriesRef.current); } catch {}
      sma50SeriesRef.current = null;
    }

    // Update indicator data
    const visibleData = allCandlesRef.current.slice(0, replayIndexRef.current);
    if (visibleData.length > 0) {
      if (showEMA9 && ema9SeriesRef.current) ema9SeriesRef.current.setData(calculateEMA(visibleData, 9));
      if (showEMA21 && ema21SeriesRef.current) ema21SeriesRef.current.setData(calculateEMA(visibleData, 21));
      if (showEMA50 && ema50SeriesRef.current) ema50SeriesRef.current.setData(calculateEMA(visibleData, 50));
      if (showEMA200 && ema200SeriesRef.current) ema200SeriesRef.current.setData(calculateEMA(visibleData, 200));
      if (showSMA20 && sma20SeriesRef.current) sma20SeriesRef.current.setData(calculateSMA(visibleData, 20));
      if (showSMA50 && sma50SeriesRef.current) sma50SeriesRef.current.setData(calculateSMA(visibleData, 50));
    }
  }, [showEMA9, showEMA21, showEMA50, showEMA200, showSMA20, showSMA50]);

  // Update chart data when replayIndex or allCandles changes
  useEffect(() => {
    if (!mainSeriesRef.current || allCandles.length === 0) return;

    const visibleData = allCandles.slice(0, replayIndex);
    if (visibleData.length === 0) return;

    const dp = getDecimals(visibleData[visibleData.length - 1]?.close || selectedPair.base);
    mainSeriesRef.current.applyOptions({
      priceFormat: {
        type: 'price',
        precision: dp,
        minMove: Math.pow(10, -dp),
      },
    });

    if (chartType === 'line' || chartType === 'area') {
      mainSeriesRef.current.setData(visibleData.map((c) => ({ time: c.time, value: c.close })));
    } else {
      mainSeriesRef.current.setData(visibleData);
    }

    if (showEMA9 && ema9SeriesRef.current) {
      ema9SeriesRef.current.setData(calculateEMA(visibleData, 9));
    }
    if (showEMA21 && ema21SeriesRef.current) {
      ema21SeriesRef.current.setData(calculateEMA(visibleData, 21));
    }
    if (showEMA50 && ema50SeriesRef.current) {
      ema50SeriesRef.current.setData(calculateEMA(visibleData, 50));
    }
    if (showEMA200 && ema200SeriesRef.current) {
      ema200SeriesRef.current.setData(calculateEMA(visibleData, 200));
    }
    if (showSMA20 && sma20SeriesRef.current) {
      sma20SeriesRef.current.setData(calculateSMA(visibleData, 20));
    }
    if (showSMA50 && sma50SeriesRef.current) {
      sma50SeriesRef.current.setData(calculateSMA(visibleData, 50));
    }

    // Update Price Lines for Orders on the series (STRICTLY ISOLATED BY SYMBOL)
    priceLinesRef.current.forEach((line) => {
      try {
        mainSeriesRef.current.removePriceLine(line);
      } catch (e) {}
    });
    priceLinesRef.current = [];

    // Draw active positions for current pair
    activePositions
      .filter((pos) => pos.symbol === selectedPair.symbol)
      .forEach((pos) => {
        const line = mainSeriesRef.current.createPriceLine({
          price: pos.entry,
          color: pos.type === 'BUY' ? '#10b981' : '#ef4444',
          lineWidth: 2,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: `${pos.type} ${pos.lots}L`,
        });
        priceLinesRef.current.push(line);

        if (pos.sl) {
          const slLine = mainSeriesRef.current.createPriceLine({
            price: Number(pos.sl),
            color: '#f43f5e',
            lineWidth: 1.5,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: true,
            title: `SL (${pos.type})`,
          });
          priceLinesRef.current.push(slLine);
        }
        if (pos.tp) {
          const tpLine = mainSeriesRef.current.createPriceLine({
            price: Number(pos.tp),
            color: '#10b981',
            lineWidth: 1.5,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: true,
            title: `TP (${pos.type})`,
          });
          priceLinesRef.current.push(tpLine);
        }
      });

    // Draw pending orders for current pair
    pendingOrders
      .filter((order) => order.symbol === selectedPair.symbol)
      .forEach((order) => {
        const line = mainSeriesRef.current.createPriceLine({
          price: order.entry,
          color: '#38bdf8',
          lineWidth: 1.5,
          lineStyle: LineStyle.LargeDashed,
          axisLabelVisible: true,
          title: `${order.type} @ ${order.entry}`,
        });
        priceLinesRef.current.push(line);
      });

    // Position Markers for current pair
    const markers = [];
    activePositions
      .filter((pos) => pos.symbol === selectedPair.symbol)
      .forEach((pos) => {
        markers.push({
          time: pos.openTime,
          position: pos.type === 'BUY' ? 'belowBar' : 'aboveBar',
          color: pos.type === 'BUY' ? '#10b981' : '#ef4444',
          shape: pos.type === 'BUY' ? 'arrowUp' : 'arrowDown',
          text: `${pos.type} ${pos.lots}L`,
        });
      });
    try {
      if (!markersPluginRef.current) {
        markersPluginRef.current = createSeriesMarkers(mainSeriesRef.current, markers);
      } else {
        markersPluginRef.current.setMarkers(markers);
      }
    } catch {}
  }, [
    replayIndex,
    allCandles,
    chartType,
    selectedPair,
    showEMA9,
    showEMA21,
    showEMA50,
    showEMA200,
    showSMA20,
    showSMA50,
    activePositions,
    pendingOrders,
  ]);

  // Separate lightweight effect for horizontal drawing axis labels (never crashes on NaN & never resets candle series)
  useEffect(() => {
    if (!mainSeriesRef.current) return;
    drawingPriceLinesRef.current.forEach((line) => {
      try {
        mainSeriesRef.current.removePriceLine(line);
      } catch {}
    });
    drawingPriceLinesRef.current = [];

    drawings
      .filter((d) => (!d.symbol || d.symbol === selectedPair.symbol) && !d.hidden)
      .forEach((d) => {
        if (d.type === 'horizontal' && Number.isFinite(Number(d.price))) {
          try {
            const line = mainSeriesRef.current.createPriceLine({
              price: Number(d.price),
              color: d.color || '#3b82f6',
              lineWidth: d.lineWidth || 2,
              lineStyle: LineStyle.Solid,
              axisLabelVisible: true,
              title: d.text || d.label || 'Ligne Horizontale',
            });
            drawingPriceLinesRef.current.push(line);
          } catch {}
        }
      });
  }, [drawings, selectedPair, chartType]);

  // Order Matching & Realistic PnL / SL / TP Evaluation per bar
  const evaluateOrdersAtBar = useCallback(
    (bar) => {
      if (!bar) return;

      const { high, low, close } = bar;

      // 1. Check Pending Orders Trigger
      if (pendingOrders.length > 0) {
        const remainingPending = [];
        const newPositions = [];

        pendingOrders.forEach((order) => {
          let triggered = false;
          if (order.type === 'BUY_LIMIT' && low <= order.entry) triggered = true;
          else if (order.type === 'SELL_LIMIT' && high >= order.entry) triggered = true;
          else if (order.type === 'BUY_STOP' && high >= order.entry) triggered = true;
          else if (order.type === 'SELL_STOP' && low <= order.entry) triggered = true;

          if (triggered) {
            const actualType = order.type.startsWith('BUY') ? 'BUY' : 'SELL';
            newPositions.push({
              ...order,
              type: actualType,
              openTime: bar.time,
              pnl: 0,
            });
            toast.success(`Ordre différé exécuté : ${order.type} @ ${order.entry}`);
          } else {
            remainingPending.push(order);
          }
        });

        if (newPositions.length > 0) {
          setPendingOrders(remainingPending);
          setActivePositions((prev) => [...prev, ...newPositions]);
        }
      }

      // 2. Evaluate Active Positions SL, TP and Floating P&L
      setActivePositions((prevPositions) => {
        if (!prevPositions.length) return prevPositions;

        const remaining = [];
        let balanceDelta = 0;
        const newLogs = [];

        prevPositions.forEach((pos) => {
          let closed = false;
          let exitPrice = close;
          let reason = '';

          // Check SL
          if (pos.sl) {
            if (pos.type === 'BUY' && low <= pos.sl) {
              closed = true;
              exitPrice = pos.sl;
              reason = 'Stop Loss';
            } else if (pos.type === 'SELL' && high >= pos.sl) {
              closed = true;
              exitPrice = pos.sl;
              reason = 'Stop Loss';
            }
          }

          // Check TP
          if (!closed && pos.tp) {
            if (pos.type === 'BUY' && high >= pos.tp) {
              closed = true;
              exitPrice = pos.tp;
              reason = 'Take Profit';
            } else if (pos.type === 'SELL' && low <= pos.tp) {
              closed = true;
              exitPrice = pos.tp;
              reason = 'Take Profit';
            }
          }

          if (closed) {
            const finalPnl = calculateTradePnl({ ...pos, entry: pos.entry }, exitPrice);
            balanceDelta += finalPnl;
            newLogs.push({
              ...pos,
              exit: exitPrice,
              pnl: finalPnl,
              reason,
              closeTime: bar.time,
            });
            toast(
              `${reason} touché ! Trade ${pos.type} clôturé : ${finalPnl >= 0 ? '+' : ''}$${finalPnl}`,
              {
                icon: finalPnl >= 0 ? '🎯' : '🛑',
              }
            );
          } else {
            const currentPnl = calculateTradePnl(pos, close);
            remaining.push({ ...pos, pnl: currentPnl });
          }
        });

        if (newLogs.length > 0) {
          setTradeLogs((prev) => [...newLogs, ...prev]);
        }
        if (balanceDelta !== 0) {
          setBalance((prev) => {
            const next = Math.round((prev + balanceDelta) * 100) / 100;
            localStorage.setItem('backtest_balance', next);
            return next;
          });
        }

        return remaining;
      });
    },
    [pendingOrders]
  );

  // Advance replay by one candle & check price alerts
  const stepForward = useCallback(() => {
    setReplayIndex((prev) => {
      if (prev >= allCandles.length) {
        setIsPlaying(false);
        toast(isEn ? 'End of historical replay data.' : 'Fin des données historiques de replay.', {
          icon: '🏁',
        });
        return prev;
      }
      const nextIndex = prev + 1;
      const nextBar = allCandles[nextIndex - 1];
      evaluateOrdersAtBar(nextBar);
      if (nextBar) {
        setTvAlerts((prevAlerts) =>
          prevAlerts.map((al) => {
            if (al.active === false || !Number.isFinite(Number(al.price))) return al;
            const target = Number(al.price);
            if (nextBar.low <= target && nextBar.high >= target) {
              toast.success(`🔔 Alerte déclenchée (${al.symbol}) @ ${target}`, { duration: 4000 });
              return { ...al, active: false, triggeredAt: nextBar.time };
            }
            return al;
          })
        );
      }
      return nextIndex;
    });
  }, [allCandles, evaluateOrdersAtBar, isEn]);

  // Step backward by one candle
  const stepBackward = useCallback(() => {
    setReplayIndex((prev) => (prev > 15 ? prev - 1 : prev));
  }, []);

  // Jump back to cut point
  const handleRestartReplay = () => {
    setIsPlaying(false);
    setReplayIndex(cutIndex);
    toast.success(isEn ? 'Replay reset to initial cut point.' : 'Replay remis au début du découpage.');
  };

  // Reset full chart history (cancel cut and restore all bars)
  const handleResetReplay = () => {
    setIsPlaying(false);
    setCutMode(false);
    setCutIndex(0);
    setReplayIndex(allCandles.length);
    toast.success(isEn ? 'Chart reset: full history restored.' : 'Graphique réinitialisé : historique complet rétabli.');
  };

  // Replay play/pause ticker loop
  useEffect(() => {
    if (!isPlaying) return;
    const interval = 1000 / playbackSpeed;
    const timer = setInterval(() => {
      stepForward();
    }, interval);
    return () => clearInterval(timer);
  }, [isPlaying, playbackSpeed, stepForward]);

  // Execute Order (Market or Pending)
  const handlePlaceOrder = () => {
    if (!currentCandle) {
      toast.error(isEn ? 'No candle available.' : 'Aucune bougie disponible.');
      return;
    }

    const isPending = ['BUY_LIMIT', 'SELL_LIMIT', 'BUY_STOP', 'SELL_STOP'].includes(orderType);
    const entryPrice = isPending ? parseFloat(customEntry) : currentPrice;

    if (isPending && (!entryPrice || isNaN(entryPrice))) {
      toast.error(isEn ? 'Please specify an Entry Price.' : 'Veuillez saisir un Prix d’entrée.');
      return;
    }

    const numLots = parseFloat(lotSize) || lotConfig.default;
    const orderId = Date.now().toString(36);

    const orderData = {
      id: orderId,
      symbol: selectedPair.symbol,
      category: selectedPair.category,
      type: orderType,
      entry: entryPrice,
      lots: numLots,
      sl: stopLoss ? parseFloat(stopLoss) : null,
      tp: takeProfit ? parseFloat(takeProfit) : null,
    };

    if (isPending) {
      setPendingOrders((prev) => [...prev, orderData]);
      toast.success(
        isEn
          ? `Pending order placed: ${orderType} ${numLots}L @ ${entryPrice}`
          : `Ordre différé placé : ${orderType} ${numLots}L @ ${entryPrice}`
      );
    } else {
      const positionData = {
        ...orderData,
        openTime: currentCandle.time,
        pnl: 0,
      };
      setActivePositions((prev) => [...prev, positionData]);
      toast.success(
        isEn
          ? `Order executed: ${orderType} ${numLots}L @ ${entryPrice}`
          : `Ordre exécuté : ${orderType} ${numLots}L @ ${entryPrice}`
      );
    }

    // Reset inputs
    setCustomEntry('');
    setStopLoss('');
    setTakeProfit('');
    setActiveDrawer(null);
  };

  // Close an active position manually
  const handleClosePosition = (posId) => {
    const pos = activePositions.find((p) => p.id === posId);
    if (!pos || !currentCandle) return;

    const finalPnl = calculateTradePnl(pos, currentPrice);
    setBalance((prev) => {
      const next = Math.round((prev + finalPnl) * 100) / 100;
      localStorage.setItem('backtest_balance', next);
      return next;
    });

    setTradeLogs((prev) => [
      {
        ...pos,
        exit: currentPrice,
        pnl: finalPnl,
        reason: 'Manuel',
        closeTime: currentCandle.time,
      },
      ...prev,
    ]);

    setActivePositions((prev) => prev.filter((p) => p.id !== posId));
    toast.success(`Position ${pos.type} clôturée à ${currentPrice} (PnL: $${finalPnl})`);
  };

  // Toggle Fullscreen mode
  const handleToggleFullscreen = () => {
    if (!chartWrapperRef.current) return;
    if (!document.fullscreenElement) {
      chartWrapperRef.current.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  // Handle Adding Drawing Tools on Chart
  // Handle Selecting a tool to draw (Activates interactive click mode on chart)
  const handleSelectToolToDraw = (toolId) => {
    setActiveDrawingTool(toolId);
    setPendingPoints([]);
    setActiveDrawer(null);
    const toolMeta = DRAWING_TOOLS_CATEGORIES.flatMap((c) => c.tools).find((t) => t.id === toolId);
    toast(
      isEn
        ? `Tool active: ${toolMeta?.nameEn || toolId}. Click on the chart to position.`
        : `Outil actif : ${toolMeta?.nameFr || toolId}. Cliquez sur le graphique pour positionner ou étirer l'outil.`,
      { icon: toolMeta?.symbol || '✏️' }
    );
  };

  // Add drawing immediately at current price with default sizing
  const handleQuickAddDrawing = (type) => {
    const id = Date.now().toString(36);
    const dp = getDecimals(currentPrice);
    const range = currentPrice * 0.008;
    const curTime = currentCandle?.time || Math.floor(Date.now() / 1000);

    if (type === 'horizontal') {
      const d = {
        id,
        type: 'horizontal',
        price: Number(currentPrice.toFixed(dp)),
        time: curTime,
        color: '#3b82f6',
        lineWidth: 2,
        lineStyle: 'solid',
        label: `Ligne @ ${formatPrice(currentPrice)}`,
      };
      setDrawings((prev) => [...prev, d]);
      setSelectedDrawingId(id);
      toast.success(`Ligne horizontale tracée à ${formatPrice(currentPrice)}`);
    } else if (type === 'vertical') {
      const d = {
        id,
        type: 'vertical',
        price: Number(currentPrice.toFixed(dp)),
        time: curTime,
        color: '#3b82f6',
        lineWidth: 2,
        lineStyle: 'solid',
        label: 'Ligne Verticale',
      };
      setDrawings((prev) => [...prev, d]);
      setSelectedDrawingId(id);
      toast.success('Ligne verticale tracée');
    } else if (type === 'long_position') {
      const delta = currentPrice * 0.015;
      const tp = Number((currentPrice + delta).toFixed(dp));
      const sl = Number((currentPrice - delta * 0.5).toFixed(dp));
      const d = {
        id,
        type: 'long_position',
        entry: Number(currentPrice.toFixed(dp)),
        tp,
        sl,
        time: curTime,
        color: '#10b981',
        lineWidth: 1,
        lineStyle: 'solid',
      };
      setDrawings((prev) => [...prev, d]);
      setSelectedDrawingId(id);
      toast.success('Position Longue configurée avec suivi du prix en direct');
    } else if (type === 'short_position') {
      const delta = currentPrice * 0.015;
      const tp = Number((currentPrice - delta).toFixed(dp));
      const sl = Number((currentPrice + delta * 0.5).toFixed(dp));
      const d = {
        id,
        type: 'short_position',
        entry: Number(currentPrice.toFixed(dp)),
        tp,
        sl,
        time: curTime,
        color: '#ef4444',
        lineWidth: 1,
        lineStyle: 'solid',
      };
      setDrawings((prev) => [...prev, d]);
      setSelectedDrawingId(id);
      toast.success('Position Courte configurée avec suivi du prix en direct');
    } else {
      // Trendline, Ray, Fibonacci, Gann box, Fib channel
      const tfSec = 3600;
      const d = {
        id,
        type,
        time: curTime - tfSec * 15,
        price: Number((currentPrice - range).toFixed(dp)),
        time2: curTime + tfSec * 10,
        price2: Number((currentPrice + range).toFixed(dp)),
        color: type === 'fibonacci' ? '#2962ff' : type === 'rectangle' ? '#6366f1' : '#3b82f6',
        lineWidth: 2,
        lineStyle: 'solid',
        fillOpacity: 0.16,
        fibLevels: [0, 0.5, 0.62, 0.705, 0.79, 1.0],
      };
      setDrawings((prev) => [...prev, d]);
      setSelectedDrawingId(id);
      toast.success(`Outil ${type} positionné sur le graphique`);
    }
    setActiveDrawer(null);
  };

  // Update specific property of selected drawing (color, lineWidth, lineStyle, tp, sl, etc.)
  const updateDrawingProperty = (id, patch) => {
    setDrawings((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  // Delete a drawing
  const handleDeleteDrawing = (id) => {
    if (id === '__draft__') {
      setActiveDrawingTool('none');
      setPendingPoints([]);
      return;
    }
    setDrawings((prev) => prev.filter((d) => d.id !== id));
    if (selectedDrawingId === id) setSelectedDrawingId(null);
    toast.success('Outil supprimé du graphique.');
  };

  const handleReorderDrawing = (id, orderAction) => {
    setDrawings((prev) => {
      const idx = prev.findIndex((d) => d.id === id);
      if (idx === -1) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      if (orderAction === 'front') copy.push(item);
      else if (orderAction === 'back') copy.unshift(item);
      else if (orderAction === 'forward') copy.splice(Math.min(copy.length, idx + 1), 0, item);
      else if (orderAction === 'backward') copy.splice(Math.max(0, idx - 1), 0, item);
      return copy;
    });
    toast.success('Ordre visuel mis à jour');
  };

  const handleCloneDrawing = (d) => {
    const dp = getDecimals(d.price || currentPrice);
    const shift = (d.price || currentPrice) * 0.002;
    const cloned = {
      ...JSON.parse(JSON.stringify(d)),
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      price: d.price != null ? Number((d.price + shift).toFixed(dp)) : d.price,
      price2: d.price2 != null ? Number((d.price2 + shift).toFixed(dp)) : d.price2,
      tp: d.tp != null ? Number((d.tp + shift).toFixed(dp)) : d.tp,
      sl: d.sl != null ? Number((d.sl + shift).toFixed(dp)) : d.sl,
    };
    setDrawings((prev) => [...prev, cloned]);
    setSelectedDrawingId(cloned.id);
    toast.success('Outil cloné sur le graphique');
  };

  const handleCopyDrawing = (d) => {
    setCopiedDrawing(JSON.parse(JSON.stringify(d)));
    toast.success('Outil copié (Ctrl+V pour coller)');
  };

  const handleResetChartView = useCallback(() => {
    if (!chartInstanceRef.current) return;
    try {
      chartInstanceRef.current.timeScale().fitContent();
      chartInstanceRef.current.priceScale('right').applyOptions({ autoScale: true });
      toast.success(isEn ? 'Chart view reset' : 'Vue du graphique réinitialisée');
    } catch {}
  }, [isEn]);

  const handleCopyPrice = useCallback((priceStr) => {
    try {
      navigator.clipboard?.writeText(String(priceStr));
    } catch {}
    toast.success(`Prix ${priceStr} copié`);
  }, []);

  const handleQuickContextAlert = useCallback((priceNum, priceStr) => {
    const newAl = {
      id: Date.now().toString(36),
      symbol: selectedPair.symbol,
      timeframe,
      price: Number(priceNum),
      condition: 'Crossing',
      message: `${selectedPair.symbol} @ ${priceStr}`,
      active: true,
    };
    setTvAlerts((prev) => [newAl, ...prev]);
    toast.success(`Alerte ajoutée sur ${selectedPair.symbol} à ${priceStr}`);
  }, [selectedPair.symbol, timeframe]);

  const handleQuickContextOrder = useCallback((priceNum, priceStr, pendingType) => {
    if (!Number.isFinite(Number(priceNum))) return;
    const dp = getDecimals(Number(priceNum));
    const rounded = Number(Number(priceNum).toFixed(dp));
    const orderData = {
      id: Date.now().toString(36),
      symbol: selectedPair.symbol,
      category: selectedPair.category,
      type: pendingType,
      entry: rounded,
      lots: 1,
      sl: null,
      tp: null,
    };
    setPendingOrders((prev) => [...prev, orderData]);
    toast.success(`Ordre ${pendingType.replace('_', ' ')} (1 lot) placé sur ${selectedPair.symbol} @ ${rounded.toFixed(dp)}`);
  }, [selectedPair.symbol, selectedPair.category]);

  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && selectedDrawingId) {
        const found = drawings.find((x) => x.id === selectedDrawingId);
        if (found) handleCopyDrawing(found);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && copiedDrawing) {
        handleCloneDrawing(copiedDrawing);
      } else if (e.altKey && !e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        handleResetChartView();
      } else if (e.altKey && !e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        const p = lastHoverPriceRef.current ?? currentPrice;
        const dp = getDecimals(p);
        handleQuickContextAlert(p, Number(p).toFixed(dp));
      } else if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        const p = lastHoverPriceRef.current ?? currentPrice;
        const dp = getDecimals(p);
        handleQuickContextOrder(p, Number(p).toFixed(dp), p <= currentPrice ? 'BUY_LIMIT' : 'BUY_STOP');
      } else if (!e.altKey && e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        const p = lastHoverPriceRef.current ?? currentPrice;
        const dp = getDecimals(p);
        setCustomEntry(Number(p).toFixed(dp));
        setOrderType(p <= currentPrice ? 'BUY_LIMIT' : 'SELL_LIMIT');
        setActiveDrawer('order');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedDrawingId, drawings, copiedDrawing, currentPrice, handleResetChartView, handleQuickContextAlert, handleQuickContextOrder]);

  const handleClearDrawings = () => {
    setDrawings([]);
    setSelectedDrawingId(null);
    toast.success('Tous les tracés ont été effacés.');
    setActiveDrawer(null);
  };

  // Currently selected drawing object
  const selectedDrawing = useMemo(() => {
    return drawings.find((d) => d.id === selectedDrawingId) || null;
  }, [drawings, selectedDrawingId]);

  const selectedToolMeta = useMemo(() => {
    if (!selectedDrawing) return null;
    return DRAWING_TOOLS_CATEGORIES.flatMap((c) => c.tools).find((t) => t.id === selectedDrawing.type);
  }, [selectedDrawing]);

  const activeToolMeta = useMemo(() => {
    if (activeDrawingTool === 'none') return null;
    return DRAWING_TOOLS_CATEGORIES.flatMap((c) => c.tools).find((t) => t.id === activeDrawingTool);
  }, [activeDrawingTool]);

  // Safe timestamp parser to numeric Unix-seconds (preserves fractional sub-bar precision for 0px drag alignment)
  const toUnixSec = useCallback((t) => {
    if (t == null) return null;
    if (typeof t === 'number') return t > 1e11 ? t / 1000 : t;
    if (typeof t === 'object' && t.year) {
      return Math.floor(Date.UTC(t.year, (t.month || 1) - 1, t.day || 1) / 1000);
    }
    const ms = new Date(t).getTime();
    return Number.isFinite(ms) ? ms / 1000 : null;
  }, []);

  // Exact timeframe bar spacing in seconds (prevents 48h weekend gaps from distorting extrapolation)
  const getBarIntervalSec = useCallback(() => {
    const TF_MAP = {
      M1: 60, '1m': 60,
      M5: 300, '5m': 300,
      M15: 900, '15m': 900,
      M30: 1800, '30m': 1800,
      H1: 3600, '1h': 3600,
      H4: 14400, '4h': 14400,
      D1: 86400, '1d': 86400,
      W1: 604800, '1w': 604800,
    };
    if (TF_MAP[timeframe]) return TF_MAP[timeframe];
    const bars = allCandlesRef.current;
    if (bars && bars.length >= 3) {
      let minDiff = Infinity;
      const limit = Math.min(bars.length - 1, 25);
      for (let i = 1; i <= limit; i++) {
        const d = Number(bars[i].time) - Number(bars[i - 1].time);
        if (d > 0 && d < minDiff) minDiff = d;
      }
      if (Number.isFinite(minDiff) && minDiff > 0) return minDiff;
    }
    return 3600;
  }, [timeframe]);

  // Coordinate mapper for drawings overlay (exact binary search inside bars + smooth extrapolation outside)
  const getCoords = useCallback((time, price) => {
    if (!chartInstanceRef.current || !mainSeriesRef.current || time == null || price == null) return null;
    try {
      const ts = chartInstanceRef.current.timeScale();
      const sec = toUnixSec(time) ?? Number(time);
      const y = mainSeriesRef.current.priceToCoordinate(price);
      if (y == null || isNaN(y)) return null;

      let x = Number.isInteger(sec) ? ts.timeToCoordinate(sec) : null;
      if (x == null && allCandlesRef.current.length > 0 && Number.isFinite(sec)) {
        const bars = allCandlesRef.current;
        const maxVisIdx = Math.max(0, Math.min(bars.length - 1, (replayIndexRef.current || bars.length) - 1));
        const firstT = Number(bars[0].time);
        const lastT = Number(bars[maxVisIdx].time);
        const barSec = getBarIntervalSec();

        if (sec >= lastT) {
          x = ts.logicalToCoordinate(maxVisIdx + (sec - lastT) / barSec);
        } else if (sec <= firstT) {
          x = ts.logicalToCoordinate((sec - firstT) / barSec);
        } else {
          // Binary search bracketing bars [lo, lo+1] so weekend gaps never throw off horizontal alignment
          let lo = 0;
          let hi = maxVisIdx;
          while (lo + 1 < hi) {
            const mid = (lo + hi) >> 1;
            if (Number(bars[mid].time) <= sec) lo = mid;
            else hi = mid;
          }
          const tLo = Number(bars[lo].time);
          const tHi = Number(bars[hi].time);
          const frac = tHi > tLo ? (sec - tLo) / (tHi - tLo) : 0;
          x = ts.logicalToCoordinate(lo + frac);
        }
      }
      if (x == null || isNaN(x)) return null;
      return { x, y };
    } catch {
      return null;
    }
  }, [toUnixSec, getBarIntervalSec]);

  // Inverse mapper: exact 0px-offset continuous inverse of getCoords (supports whitespace & weekend gaps)
  const getPointFromCoords = useCallback((pixelX, pixelY) => {
    if (!chartInstanceRef.current || !mainSeriesRef.current) return null;
    try {
      const ts = chartInstanceRef.current.timeScale();
      const price = mainSeriesRef.current.coordinateToPrice(pixelY);
      const bars = allCandlesRef.current;
      let logical = ts.coordinateToLogical(pixelX);

      if (logical != null && bars.length > 0) {
        if (magnetModeRef.current !== 'off') {
          logical = Math.round(logical);
        }
        const maxVisIdx = Math.max(0, Math.min(bars.length - 1, (replayIndexRef.current || bars.length) - 1));
        const firstT = Number(bars[0].time);
        const lastT = Number(bars[maxVisIdx].time);
        const barSec = getBarIntervalSec();
        let time;
        if (logical >= maxVisIdx) {
          time = lastT + (logical - maxVisIdx) * barSec;
        } else if (logical <= 0) {
          time = firstT + logical * barSec;
        } else {
          const lo = Math.floor(logical);
          const hi = Math.min(maxVisIdx, lo + 1);
          const frac = logical - lo;
          const tLo = Number(bars[lo].time);
          const tHi = Number(bars[hi]?.time ?? tLo);
          time = tLo + frac * (tHi > tLo ? tHi - tLo : barSec);
        }
        return { time, price };
      }
      const time = ts.coordinateToTime(pixelX);
      return { time, price };
    } catch {
      return null;
    }
  }, [getBarIntervalSec]);

  // Snap price to nearest OHLC candle level when magnet mode is enabled
  const snapBacktestPrice = useCallback((rawPrice, timeSec) => {
    if (magnetModeRef.current === 'off' || !allCandlesRef.current.length || !Number.isFinite(rawPrice)) return rawPrice;
    const tNum = toUnixSec(timeSec);
    const bar = allCandlesRef.current.find((c) => c.time === tNum);
    if (!bar) return rawPrice;
    const cands = [bar.open, bar.high, bar.low, bar.close].filter((v) => typeof v === 'number');
    let best = rawPrice;
    let minDiff = Infinity;
    for (const v of cands) {
      const diff = Math.abs(v - rawPrice);
      if (diff < minDiff) {
        minDiff = diff;
        best = v;
      }
    }
    return best;
  }, [toUnixSec]);

  const lastFinishPlacementTimeRef = useRef(0);

  // Direct interactive SVG placement: supports BOTH click-drag-release AND click-move-click without panning chart
  const handleOverlayPointerDown = useCallback((e) => {
    if (e.button === 2) return; // Right-click is strictly for TradingViewContextMenu
    const activeTool = activeDrawingToolRef.current;
    if (!activeTool || activeTool === 'none') return;
    if (dragStateRef.current?.fromPlacement) {
      // Second click finishes 2-click placement cleanly without spawning any duplicate
      dragStateRef.current = null;
      setDragState(null);
      lastFinishPlacementTimeRef.current = performance.now();
      if (!keepDrawingRef.current) {
        activeDrawingToolRef.current = 'none';
        setActiveDrawingTool('none');
      }
      return;
    }
    if (performance.now() - lastFinishPlacementTimeRef.current < 80) return;
    e.stopPropagation();
    if (e.cancelable) e.preventDefault();
    if (lockStateRef.current.drawings) {
      toast('Les dessins sont verrouillés', { icon: '🔒' });
      return;
    }
    if (!chartContainerRef.current) return;
    const rect = chartContainerRef.current.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const pt = getPointFromCoords(px, py);
    const rawPrice = pt?.price != null && Number.isFinite(pt.price) ? pt.price : currentCandle?.close || selectedPair.base;
    const clickedTime = pt?.time ?? (currentCandle?.time || Math.floor(Date.now() / 1000));
    const clickedPrice = snapBacktestPrice(rawPrice, clickedTime);
    const id = Date.now().toString(36);
    const dp = getDecimals(clickedPrice);
    const roundedPrice = Number(Number(clickedPrice).toFixed(dp));

    if (['brush', 'highlighter', 'path', 'polyline'].includes(activeTool)) {
      setIsBrushing(true);
      setBrushPoints([{ x: px, y: py }]);
      return;
    }

    if (TEXT_TOOL_TYPES.includes(activeTool)) {
      const initialText = activeTool === 'price_label' ? String(roundedPrice) : '';
      const newDrawing = {
        id,
        symbol: selectedPair.symbol,
        type: activeTool,
        time: clickedTime,
        price: roundedPrice,
        screenX: px,
        screenY: py,
        anchored: activeTool === 'anchored_text',
        text: initialText,
        color: '#f8fafc',
        textColor: '#f8fafc',
        textOpacity: 1,
        fontSize: 14,
        textBold: false,
        textItalic: false,
        showBg: ['callout', 'note', 'price_note', 'price_label'].includes(activeTool),
        bgColor: '#1e293b',
        fillColor: '#1e293b',
        showBorder: ['callout', 'note'].includes(activeTool),
        borderColor: '#94a3b8',
        textWrap: false,
      };
      setDrawings((prev) => [...prev, newDrawing]);
      setSelectedDrawingId(id);
      setEditingTextId(id);
      setEditingTextDraft(initialText);
      if (!keepDrawingRef.current) {
        activeDrawingToolRef.current = 'none';
        setActiveDrawingTool('none');
      }
      return;
    }

    if (activeTool === 'long_position' || activeTool === 'short_position' || activeTool === 'long' || activeTool === 'short') {
      const isLong = activeTool === 'long_position' || activeTool === 'long';
      const normalizedPosType = isLong ? 'long_position' : 'short_position';
      const slDelta = roundedPrice * 0.005;
      const tp = Number((roundedPrice + (isLong ? 1 : -1) * slDelta * 3).toFixed(dp));
      const sl = Number((roundedPrice + (isLong ? -1 : 1) * slDelta).toFixed(dp));
      const newDrawing = {
        id,
        symbol: selectedPair.symbol,
        type: normalizedPosType,
        entry: roundedPrice,
        tp,
        sl,
        time: clickedTime,
        boxW: 240,
        color: isLong ? '#10b981' : '#ef4444',
        lineWidth: 1,
        lineStyle: 'solid',
      };
      setDrawings((prev) => [...prev, newDrawing]);
      setSelectedDrawingId(id);
      if (!keepDrawingRef.current) {
        activeDrawingToolRef.current = 'none';
        setActiveDrawingTool('none');
      }
      toast.success(isLong ? 'Position Longue configurée (R:R 1:3)' : 'Position Courte configurée (R:R 1:3)');
      return;
    }

    if (ADVANCED_1PT_TOOLS.includes(activeTool) || activeTool === 'table') {
      const newDrawing = {
        id,
        symbol: selectedPair.symbol,
        type: activeTool,
        price: roundedPrice,
        time: clickedTime,
        color: activeTool === 'anchored_vwap' ? '#f59e0b' : activeTool === 'arrow_up' ? '#10b981' : activeTool === 'arrow_down' ? '#ef4444' : '#3b82f6',
        lineWidth: 2,
        lineStyle: 'solid',
        ...(activeTool === 'table' ? { text: 'Critère | Statut\nTendance | Validée\nR:R | 1:3' } : {}),
        ...(activeTool === 'horizontal' ? { label: `Ligne @ ${formatPrice(roundedPrice)}` } : {}),
      };
      setDrawings((prev) => [...prev, newDrawing]);
      setSelectedDrawingId(id);
      if (!keepDrawingRef.current) {
        activeDrawingToolRef.current = 'none';
        setActiveDrawingTool('none');
      }
      return;
    }

    // All 2-point tools (trendline, ray, fibonacci, rectangle, xabcd, measure, ai_range, channels, shapes...)
    const cfg = draftToolConfigRef.current || {};
    const newDrawing = {
      ...cfg,
      id,
      symbol: selectedPair.symbol,
      type: activeTool,
      time: clickedTime,
      price: roundedPrice,
      time2: clickedTime,
      price2: roundedPrice,
      color: cfg.useCustomColor ? cfg.color : (activeTool === 'fibonacci' ? '#2962ff' : activeTool === 'rectangle' ? '#6366f1' : '#3b82f6'),
      lineWidth: cfg.lineWidth || 2,
      lineStyle: cfg.lineStyle || 'solid',
      fillOpacity: cfg.fillOpacity ?? 0.16,
      fibLevels: cfg.fibLevels || [0, 0.5, 0.62, 0.705, 0.79, 1.0],
    };
    setDrawings((prev) => [...prev, newDrawing]);
    setSelectedDrawingId(id);
    setPendingPoints([]);
    const nextDrag = {
      drawingId: id,
      handle: 'p2',
      startX: e.clientX,
      startY: e.clientY,
      initialDrawing: newDrawing,
      fromPlacement: true,
      moved: false,
    };
    dragStateRef.current = nextDrag;
    setDragState(nextDrag);
  }, [getPointFromCoords, snapBacktestPrice, selectedPair.symbol, selectedPair.base, currentCandle]);

  const handleOverlayPointerMove = useCallback((e) => {
    if (!chartContainerRef.current) return;
    const rect = chartContainerRef.current.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    if (cursorMode === 'demonstration') {
      setLaserPos({ x: px, y: py });
    } else if (laserPos) {
      setLaserPos(null);
    }
    if (isBrushing) {
      setBrushPoints((prev) => [...prev, { x: px, y: py }]);
    }
  }, [cursorMode, isBrushing, laserPos]);

  const handleOverlayPointerUp = useCallback(() => {
    if (!isBrushing) return;
    setIsBrushing(false);
    if (brushPoints.length > 1) {
      const id = Date.now().toString(36);
      setDrawings((prev) => [
        ...prev,
        {
          id,
          symbol: selectedPair.symbol,
          type: activeDrawingToolRef.current === 'highlighter' ? 'highlighter' : 'brush',
          points: brushPoints,
          color: activeDrawingToolRef.current === 'highlighter' ? 'rgba(250, 204, 21, 0.45)' : '#38bdf8',
        },
      ]);
      setSelectedDrawingId(id);
    }
    setBrushPoints([]);
    if (!keepDrawingRef.current) {
      activeDrawingToolRef.current = 'none';
      setActiveDrawingTool('none');
    }
  }, [isBrushing, brushPoints, selectedPair.symbol]);

  // Initiate dragging handle or entire body of a drawing (unified Pointer Events, 0 duplicate triggers)
  const handleStartDrag = useCallback((e, drawing, handle) => {
    if (e.button === 2) return; // Allow right-click context menu on chart
    e.stopPropagation();
    if (e.cancelable) e.preventDefault();

    // If a 2-click placement is still active, this click on the shape/handle finishes placement cleanly!
    if (dragStateRef.current?.fromPlacement) {
      dragStateRef.current = null;
      setDragState(null);
      lastFinishPlacementTimeRef.current = performance.now();
      if (!keepDrawingRef.current) {
        activeDrawingToolRef.current = 'none';
        setActiveDrawingTool('none');
      }
      return;
    }

    if (cursorMode === 'eraser' && !lockStateRef.current.drawings && !drawing.locked) {
      setDrawings((prev) => prev.filter((x) => x.id !== drawing.id));
      if (selectedDrawingId === drawing.id) setSelectedDrawingId(null);
      toast.success('Outil effacé');
      return;
    }
    setSelectedDrawingId(drawing.id);
    if (drawing.locked || lockState.drawings) {
      return;
    }
    const clientX = e.clientX ?? 0;
    const clientY = e.clientY ?? 0;
    const nextDrag = {
      drawingId: drawing.id,
      handle,
      startX: clientX,
      startY: clientY,
      initialDrawing: { ...drawing },
      fromPlacement: false,
      moved: false,
    };
    dragStateRef.current = nextDrag;
    setDragState(nextDrag);
  }, [lockState.drawings, cursorMode, selectedDrawingId]);

  // Unified Pointer-Event drag props (avoids duplicate pointerdown+mousedown+touchstart overhead)
  const makeDragProps = useCallback((drawing, handle) => ({
    onPointerDown: (e) => handleStartDrag(e, drawing, handle),
  }), [handleStartDrag]);

  const isDragging = Boolean(dragState);

  // 60fps requestAnimationFrame-coalesced dragging/stretching across the entire chart (PC & Mobile)
  useEffect(() => {
    if (!isDragging) return;

    let rafId = null;
    let latestClientX = null;
    let latestClientY = null;

    const flushDragFrame = () => {
      rafId = null;
      const ds = dragStateRef.current;
      if (!ds || latestClientX == null || !chartContainerRef.current || !mainSeriesRef.current || !chartInstanceRef.current) {
        return;
      }
      const rect = chartContainerRef.current.getBoundingClientRect();
      const clientX = latestClientX;
      const clientY = latestClientY;
      const pixelX = clientX - rect.left;
      const pixelY = Math.max(0, Math.min(rect.height, clientY - rect.top));

      const pt = getPointFromCoords(pixelX, pixelY);
      if (!pt || pt.price == null || !Number.isFinite(pt.price)) return;
      const dp = typeof getDecimals === 'function' ? getDecimals(pt.price) : 4;
      const rawPrice = Number(pt.price);
      const currPrice = magnetModeRef.current !== 'off'
        ? Number(Number(snapBacktestPrice(rawPrice, pt.time)).toFixed(dp))
        : Number(rawPrice.toFixed(dp + 1));
      const curT = toUnixSec(pt.time);

      if (!ds.moved && (Math.abs(clientX - ds.startX) >= 5 || Math.abs(clientY - ds.startY) >= 5)) {
        ds.moved = true;
      }

      setDrawings((prev) =>
        prev.map((d) => {
          if (d.id !== ds.drawingId) return d;
          const init = ds.initialDrawing;

          if (d.type === 'long_position' || d.type === 'short_position') {
            if (ds.handle === 'tp') return { ...d, tp: Number(currPrice.toFixed(dp)) };
            if (ds.handle === 'sl') return { ...d, sl: Number(currPrice.toFixed(dp)) };
            if (ds.handle === 'entry') {
              const delta = currPrice - init.entry;
              return {
                ...d,
                entry: Number(currPrice.toFixed(dp)),
                tp: Number((init.tp + delta).toFixed(dp)),
                sl: Number((init.sl + delta).toFixed(dp)),
              };
            }
            if (ds.handle === 'width') {
              const startX = getCoords(d.time, d.entry)?.x;
              if (startX != null) {
                return { ...d, boxW: Math.round(Math.max(60, pixelX - startX)) };
              }
            }
            if (ds.handle === 'body') {
              const startPrice = mainSeriesRef.current.coordinateToPrice(ds.startY - rect.top);
              const deltaP = currPrice - (startPrice || init.entry);
              const startT = toUnixSec(getPointFromCoords(ds.startX - rect.left, ds.startY - rect.top)?.time);
              const deltaT = curT != null && startT != null ? curT - startT : 0;
              return {
                ...d,
                entry: Number((init.entry + deltaP).toFixed(dp)),
                tp: Number((init.tp + deltaP).toFixed(dp)),
                sl: Number((init.sl + deltaP).toFixed(dp)),
                time: init.time != null ? (toUnixSec(init.time) || init.time) + deltaT : init.time,
              };
            }
          }

          if (d.type === 'horizontal') {
            return { ...d, price: Number(currPrice.toFixed(dp)), label: d.text || `Ligne @ ${formatPrice(currPrice)}` };
          }
          if (d.type === 'vertical') {
            return curT != null ? { ...d, time: curT } : d;
          }
          if (TEXT_TOOL_TYPES.includes(d.type)) {
            if (Math.abs(clientX - ds.startX) > 4 || Math.abs(clientY - ds.startY) > 4) {
              didDragTextRef.current = true;
            }
            return {
              ...d,
              price: Number(currPrice.toFixed(dp)),
              time: curT ?? init.time,
              screenX: Math.round(pixelX),
              screenY: Math.round(pixelY),
            };
          }

          if (ds.handle === 'p1') {
            return { ...d, price: currPrice, time: curT ?? init.time };
          }
          if (ds.handle === 'p2') {
            return { ...d, price2: currPrice, time2: curT ?? init.time2 };
          }
          if (ds.handle === 'tr') {
            return { ...d, price: currPrice, time2: curT ?? init.time2 };
          }
          if (ds.handle === 'bl') {
            return { ...d, price2: currPrice, time: curT ?? init.time };
          }
          if (ds.handle === 'body') {
            const startPrice = mainSeriesRef.current.coordinateToPrice(ds.startY - rect.top);
            const deltaP = currPrice - (startPrice || init.price);
            const startT = toUnixSec(getPointFromCoords(ds.startX - rect.left, ds.startY - rect.top)?.time);
            const t1 = toUnixSec(init.time);
            const t2 = toUnixSec(init.time2);
            const deltaT = curT != null && startT != null ? curT - startT : 0;
            return {
              ...d,
              price: Number((init.price + deltaP).toFixed(dp)),
              price2: init.price2 != null ? Number((init.price2 + deltaP).toFixed(dp)) : init.price2,
              time: t1 != null ? t1 + deltaT : init.time,
              time2: t2 != null && Number.isFinite(t2) ? t2 + deltaT : init.time2,
            };
          }

          return d;
        })
      );
    };

    const handlePointerMove = (e) => {
      latestClientX = e.clientX;
      latestClientY = e.clientY;
      if (rafId == null) {
        rafId = window.requestAnimationFrame(flushDragFrame);
      }
    };

    const handlePointerUp = () => {
      if (rafId != null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
        flushDragFrame();
      }
      const ds = dragStateRef.current;
      if (ds?.fromPlacement && !ds?.moved) {
        // User clicked once (< 5px drag) -> keep stretching p2 cleanly until next click
        return;
      }
      dragStateRef.current = null;
      setDragState(null);
      if (ds?.fromPlacement) {
        lastFinishPlacementTimeRef.current = performance.now();
        if (!keepDrawingRef.current) {
          activeDrawingToolRef.current = 'none';
          setActiveDrawingTool('none');
        }
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      if (rafId != null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isDragging, getPointFromCoords, toUnixSec, snapBacktestPrice, getCoords]);

  // Draggable floating tool toolbar (Mouse + Touch)
  useEffect(() => {
    if (!toolbarDrag) return;
    const onMove = (e) => {
      if (!chartContainerRef.current) return;
      const rect = chartContainerRef.current.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : (e.clientX ?? 0);
      const clientY = e.touches ? e.touches[0].clientY : (e.clientY ?? 0);
      const nextX = Math.max(8, Math.min(rect.width - 240, toolbarDrag.origX + (clientX - toolbarDrag.startX)));
      const nextY = Math.max(8, Math.min(rect.height - 56, toolbarDrag.origY + (clientY - toolbarDrag.startY)));
      setToolbarPos({ x: nextX, y: nextY });
    };
    const onUp = () => setToolbarDrag(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
    };
  }, [toolbarDrag]);

  return (
    <div
      ref={chartWrapperRef}
      className="flex flex-col h-[calc(100vh-57px)] w-full bg-[#090d16] text-gray-200 select-none overflow-hidden"
    >
      {/* 1. TRADINGVIEW TOP NAVBAR (Backtesting Mode: includes Replay & Undo/Redo) */}
      <TradingViewNavbar
        mode="backtesting"
        symbol={selectedPair.symbol}
        symbolLabel={selectedPair.label}
        provider={activeProvider}
        onSelectSymbol={(sym, prov) => {
          const found = ALL_PAIRS.find((p) => p.symbol === sym);
          if (found) {
            setSelectedCategory(found.category);
            setSelectedPair(found);
          } else {
            setSelectedPair({
              symbol: sym,
              category: 'forex',
              subgroup: 'Custom',
              label: sym,
              base: currentPrice || 1.0,
            });
          }
          if (prov) setActiveProvider(prov);
        }}
        timeframe={timeframe}
        onSelectTimeframe={(tf) => handleTimeframeChange(tf)}
        chartType={chartType}
        onSelectChartType={(ct) => setChartType(ct)}
        activeIndicators={{
          ema9: showEMA9,
          ema21: showEMA21,
          ema50: showEMA50,
          ema200: showEMA200,
          sma20: showSMA20,
          sma50: showSMA50,
          bollinger: showBollinger,
        }}
        onToggleIndicator={handleToggleTvIndicator}
        onApplyIndicatorTemplate={(tpl) => {
          setShowEMA9(Boolean(tpl.ema9));
          setShowEMA21(Boolean(tpl.ema21));
          setShowEMA50(Boolean(tpl.ema50));
          setShowEMA200(Boolean(tpl.ema200));
          setShowSMA20(Boolean(tpl.sma20));
          setShowSMA50(Boolean(tpl.sma50));
          setShowBollinger(Boolean(tpl.bollinger));
        }}
        alerts={tvAlerts}
        onCreateAlert={(al) => setTvAlerts((prev) => [al, ...prev])}
        onDeleteAlert={(id) => setTvAlerts((prev) => prev.filter((x) => x.id !== id))}
        isReplayActive={cutMode}
        onToggleReplay={() => {
          setCutMode((prev) => !prev);
          if (!cutMode) {
            setIsPlaying(false);
            toast('Mode Replay actif : cliquez sur une bougie pour couper et rejouer !', { icon: '✂️' });
          }
        }}
        canUndo={drawings.length > 0}
        canRedo={redoDrawings.length > 0}
        onUndo={() => {
          if (drawings.length === 0) return;
          const last = drawings[drawings.length - 1];
          setDrawings((prev) => prev.slice(0, -1));
          setRedoDrawings((prev) => [last, ...prev]);
        }}
        onRedo={() => {
          if (redoDrawings.length === 0) return;
          const [first, ...rest] = redoDrawings;
          setDrawings((prev) => [...prev, first]);
          setRedoDrawings(rest);
        }}
        tvSettings={tvSettings}
        onApplySettings={handleApplyTvSettings}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onTakeSnapshot={handleTakeSnapshot}
        candles={allCandles.slice(0, replayIndex)}
        currentPrice={currentPrice}
        activeBroker={activeBroker}
        onSelectBroker={(id) => setActiveBroker(id)}
        onOpenOrderPanel={() => setActiveDrawer('order')}
        rightSlot={
          <div className="hidden lg:flex items-center gap-1.5">
            <button
              onClick={() => setShowDateRangeModal(true)}
              className="flex items-center gap-1 rounded-lg border border-gray-700 bg-gray-800/80 px-2 py-1 text-[11px] font-bold text-gray-200 hover:border-brand-500 transition"
              title={isEn ? 'Backtest start date (Cut Replay)' : 'Date de début du Backtest (Cut Replay)'}
            >
              <Calendar className="h-3 w-3 text-brand-400" />
              <span className="font-mono">{isEn ? `Start: ${startDate}` : `Début : ${startDate}`}</span>
            </button>
            <div className="flex items-center gap-1 rounded-lg bg-gray-900/90 px-2 py-1 border border-gray-800 text-[11px]">
              <Wallet className="h-3 w-3 text-brand-400" />
              <span className="font-mono font-bold text-white">${balance.toLocaleString()}</span>
            </div>
            <div
              className={`flex items-center gap-1 rounded-lg px-2 py-1 border text-[11px] ${
                floatingPnl >= 0
                  ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-400'
                  : 'bg-rose-950/40 border-rose-800/60 text-rose-400'
              }`}
            >
              <TrendingUp className="h-3 w-3" />
              <span className="font-mono font-black">${equity.toLocaleString()}</span>
            </div>
            <button
              onClick={handleResetCapital}
              className="flex items-center gap-1 rounded-lg border border-gray-800 bg-gray-900 px-2 py-1 text-gray-400 hover:border-amber-500/50 hover:text-amber-400 transition"
              title="Réinitialiser le capital à $10,000"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>
        }
      />

      {/* 2. MAIN WORKSPACE: TradingView Left Sidebar + Central Chart Canvas + Side Drawers */}
      <div className="flex flex-1 relative overflow-hidden">
        <TradingViewLeftSidebar
          activeTool={activeDrawingTool}
          cursorMode={cursorMode}
          onSelectCursor={(c) => {
            setCursorMode(c);
            if (c === 'eraser') toast('Mode Gomme : cliquez sur un dessin pour le supprimer', { icon: '🧹' });
          }}
          onSelectTool={(toolId, label) => {
            if (toolId === 'none') {
              setActiveDrawingTool('none');
              setPendingPoints([]);
              return;
            }
            if (toolId === 'zoom') {
              if (chartInstanceRef.current) {
                try {
                  const r = chartInstanceRef.current.timeScale().getVisibleLogicalRange();
                  if (r) {
                    const span = (r.to - r.from) * 0.3;
                    chartInstanceRef.current.timeScale().setVisibleLogicalRange({
                      from: r.from + span / 2,
                      to: r.to - span / 2,
                    });
                  }
                } catch {}
              }
              return;
            }
            setActiveDrawingTool(toolId);
            setPendingPoints([]);
            toast(`Outil actif : ${label || toolId}. Cliquez sur le graphique pour tracer.`, { icon: '✏️' });
          }}
          onSelectEmojiOrSticker={(val, kind, label) => {
            const dp = getDecimals(currentPrice);
            const curTime = currentCandle?.time || Math.floor(Date.now() / 1000);
            const txt = label ? `${val} ${label}` : val;
            const newId = Date.now().toString(36);
            setDrawings((prev) => [
              ...prev,
              {
                id: newId,
                type: 'text',
                price: Number(currentPrice.toFixed(dp)),
                time: curTime,
                color: '#facc15',
                textColor: '#facc15',
                fontSize: 18,
                text: txt,
              },
            ]);
            setSelectedDrawingId(newId);
            toast.success(`${kind === 'sticker' ? 'Sticker' : kind === 'icon' ? 'Icône' : 'Emoji'} ajouté sur le graphique !`);
          }}
          magnetMode={magnetMode}
          onChangeMagnetMode={(m) => {
            setMagnetMode(m);
            toast.success(`Aimant : ${m}`);
          }}
          snapToIndicators={snapToIndicators}
          onToggleSnapToIndicators={() => {
            setSnapToIndicators((v) => {
              toast.success(!v ? 'Aimantation aux indicateurs activée' : 'Aimantation aux indicateurs désactivée');
              return !v;
            });
          }}
          longPressTooltip={longPressTooltip}
          onToggleLongPressTooltip={() => setLongPressTooltip((v) => !v)}
          keepDrawing={keepDrawing}
          onToggleKeepDrawing={() => setKeepDrawing((v) => !v)}
          lockState={lockState}
          onChangeLockState={setLockState}
          hideState={hideState}
          onChangeHideState={setHideState}
          drawingsCount={drawings.length}
          indicatorsCount={[showEMA9, showEMA21, showEMA50, showEMA200, showSMA20, showSMA50, showBollinger].filter(Boolean).length}
          onRemoveDrawings={() => {
            setDrawings([]);
            toast.success('Tous les dessins supprimés');
          }}
          onRemoveIndicators={() => {
            setShowEMA9(false);
            setShowEMA21(false);
            setShowEMA50(false);
            setShowEMA200(false);
            setShowSMA20(false);
            setShowSMA50(false);
            setShowBollinger(false);
            toast.success('Tous les indicateurs supprimés');
          }}
          onRemoveAll={() => {
            setDrawings([]);
            setShowEMA9(false);
            setShowEMA21(false);
            setShowEMA50(false);
            setShowEMA200(false);
            setShowSMA20(false);
            setShowSMA50(false);
            setShowBollinger(false);
            toast.success('Dessins et indicateurs supprimés');
          }}
          alwaysRemoveDrawings={alwaysRemoveDrawings}
          onToggleAlwaysRemove={() => setAlwaysRemoveDrawings((v) => !v)}
          onAiRange={() => toast('AI Range : cliquez deux points pour détecter la plage IA', { icon: '✨' })}
          topSlot={
            <>
              <button
                onClick={() => setActiveDrawer(activeDrawer === 'order' ? null : 'order')}
                className={`p-1.5 rounded-lg transition ${
                  activeDrawer === 'order' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-[#161f38] hover:text-blue-400'
                }`}
                title="Passer un Ordre"
              >
                <PlusCircle className="h-4 w-4" />
              </button>
              <button
                onClick={() => setActiveDrawer(activeDrawer === 'positions' ? null : 'positions')}
                className={`p-1.5 rounded-lg transition relative ${
                  activeDrawer === 'positions' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-[#161f38] hover:text-emerald-400'
                }`}
                title="Positions en cours"
              >
                <Briefcase className="h-4 w-4" />
                {activePositions.length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 text-[9px] font-black text-black">
                    {activePositions.length}
                  </span>
                )}
              </button>
              <button
                onClick={() => setActiveDrawer(activeDrawer === 'history' ? null : 'history')}
                className={`p-1.5 rounded-lg transition ${
                  activeDrawer === 'history' ? 'bg-purple-600 text-white' : 'text-slate-300 hover:bg-[#161f38] hover:text-purple-400'
                }`}
                title="Historique des trades"
              >
                <HistoryIcon className="h-4 w-4" />
              </button>
            </>
          }
        />

        {/* CENTRAL CHART CANVAS + BOTTOM BAR */}
        <div className="flex-1 flex flex-col min-w-0 h-full bg-[#090d16] overflow-hidden">
          <div
            className="flex-1 relative h-full w-full bg-[#090d16] overflow-hidden"
            onContextMenu={(e) => {
              e.preventDefault();
              if (!chartContainerRef.current) return;
              const rect = chartContainerRef.current.getBoundingClientRect();
              const px = e.clientX - rect.left;
              const py = e.clientY - rect.top;
              const pt = getPointFromCoords(px, py);
              const rawP = pt?.price != null && Number.isFinite(pt.price) ? pt.price : currentPrice;
              const dp = getDecimals(rawP || selectedPair.base);
              setContextMenu({
                open: true,
                x: e.clientX,
                y: e.clientY,
                price: Number(Number(rawP).toFixed(dp)),
                time: toUnixSec(pt?.time) ?? currentCandle?.time ?? null,
              });
            }}
          >
            <TradingViewStatusOverlay
              symbol={selectedPair.symbol}
              timeframe={timeframe}
              provider={activeProvider}
              bar={crosshairData || currentCandle}
              decimals={getDecimals(selectedPair.base)}
              showBuySell={tvSettings?.trading?.buySellButtons !== false}
              onSell={() => {
                setOrderType('SELL');
                setActiveDrawer('order');
                toast('Ordre VENTE (SELL) prêt', { icon: '📉' });
              }}
              onBuy={() => {
                setOrderType('BUY');
                setActiveDrawer('order');
                toast('Ordre ACHAT (BUY) prêt', { icon: '📈' });
              }}
            />
            {/* Floating Bottom Bar Replay Controls (moved slightly up above TradingViewBottomBar) */}
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 rounded-xl border border-[#26355c] bg-[#0f1629]/95 px-2.5 py-1 shadow-xl backdrop-blur-md text-slate-200">
            <button
              onClick={() => {
                setCutMode(!cutMode);
                if (!cutMode) toast('Cliquez sur une bougie pour couper et démarrer le Replay.', { icon: '✂️' });
              }}
              className={`p-1.5 rounded-lg transition ${
                cutMode ? 'bg-amber-500 text-black font-black animate-pulse' : 'text-gray-300 hover:bg-gray-800'
              }`}
              title="Couper le graphique (Select bar)"
            >
              <Scissors className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={stepBackward}
              className="p-1.5 rounded-lg text-gray-300 hover:bg-gray-800 hover:text-white transition"
              title="Reculer d'une bougie"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className={`p-1.5 rounded-lg transition ${
                isPlaying ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
              }`}
              title={isPlaying ? 'Pause Replay' : 'Play Replay'}
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={stepForward}
              className="p-1.5 rounded-lg text-gray-300 hover:bg-gray-800 hover:text-white transition"
              title="Avancer d'une bougie"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setActiveDrawer(activeDrawer === 'speed' ? null : 'speed')}
              className="px-2 py-1 rounded-lg text-[11px] font-black text-gray-200 hover:bg-gray-800 transition"
              title="Vitesse du Replay"
            >
              {playbackSpeed}x
            </button>
            <button
              onClick={handleRestartReplay}
              className="p-1.5 rounded-lg text-gray-300 hover:bg-gray-800 hover:text-amber-400 transition"
              title="Revenir au point de départ"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={handleResetReplay}
              className="p-1.5 rounded-lg text-cyan-400 hover:bg-cyan-950/40 transition"
              title="Rétablir tout l'historique"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
          <style>{`
            #tv-attr-logo, a[href*="tradingview"], [class*="watermark"], [class*="tradingview"] {
              display: none !important;
              visibility: hidden !important;
              opacity: 0 !important;
              pointer-events: none !important;
            }
          `}</style>

          {loading && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 backdrop-blur-sm">
              <Spinner />
              <span className="ml-3 text-sm text-gray-300">Chargement des données historiques...</span>
            </div>
          )}

          {/* Cut Mode Top Banner */}
          {cutMode && (
            <div className="absolute top-2 left-4 right-4 z-20 flex items-center justify-between rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-2 backdrop-blur">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                <Scissors className="h-4 w-4 animate-bounce" />
                <span>Mode Découpage Actif : Cliquez sur n’importe quelle bougie du graphique pour placer la coupure du replay.</span>
              </div>
              <button
                onClick={() => setCutMode(false)}
                className="rounded-lg bg-amber-500 px-3 py-1 text-xs font-black text-black hover:bg-amber-400 transition"
              >
                Annuler
              </button>
            </div>
          )}

          {/* Active Drawing Tool Placement Banner */}
          {activeDrawingTool !== 'none' && (
            <div className="absolute top-2 left-4 right-4 z-20 flex items-center justify-between rounded-xl border border-brand-500/50 bg-brand-500/10 px-4 py-2 backdrop-blur">
              <div className="flex items-center gap-2 text-xs font-bold text-brand-400">
                <PenTool className="h-4 w-4 animate-pulse" />
                <span>
                  Outil actif : <strong className="text-white uppercase">{activeToolMeta?.nameFr || activeDrawingTool}</strong>.
                  {pendingPoints.length === 0
                    ? ' Cliquez sur le graphique pour positionner le 1er point.'
                    : ' Cliquez sur le graphique pour poser le 2ème point et finaliser le tracé.'}
                </span>
              </div>
              <button
                onClick={() => {
                  setActiveDrawingTool('none');
                  setPendingPoints([]);
                }}
                className="rounded-lg bg-gray-800 px-3 py-1 text-xs font-bold text-gray-300 hover:bg-gray-700 transition"
              >
                Annuler
              </button>
            </div>
          )}

          {/* Floating TradingView Drawing Properties Toolbar (appears on Fib Retracement activation OR when any drawing is selected) */}
          {(selectedDrawing || activeDrawingTool !== 'none') && (
            <BacktestErrorBoundary compact onRecover={() => setSelectedDrawingId(null)}>
            <TradingViewDrawingToolbar
              drawing={
                selectedDrawing
                  ? {
                      ...selectedDrawing,
                      price: selectedDrawing.price ?? selectedDrawing.entry,
                      idx1:
                        selectedDrawing.idx1 ??
                        Math.max(0, visibleCandles.findIndex((c) => c.time === selectedDrawing.time)),
                      idx2:
                        selectedDrawing.idx2 ??
                        Math.max(0, visibleCandles.findIndex((c) => c.time === selectedDrawing.time2)),
                    }
                  : {
                      ...draftToolConfig,
                      type: activeDrawingTool,
                    }
              }
              activeToolName={selectedToolMeta?.nameFr || activeDrawingTool}
              symbol={selectedPair.symbol}
              timeframe={timeframe}
              positionStyle={
                toolbarPos
                  ? { left: `${toolbarPos.x}px`, top: `${toolbarPos.y}px` }
                  : { top: '52px', left: '50%', transform: 'translateX(-50%)' }
              }
              onStartDrag={(e) => {
                e.stopPropagation();
                if (!chartContainerRef.current) return;
                const rect = chartContainerRef.current.getBoundingClientRect();
                const cx = e.touches ? e.touches[0].clientX : e.clientX;
                const cy = e.touches ? e.touches[0].clientY : e.clientY;
                const curX = toolbarPos ? toolbarPos.x : Math.max(8, rect.width / 2 - 180);
                const curY = toolbarPos ? toolbarPos.y : 52;
                setToolbarDrag({ startX: cx, startY: cy, origX: curX, origY: curY });
              }}
              onUpdateDrawing={(id, patch) => {
                if (id === '__draft__') {
                  setDraftToolConfig((prev) => ({ ...prev, ...patch }));
                } else {
                  const enriched = { ...patch };
                  if (patch.entry != null && patch.price == null) enriched.price = patch.entry;
                  if (patch.price != null && patch.entry == null) enriched.entry = patch.price;
                  if (patch.anchored === true) {
                    const existing = drawings.find((x) => x.id === id);
                    if (existing && (existing.screenX == null || existing.screenY == null)) {
                      const pt = getCoords(existing.time, existing.price);
                      if (pt) {
                        enriched.screenX = pt.x;
                        enriched.screenY = pt.y;
                      }
                    }
                  }
                  if (patch.idx1 != null && visibleCandles[patch.idx1]) {
                    enriched.time = visibleCandles[patch.idx1].time;
                  }
                  if (patch.idx2 != null && visibleCandles[patch.idx2]) {
                    enriched.time2 = visibleCandles[patch.idx2].time;
                  }
                  updateDrawingProperty(id, enriched);
                }
              }}
              onDeleteDrawing={handleDeleteDrawing}
              onReorderDrawing={handleReorderDrawing}
              onCloneDrawing={handleCloneDrawing}
              onCopyDrawing={handleCopyDrawing}
              onCreateAlert={(al) => setTvAlerts((prev) => [al, ...prev])}
              onPlaceLimitOrder={(d) => {
                setOrderType(d.type === 'long_position' || d.type === 'long' ? 'BUY' : 'SELL');
                setActiveDrawer('order');
              }}
            />
            </BacktestErrorBoundary>
          )}

          {/* Top-Left Live Candle Inspector HUD (Full date and exact hour of creation) */}
          {(crosshairData || currentCandle) && (
            <div className="absolute top-2 left-3 z-20 pointer-events-none flex items-center gap-2.5 bg-[#0d1322]/85 border border-gray-800/80 rounded-xl px-3 py-1.5 backdrop-blur text-xs font-mono shadow-xl">
              <div className="flex items-center gap-1.5 text-blue-400 font-semibold">
                <Clock className="h-3.5 w-3.5 text-blue-400" />
                <span>
                  {crosshairData
                    ? crosshairData.fullDateTime
                    : currentCandle
                    ? `${new Date(currentCandle.time * 1000).toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })} à ${new Date(currentCandle.time * 1000).toLocaleTimeString('fr-FR')}`
                    : '---'}
                </span>
              </div>
              <div className="hidden sm:flex items-center gap-2 text-[11px] text-gray-300 border-l border-gray-700/60 pl-2.5">
                <span>O: <strong className="text-gray-100">{crosshairData?.open ?? currentCandle?.open ?? '-'}</strong></span>
                <span>H: <strong className="text-emerald-400">{crosshairData?.high ?? currentCandle?.high ?? '-'}</strong></span>
                <span>L: <strong className="text-rose-400">{crosshairData?.low ?? currentCandle?.low ?? '-'}</strong></span>
                <span>C: <strong className="text-cyan-300">{crosshairData?.close ?? currentCandle?.close ?? '-'}</strong></span>
              </div>
            </div>
          )}

          {/* Lightweight Chart Container */}
          <div ref={chartContainerRef} className="h-full w-full" />

          <BacktestErrorBoundary
            onRecover={() => {
              setActiveDrawingTool('none');
              setSelectedDrawingId(null);
              setDragState(null);
              setPendingPoints([]);
            }}
          >
          {/* SVG Overlay for Interactive Drawings & Live Setup Tracking (Touch & Mouse unified) */}
          <svg
            onPointerDown={handleOverlayPointerDown}
            onPointerMove={handleOverlayPointerMove}
            onPointerLeave={() => { if (laserPos) setLaserPos(null); }}
            onPointerUp={handleOverlayPointerUp}
            className={`absolute inset-0 h-full w-full z-10 touch-none ${
              activeDrawingTool !== 'none' || cursorMode === 'demonstration'
                ? `pointer-events-auto ${cursorMode === 'arrow' ? 'cursor-default' : cursorMode === 'dot' || cursorMode === 'demonstration' ? 'cursor-none' : 'cursor-crosshair'}`
                : 'pointer-events-none'
            }`}
            style={{ overflow: 'hidden', touchAction: 'none' }}
          >
            {!hideState.drawings && drawings.filter((d) => (!d.symbol || d.symbol === selectedPair.symbol) && isDrawingVisibleOnTimeframe(d, timeframe)).map((d) => {
              const isSelected = selectedDrawingId === d.id;

              if (TEXT_TOOL_TYPES.includes(d.type)) {
                if (d.hidden) return null;
                const p =
                  d.anchored && d.screenX != null && d.screenY != null
                    ? { x: d.screenX, y: d.screenY }
                    : getCoords(d.time, d.price);
                if (!p) return null;
                if (editingTextId === d.id) return null;
                const fontSize = Number(d.fontSize) || 14;
                const textStr = d.text || 'Text';
                const lines = d.textWrap
                  ? textStr.split('\n').flatMap((line) => line.match(/.{1,28}(\s|$)/g) || [line])
                  : textStr.split('\n');
                const longest = Math.max(4, ...lines.map((l) => l.length));
                const estimatedWidth = Math.max(54, longest * (fontSize * 0.62) + 18);
                const lineH = Math.round(fontSize * 1.35);
                const estimatedHeight = Math.max(24, lines.length * lineH + 10);
                const showBg = Boolean(d.showBg);
                const showBorder = Boolean(d.showBorder);
                const bgCol = d.bgColor || d.fillColor || '#1e293b';
                const borderCol = d.borderColor || '#94a3b8';
                const tCol = d.textColor || d.color || '#f8fafc';
                const dragHandlers = makeDragProps(d, 'text');

                return (
                  <g
                    key={d.id}
                    className="pointer-events-auto cursor-pointer"
                    onPointerDown={(e) => {
                      didDragTextRef.current = false;
                      dragHandlers.onPointerDown?.(e);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedDrawingId(d.id);
                      if (!didDragTextRef.current && !d.locked) {
                        setEditingTextId(d.id);
                        setEditingTextDraft(d.text ?? '');
                      }
                    }}
                  >
                    <rect
                      x={p.x - 8}
                      y={p.y - fontSize - 4}
                      width={estimatedWidth}
                      height={estimatedHeight}
                      rx={5}
                      fill={showBg ? bgCol : 'transparent'}
                      fillOpacity={showBg ? (d.fillOpacity ?? 0.9) : 0}
                      stroke={isSelected ? '#60a5fa' : showBorder ? borderCol : 'transparent'}
                      strokeWidth={showBorder ? (isSelected ? 2 : 1) : isSelected ? 1.5 : 0}
                      strokeDasharray={isSelected && !showBorder ? '3,3' : 'none'}
                      cursor={d.locked ? 'pointer' : 'move'}
                    />
                    <text
                      x={p.x}
                      y={p.y}
                      fill={tCol}
                      opacity={d.textOpacity ?? 1}
                      fontSize={fontSize}
                      fontWeight={d.textBold || d.isBold ? 'bold' : 'normal'}
                      fontStyle={d.textItalic ? 'italic' : 'normal'}
                      fontFamily="sans-serif"
                      cursor={d.locked ? 'pointer' : 'move'}
                    >
                      {lines.map((ln, idx) => (
                        <tspan key={idx} x={p.x} dy={idx === 0 ? 0 : lineH}>
                          {ln || ' '}
                        </tspan>
                      ))}
                    </text>
                    {isSelected && (
                      <circle
                        cx={p.x - 8}
                        cy={p.y - fontSize / 2}
                        r={4}
                        fill="#60a5fa"
                        stroke="#fff"
                        strokeWidth={1.5}
                        cursor={d.locked ? 'pointer' : 'move'}
                      />
                    )}
                  </g>
                );
              }

              if (d.type === 'horizontal') {
                const y = mainSeriesRef.current?.priceToCoordinate(d.price);
                if (y == null) return null;
                const labelText = d.text ? `${d.text} (${formatPrice(d.price)})` : formatPrice(d.price);
                const badgeW = Math.max(75, labelText.length * 7 + 14);

                return (
                  <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                    <line
                      x1={0}
                      y1={y}
                      x2="100%"
                      y2={y}
                      stroke={d.color || '#3b82f6'}
                      strokeWidth={d.lineWidth || 2}
                      strokeDasharray={d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none'}
                    />
                    {/* Transparent drag hit line */}
                    <line
                      x1={0}
                      y1={y}
                      x2="100%"
                      y2={y}
                      stroke="transparent"
                      strokeWidth={18}
                      cursor="ns-resize"
                      {...makeDragProps(d, 'horizontal')}
                    />
                    <rect
                      x={12}
                      y={y - 10}
                      width={badgeW}
                      height={20}
                      rx={4}
                      fill="#0d1322"
                      stroke={d.color || '#3b82f6'}
                      strokeWidth={1}
                      cursor="ns-resize"
                      {...makeDragProps(d, 'horizontal')}
                    />
                    <text
                      x={18}
                      y={y + 4}
                      fill="#f1f5f9"
                      fontSize={10}
                      fontFamily="monospace"
                      fontWeight="bold"
                      cursor="ns-resize"
                      {...makeDragProps(d, 'horizontal')}
                    >
                      {labelText}
                    </text>
                    {isSelected && (
                      <circle
                        cx={60}
                        cy={y}
                        r={5.5}
                        fill="#60a5fa"
                        stroke="#fff"
                        strokeWidth={1.5}
                        cursor="ns-resize"
                        {...makeDragProps(d, 'horizontal')}
                      />
                    )}
                  </g>
                );
              }

              if (d.type === 'vertical') {
                const x = chartInstanceRef.current?.timeScale().timeToCoordinate(toUnixSec(d.time) || d.time);
                if (x == null) return null;
                return (
                  <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                    <line
                      x1={x}
                      y1={0}
                      x2={x}
                      y2="100%"
                      stroke={d.color || '#3b82f6'}
                      strokeWidth={d.lineWidth || 2}
                      strokeDasharray={d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none'}
                    />
                    <line
                      x1={x}
                      y1={0}
                      x2={x}
                      y2="100%"
                      stroke="transparent"
                      strokeWidth={18}
                      cursor="ew-resize"
                      {...makeDragProps(d, 'vertical')}
                    />
                    {d.text && (
                      <g>
                        <rect x={x + 4} y={30} width={Math.max(60, d.text.length * 7 + 10)} height={18} rx={3} fill="#0d1322" stroke={d.color || '#3b82f6'} strokeWidth={1} />
                        <text
                          x={x + 8}
                          y={42}
                          fill={d.textColor || '#e2e8f0'}
                          opacity={d.textOpacity ?? 1}
                          fontSize={d.fontSize || 11}
                          fontWeight={d.textBold ? 'bold' : 'normal'}
                          fontStyle={d.textItalic ? 'italic' : 'normal'}
                        >
                          {d.text}
                        </text>
                      </g>
                    )}
                    {isSelected && (
                      <circle
                        cx={x}
                        cy={60}
                        r={5.5}
                        fill="#60a5fa"
                        stroke="#fff"
                        strokeWidth={1.5}
                        cursor="ew-resize"
                        {...makeDragProps(d, 'vertical')}
                      />
                    )}
                  </g>
                );
              }

              if (d.type === 'trendline') {
                const p1 = getCoords(d.time, d.price);
                const p2 = getCoords(d.time2, d.price2);
                if (!p1 || !p2) return null;
                const lCol = d.color || '#2962ff';
                const lDash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
                const dx = p2.x - p1.x;
                const dy = p2.y - p1.y;
                const extMode = d.extend || 'none';
                const len = Math.max(10, Math.hypot(dx, dy));
                const x1Eff = (extMode === 'left' || extMode === 'both') ? p1.x - (dx / len) * 1400 : p1.x;
                const y1Eff = (extMode === 'left' || extMode === 'both') ? p1.y - (dy / len) * 1400 : p1.y;
                const x2Eff = (extMode === 'right' || extMode === 'both') ? p2.x + (dx / len) * 1400 : p2.x;
                const y2Eff = (extMode === 'right' || extMode === 'both') ? p2.y + (dy / len) * 1400 : p2.y;
                const midX = (p1.x + p2.x) / 2;
                const midY = (p1.y + p2.y) / 2;
                const diffP = Number(d.price2 ?? d.price) - Number(d.price);
                const pctP = d.price ? ((diffP / d.price) * 100).toFixed(2) : '0.00';
                const showStats = d.lineStats && d.lineStats !== 'Hidden';
                const statsX = d.lineStatsPos === 'Left' ? p1.x : d.lineStatsPos === 'Center' ? midX : p2.x;
                const statsY = d.lineStatsPos === 'Left' ? p1.y : d.lineStatsPos === 'Center' ? midY : p2.y;
                const markerId = `bt-arrow-${d.id}`;
                return (
                  <g
                    key={d.id}
                    opacity={d.lineOpacity ?? 1}
                    className="pointer-events-auto cursor-pointer"
                    onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}
                  >
                    {(d.lineEndRight === 'arrow' || d.lineEndLeft === 'arrow') && (
                      <defs>
                        <marker id={markerId} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto-start-reverse">
                          <path d="M 0 0 L 8 4 L 0 8 z" fill={lCol} />
                        </marker>
                      </defs>
                    )}
                    <line
                      x1={x1Eff}
                      y1={y1Eff}
                      x2={x2Eff}
                      y2={y2Eff}
                      stroke={lCol}
                      strokeWidth={d.lineWidth ?? 1.5}
                      strokeDasharray={lDash}
                      markerStart={d.lineEndLeft === 'arrow' ? `url(#${markerId})` : undefined}
                      markerEnd={d.lineEndRight === 'arrow' ? `url(#${markerId})` : undefined}
                    />
                    {/* Transparent drag hit line for moving body */}
                    <line
                      x1={x1Eff}
                      y1={y1Eff}
                      x2={x2Eff}
                      y2={y2Eff}
                      stroke="transparent"
                      strokeWidth={20}
                      cursor="move"
                      {...makeDragProps(d, 'body')}
                    />
                    {d.showMiddlePoint && (
                      <circle cx={midX} cy={midY} r={3.5} fill={lCol} stroke="#ffffff" strokeWidth={1} />
                    )}
                    {d.showPriceLabels && (
                      <>
                        <text x={p1.x + 6} y={p1.y - 6} fill={lCol} fontSize={10} fontFamily="monospace" fontWeight="bold">
                          {formatPrice(d.price)}
                        </text>
                        <text x={p2.x + 6} y={p2.y - 6} fill={lCol} fontSize={10} fontFamily="monospace" fontWeight="bold">
                          {formatPrice(d.price2)}
                        </text>
                      </>
                    )}
                    {showStats && (
                      <text x={statsX + 8} y={statsY + 14} fill={lCol} fontSize={11} fontFamily="monospace" fontWeight="bold">
                        {diffP >= 0 ? '+' : ''}{formatPrice(diffP)} ({pctP}%)
                      </text>
                    )}
                    {/* Note on trendline if present */}
                    {d.text && (
                      <text
                        x={d.textHAlign === 'Left' ? p1.x + 8 : d.textHAlign === 'Right' ? p2.x - 8 : midX}
                        y={d.textVAlign === 'Bottom' ? midY + (d.fontSize || 16) + 4 : d.textVAlign === 'Top' ? midY - 10 : midY - 6}
                        textAnchor={d.textHAlign === 'Left' ? 'start' : d.textHAlign === 'Right' ? 'end' : 'middle'}
                        fill={d.textColor || '#f1f5f9'}
                        opacity={d.textOpacity ?? 1}
                        fontSize={d.fontSize || 16}
                        fontWeight={d.textBold ? 'bold' : 'normal'}
                        fontStyle={d.textItalic ? 'italic' : 'normal'}
                        style={{ pointerEvents: 'none' }}
                      >
                        {d.text}
                      </text>
                    )}
                    {isSelected && (
                      <>
                        <circle
                          cx={p1.x}
                          cy={p1.y}
                          r={6}
                          fill="#60a5fa"
                          stroke="#fff"
                          strokeWidth={2}
                          cursor="crosshair"
                          {...makeDragProps(d, 'p1')}
                        />
                        <circle
                          cx={p2.x}
                          cy={p2.y}
                          r={6}
                          fill="#60a5fa"
                          stroke="#fff"
                          strokeWidth={2}
                          cursor="crosshair"
                          {...makeDragProps(d, 'p2')}
                        />
                      </>
                    )}
                  </g>
                );
              }

              if (d.type === 'ray') {
                const p1 = getCoords(d.time, d.price);
                const p2 = getCoords(d.time2, d.price2);
                if (!p1 || !p2) return null;
                const dx = p2.x - p1.x;
                const dy = p2.y - p1.y;
                const extX = dx >= 0 ? 3000 : -1000;
                const extY = dx !== 0 ? p1.y + (dy / dx) * (extX - p1.x) : p2.y;
                return (
                  <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                    <line
                      x1={p1.x}
                      y1={p1.y}
                      x2={extX}
                      y2={extY}
                      stroke={d.color || '#3b82f6'}
                      strokeWidth={d.lineWidth || 2}
                      strokeDasharray={d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none'}
                    />
                    <line
                      x1={p1.x}
                      y1={p1.y}
                      x2={extX}
                      y2={extY}
                      stroke="transparent"
                      strokeWidth={20}
                      cursor="move"
                      {...makeDragProps(d, 'body')}
                    />
                    {d.text && (
                      <g>
                        <rect x={p1.x + 10} y={p1.y - 20} width={Math.max(60, d.text.length * 6.5 + 10)} height={18} rx={3} fill="#0d1322" stroke={d.color || '#3b82f6'} strokeWidth={1} />
                        <text x={p1.x + 14} y={p1.y - 8} fill="#f1f5f9" fontSize={10} fontWeight="bold">{d.text}</text>
                      </g>
                    )}
                    {isSelected && (
                      <>
                        <circle
                          cx={p1.x}
                          cy={p1.y}
                          r={6}
                          fill="#60a5fa"
                          stroke="#fff"
                          strokeWidth={2}
                          cursor="crosshair"
                          {...makeDragProps(d, 'p1')}
                        />
                        <circle
                          cx={p2.x}
                          cy={p2.y}
                          r={6}
                          fill="#60a5fa"
                          stroke="#fff"
                          strokeWidth={2}
                          cursor="crosshair"
                          {...makeDragProps(d, 'p2')}
                        />
                      </>
                    )}
                  </g>
                );
              }

              if (d.type === 'rectangle') {
                const p1 = getCoords(d.time, d.price);
                const p2 = getCoords(d.time2, d.price2);
                if (!p1 || !p2) return null;
                const extMode = d.extend || 'none';
                const rx = Math.min(p1.x, p2.x) - (extMode === 'left' || extMode === 'both' ? 300 : 0);
                const rxMax = Math.max(p1.x, p2.x) + (extMode === 'right' || extMode === 'both' ? 300 : 0);
                const ry = Math.min(p1.y, p2.y);
                const rw = Math.max(4, rxMax - rx);
                const rh = Math.max(4, Math.abs(p2.y - p1.y));
                const strokeCol = d.color || '#673ab7';
                const bgCol = d.fillColor || '#f23645';
                const showBg = d.showBg ?? true;
                const dash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
                const midDash = d.middleLineStyle === 'solid' ? 'none' : d.middleLineStyle === 'dotted' ? '2,4' : '6,6';
                const txtY =
                  d.textVAlign === 'Bottom'
                    ? ry + rh - 8
                    : d.textVAlign === 'Middle'
                    ? ry + rh / 2 + (d.fontSize || 14) / 3
                    : ry + (d.fontSize || 14) + 6;
                const txtX =
                  d.textHAlign === 'Right'
                    ? rx + rw - 8
                    : d.textHAlign === 'Center'
                    ? rx + rw / 2
                    : rx + 8;
                const txtAnchor =
                  d.textHAlign === 'Right' ? 'end' : d.textHAlign === 'Center' ? 'middle' : 'start';
                return (
                  <g
                    key={d.id}
                    opacity={d.lineOpacity ?? 1}
                    className="pointer-events-auto cursor-pointer"
                    onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}
                  >
                    <rect
                      x={rx}
                      y={ry}
                      width={rw}
                      height={rh}
                      fill={showBg ? bgCol : 'transparent'}
                      fillOpacity={showBg ? (d.fillOpacity ?? 0.2) : 0}
                      stroke={strokeCol}
                      strokeWidth={d.lineWidth ?? 1}
                      strokeDasharray={dash}
                      cursor="move"
                      {...makeDragProps(d, 'body')}
                    />
                    {d.showMiddleLine && (
                      <line
                        x1={rx}
                        y1={ry + rh / 2}
                        x2={rx + rw}
                        y2={ry + rh / 2}
                        stroke={d.middleLineColor || '#ce93d8'}
                        strokeWidth={1.2}
                        strokeDasharray={midDash}
                        cursor="move"
                        {...makeDragProps(d, 'body')}
                      />
                    )}
                    {d.text && (
                      <text
                        x={txtX}
                        y={txtY}
                        textAnchor={txtAnchor}
                        fill={d.textColor || '#9c27b0'}
                        opacity={d.textOpacity ?? 1}
                        fontSize={d.fontSize || 14}
                        fontWeight={d.textBold ? 'bold' : 'normal'}
                        fontStyle={d.textItalic ? 'italic' : 'normal'}
                        style={{ pointerEvents: 'none' }}
                      >
                        {d.text}
                      </text>
                    )}
                    {isSelected && (
                      <>
                        <circle cx={p1.x} cy={p1.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="nwse-resize" {...makeDragProps(d, 'p1')} />
                        <circle cx={p2.x} cy={p2.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="nwse-resize" {...makeDragProps(d, 'p2')} />
                        <circle cx={p2.x} cy={p1.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="nesw-resize" {...makeDragProps(d, 'tr')} />
                        <circle cx={p1.x} cy={p2.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="nesw-resize" {...makeDragProps(d, 'bl')} />
                      </>
                    )}
                  </g>
                );
              }

              if (d.type === 'fibonacci') {
                const p1 = getCoords(d.time, d.price);
                const p2 = getCoords(d.time2, d.price2);
                if (!p1 || !p2) return null;
                const lvls = d.fibLevels || [0, 0.5, 0.62, 0.705, 0.79, 1.0];
                const extMode = d.extend || (d.extendRight ? 'right' : 'none');
                const minX = Math.min(p1.x, p2.x) - (extMode === 'left' || extMode === 'both' ? 260 : 0);
                const maxX = Math.max(Math.max(p1.x, p2.x), Math.min(p1.x, p2.x) + 40) + (extMode === 'right' || extMode === 'both' ? 260 : 0);
                const diff = d.price2 - d.price;
                const topY = Math.min(p1.y, p2.y);
                const botY = Math.max(p1.y, p2.y);

                const getFibColor = (lvl) => {
                  if (d.useCustomColor && d.color) return d.color;
                  if (d.fibLevelColors && d.fibLevelColors[lvl]) return d.fibLevelColors[lvl];
                  if (lvl === 0) return '#f23645';
                  if (lvl === 0.236) return '#f77c80';
                  if (lvl === 0.382) return '#ffb74d';
                  if (lvl === 0.5) return '#4caf50';
                  if (lvl === 0.618 || lvl === 0.62) return '#089981';
                  if (lvl === 0.705) return '#2962ff';
                  if (lvl === 0.786 || lvl === 0.79) return '#00bcd4';
                  if (lvl === 1 || lvl === 1.0) return '#787b86';
                  return d.color || '#94a3b8';
                };
                const fibDash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
                const trendDash = d.trendLineStyle === 'solid' ? 'none' : d.trendLineStyle === 'dotted' ? '2,4' : '6,6';
                const fibOpacity = d.lineOpacity ?? 1;
                const showBg = d.showBackground ?? ((d.fillOpacity ?? 0.2) > 0);
                const fSize = d.fontSize || 11;
                const labelAnchor =
                  d.labelsHAlign === 'Center' ? 'middle' : d.labelsHAlign === 'Left' ? 'end' : 'start';
                const labelX =
                  d.labelsHAlign === 'Center'
                    ? (minX + maxX) / 2
                    : d.labelsHAlign === 'Left'
                    ? minX - 8
                    : maxX + 8;

                return (
                  <g key={d.id} opacity={fibOpacity} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                    {/* Optional shaded Fibonacci zone */}
                    <rect
                      x={minX}
                      y={topY}
                      width={Math.max(20, maxX - minX)}
                      height={Math.max(20, botY - topY)}
                      fill={showBg ? (d.fillColor || d.color || '#2962ff') : 'transparent'}
                      fillOpacity={showBg ? (d.fillOpacity ?? 0.12) : 0}
                      cursor="move"
                      {...makeDragProps(d, 'body')}
                    />
                    {/* Optional dashed diagonal trend anchor line */}
                    {(d.showTrendLine ?? true) && (
                      <line
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke={d.useCustomColor && d.color ? d.color : (d.trendLineColor || '#787b86')}
                        strokeWidth={1.5}
                        strokeDasharray={trendDash}
                        cursor="move"
                        {...makeDragProps(d, 'body')}
                      />
                    )}
                    {lvls.map((lvl) => {
                      const lvlPrice = d.reverse ? d.price + diff * lvl : d.price2 - diff * lvl;
                      const lvlY = mainSeriesRef.current?.priceToCoordinate(lvlPrice);
                      if (lvlY == null) return null;
                      const col = getFibColor(lvl);
                      const lvlText = d.levelsMode === 'Percent' ? `${(lvl * 100).toFixed(1)}%` : `${lvl}`;
                      const labelStr =
                        (d.showLevels ?? true) && (d.showPrices ?? true)
                          ? `${lvlText} (${formatPrice(lvlPrice)})`
                          : (d.showLevels ?? true)
                          ? lvlText
                          : (d.showPrices ?? true)
                          ? `${formatPrice(lvlPrice)}`
                          : '';
                      return (
                        <g key={lvl}>
                          <line
                            x1={minX}
                            y1={lvlY}
                            x2={maxX}
                            y2={lvlY}
                            stroke={col}
                            strokeWidth={d.lineWidth || 1.75}
                            strokeDasharray={fibDash}
                            cursor="move"
                            {...makeDragProps(d, 'body')}
                          />
                          {labelStr && (
                            <text x={labelX} y={lvlY + 4} textAnchor={labelAnchor} fill={col} fontSize={fSize} fontFamily="monospace" fontWeight="bold">
                              {labelStr}
                            </text>
                          )}
                        </g>
                      );
                    })}
                    {d.text && (
                      <g>
                        <rect x={minX + 4} y={topY - 22} width={Math.max(60, d.text.length * 6.5 + 10)} height={18} rx={3} fill="#0d1322" stroke="#2962ff" strokeWidth={1} />
                        <text x={minX + 8} y={topY - 10} fill="#f8fafc" fontSize={10} fontWeight="bold">{d.text}</text>
                      </g>
                    )}
                    {isSelected && (
                      <>
                        <circle
                          cx={p1.x}
                          cy={p1.y}
                          r={7}
                          fill="#ffffff"
                          stroke="#2962ff"
                          strokeWidth={2.5}
                          cursor="crosshair"
                          {...makeDragProps(d, 'p1')}
                        />
                        <circle
                          cx={p2.x}
                          cy={p2.y}
                          r={7}
                          fill="#ffffff"
                          stroke="#2962ff"
                          strokeWidth={2.5}
                          cursor="crosshair"
                          {...makeDragProps(d, 'p2')}
                        />
                      </>
                    )}
                  </g>
                );
              }

              if (d.type === 'gann_box') {
                const p1 = getCoords(d.time, d.price);
                const p2 = getCoords(d.time2, d.price2);
                if (!p1 || !p2) return null;
                const x = Math.min(p1.x, p2.x);
                const y = Math.min(p1.y, p2.y);
                const w = Math.max(1, Math.abs(p2.x - p1.x));
                const h = Math.max(1, Math.abs(p2.y - p1.y));
                return (
                  <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                    <rect
                      x={x}
                      y={y}
                      width={w}
                      height={h}
                      fill="#3b82f6"
                      fillOpacity={0.08}
                      stroke={d.color || '#3b82f6'}
                      strokeWidth={d.lineWidth || 1.5}
                      cursor="move"
                      {...makeDragProps(d, 'body')}
                    />
                    <line x1={x} y1={y + h * 0.25} x2={x + w} y2={y + h * 0.25} stroke={d.color || '#3b82f6'} strokeWidth={1} strokeDasharray="2,2" opacity={0.6} />
                    <line x1={x} y1={y + h * 0.5} x2={x + w} y2={y + h * 0.5} stroke={d.color || '#3b82f6'} strokeWidth={1} strokeDasharray="2,2" opacity={0.8} />
                    <line x1={x} y1={y + h * 0.75} x2={x + w} y2={y + h * 0.75} stroke={d.color || '#3b82f6'} strokeWidth={1} strokeDasharray="2,2" opacity={0.6} />
                    <line x1={x + w * 0.25} y1={y} x2={x + w * 0.25} y2={y + h} stroke={d.color || '#3b82f6'} strokeWidth={1} strokeDasharray="2,2" opacity={0.6} />
                    <line x1={x + w * 0.5} y1={y} x2={x + w * 0.5} y2={y + h} stroke={d.color || '#3b82f6'} strokeWidth={1} strokeDasharray="2,2" opacity={0.8} />
                    <line x1={x + w * 0.75} y1={y} x2={x + w * 0.75} y2={y + h} stroke={d.color || '#3b82f6'} strokeWidth={1} strokeDasharray="2,2" opacity={0.6} />
                    <line x1={x} y1={y} x2={x + w} y2={y + h} stroke={d.color || '#3b82f6'} strokeWidth={1} opacity={0.5} />
                    <line x1={x} y1={y + h} x2={x + w} y2={y} stroke={d.color || '#3b82f6'} strokeWidth={1} opacity={0.5} />
                    {isSelected && (
                      <>
                        <circle cx={x} cy={y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} cursor="crosshair" {...makeDragProps(d, 'p1')} />
                        <circle cx={x + w} cy={y + h} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} cursor="crosshair" {...makeDragProps(d, 'p2')} />
                      </>
                    )}
                  </g>
                );
              }

              if (d.type === 'fib_channel') {
                const p1 = getCoords(d.time, d.price);
                const p2 = getCoords(d.time2, d.price2);
                if (!p1 || !p2) return null;
                const offY = 40;
                return (
                  <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                    <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={d.color || '#3b82f6'} strokeWidth={2} cursor="move" {...makeDragProps(d, 'body')} />
                    <line x1={p1.x} y1={p1.y - offY} x2={p2.x} y2={p2.y - offY} stroke={d.color || '#3b82f6'} strokeWidth={1.5} strokeDasharray="4,4" />
                    <line x1={p1.x} y1={p1.y - offY * 1.618} x2={p2.x} y2={p2.y - offY * 1.618} stroke={d.color || '#3b82f6'} strokeWidth={1} strokeDasharray="3,3" />
                    <polygon
                      points={`${p1.x},${p1.y} ${p2.x},${p2.y} ${p2.x},${p2.y - offY} ${p1.x},${p1.y - offY}`}
                      fill="#3b82f6"
                      fillOpacity={0.08}
                      cursor="move"
                      {...makeDragProps(d, 'body')}
                    />
                    {isSelected && (
                      <>
                        <circle cx={p1.x} cy={p1.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} cursor="crosshair" {...makeDragProps(d, 'p1')} />
                        <circle cx={p2.x} cy={p2.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} cursor="crosshair" {...makeDragProps(d, 'p2')} />
                      </>
                    )}
                  </g>
                );
              }

              if (d.type === 'long_position') {
                const entryCoord = getCoords(d.time, d.entry);
                const tpY = mainSeriesRef.current?.priceToCoordinate(d.tp);
                const slY = mainSeriesRef.current?.priceToCoordinate(d.sl);
                const startX = entryCoord?.x;
                const entryY = entryCoord?.y;
                if (entryY == null || tpY == null || slY == null || startX == null) return null;
                const boxW = d.boxW || 240;
                const endX = startX + boxW;
                const currentX = currentCandle ? getCoords(currentCandle.time, currentCandle.close)?.x : startX;
                const progX = currentX != null ? Math.max(startX, Math.min(currentX, endX)) : startX;
                const livePrice = currentCandle ? Math.max(Math.min(d.sl, d.tp), Math.min(Math.max(d.sl, d.tp), currentCandle.close)) : d.tp;
                const liveY = currentX != null && currentX > startX ? (mainSeriesRef.current?.priceToCoordinate(livePrice) ?? tpY) : tpY;
                const arrowEndX = currentX != null && currentX > startX ? progX : endX;
                const traversedW = Math.max(0, progX - startX);
                const remainingW = Math.max(0, endX - progX);
                const targetH = Math.max(1, entryY - tpY);
                const stopH = Math.max(1, slY - entryY);
                const rr = ((d.tp - d.entry) / Math.max(0.000001, d.entry - d.sl)).toFixed(2);
                const pctDone = Math.round((traversedW / boxW) * 100);
                const tpCol = d.tpColor || '#089981';
                const slCol = d.slColor || '#f23645';
                const tpOp = d.tpOpacity ?? 0.2;
                const slOp = d.slOpacity ?? 0.2;
                const txtCol = d.textColor || '#ffffff';
                const txtOp = d.textOpacity ?? 1;
                const fSize = d.fontSize || 11;
                const lineCol = d.color || '#ffffff';
                const lineW = d.lineWidth ?? 1.5;
                const qtyVal = Math.round(((d.accountSize ?? 1000) * ((d.riskValue ?? 25) / 100)) / Math.max(0.0001, Math.abs(d.entry - d.sl)));
                const showLabels = d.showPriceLabels ?? true;

                return (
                  <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                    {/* Background hit area for moving entire position */}
                    <rect
                      x={startX}
                      y={Math.min(tpY, slY)}
                      width={boxW}
                      height={Math.abs(slY - tpY)}
                      fill="transparent"
                      cursor="move"
                      {...makeDragProps(d, 'body')}
                    />

                    {/* Target Box: Traversed part (darker contrast + dashed border) */}
                    {traversedW > 0 && (
                      <rect
                        x={startX}
                        y={tpY}
                        width={traversedW}
                        height={targetH}
                        fill={tpCol}
                        fillOpacity={Math.min(0.85, tpOp + 0.35)}
                        stroke={tpCol}
                        strokeWidth={lineW}
                        strokeDasharray="4,4"
                        cursor="move"
                        {...makeDragProps(d, 'body')}
                      />
                    )}
                    {/* Target Box: Untraversed future part */}
                    {remainingW > 0 && (
                      <rect
                        x={progX}
                        y={tpY}
                        width={remainingW}
                        height={targetH}
                        fill={tpCol}
                        fillOpacity={tpOp}
                        stroke={tpCol}
                        strokeWidth={Math.max(1, lineW)}
                        cursor="move"
                        {...makeDragProps(d, 'body')}
                      />
                    )}

                    {/* Stop Box: Traversed part (darker contrast + dashed border) */}
                    {traversedW > 0 && (
                      <rect
                        x={startX}
                        y={entryY}
                        width={traversedW}
                        height={stopH}
                        fill={slCol}
                        fillOpacity={Math.min(0.85, slOp + 0.35)}
                        stroke={slCol}
                        strokeWidth={lineW}
                        strokeDasharray="4,4"
                        cursor="move"
                        {...makeDragProps(d, 'body')}
                      />
                    )}
                    {/* Stop Box: Untraversed future part */}
                    {remainingW > 0 && (
                      <rect
                        x={progX}
                        y={entryY}
                        width={remainingW}
                        height={stopH}
                        fill={slCol}
                        fillOpacity={slOp}
                        stroke={slCol}
                        strokeWidth={Math.max(1, lineW)}
                        cursor="move"
                        {...makeDragProps(d, 'body')}
                      />
                    )}

                    {/* Entry separator line */}
                    <line x1={startX} y1={entryY} x2={endX} y2={entryY} stroke={lineCol} strokeWidth={lineW} />
                    {/* TradingView dashed diagonal price-movement arrow */}
                    <line
                      x1={startX}
                      y1={entryY}
                      x2={arrowEndX}
                      y2={liveY}
                      stroke="#94a3b8"
                      strokeWidth={1.5}
                      strokeDasharray="5,4"
                    />
                    <circle cx={arrowEndX} cy={liveY} r={3} fill="#94a3b8" />
                    {/* Entry drag hit zone */}
                    <line
                      x1={startX}
                      y1={entryY}
                      x2={endX}
                      y2={entryY}
                      stroke="transparent"
                      strokeWidth={14}
                      cursor="ns-resize"
                      {...makeDragProps(d, 'entry')}
                    />

                    {/* TP drag hit zone */}
                    <line
                      x1={startX}
                      y1={tpY}
                      x2={endX}
                      y2={tpY}
                      stroke="transparent"
                      strokeWidth={14}
                      cursor="ns-resize"
                      {...makeDragProps(d, 'tp')}
                    />

                    {/* SL drag hit zone */}
                    <line
                      x1={startX}
                      y1={slY}
                      x2={endX}
                      y2={slY}
                      stroke="transparent"
                      strokeWidth={14}
                      cursor="ns-resize"
                      {...makeDragProps(d, 'sl')}
                    />

                    {/* Width adjustment hit line on right border */}
                    <line
                      x1={endX}
                      y1={Math.min(tpY, slY)}
                      x2={endX}
                      y2={Math.max(tpY, slY)}
                      stroke="transparent"
                      strokeWidth={14}
                      cursor="ew-resize"
                      {...makeDragProps(d, 'width')}
                    />

                    {/* Price Progress Indicator line */}
                    {progX > startX && (
                      <line x1={progX} y1={tpY} x2={progX} y2={slY} stroke="#facc15" strokeWidth={1.5} strokeDasharray="3,3" />
                    )}

                    {/* Labels */}
                    {showLabels && (
                      <>
                        <text x={startX + 6} y={tpY + fSize + 3} fill={d.textColor || '#6ee7b7'} opacity={txtOp} fontSize={fSize} fontFamily="monospace" fontWeight="bold">
                          {d.compactStats ? `TP: ${formatPrice(d.tp)}` : `Target: ${formatPrice(d.tp)}`}
                        </text>
                        <text x={startX + 6} y={entryY - 4} fill={txtCol} opacity={txtOp} fontSize={fSize} fontFamily="monospace" fontWeight="bold">
                          {d.compactStats ? `R:R 1:${rr}` : `Entrée: ${formatPrice(d.entry)} · R:R 1:${rr} · Qty: ${qtyVal} ${pctDone > 0 ? `(${pctDone}%)` : ''}`}
                        </text>
                        <text x={startX + 6} y={slY - 6} fill={d.textColor || '#fca5a5'} opacity={txtOp} fontSize={fSize} fontFamily="monospace" fontWeight="bold">
                          {d.compactStats ? `SL: ${formatPrice(d.sl)}` : `Stop: ${formatPrice(d.sl)}`}
                        </text>
                      </>
                    )}
                    {d.text && (
                      <text x={startX + 6} y={entryY + fSize + 3} fill={txtCol} opacity={txtOp} fontSize={fSize} fontFamily="sans-serif" fontWeight="bold">
                        📝 {d.text}
                      </text>
                    )}

                    {/* Interactive Handles when selected */}
                    {isSelected && (
                      <>
                        {/* Entry Handle */}
                        <circle
                          cx={startX}
                          cy={entryY}
                          r={6}
                          fill="#3b82f6"
                          stroke="#ffffff"
                          strokeWidth={2}
                          cursor="ns-resize"
                          title="Ajuster Entrée (ou déplacer)"
                          {...makeDragProps(d, 'entry')}
                        />
                        {/* TP Handle */}
                        <circle
                          cx={startX + boxW / 2}
                          cy={tpY}
                          r={6}
                          fill="#10b981"
                          stroke="#ffffff"
                          strokeWidth={2}
                          cursor="ns-resize"
                          title="Ajuster Take Profit (TP)"
                          {...makeDragProps(d, 'tp')}
                        />
                        {/* SL Handle */}
                        <circle
                          cx={startX + boxW / 2}
                          cy={slY}
                          r={6}
                          fill="#ef4444"
                          stroke="#ffffff"
                          strokeWidth={2}
                          cursor="ns-resize"
                          title="Ajuster Stop Loss (SL)"
                          {...makeDragProps(d, 'sl')}
                        />
                        {/* Width Handle */}
                        <circle
                          cx={endX}
                          cy={entryY}
                          r={7}
                          fill="#ffffff"
                          stroke="#3b82f6"
                          strokeWidth={2.5}
                          cursor="ew-resize"
                          title="Étendre / réduire la durée de la position"
                          {...makeDragProps(d, 'width')}
                        />
                      </>
                    )}
                  </g>
                );
              }

              if (d.type === 'short_position') {
                const entryCoord = getCoords(d.time, d.entry);
                const tpY = mainSeriesRef.current?.priceToCoordinate(d.tp);
                const slY = mainSeriesRef.current?.priceToCoordinate(d.sl);
                const startX = entryCoord?.x;
                const entryY = entryCoord?.y;
                if (entryY == null || tpY == null || slY == null || startX == null) return null;
                const boxW = d.boxW || 240;
                const endX = startX + boxW;
                const currentX = currentCandle ? getCoords(currentCandle.time, currentCandle.close)?.x : startX;
                const progX = currentX != null ? Math.max(startX, Math.min(currentX, endX)) : startX;
                const livePrice = currentCandle ? Math.max(Math.min(d.sl, d.tp), Math.min(Math.max(d.sl, d.tp), currentCandle.close)) : d.tp;
                const liveY = currentX != null && currentX > startX ? (mainSeriesRef.current?.priceToCoordinate(livePrice) ?? tpY) : tpY;
                const arrowEndX = currentX != null && currentX > startX ? progX : endX;
                const traversedW = Math.max(0, progX - startX);
                const remainingW = Math.max(0, endX - progX);
                const stopH = Math.max(1, entryY - slY);
                const targetH = Math.max(1, tpY - entryY);
                const rr = ((d.entry - d.tp) / Math.max(0.000001, d.sl - d.entry)).toFixed(2);
                const pctDone = Math.round((traversedW / boxW) * 100);
                const tpCol = d.tpColor || '#089981';
                const slCol = d.slColor || '#f23645';
                const tpOp = d.tpOpacity ?? 0.2;
                const slOp = d.slOpacity ?? 0.2;
                const txtCol = d.textColor || '#ffffff';
                const txtOp = d.textOpacity ?? 1;
                const fSize = d.fontSize || 11;
                const lineCol = d.color || '#ffffff';
                const lineW = d.lineWidth ?? 1.5;
                const qtyVal = Math.round(((d.accountSize ?? 1000) * ((d.riskValue ?? 25) / 100)) / Math.max(0.0001, Math.abs(d.sl - d.entry)));
                const showLabels = d.showPriceLabels ?? true;

                return (
                  <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                    {/* Background hit area for moving entire position */}
                    <rect
                      x={startX}
                      y={Math.min(tpY, slY)}
                      width={boxW}
                      height={Math.abs(tpY - slY)}
                      fill="transparent"
                      cursor="move"
                      {...makeDragProps(d, 'body')}
                    />

                    {/* Stop Loss Box (Upper) */}
                    {traversedW > 0 && (
                      <rect
                        x={startX}
                        y={slY}
                        width={traversedW}
                        height={stopH}
                        fill={slCol}
                        fillOpacity={Math.min(0.85, slOp + 0.35)}
                        stroke={slCol}
                        strokeWidth={lineW}
                        strokeDasharray="4,4"
                        cursor="move"
                        {...makeDragProps(d, 'body')}
                      />
                    )}
                    {remainingW > 0 && (
                      <rect
                        x={progX}
                        y={slY}
                        width={remainingW}
                        height={stopH}
                        fill={slCol}
                        fillOpacity={slOp}
                        stroke={slCol}
                        strokeWidth={Math.max(1, lineW)}
                        cursor="move"
                        {...makeDragProps(d, 'body')}
                      />
                    )}

                    {/* Target Box (Lower) */}
                    {traversedW > 0 && (
                      <rect
                        x={startX}
                        y={entryY}
                        width={traversedW}
                        height={targetH}
                        fill={tpCol}
                        fillOpacity={Math.min(0.85, tpOp + 0.35)}
                        stroke={tpCol}
                        strokeWidth={lineW}
                        strokeDasharray="4,4"
                        cursor="move"
                        {...makeDragProps(d, 'body')}
                      />
                    )}
                    {remainingW > 0 && (
                      <rect
                        x={progX}
                        y={entryY}
                        width={remainingW}
                        height={targetH}
                        fill={tpCol}
                        fillOpacity={tpOp}
                        stroke={tpCol}
                        strokeWidth={Math.max(1, lineW)}
                        cursor="move"
                        {...makeDragProps(d, 'body')}
                      />
                    )}

                    {/* Entry separator line */}
                    <line x1={startX} y1={entryY} x2={endX} y2={entryY} stroke={lineCol} strokeWidth={lineW} />
                    {/* TradingView dashed diagonal price-movement arrow */}
                    <line
                      x1={startX}
                      y1={entryY}
                      x2={arrowEndX}
                      y2={liveY}
                      stroke="#94a3b8"
                      strokeWidth={1.5}
                      strokeDasharray="5,4"
                    />
                    <circle cx={arrowEndX} cy={liveY} r={3} fill="#94a3b8" />
                    {/* Entry drag hit zone */}
                    <line
                      x1={startX}
                      y1={entryY}
                      x2={endX}
                      y2={entryY}
                      stroke="transparent"
                      strokeWidth={14}
                      cursor="ns-resize"
                      {...makeDragProps(d, 'entry')}
                    />

                    {/* SL drag hit zone */}
                    <line
                      x1={startX}
                      y1={slY}
                      x2={endX}
                      y2={slY}
                      stroke="transparent"
                      strokeWidth={14}
                      cursor="ns-resize"
                      {...makeDragProps(d, 'sl')}
                    />

                    {/* TP drag hit zone */}
                    <line
                      x1={startX}
                      y1={tpY}
                      x2={endX}
                      y2={tpY}
                      stroke="transparent"
                      strokeWidth={14}
                      cursor="ns-resize"
                      {...makeDragProps(d, 'tp')}
                    />

                    {/* Width adjustment hit line on right border */}
                    <line
                      x1={endX}
                      y1={Math.min(tpY, slY)}
                      x2={endX}
                      y2={Math.max(tpY, slY)}
                      stroke="transparent"
                      strokeWidth={14}
                      cursor="ew-resize"
                      {...makeDragProps(d, 'width')}
                    />

                    {/* Price Progress Indicator line */}
                    {progX > startX && (
                      <line x1={progX} y1={slY} x2={progX} y2={tpY} stroke="#facc15" strokeWidth={1.5} strokeDasharray="3,3" />
                    )}

                    {/* Labels */}
                    {showLabels && (
                      <>
                        <text x={startX + 6} y={slY + fSize + 3} fill={d.textColor || '#fca5a5'} opacity={txtOp} fontSize={fSize} fontFamily="monospace" fontWeight="bold">
                          {d.compactStats ? `SL: ${formatPrice(d.sl)}` : `Stop: ${formatPrice(d.sl)}`}
                        </text>
                        <text x={startX + 6} y={entryY - 4} fill={txtCol} opacity={txtOp} fontSize={fSize} fontFamily="monospace" fontWeight="bold">
                          {d.compactStats ? `R:R 1:${rr}` : `Entrée: ${formatPrice(d.entry)} · R:R 1:${rr} · Qty: ${qtyVal} ${pctDone > 0 ? `(${pctDone}%)` : ''}`}
                        </text>
                        <text x={startX + 6} y={tpY - 6} fill={d.textColor || '#6ee7b7'} opacity={txtOp} fontSize={fSize} fontFamily="monospace" fontWeight="bold">
                          {d.compactStats ? `TP: ${formatPrice(d.tp)}` : `Target: ${formatPrice(d.tp)}`}
                        </text>
                      </>
                    )}
                    {d.text && (
                      <text x={startX + 6} y={entryY + fSize + 3} fill={txtCol} opacity={txtOp} fontSize={fSize} fontFamily="sans-serif" fontWeight="bold">
                        📝 {d.text}
                      </text>
                    )}

                    {/* Interactive Handles when selected */}
                    {isSelected && (
                      <>
                        {/* Entry Handle */}
                        <circle
                          cx={startX}
                          cy={entryY}
                          r={6}
                          fill="#3b82f6"
                          stroke="#ffffff"
                          strokeWidth={2}
                          cursor="ns-resize"
                          title="Ajuster Entrée (ou déplacer)"
                          {...makeDragProps(d, 'entry')}
                        />
                        {/* SL Handle */}
                        <circle
                          cx={startX + boxW / 2}
                          cy={slY}
                          r={6}
                          fill="#ef4444"
                          stroke="#ffffff"
                          strokeWidth={2}
                          cursor="ns-resize"
                          title="Ajuster Stop Loss (SL)"
                          {...makeDragProps(d, 'sl')}
                        />
                        {/* TP Handle */}
                        <circle
                          cx={startX + boxW / 2}
                          cy={tpY}
                          r={6}
                          fill="#10b981"
                          stroke="#ffffff"
                          strokeWidth={2}
                          cursor="ns-resize"
                          title="Ajuster Take Profit (TP)"
                          {...makeDragProps(d, 'tp')}
                        />
                        {/* Width Handle */}
                        <circle
                          cx={endX}
                          cy={entryY}
                          r={7}
                          fill="#ffffff"
                          stroke="#3b82f6"
                          strokeWidth={2.5}
                          cursor="ew-resize"
                          title="Étendre / réduire la durée de la position"
                          {...makeDragProps(d, 'width')}
                        />
                      </>
                    )}
                  </g>
                );
              }

              const p1Adv = getCoords(d.time, d.price);
              const p2Adv = d.time2 != null && d.price2 != null ? getCoords(d.time2, d.price2) : null;
              const advNode = renderAdvancedDrawing({
                d: d.type === 'anchored_vwap'
                  ? { ...d, _coordFn: (t, pr) => getCoords(t, pr) }
                  : d,
                p1: p1Adv,
                p2: p2Adv,
                candles: visibleCandles,
                isSelected,
                onClick: (e) => { e.stopPropagation(); setSelectedDrawingId(d.id); },
                dragHandlers: makeDragProps(d, 'body'),
              });
              if (advNode) {
                return (
                  <g key={d.id}>
                    {advNode}
                    {isSelected && p1Adv && (
                      <circle cx={p1Adv.x} cy={p1Adv.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="crosshair" {...makeDragProps(d, 'p1')} />
                    )}
                    {isSelected && p2Adv && (
                      <circle cx={p2Adv.x} cy={p2Adv.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="crosshair" {...makeDragProps(d, 'p2')} />
                    )}
                  </g>
                );
              }

              const p1Gen = p1Adv;
              const p2Gen = p2Adv;
              if (p1Gen && p2Gen) {
                const lCol = d.color || '#3b82f6';
                const lDash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
                const markerId = `bt-gen-arrow-${d.id}`;
                const hasArr = d.type === 'arrow' || d.type === 'arrow_line' || d.type === 'arrow_marker' || d.lineEndRight === 'arrow';
                return (
                  <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }} {...makeDragProps(d, 'body')}>
                    {hasArr && (
                      <defs>
                        <marker id={markerId} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto-start-reverse">
                          <path d="M 0 0 L 8 4 L 0 8 z" fill={lCol} />
                        </marker>
                      </defs>
                    )}
                    <line
                      x1={p1Gen.x}
                      y1={p1Gen.y}
                      x2={p2Gen.x}
                      y2={p2Gen.y}
                      stroke={lCol}
                      strokeWidth={d.lineWidth ?? 1.5}
                      strokeDasharray={lDash}
                      markerEnd={hasArr ? `url(#${markerId})` : undefined}
                    />
                    {isSelected && (
                      <>
                        <circle cx={p1Gen.x} cy={p1Gen.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="crosshair" {...makeDragProps(d, 'p1')} />
                        <circle cx={p2Gen.x} cy={p2Gen.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="crosshair" {...makeDragProps(d, 'p2')} />
                      </>
                    )}
                  </g>
                );
              }

              return null;
            })}

            {lockVerticalCursor && lockedCursorTime != null && (() => {
              const vc = getCoords(lockedCursorTime, currentPrice || selectedPair.base);
              if (!vc) return null;
              return (
                <line
                  x1={vc.x}
                  y1={0}
                  x2={vc.x}
                  y2="100%"
                  stroke="#3b82f6"
                  strokeWidth={1.25}
                  strokeDasharray="4,4"
                  className="pointer-events-none"
                />
              );
            })()}

            {cursorMode === 'demonstration' && laserPos && (
              <g className="pointer-events-none">
                <circle cx={laserPos.x} cy={laserPos.y} r={10} fill="rgba(239, 68, 68, 0.25)" />
                <circle cx={laserPos.x} cy={laserPos.y} r={4.5} fill="#ef4444" stroke="#ffffff" strokeWidth={1.2} />
              </g>
            )}

            {isBrushing && brushPoints.length > 1 && (
              <path
                d={brushPoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke={activeDrawingTool === 'highlighter' ? 'rgba(250, 204, 21, 0.45)' : '#38bdf8'}
                strokeWidth={activeDrawingTool === 'highlighter' ? 14 : 2.5}
              />
            )}
          </svg>

          {/* Inline on-chart text editor at exact placement point */}
          {(() => {
            if (!editingTextId) return null;
            const ed = drawings.find((d) => d.id === editingTextId);
            if (!ed || !TEXT_TOOL_TYPES.includes(ed.type)) return null;
            const pos =
              ed.anchored && ed.screenX != null && ed.screenY != null
                ? { x: ed.screenX, y: ed.screenY }
                : getCoords(ed.time, ed.price);
            if (!pos) return null;
            const fSize = Number(ed.fontSize) || 14;
            const commitInlineText = () => {
              const finalTxt = (editingTextDraft || '').trim() ? editingTextDraft : 'Text';
              setDrawings((prev) =>
                prev.map((item) => (item.id === editingTextId ? { ...item, text: finalTxt } : item))
              );
              setEditingTextId(null);
            };
            return (
              <textarea
                autoFocus
                rows={2}
                value={editingTextDraft}
                placeholder="Tapez votre texte..."
                onChange={(e) => {
                  const val = e.target.value;
                  setEditingTextDraft(val);
                  setDrawings((prev) =>
                    prev.map((item) => (item.id === editingTextId ? { ...item, text: val } : item))
                  );
                }}
                onBlur={commitInlineText}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
                    e.preventDefault();
                    commitInlineText();
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                className="absolute z-40 min-w-[160px] max-w-[340px] rounded-lg border-2 border-blue-500 px-2.5 py-1.5 shadow-2xl focus:outline-none resize"
                style={{
                  left: `${Math.max(8, pos.x - 8)}px`,
                  top: `${Math.max(8, pos.y - fSize - 4)}px`,
                  color: ed.textColor || ed.color || '#f8fafc',
                  opacity: ed.textOpacity ?? 1,
                  fontSize: `${fSize}px`,
                  fontWeight: ed.textBold || ed.isBold ? 'bold' : 'normal',
                  fontStyle: ed.textItalic ? 'italic' : 'normal',
                  backgroundColor: ed.showBg ? (ed.bgColor || ed.fillColor || '#1e293b') : 'rgba(15, 23, 42, 0.92)',
                  whiteSpace: ed.textWrap ? 'pre-wrap' : 'pre',
                }}
              />
            );
          })()}
          </BacktestErrorBoundary>

          </div>

          <TradingViewBottomBar
            activeRange={activeRange}
            onSelectRange={(r) => {
              setActiveRange(r);
              if (chartInstanceRef.current) {
                try {
                  chartInstanceRef.current.timeScale().fitContent();
                } catch {}
              }
            }}
            onOpenGoToDate={() => setShowDateRangeModal(true)}
            timezone="UTC-5"
          />
        </div>

        <TradingViewRightSidebar
          activePanel={rightPanel}
          onSelectPanel={(p) => {
            setRightPanel(p);
            if (p === 'objects') setActiveDrawer('tools');
            else if (p === 'alerts') toast(`${tvAlerts.length} alerte(s) active(s)`);
          }}
          alertsCount={tvAlerts.length}
        />

        {/* 3. SIDE OVERLAY DRAWERS (Order Placement, Positions, History, Tools, Indicators) */}

        {/* ORDER PLACEMENT DRAWER */}
        {activeDrawer === 'order' && (
          <aside className="absolute top-0 right-0 bottom-0 w-84 max-w-full border-l border-gray-800 bg-[#0d1322] shadow-2xl z-30 p-4 overflow-y-auto animate-fadeIn flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-gray-800 pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <PlusCircle className="h-5 w-5 text-blue-500" />
                  <h3 className="font-bold text-sm text-white">Passer un Ordre</h3>
                </div>
                <button
                  onClick={() => setActiveDrawer(null)}
                  className="p-1 rounded text-gray-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* BUY / SELL Switcher */}
              <div className="grid grid-cols-2 gap-2 mb-4">
                <button
                  onClick={() => setOrderType('BUY')}
                  className={`py-2 rounded-xl text-xs font-black transition ${
                    orderType === 'BUY'
                      ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/30'
                      : 'bg-gray-800 text-gray-400 hover:text-white'
                  }`}
                >
                  ACHAT (BUY)
                </button>
                <button
                  onClick={() => setOrderType('SELL')}
                  className={`py-2 rounded-xl text-xs font-black transition ${
                    orderType === 'SELL'
                      ? 'bg-rose-600 text-white shadow-lg shadow-rose-600/30'
                      : 'bg-gray-800 text-gray-400 hover:text-white'
                  }`}
                >
                  VENTE (SELL)
                </button>
              </div>

              {/* Order Execution Type */}
              <div className="mb-3">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                  Type d'Ordre
                </label>
                <select
                  value={orderType}
                  onChange={(e) => setOrderType(e.target.value)}
                  className="w-full rounded-xl border border-gray-700 bg-gray-800 px-3 py-2 text-xs font-semibold text-white focus:outline-none"
                >
                  <option value="BUY">Marché Direct (Achat)</option>
                  <option value="SELL">Marché Direct (Vente)</option>
                  <option value="BUY_LIMIT">Buy Limit (Retracement bas)</option>
                  <option value="SELL_LIMIT">Sell Limit (Retracement haut)</option>
                  <option value="BUY_STOP">Buy Stop (Cassure haute)</option>
                  <option value="SELL_STOP">Sell Stop (Cassure basse)</option>
                </select>
              </div>

              {/* Pending Entry Price */}
              {['BUY_LIMIT', 'SELL_LIMIT', 'BUY_STOP', 'SELL_STOP'].includes(orderType) && (
                <div className="mb-3">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                    Prix d'Entrée Différé
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={customEntry}
                    onChange={(e) => setCustomEntry(e.target.value)}
                    placeholder={currentPrice.toString()}
                    className="w-full rounded-xl border border-gray-700 bg-gray-800 px-3 py-2 text-xs font-mono font-bold text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
                  />
                </div>
              )}

              {/* Lot Size based on category */}
              <div className="mb-3">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                    Volume (Lots)
                  </label>
                  <span className="text-[10px] text-gray-500">{lotConfig.label}</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step={lotConfig.step}
                    min={lotConfig.min}
                    value={lotSize}
                    onChange={(e) => setLotSize(e.target.value)}
                    className="flex-1 rounded-xl border border-gray-700 bg-gray-800 px-3 py-2 text-xs font-mono font-bold text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
                  />
                  <div className="flex gap-1">
                    <button
                      onClick={() => setLotSize((prev) => Math.max(lotConfig.min, Math.round((Number(prev) - lotConfig.step) * 100) / 100))}
                      className="rounded-lg bg-gray-800 px-2.5 py-2 text-xs font-bold text-gray-300 hover:bg-gray-700"
                    >
                      -
                    </button>
                    <button
                      onClick={() => setLotSize((prev) => Math.round((Number(prev) + lotConfig.step) * 100) / 100)}
                      className="rounded-lg bg-gray-800 px-2.5 py-2 text-xs font-bold text-gray-300 hover:bg-gray-700"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Stop Loss & Take Profit */}
              <div className="grid grid-cols-2 gap-2 mb-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-rose-400 mb-1">
                    Stop Loss (SL)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={stopLoss}
                    onChange={(e) => setStopLoss(e.target.value)}
                    placeholder="Optionnel"
                    className="w-full rounded-xl border border-rose-900/40 bg-rose-950/20 px-3 py-2 text-xs font-mono font-bold text-rose-300 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-emerald-400 mb-1">
                    Take Profit (TP)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={takeProfit}
                    onChange={(e) => setTakeProfit(e.target.value)}
                    placeholder="Optionnel"
                    className="w-full rounded-xl border border-emerald-900/40 bg-emerald-950/20 px-3 py-2 text-xs font-mono font-bold text-emerald-300 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <Button
              onClick={handlePlaceOrder}
              className={`w-full py-3 text-sm font-black ${
                orderType.startsWith('BUY') ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'
              }`}
            >
              Exécuter {orderType} ({lotSize}L)
            </Button>
          </aside>
        )}

        {/* POSITIONS EN COURS DRAWER */}
        {activeDrawer === 'positions' && (
          <aside className="absolute top-0 right-0 bottom-0 w-96 max-w-full border-l border-gray-800 bg-[#0d1322] shadow-2xl z-30 p-4 overflow-y-auto animate-fadeIn">
            <div className="flex items-center justify-between border-b border-gray-800 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <Briefcase className="h-5 w-5 text-emerald-400" />
                <h3 className="font-bold text-sm text-white">
                  Positions Ouvertes ({activePositions.length})
                </h3>
              </div>
              <button
                onClick={() => setActiveDrawer(null)}
                className="p-1 rounded text-gray-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {activePositions.length === 0 ? (
              <div className="py-12 text-center text-xs text-gray-500">
                Aucune position ouverte actuellement. Utilisez le bouton "Passer un ordre" sur la barre gauche.
              </div>
            ) : (
              <div className="space-y-3">
                {activePositions.map((pos) => (
                  <div
                    key={pos.id}
                    className="rounded-xl border border-gray-800 bg-gray-900/60 p-3 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 font-black text-[10px] ${
                            pos.type === 'BUY' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                          }`}
                        >
                          {pos.type}
                        </span>
                        <span className="font-bold text-white">{pos.symbol}</span>
                        <span className="text-gray-400">({pos.lots}L)</span>
                      </div>
                      <span
                        className={`font-mono font-black ${
                          pos.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {pos.pnl >= 0 ? '+' : ''}${pos.pnl}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] text-gray-400 font-mono">
                      <div>Entrée: {pos.entry}</div>
                      <div>Actuel: {currentPrice}</div>
                      {pos.sl && <div>SL: {pos.sl}</div>}
                      {pos.tp && <div>TP: {pos.tp}</div>}
                    </div>

                    <button
                      onClick={() => handleClosePosition(pos.id)}
                      className="w-full rounded-lg bg-gray-800 py-1.5 text-[11px] font-bold text-rose-400 hover:bg-rose-950/40 hover:border-rose-800 transition border border-gray-700"
                    >
                      Clôturer au Marché (${currentPrice})
                    </button>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}

        {/* HISTORIQUE DES TRADES DRAWER */}
        {activeDrawer === 'history' && (
          <aside className="absolute top-0 right-0 bottom-0 w-96 max-w-full border-l border-gray-800 bg-[#0d1322] shadow-2xl z-30 p-4 overflow-y-auto animate-fadeIn">
            <div className="flex items-center justify-between border-b border-gray-800 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <HistoryIcon className="h-5 w-5 text-purple-400" />
                <h3 className="font-bold text-sm text-white">
                  Historique des Trades ({tradeLogs.length})
                </h3>
              </div>
              <button
                onClick={() => setActiveDrawer(null)}
                className="p-1 rounded text-gray-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {tradeLogs.length === 0 ? (
              <div className="py-12 text-center text-xs text-gray-500">
                Aucun trade clôturé pour le moment.
              </div>
            ) : (
              <div className="space-y-2.5">
                {tradeLogs.map((log, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-gray-800 bg-gray-900/60 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span className={log.type === 'BUY' ? 'text-emerald-400' : 'text-rose-400'}>
                        {log.type} · {log.symbol} ({log.lots}L)
                      </span>
                      <span
                        className={`font-mono font-black ${
                          log.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {log.pnl >= 0 ? '+' : ''}${log.pnl}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-gray-400 font-mono">
                      <span>In: {log.entry} → Out: {log.exit}</span>
                      <span className="text-gray-500">{log.reason}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}

        {/* TRADINGVIEW DRAWING TOOLS POPOVER */}
        {activeDrawer === 'tools' && (
          <aside className="absolute top-12 left-16 w-84 max-w-sm border border-gray-800 bg-[#0d1322] rounded-2xl shadow-2xl z-30 p-4 space-y-4 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-gray-800 pb-2">
              <span className="font-bold text-xs text-white flex items-center gap-2">
                <PenTool className="h-4 w-4 text-amber-400" /> Outils d'Analyse TradingView
              </span>
              <button onClick={() => setActiveDrawer(null)} className="text-gray-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
              {DRAWING_TOOLS_CATEGORIES.map((cat) => (
                <div key={cat.id} className="space-y-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-brand-400 font-bold block">
                    {cat.nameFr}
                  </span>
                  <div className="grid grid-cols-1 gap-1">
                    {cat.tools.map((tl) => (
                      <button
                        key={tl.id}
                        onClick={() => {
                          setActiveDrawingTool(tl.id);
                          setPendingPoints([]);
                          setActiveDrawer(null);
                          toast(`Outil ${tl.nameFr} sélectionné. Cliquez sur le graphique pour positionner.`);
                        }}
                        className={`w-full flex items-center justify-between p-2 rounded-xl text-xs font-semibold transition ${
                          activeDrawingTool === tl.id
                            ? 'bg-brand-600 text-white font-bold'
                            : 'bg-gray-800/60 hover:bg-gray-800 text-gray-200'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gray-900 border border-gray-700 text-sm font-bold text-amber-400">
                            {tl.symbol}
                          </span>
                          <span>{tl.nameFr}</span>
                        </div>
                        <span className="text-[10px] text-gray-400 font-mono">
                          {tl.points === 1 ? '1 clic' : '2 clics'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {drawings.length > 0 && (
              <button
                onClick={handleClearDrawings}
                className="w-full flex items-center justify-center gap-1.5 p-2 rounded-xl bg-gray-800 text-rose-400 hover:bg-rose-950/50 hover:text-rose-300 text-xs font-bold transition border border-gray-700"
              >
                <Trash2 className="h-3.5 w-3.5" /> Effacer tous les tracés ({drawings.length})
              </button>
            )}
          </aside>
        )}

        {/* INDICATORS SELECTOR POPOVER */}
        {activeDrawer === 'indicators' && (
          <aside className="absolute top-12 left-64 w-80 border border-gray-800 bg-[#0d1322] rounded-2xl shadow-2xl z-30 p-4 space-y-3 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-gray-800 pb-2">
              <span className="font-bold text-xs text-white flex items-center gap-2">
                <Sliders className="h-4 w-4 text-purple-400" /> Indicateurs Techniques
              </span>
              <button onClick={() => setActiveDrawer(null)} className="text-gray-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex items-center justify-between p-2 rounded-lg bg-gray-800/60 hover:bg-gray-800 cursor-pointer">
                <span className="flex items-center gap-2 text-yellow-400 font-bold">
                  <span className="h-2 w-2 rounded-full bg-yellow-400" /> EMA 9 (Moyenne Rapide)
                </span>
                <input
                  type="checkbox"
                  checked={showEMA9}
                  onChange={(e) => setShowEMA9(e.target.checked)}
                  className="rounded text-brand-500"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-gray-800/60 hover:bg-gray-800 cursor-pointer">
                <span className="flex items-center gap-2 text-orange-400 font-bold">
                  <span className="h-2 w-2 rounded-full bg-orange-400" /> EMA 21 (Tendance Courte)
                </span>
                <input
                  type="checkbox"
                  checked={showEMA21}
                  onChange={(e) => setShowEMA21(e.target.checked)}
                  className="rounded text-brand-500"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-gray-800/60 hover:bg-gray-800 cursor-pointer">
                <span className="flex items-center gap-2 text-cyan-400 font-bold">
                  <span className="h-2 w-2 rounded-full bg-cyan-400" /> EMA 50 (Dynamique Clé)
                </span>
                <input
                  type="checkbox"
                  checked={showEMA50}
                  onChange={(e) => setShowEMA50(e.target.checked)}
                  className="rounded text-brand-500"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-gray-800/60 hover:bg-gray-800 cursor-pointer">
                <span className="flex items-center gap-2 text-purple-400 font-bold">
                  <span className="h-2 w-2 rounded-full bg-purple-400" /> EMA 200 (Tendance Majeure)
                </span>
                <input
                  type="checkbox"
                  checked={showEMA200}
                  onChange={(e) => setShowEMA200(e.target.checked)}
                  className="rounded text-brand-500"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-gray-800/60 hover:bg-gray-800 cursor-pointer">
                <span className="flex items-center gap-2 text-blue-400 font-bold">
                  <span className="h-2 w-2 rounded-full bg-blue-400" /> SMA 20 (Base Bollinger)
                </span>
                <input
                  type="checkbox"
                  checked={showSMA20}
                  onChange={(e) => setShowSMA20(e.target.checked)}
                  className="rounded text-brand-500"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-gray-800/60 hover:bg-gray-800 cursor-pointer">
                <span className="flex items-center gap-2 text-emerald-400 font-bold">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" /> SMA 50 (Moyen Terme)
                </span>
                <input
                  type="checkbox"
                  checked={showSMA50}
                  onChange={(e) => setShowSMA50(e.target.checked)}
                  className="rounded text-brand-500"
                />
              </label>
            </div>
          </aside>
        )}

        {/* SPEED SELECTOR POPOVER */}
        {activeDrawer === 'speed' && (
          <aside className="absolute bottom-16 left-16 w-44 border border-gray-800 bg-[#0d1322] rounded-xl shadow-2xl z-30 p-2 space-y-1 animate-fadeIn">
            <span className="text-[10px] uppercase font-bold text-gray-400 block px-2 py-1">
              Vitesse de Replay
            </span>
            {[0.2, 0.5, 1, 2, 3, 5].map((s) => (
              <button
                key={s}
                onClick={() => {
                  setPlaybackSpeed(s);
                  setActiveDrawer(null);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  playbackSpeed === s ? 'bg-brand-500 text-white' : 'text-gray-300 hover:bg-gray-800'
                }`}
              >
                {s}x {s === 1 ? '(Normal 1s)' : s < 1 ? `(Lent ${1 / s}s)` : `(Rapide ${s} bougies/s)`}
              </button>
            ))}
          </aside>
        )}

        {/* SETTINGS THEME & COLOR CUSTOMIZATION DRAWER (Full Mobile & PC Parity) */}
        {activeDrawer === 'settings' && (
          <aside className="absolute top-12 right-2 sm:right-4 w-[calc(100vw-1rem)] sm:w-96 border border-gray-800 bg-[#0d1322] rounded-2xl shadow-2xl z-30 p-4 space-y-4 animate-fadeIn max-h-[85vh] overflow-y-auto scrollbar-none">
            <div className="flex items-center justify-between border-b border-gray-800 pb-2.5">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-brand-400" />
                <span className="font-bold text-xs text-white uppercase tracking-wider">Couleurs & Thème du Graphique</span>
              </div>
              <button onClick={() => setActiveDrawer(null)} className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-gray-800">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 1. Thèmes Prédéfinis Pro (1-Clic) */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                Thèmes Prédéfinis (1-Clic)
              </label>
              <div className="grid grid-cols-2 gap-2">
                {THEME_COLORS.map((thm) => {
                  const isActive = chartBg === thm.bg && upColor === thm.up && downColor === thm.down;
                  return (
                    <button
                      key={thm.id}
                      onClick={() => {
                        setChartTheme(thm);
                        setChartBg(thm.bg);
                        setGridColor(thm.grid);
                        if (thm.up) {
                          setUpColor(thm.up);
                          setWickUpColor(thm.up);
                        }
                        if (thm.down) {
                          setDownColor(thm.down);
                          setWickDownColor(thm.down);
                        }
                      }}
                      className={`flex items-center justify-between p-2 rounded-xl border text-xs font-bold transition ${
                        isActive
                          ? 'border-brand-500 bg-brand-500/15 text-brand-300'
                          : 'border-gray-800 bg-gray-900/80 text-gray-300 hover:border-gray-700 hover:bg-gray-800'
                      }`}
                    >
                      <span className="truncate text-[11px]">{thm.label}</span>
                      <div className="flex items-center gap-1 shrink-0 ml-1">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: thm.up || '#10b981' }} />
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: thm.down || '#ef4444' }} />
                        <span className="h-2.5 w-2.5 rounded-full border border-gray-600" style={{ backgroundColor: thm.bg }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Couleurs des Bougies & Mèches */}
            <div className="space-y-3 pt-2 border-t border-gray-800">
              <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                Couleur des Bougies & Mèches
              </label>

              {/* Bougie Haussière (Bull) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-emerald-400 font-bold flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: upColor }} />
                    Bougie Haussière (Achat)
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      type="color"
                      value={upColor}
                      onChange={(e) => {
                        setUpColor(e.target.value);
                        setWickUpColor(e.target.value);
                      }}
                      className="h-6 w-8 rounded cursor-pointer bg-transparent border-0"
                    />
                    <span className="font-mono text-[10px] text-gray-400">{upColor}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {['#10b981', '#00e676', '#06b6d4', '#3b82f6', '#ffffff', '#eab308'].map((c) => (
                    <button
                      key={c}
                      onClick={() => {
                        setUpColor(c);
                        setWickUpColor(c);
                      }}
                      className={`h-5 w-5 rounded-full border transition ${
                        upColor === c ? 'scale-110 border-white ring-2 ring-emerald-400' : 'border-gray-700'
                      }`}
                      style={{ backgroundColor: c }}
                      title={`Vert ${c}`}
                    />
                  ))}
                </div>
              </div>

              {/* Bougie Baissière (Bear) */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-rose-400 font-bold flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: downColor }} />
                    Bougie Baissière (Vente)
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      type="color"
                      value={downColor}
                      onChange={(e) => {
                        setDownColor(e.target.value);
                        setWickDownColor(e.target.value);
                      }}
                      className="h-6 w-8 rounded cursor-pointer bg-transparent border-0"
                    />
                    <span className="font-mono text-[10px] text-gray-400">{downColor}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {['#ef4444', '#f43f5e', '#f97316', '#a855f7', '#1e293b', '#000000'].map((c) => (
                    <button
                      key={c}
                      onClick={() => {
                        setDownColor(c);
                        setWickDownColor(c);
                      }}
                      className={`h-5 w-5 rounded-full border transition ${
                        downColor === c ? 'scale-110 border-white ring-2 ring-rose-400' : 'border-gray-700'
                      }`}
                      style={{ backgroundColor: c }}
                      title={`Rouge ${c}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* 3. Arrière-plan & Grille */}
            <div className="space-y-3 pt-2 border-t border-gray-800">
              <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                Arrière-plan & Grille
              </label>

              {/* Fond du Graphique */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-300 font-semibold">Fond du Graphique</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="color"
                      value={chartBg.startsWith('#') ? chartBg : '#090d16'}
                      onChange={(e) => setChartBg(e.target.value)}
                      className="h-6 w-8 rounded cursor-pointer bg-transparent border-0"
                    />
                    <span className="font-mono text-[10px] text-gray-400">{chartBg}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {['#090d16', '#000000', '#0a0a14', '#0b1329', '#0f172a', '#ffffff'].map((bg) => (
                    <button
                      key={bg}
                      onClick={() => setChartBg(bg)}
                      className={`h-5 w-5 rounded-full border transition ${
                        chartBg === bg ? 'scale-110 border-brand-400 ring-2 ring-brand-400' : 'border-gray-600'
                      }`}
                      style={{ backgroundColor: bg }}
                      title={bg}
                    />
                  ))}
                </div>
              </div>

              {/* Grille */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-300 font-semibold">Afficher les lignes de grille</span>
                  <input
                    type="checkbox"
                    checked={showGrid}
                    onChange={(e) => setShowGrid(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-700 bg-gray-800 text-brand-500 focus:ring-0"
                  />
                </div>
                {showGrid && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { label: 'Discrète', val: 'rgba(30, 41, 59, 0.4)' },
                      { label: 'Subtile', val: 'rgba(51, 65, 85, 0.25)' },
                      { label: 'Visible', val: 'rgba(71, 85, 105, 0.55)' },
                    ].map((g) => (
                      <button
                        key={g.label}
                        onClick={() => setGridColor(g.val)}
                        className={`px-2 py-1 rounded-lg border text-[10px] font-bold transition ${
                          gridColor === g.val
                            ? 'border-brand-500 bg-brand-500/20 text-brand-300'
                            : 'border-gray-800 bg-gray-900 text-gray-400 hover:text-white'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 4. Type de Graphique */}
            <div className="space-y-2 pt-2 border-t border-gray-800">
              <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                Type de Graphique
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'candlestick', label: 'Bougies (Japonaises)' },
                  { id: 'bar', label: 'Barres OHLC' },
                  { id: 'line', label: 'Ligne' },
                  { id: 'area', label: 'Surface (Area)' },
                ].map((ct) => (
                  <button
                    key={ct.id}
                    onClick={() => setChartType(ct.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold transition ${
                      chartType === ct.id
                        ? 'border-brand-500 bg-brand-500/20 text-brand-300'
                        : 'border-gray-800 bg-gray-900 text-gray-300 hover:bg-gray-800'
                    }`}
                  >
                    {ct.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Reset Button */}
            <div className="pt-2 border-t border-gray-800 flex justify-end">
              <button
                onClick={() => {
                  setUpColor('#10b981');
                  setDownColor('#ef4444');
                  setWickUpColor('#10b981');
                  setWickDownColor('#ef4444');
                  setChartBg('#090d16');
                  setGridColor('rgba(30, 41, 59, 0.4)');
                  setShowGrid(true);
                  setChartTheme(THEME_COLORS[0]);
                  toast.success('Couleurs du graphique réinitialisées aux valeurs par défaut.');
                }}
                className="text-xs text-gray-400 hover:text-amber-400 transition"
              >
                ↺ Réinitialiser les couleurs
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* START DATE CUT MODAL */}
      {showDateRangeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="w-full max-w-md rounded-2xl border border-gray-800 bg-[#0d1322] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-brand-400" />
                <h3 className="font-bold text-sm text-white">
                  {isEn ? 'Backtest Start Date (Cut Replay)' : 'Date de Début du Backtest (Cut Replay)'}
                </h3>
              </div>
              <button onClick={() => setShowDateRangeModal(false)} className="text-gray-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-gray-400 leading-relaxed">
              {isEn
                ? 'Choose the exact start date. The Cut tool will position and slice the chart right at this date so you can press Replay immediately.'
                : 'Choisissez la date de début souhaitée. L’outil Cut se placera et coupera le graphique exactement à cette date pour lancer votre Replay.'}
            </p>

            {/* Single Start Date Input */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">
                {isEn ? 'Start Date (from year 2000)' : "Date de Début (depuis l'an 2000)"}
              </label>
              <input
                type="date"
                min="2000-01-01"
                max={new Date().toISOString().slice(0, 10)}
                value={modalStartDate}
                onChange={(e) => setModalStartDate(e.target.value)}
                className="w-full rounded-xl border border-gray-700 bg-gray-800 px-3 py-2.5 text-sm font-mono font-bold text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>

            {/* Quick Start Date Presets */}
            <div className="space-y-1.5">
              <span className="text-[10px] uppercase font-bold text-gray-500">
                {isEn ? 'Quick Start Presets:' : 'Dates de début rapides :'}
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {[
                  { label: 'Depuis 2000', fixedDate: '2000-01-03' },
                  { label: '5 Ans', days: 1825 },
                  { label: '2 Ans', days: 730 },
                  { label: '1 An', days: 365 },
                  { label: '6 Mois', days: 180 },
                  { label: '3 Mois', days: 90 },
                  { label: '1 Mois', days: 30 },
                  { label: '1 Semaine', days: 7 },
                  { label: 'Début 2024', fixedDate: '2024-01-02' },
                  { label: 'Début 2025', fixedDate: '2025-01-02' },
                  { label: 'Début 2026', fixedDate: '2026-01-02' },
                  { label: '2020 (COVID)', fixedDate: '2020-03-01' },
                ].map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      if (p.fixedDate) {
                        setModalStartDate(p.fixedDate);
                      } else {
                        const past = new Date();
                        past.setDate(past.getDate() - p.days);
                        setModalStartDate(past.toISOString().slice(0, 10));
                      }
                    }}
                    className="rounded-lg border border-gray-800 bg-gray-900/80 px-2 py-1.5 text-center text-[11px] font-semibold text-gray-300 hover:border-brand-500/50 hover:bg-gray-800 hover:text-white transition"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-800">
              <button
                onClick={() => setShowDateRangeModal(false)}
                className="px-3 py-2 rounded-xl text-xs font-bold text-gray-400 hover:text-white hover:bg-gray-800"
              >
                {isEn ? 'Cancel' : 'Annuler'}
              </button>
              <button
                onClick={() => handleApplyDateRange(modalStartDate)}
                className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold text-white shadow-lg shadow-brand-600/30 transition"
              >
                {isEn ? 'Cut & Start Here' : 'Couper & Démarrer ici'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOOL SETTINGS MODAL */}
      {showToolSettings && selectedDrawing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="w-full max-w-md rounded-2xl border border-gray-800 bg-[#0d1322] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gray-800 text-sm font-bold text-amber-400">
                  {selectedToolMeta?.symbol || '⚙️'}
                </span>
                <h3 className="font-bold text-sm text-white">
                  Paramètres : {selectedToolMeta?.nameFr || selectedDrawing.type}
                </h3>
              </div>
              <button onClick={() => setShowToolSettings(false)} className="text-gray-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Color & Line Appearance */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                Couleur & Épaisseur
              </label>
              <div className="flex items-center gap-2">
                {['#3b82f6', '#10b981', '#ef4444', '#eab308', '#a855f7', '#06b6d4', '#ffffff'].map((c) => (
                  <button
                    key={c}
                    onClick={() => updateDrawingProperty(selectedDrawing.id, { color: c })}
                    className={`h-6 w-6 rounded-full border transition ${
                      selectedDrawing.color === c ? 'scale-110 border-white ring-2 ring-brand-400' : 'border-gray-600'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            {/* Text Tool Specific TradingView Parameters */}
            {selectedDrawing.type === 'text' && (
              <div className="space-y-3 pt-2 border-t border-gray-800">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-blue-400 block mb-1">
                    Contenu du Texte
                  </label>
                  <textarea
                    rows={2}
                    value={selectedDrawing.text || ''}
                    onChange={(e) => updateDrawingProperty(selectedDrawing.id, { text: e.target.value })}
                    placeholder="Tapez votre note d'analyse ici..."
                    className="w-full rounded-xl border border-gray-700 bg-gray-800 px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* Font Size & Bold */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
                      Taille de Police
                    </label>
                    <div className="flex items-center gap-1">
                      {[11, 13, 16, 20, 24].map((sz) => (
                        <button
                          key={sz}
                          onClick={() => updateDrawingProperty(selectedDrawing.id, { fontSize: sz })}
                          className={`px-2 py-1 rounded text-xs font-mono font-bold transition ${
                            (selectedDrawing.fontSize || 13) === sz
                              ? 'bg-blue-600 text-white'
                              : 'bg-gray-800 text-gray-400 hover:text-white'
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
                      Style de Texte
                    </label>
                    <button
                      onClick={() => updateDrawingProperty(selectedDrawing.id, { isBold: !selectedDrawing.isBold })}
                      className={`px-3 py-1 rounded text-xs font-bold transition ${
                        selectedDrawing.isBold
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-800 text-gray-400 hover:text-white'
                      }`}
                    >
                      {selectedDrawing.isBold ? 'Gras (Bold)' : 'Normal'}
                    </button>
                  </div>
                </div>

                {/* Background Badge & Border Toggles */}
                <div className="flex items-center justify-between text-xs pt-1">
                  <label className="flex items-center gap-2 cursor-pointer text-gray-300">
                    <input
                      type="checkbox"
                      checked={selectedDrawing.showBg !== false}
                      onChange={(e) => updateDrawingProperty(selectedDrawing.id, { showBg: e.target.checked })}
                      className="rounded text-blue-500"
                    />
                    <span>Fond badge</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-gray-300">
                    <input
                      type="checkbox"
                      checked={selectedDrawing.showBorder !== false}
                      onChange={(e) => updateDrawingProperty(selectedDrawing.id, { showBorder: e.target.checked })}
                      className="rounded text-blue-500"
                    />
                    <span>Bordure</span>
                  </label>
                </div>
              </div>
            )}

            {/* General Note / Text on any tool */}
            {selectedDrawing.type !== 'text' && (
              <div className="space-y-1.5 pt-2 border-t border-gray-800">
                <label className="text-[11px] font-bold uppercase tracking-wider text-blue-400 block">
                  Texte / Note sur cet outil
                </label>
                <input
                  type="text"
                  placeholder="Ex: Cassure de structure (BOS), FVG, Zone d'achat clé..."
                  value={selectedDrawing.text || ''}
                  onChange={(e) => updateDrawingProperty(selectedDrawing.id, { text: e.target.value })}
                  className="w-full rounded-xl border border-gray-700 bg-gray-800 px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            )}
            {(selectedDrawing.type === 'long_position' || selectedDrawing.type === 'short_position') && (
              <div className="space-y-3 pt-2 border-t border-gray-800">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
                    Prix d'Entrée
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={selectedDrawing.entry}
                    onChange={(e) =>
                      updateDrawingProperty(selectedDrawing.id, { entry: parseFloat(e.target.value) || selectedDrawing.entry })
                    }
                    className="w-full rounded-xl border border-gray-700 bg-gray-800 px-3 py-2 text-xs font-mono font-bold text-white focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 block mb-1">
                      Take Profit (TP)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={selectedDrawing.tp}
                      onChange={(e) =>
                        updateDrawingProperty(selectedDrawing.id, { tp: parseFloat(e.target.value) || selectedDrawing.tp })
                      }
                      className="w-full rounded-xl border border-emerald-900/50 bg-emerald-950/20 px-3 py-2 text-xs font-mono font-bold text-emerald-300 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-rose-400 block mb-1">
                      Stop Loss (SL)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={selectedDrawing.sl}
                      onChange={(e) =>
                        updateDrawingProperty(selectedDrawing.id, { sl: parseFloat(e.target.value) || selectedDrawing.sl })
                      }
                      className="w-full rounded-xl border border-rose-900/50 bg-rose-950/20 px-3 py-2 text-xs font-mono font-bold text-rose-300 focus:outline-none"
                    />
                  </div>
                </div>
                {/* Risk / Reward preview */}
                <div className="rounded-xl bg-gray-900 p-2.5 flex items-center justify-between text-xs">
                  <span className="text-gray-400">Ratio Risque / Rendement :</span>
                  <span className="font-mono font-bold text-brand-400">
                    1 :{' '}
                    {selectedDrawing.type === 'long_position'
                      ? (
                          (selectedDrawing.tp - selectedDrawing.entry) /
                          Math.max(0.000001, selectedDrawing.entry - selectedDrawing.sl)
                        ).toFixed(2)
                      : (
                          (selectedDrawing.entry - selectedDrawing.tp) /
                          Math.max(0.000001, selectedDrawing.sl - selectedDrawing.entry)
                        ).toFixed(2)}
                  </span>
                </div>
              </div>
            )}

            {/* Fibonacci Levels Config (TradingView + ICT) */}
            {selectedDrawing.type === 'fibonacci' && (
              <div className="space-y-3 pt-2 border-t border-gray-800">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                    Niveaux de Fibonacci
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] text-gray-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedDrawing.extendRight)}
                      onChange={(e) => updateDrawingProperty(selectedDrawing.id, { extendRight: e.target.checked })}
                      className="rounded text-blue-500"
                    />
                    Étendre à droite
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-xs">
                  {[0, 0.236, 0.382, 0.5, 0.618, 0.62, 0.705, 0.786, 0.79, 1.0, 1.272, 1.618].map((lvl) => {
                    const currentLvls = selectedDrawing.fibLevels || [0, 0.5, 0.62, 0.705, 0.79, 1.0];
                    const checked = currentLvls.includes(lvl);
                    return (
                      <label key={lvl} className="flex items-center gap-2 p-1.5 rounded-lg bg-gray-800/60 hover:bg-gray-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...currentLvls, lvl].sort((a, b) => a - b)
                              : currentLvls.filter((x) => x !== lvl);
                            updateDrawingProperty(selectedDrawing.id, { fibLevels: next });
                          }}
                          className="rounded text-brand-500"
                        />
                        <span className="font-mono font-bold text-gray-200">{lvl * 100}%</span>
                        {lvl === 0.618 && <span className="text-[10px] text-amber-400 font-bold">(Golden)</span>}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-gray-800">
              <button
                onClick={() => handleDeleteDrawing(selectedDrawing.id)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-950/40 border border-rose-900/60 text-xs font-bold text-rose-400 hover:bg-rose-900/50 transition"
              >
                <Trash2 className="h-3.5 w-3.5" /> Supprimer
              </button>
              <button
                onClick={() => setShowToolSettings(false)}
                className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold text-white transition"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TradingView Right-Click Context Menu */}
      <TradingViewContextMenu
        open={contextMenu.open}
        position={{ x: contextMenu.x, y: contextMenu.y }}
        symbol={selectedPair.symbol}
        clickedPrice={contextMenu.price}
        currentPrice={currentPrice}
        decimals={getDecimals(selectedPair.base)}
        drawingsCount={drawings.filter((d) => !d.symbol || d.symbol === selectedPair.symbol).length}
        canPaste={Boolean(copiedDrawing)}
        lockVerticalCursor={lockVerticalCursor}
        onClose={() => setContextMenu((prev) => ({ ...prev, open: false }))}
        onResetChartView={handleResetChartView}
        onCopyPrice={handleCopyPrice}
        onPasteDrawing={(priceNum) => {
          if (!copiedDrawing) {
            toast('Aucun tracé copié (utilisez Ctrl+C ou Copy sur un tracé)');
            return;
          }
          const dp = getDecimals(priceNum || currentPrice);
          const cloned = {
            ...JSON.parse(JSON.stringify(copiedDrawing)),
            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
            price: Number((priceNum || currentPrice).toFixed(dp)),
            time: contextMenu.time ?? currentCandle?.time ?? copiedDrawing.time,
          };
          setDrawings((prev) => [...prev, cloned]);
          setSelectedDrawingId(cloned.id);
          toast.success('Tracé collé sur le graphique');
        }}
        onAddAlert={handleQuickContextAlert}
        onQuickLimitOrder={handleQuickContextOrder}
        onQuickStopOrder={handleQuickContextOrder}
        onOpenAddOrder={(priceNum, priceStr) => {
          setCustomEntry(priceStr);
          setOrderType(priceNum <= currentPrice ? 'BUY_LIMIT' : 'SELL_LIMIT');
          setActiveDrawer('order');
        }}
        onToggleLockVerticalCursor={() => {
          setLockVerticalCursor((v) => {
            const next = !v;
            if (next) setLockedCursorTime(contextMenu.time ?? currentCandle?.time ?? null);
            else setLockedCursorTime(null);
            if (chartInstanceRef.current) {
              try {
                chartInstanceRef.current.applyOptions({
                  crosshair: { mode: next ? CrosshairMode.Magnet : CrosshairMode.Normal },
                });
              } catch {}
            }
            toast.success(next ? 'Ligne verticale verrouillée par heure' : 'Ligne verticale déverrouillée');
            return next;
          });
        }}
        onOpenTableView={() => setTableViewOpen(true)}
        onOpenObjectTree={() => setObjectTreeOpen(true)}
        onSaveChartTemplate={() => ({ chartBg, upColor, downColor, gridColor, chartType })}
        onApplyDefaultTemplate={() => {
          setChartBg('#090d16');
          setUpColor('#10b981');
          setDownColor('#ef4444');
          setWickUpColor('#10b981');
          setWickDownColor('#ef4444');
          setGridColor('rgba(30, 41, 59, 0.4)');
          setShowGrid(true);
          toast.success('Template par défaut appliqué');
        }}
        onApplyChartTemplate={(tpl) => {
          if (tpl.chartBg) setChartBg(tpl.chartBg);
          if (tpl.upColor) { setUpColor(tpl.upColor); setWickUpColor(tpl.upColor); }
          if (tpl.downColor) { setDownColor(tpl.downColor); setWickDownColor(tpl.downColor); }
          if (tpl.gridColor) setGridColor(tpl.gridColor);
          if (tpl.chartType) setChartType(tpl.chartType);
          toast.success(`Template "${tpl.name}" appliqué`);
        }}
        onRemoveAllDrawings={handleClearDrawings}
        onOpenSettings={() => setSettingsModalOpen(true)}
      />

      <ChartTableViewModal
        open={tableViewOpen}
        onClose={() => setTableViewOpen(false)}
        candles={visibleCandles}
        symbol={selectedPair.symbol}
        timeframe={timeframe}
        decimals={getDecimals(selectedPair.base)}
      />

      <ChartObjectTreeModal
        open={objectTreeOpen}
        onClose={() => setObjectTreeOpen(false)}
        drawings={drawings.filter((d) => !d.symbol || d.symbol === selectedPair.symbol)}
        selectedDrawingId={selectedDrawingId}
        onSelectDrawing={(id) => {
          setSelectedDrawingId(id);
          setObjectTreeOpen(false);
        }}
        onToggleHide={(id) =>
          setDrawings((prev) => prev.map((d) => (d.id === id ? { ...d, hidden: !d.hidden } : d)))
        }
        onToggleLock={(id) =>
          setDrawings((prev) => prev.map((d) => (d.id === id ? { ...d, locked: !d.locked } : d)))
        }
        onDeleteDrawing={handleDeleteDrawing}
        onClearAll={handleClearDrawings}
      />

      <TradingViewSettingsModal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        settings={tvSettings}
        onSave={handleApplyTvSettings}
      />
    </div>
  );
}
