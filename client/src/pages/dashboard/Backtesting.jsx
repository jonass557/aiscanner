import { Component, useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
  ArrowLeft,
  Share2,
  Bookmark,
  Star,
  Search,
  Lock,
} from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { marketApi, strategyApi, userApi, shareApi } from '../../services/endpoints.js';
import { formatPrice } from '../../utils/format.js';
import { sanitizeCandles, generateRealisticCandles, getDecimals } from '../../utils/candleSanitizer.js';
import { startLivePriceStream, applyLiveTickToBar } from '../../utils/liveTickStream.js';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import UpgradeGate from '../../components/common/UpgradeGate.jsx';
import { shareFeatureLink } from '../../utils/featureCatalog.js';
import { savePostAuthRedirect } from '../../utils/authRedirect.js';
import TradingViewNavbar from '../../components/chart/TradingViewNavbar.jsx';
import TradingViewLeftSidebar from '../../components/chart/TradingViewLeftSidebar.jsx';
import TradingViewStatusOverlay from '../../components/chart/TradingViewStatusOverlay.jsx';
import TradingViewBottomBar from '../../components/chart/TradingViewBottomBar.jsx';
import TradingViewRightSidebar from '../../components/chart/TradingViewRightSidebar.jsx';
import TradingViewDrawingToolbar from '../../components/chart/TradingViewDrawingToolbar.jsx';
import TradingViewContextMenu, { ChartTableViewModal, ChartObjectTreeModal } from '../../components/chart/TradingViewContextMenu.jsx';
import TradingViewSettingsModal from '../../components/chart/TradingViewSettingsModal.jsx';
import { DEFAULT_TV_SETTINGS, TV_RECENT_SYMBOLS } from '../../components/chart/tradingViewConstants.js';
import { ADVANCED_1PT_TOOLS, ADVANCED_LINE_TYPES, MULTI_POINT_PATTERNS } from '../../components/chart/SharedAdvancedDrawings.jsx';
import BacktestDrawingsSvg from '../../components/chart/BacktestDrawingsSvg.jsx';
import MultiChartPane from '../../components/chart/MultiChartPane.jsx';
import OrderflowOverlay from '../../components/chart/OrderflowOverlay.jsx';
import OrderbookPanel from '../../components/chart/OrderbookPanel.jsx';
import OrderflowGuideModal from '../../components/chart/OrderflowGuideModal.jsx';
import {
  getLayoutPresetById,
  DEFAULT_SECONDARY_SYMBOLS,
  loadFavoritePairs,
  saveFavoritePairs,
  loadSavedLayouts,
  saveSavedLayouts,
  ACTIVE_LAYOUT_STORAGE_KEY,
} from '../../utils/chartLayouts.js';
import {
  toUnixSec as toUnixSecPure,
  inferBarIntervalSec,
  timeToLogical,
  logicalToTime,
  normalizePositionTimes,
  loadReplayStateForSymbol,
  saveReplayStateForSymbol,
  clearReplayStateForSymbol,
  loadViewportState,
  saveViewportState,
  resolveLogicalRangeFromViewport,
} from '../../utils/chartCoords.js';

const INITIAL_CAPITAL = 10000;

const LINE_LIKE_CHART_TYPES = new Set([
  'line',
  'line_markers',
  'step_line',
  'area',
  'hlc_area',
  'baseline',
  'columns',
]);

const setSeriesCandles = (series, bars, chartType) => {
  if (!series || !Array.isArray(bars) || bars.length === 0) return;
  if (LINE_LIKE_CHART_TYPES.has(chartType)) {
    series.setData(bars.map((c) => ({ time: c.time, value: c.close })));
  } else {
    series.setData(bars);
  }
};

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

export default function Backtesting({ guestPreview = false, sharedAnalysis = null }) {
  const navigate = useNavigate();
  const { t, lang } = useLanguage();
  const { user, isFreePlan, hasFullAccess, capabilities, setCapabilities } = useAuth();
  const isEn = lang === 'en';
  // Orderbook, Volume & Delta, Liquidity Heatmap & Liquidity Footprint require an active Paid Plan (or active paid trial/admin/partner)
  const orderflowLocked = Boolean(guestPreview || isFreePlan || (user && !hasFullAccess));
  const [guestAuthModal, setGuestAuthModal] = useState(null); // string reason | null
  const [shareAnalysisModal, setShareAnalysisModal] = useState(null); // { shareUrl, imageUrl, symbol, timeframe, drawingsCount } | null
  const [sharingAnalysis, setSharingAnalysis] = useState(false);

  const requireAuthForGuest = useCallback(
    (actionLabel = 'cette fonctionnalité') => {
      if (!guestPreview) return false;
      savePostAuthRedirect(sharedAnalysis?.shareId ? `/share/chart/${sharedAnalysis.shareId}` : '/dashboard/backtesting');
      setGuestAuthModal(actionLabel);
      return true;
    },
    [guestPreview, sharedAnalysis]
  );

  // Free Plan daily session (10/day), saved strategy (max 1), & cumulative drawing tools (max 30 lifetime) enforcement
  const sessionCountedRef = useRef(false);
  const [upgradeModal, setUpgradeModal] = useState(null); // { title, reason } | null
  const [savedStrategies, setSavedStrategies] = useState([]);
  const [strategyForm, setStrategyForm] = useState({ name: '', rules: '' });
  const [savingStrategy, setSavingStrategy] = useState(false);

  const sessionsToday = capabilities?.backtestSessionsToday ?? 0;
  const maxSessionsPerDay = capabilities?.maxBacktestSessionsPerDay ?? 10;
  const drawingToolsUsed = capabilities?.drawingToolsUsed ?? 0;
  const maxDrawingTools = capabilities?.maxDrawingTools ?? 30;
  const drawingToolsUsedRef = useRef(drawingToolsUsed);
  useEffect(() => {
    drawingToolsUsedRef.current = drawingToolsUsed;
  }, [drawingToolsUsed]);

  const tryConsumeDrawingToolQuota = useCallback(() => {
    if (guestPreview) {
      requireAuthForGuest(isEn ? 'chart drawing tools' : 'les outils de tracé graphique');
      return false;
    }
    if (!isFreePlan) return true;

    const cap = maxDrawingTools > 0 ? maxDrawingTools : 30;
    if (drawingToolsUsedRef.current >= cap) {
      activeDrawingToolRef.current = 'none';
      setActiveDrawingTool('none');
      setUpgradeModal({
        title: isEn ? `Free Plan limit reached (${cap}/${cap} tools)` : `Limite de ${cap} outils atteinte`,
        reason: isEn
          ? `You have already used ${cap} drawing tools on the Free Plan (deleted or active). Upgrade to a paid plan for unlimited access to every chart tool and AI feature.`
          : `Vous avez déjà utilisé ${cap} outils de tracé sur le Plan Gratuit (supprimés ou non). Passez à un plan payant pour profiter de tous les outils et fonctionnalités sans aucune limite.`,
      });
      return false;
    }

    // Optimistic monotonic increment so rapid clicks cannot slip past 30
    const nextUsed = drawingToolsUsedRef.current + 1;
    drawingToolsUsedRef.current = nextUsed;
    setCapabilities((prev) =>
      prev
        ? {
            ...prev,
            drawingToolsUsed: nextUsed,
            drawingToolsRemaining: Math.max(0, cap - nextUsed),
          }
        : prev
    );

    userApi
      .recordDrawingToolUse()
      .then(({ data }) => {
        if (data?.data?.capabilities) {
          drawingToolsUsedRef.current = data.data.capabilities.drawingToolsUsed ?? nextUsed;
          setCapabilities(data.data.capabilities);
        }
      })
      .catch((err) => {
        if (err?.response?.status === 403) {
          drawingToolsUsedRef.current = cap;
          activeDrawingToolRef.current = 'none';
          setActiveDrawingTool('none');
          setUpgradeModal({
            title: isEn ? `Free Plan limit reached (${cap}/${cap} tools)` : `Limite de ${cap} outils atteinte`,
            reason:
              err?.response?.data?.message ||
              (isEn
                ? `You have reached the ${cap}-tool Free Plan limit. Upgrade for unlimited access.`
                : `Limite de ${cap} outils atteinte sur le Plan Gratuit. Passez à un plan supérieur pour un accès illimité.`),
          });
        }
      });

    return true;
  }, [guestPreview, requireAuthForGuest, isFreePlan, maxDrawingTools, setCapabilities, isEn]);
  const personalStrategies = useMemo(
    () => savedStrategies.filter((s) => !s.isSystem && s.isOwner),
    [savedStrategies]
  );

  useEffect(() => {
    if (guestPreview) return;
    strategyApi
      .list()
      .then(({ data }) => {
        if (Array.isArray(data?.data?.strategies)) {
          setSavedStrategies(data.data.strategies);
        }
      })
      .catch(() => {});
  }, [guestPreview]);

  const ensureBacktestSessionAllowed = useCallback(async () => {
    if (guestPreview) {
      requireAuthForGuest('le Replay & Backtesting');
      return false;
    }
    if (!isFreePlan || sessionCountedRef.current) return true;
    try {
      const { data } = await userApi.recordBacktestSession();
      if (data?.data?.capabilities) {
        setCapabilities(data.data.capabilities);
      }
      sessionCountedRef.current = true;
      return true;
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        'Limite quotidienne atteinte : 10 sessions de backtesting par jour sur le Plan Gratuit. Passez à un plan supérieur pour continuer sans limite.';
      setIsPlaying(false);
      setUpgradeModal({
        title: 'Limite de 10 sessions / jour atteinte',
        reason: msg,
      });
      return false;
    }
  }, [guestPreview, requireAuthForGuest, isFreePlan, setCapabilities]);

  const handleTogglePlay = async () => {
    if (requireAuthForGuest('le Replay historique')) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    const ok = await ensureBacktestSessionAllowed();
    if (!ok) return;
    setIsPlaying(true);
  };

  const handleSaveBacktestStrategy = async (e) => {
    e.preventDefault();
    if (!strategyForm.name.trim()) {
      toast.error('Saisissez un nom de stratégie.');
      return;
    }
    const maxStrats = capabilities?.maxSavedStrategies ?? 1;
    if (isFreePlan && personalStrategies.length >= maxStrats) {
      setUpgradeModal({
        title: `Limite de ${maxStrats} stratégie${maxStrats > 1 ? 's' : ''} enregistrée${maxStrats > 1 ? 's' : ''} atteinte`,
        reason: `Le Plan Gratuit permet d’enregistrer ${maxStrats} stratégie${maxStrats > 1 ? 's' : ''} personnelle${maxStrats > 1 ? 's' : ''}. Passez à un plan payant pour enregistrer un nombre illimité de stratégies.`,
      });
      return;
    }
    setSavingStrategy(true);
    try {
      const { data } = await strategyApi.create({
        name: strategyForm.name.trim(),
        rules: strategyForm.rules,
        timeframes: [timeframe],
        market: selectedPair?.symbol || '',
      });
      if (data?.data?.strategy) {
        setSavedStrategies((prev) => [data.data.strategy, ...prev]);
      }
      setStrategyForm({ name: '', rules: '' });
      toast.success('Stratégie enregistrée avec succès.');
    } catch (err) {
      const status = err?.response?.status;
      const msg = err?.response?.data?.message || 'Impossible d’enregistrer la stratégie.';
      if (status === 403) {
        setUpgradeModal({ title: 'Limite de 1 stratégie enregistrée atteinte', reason: msg });
      } else {
        toast.error(msg);
      }
    } finally {
      setSavingStrategy(false);
    }
  };

  const handleDeleteBacktestStrategy = async (id) => {
    try {
      await strategyApi.remove(id);
      setSavedStrategies((prev) => prev.filter((s) => s._id !== id));
      toast.success('Stratégie supprimée.');
    } catch {
      toast.error('Impossible de supprimer cette stratégie.');
    }
  };

  const handleShareBacktesting = async () => {
    try {
      const res = await shareFeatureLink({
        slug: 'backtesting',
        title: 'Backtesting & Replay Historique',
        referralCode: user?.referralCode || '',
      });
      if (res.method === 'clipboard') {
        toast.success('Lien du Backtesting copié ! Partagez-le avec vos amis.');
      }
    } catch {
      toast.error('Impossible de copier le lien.');
    }
  };

  // Active drawer overlay: null | 'order' | 'positions' | 'history' | 'indicators' | 'tools' | 'settings' | 'speed' | 'strategies'
  const [activeDrawer, setActiveDrawer] = useState(null);

  // Pair & Category dropdown state (persisted across sessions & reloads; overridden by sharedAnalysis when viewing a shared link)
  const [selectedPair, setSelectedPair] = useState(() => {
    if (sharedAnalysis?.symbol) {
      const match = ALL_PAIRS.find((p) => p.symbol === sharedAnalysis.symbol);
      if (match) return match;
      return {
        symbol: sharedAnalysis.symbol,
        category: 'forex',
        subgroup: 'Shared',
        label: sharedAnalysis.symbolLabel || sharedAnalysis.symbol,
        base: 1.0,
      };
    }
    const saved = localStorage.getItem('backtest_pair');
    if (saved) {
      const found = ALL_PAIRS.find((p) => p.symbol === saved);
      if (found) return found;
    }
    return ALL_PAIRS[0];
  });
  const [selectedCategory, setSelectedCategory] = useState(() => {
    if (sharedAnalysis?.symbol) {
      const match = ALL_PAIRS.find((p) => p.symbol === sharedAnalysis.symbol);
      if (match?.category) return match.category;
    }
    return localStorage.getItem('backtest_category') || 'forex';
  });
  const [timeframe, setTimeframe] = useState(() => {
    if (sharedAnalysis?.timeframe) return sharedAnalysis.timeframe;
    return localStorage.getItem('backtest_timeframe') || 'H1';
  });
  const [candleLimit, setCandleLimit] = useState(15000); // 15000 deep multi-year historical bars spanning from 2000 to present

  useEffect(() => {
    if (sharedAnalysis) return;
    localStorage.setItem('backtest_category', selectedCategory);
  }, [selectedCategory, sharedAnalysis]);

  useEffect(() => {
    if (sharedAnalysis) return;
    if (selectedPair?.symbol) {
      localStorage.setItem('backtest_pair', selectedPair.symbol);
      sessionCountedRef.current = false;
    }
  }, [selectedPair, sharedAnalysis]);

  useEffect(() => {
    if (sharedAnalysis) return;
    localStorage.setItem('backtest_timeframe', timeframe);
  }, [timeframe, sharedAnalysis]);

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
  // 5 Institutional Orderflow Tools (Orderbook, Volume, Liquidity Heatmap, Liquidity Footprint, Volume Profile)
  // Reserved exclusively for Paid Plans (Free Plan users are gated and prompted to upgrade)
  const [orderflowTools, setOrderflowTools] = useState(() => {
    if (orderflowLocked) {
      return {
        orderbook: false,
        volume: false,
        liquidityHeatmap: false,
        liquidityFootprint: false,
        volumeProfile: false,
      };
    }
    try {
      const raw = localStorage.getItem('backtest_orderflow_tools_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            orderbook: Boolean(parsed.orderbook),
            volume: Boolean(parsed.volume),
            liquidityHeatmap: Boolean(parsed.liquidityHeatmap),
            liquidityFootprint: Boolean(parsed.liquidityFootprint),
            volumeProfile: Boolean(parsed.volumeProfile),
          };
        }
      }
    } catch {}
    return {
      orderbook: false,
      volume: false,
      liquidityHeatmap: false,
      liquidityFootprint: false,
      volumeProfile: false,
    };
  });
  const [showOrderflowMenu, setShowOrderflowMenu] = useState(false);
  const [orderflowGuideTab, setOrderflowGuideTab] = useState(null); // null | 'overview' | 'orderbook' | 'volume' | 'liquidityHeatmap' | 'liquidityFootprint' | 'volumeProfile'

  // Ensure Free Plan / locked users never keep any Orderflow tool active from cached storage
  useEffect(() => {
    if (!orderflowLocked) return;
    setOrderflowTools((prev) => {
      if (
        !prev.orderbook &&
        !prev.volume &&
        !prev.liquidityHeatmap &&
        !prev.liquidityFootprint &&
        !prev.volumeProfile
      ) {
        return prev;
      }
      return {
        orderbook: false,
        volume: false,
        liquidityHeatmap: false,
        liquidityFootprint: false,
        volumeProfile: false,
      };
    });
  }, [orderflowLocked]);

  const handleOpenOrderflowGuide = useCallback((tab = 'overview') => {
    setShowOrderflowMenu(false);
    setOrderflowGuideTab(tab || 'overview');
  }, []);

  const handleToggleOrderflowTool = useCallback(
    (toolKey) => {
      const labels = {
        orderbook: 'Orderbook & Time & Sales',
        volume: 'Volume & Delta',
        liquidityHeatmap: 'Liquidity Heatmap',
        liquidityFootprint: 'Liquidity Footprint',
        volumeProfile: 'Volume Profile (VAH · POC · VAL)',
      };
      const toolLabel = labels[toolKey] || toolKey;

      if (guestPreview) {
        setShowOrderflowMenu(false);
        requireAuthForGuest(toolLabel);
        return;
      }

      if (orderflowLocked) {
        setShowOrderflowMenu(false);
        setOrderflowTools({
          orderbook: false,
          volume: false,
          liquidityHeatmap: false,
          liquidityFootprint: false,
          volumeProfile: false,
        });
        setUpgradeModal({
          title: isEn
            ? `${toolLabel} — Paid Plan Required`
            : `${toolLabel} — Réservé au Plan Payant`,
          reason: isEn
            ? `The institutional Orderflow suite (Orderbook, Volume & Delta, Liquidity Heatmap, Liquidity Footprint and Volume Profile) is not included in the Free Plan. Upgrade to a paid plan to activate ${toolLabel} on your charts.`
            : `Les outils institutionnels Orderflow (Orderbook, Volume & Delta, Liquidity Heatmap, Liquidity Footprint et Volume Profile) ne sont pas inclus dans le Plan Gratuit. Passez à un plan payant pour activer « ${toolLabel} » sur vos graphiques.`,
        });
        return;
      }

      setOrderflowTools((prev) => {
        const nextVal = !prev[toolKey];
        const next = { ...prev, [toolKey]: nextVal };
        try {
          localStorage.setItem('backtest_orderflow_tools_v1', JSON.stringify(next));
        } catch {}
        toast.success(
          `${toolLabel} ${nextVal ? (isEn ? 'enabled' : 'activé') : isEn ? 'disabled' : 'désactivé'}`
        );
        return next;
      });
    },
    [guestPreview, requireAuthForGuest, orderflowLocked, isEn]
  );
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
  const [watchlistSearch, setWatchlistSearch] = useState('');

  // Persistent Favorite Pairs (synced with localStorage + MongoDB user.preferences.favoriteMarkets)
  const [favoriteSymbols, setFavoriteSymbols] = useState(() => loadFavoritePairs());
  const favHydratedRef = useRef(false);

  useEffect(() => {
    if (guestPreview || !user?._id || favHydratedRef.current) return;
    favHydratedRef.current = true;
    const cloudFavs = Array.isArray(user?.preferences?.favoriteMarkets)
      ? user.preferences.favoriteMarkets.filter(Boolean)
      : [];
    if (cloudFavs.length > 0) {
      setFavoriteSymbols(cloudFavs);
      saveFavoritePairs(cloudFavs);
    }
  }, [guestPreview, user]);

  const handleToggleFavoriteSymbol = useCallback(
    (sym) => {
      const clean = String(sym || '').trim();
      if (!clean) return;
      const norm = clean.replace('/', '').toUpperCase();
      setFavoriteSymbols((prev) => {
        const exists = prev.some((x) => String(x).replace('/', '').toUpperCase() === norm);
        const next = exists
          ? prev.filter((x) => String(x).replace('/', '').toUpperCase() !== norm)
          : [clean, ...prev].slice(0, 60);
        saveFavoritePairs(next);
        if (!guestPreview && user?._id) {
          userApi.updatePreferences({ favoriteMarkets: next }).catch(() => {});
        }
        toast.success(
          exists
            ? isEn
              ? `${clean} removed from favorites`
              : `${clean} retiré des favoris`
            : isEn
            ? `${clean} added to favorites ★`
            : `${clean} ajouté aux favoris ★`
        );
        return next;
      });
    },
    [guestPreview, user, isEn]
  );

  // Persistent Multi-Chart "My Layout" state (Grid preset, secondary panes, Sync toggles, Save/Save As/Load)
  const [layoutPresetId, setLayoutPresetId] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ACTIVE_LAYOUT_STORAGE_KEY) || 'null');
      return saved?.presetId || '1x1';
    } catch {
      return '1x1';
    }
  });
  const [activeLayoutName, setActiveLayoutName] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ACTIVE_LAYOUT_STORAGE_KEY) || 'null');
      return saved?.name || 'My Layout';
    } catch {
      return 'My Layout';
    }
  });
  const [activeLayoutSavedAt, setActiveLayoutSavedAt] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ACTIVE_LAYOUT_STORAGE_KEY) || 'null');
      return saved?.updatedAt || Date.now();
    } catch {
      return Date.now();
    }
  });
  const [layoutSync, setLayoutSync] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ACTIVE_LAYOUT_STORAGE_KEY) || 'null');
      return saved?.sync || { symbol: false, interval: false, dateRange: false, crosshair: false };
    } catch {
      return { symbol: false, interval: false, dateRange: false, crosshair: false };
    }
  });
  const [secondaryPanes, setSecondaryPanes] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ACTIVE_LAYOUT_STORAGE_KEY) || 'null');
      if (Array.isArray(saved?.panes) && saved.panes.length > 0) return saved.panes;
    } catch {}
    return DEFAULT_SECONDARY_SYMBOLS.slice(1).map((sym, i) => ({
      id: `pane-${i + 1}`,
      symbol: sym,
      timeframe: '1h',
    }));
  });
  const [activePaneIndex, setActivePaneIndex] = useState(0);
  const [savedLayouts, setSavedLayouts] = useState(() => loadSavedLayouts());
  const layoutsHydratedRef = useRef(false);

  const activeLayoutPreset = useMemo(() => getLayoutPresetById(layoutPresetId), [layoutPresetId]);

  useEffect(() => {
    if (guestPreview || !user?._id || layoutsHydratedRef.current) return;
    layoutsHydratedRef.current = true;
    const cloudLayouts = Array.isArray(user?.preferences?.chartLayouts)
      ? user.preferences.chartLayouts
      : [];
    if (cloudLayouts.length > 0) {
      setSavedLayouts((prev) => {
        const byId = new Map();
        cloudLayouts.forEach((l) => l?.id && byId.set(l.id, l));
        prev.forEach((l) => l?.id && byId.set(l.id, l));
        const merged = Array.from(byId.values()).slice(0, 30);
        saveSavedLayouts(merged);
        return merged;
      });
    }
  }, [guestPreview, user]);

  // Persist active layout configuration locally whenever grid/panes/sync change
  useEffect(() => {
    try {
      localStorage.setItem(
        ACTIVE_LAYOUT_STORAGE_KEY,
        JSON.stringify({
          name: activeLayoutName,
          presetId: layoutPresetId,
          sync: layoutSync,
          panes: secondaryPanes,
          updatedAt: activeLayoutSavedAt,
        })
      );
    } catch {}
  }, [activeLayoutName, layoutPresetId, layoutSync, secondaryPanes, activeLayoutSavedAt]);

  const handleSelectLayoutPreset = useCallback(
    (presetId) => {
      const preset = getLayoutPresetById(presetId);
      setLayoutPresetId(preset.id);
      setActivePaneIndex(0);
      if (preset.count > 1) {
        setSecondaryPanes((prev) => {
          const needed = preset.count - 1;
          const next = [...prev];
          const pool = [
            ...favoriteSymbols.filter((s) => s !== selectedPair.symbol),
            ...DEFAULT_SECONDARY_SYMBOLS.filter((s) => s !== selectedPair.symbol),
          ];
          while (next.length < needed) {
            const pick = pool[next.length % pool.length] || 'GBPJPY';
            next.push({
              id: `pane-${next.length + 1}`,
              symbol: layoutSync.symbol ? selectedPair.symbol : pick,
              timeframe: layoutSync.interval ? timeframe : '15m',
            });
          }
          return next;
        });
      }
      toast.success(
        isEn ? `Layout switched to ${preset.label}` : `Grille activée : ${preset.label}`
      );
    },
    [favoriteSymbols, selectedPair.symbol, layoutSync.symbol, layoutSync.interval, timeframe, isEn]
  );

  const handleToggleLayoutSync = useCallback(
    (key) => {
      setLayoutSync((prev) => {
        const nextVal = !prev[key];
        const next = { ...prev, [key]: nextVal };
        if (key === 'symbol' && nextVal) {
          setSecondaryPanes((panes) => panes.map((p) => ({ ...p, symbol: selectedPair.symbol })));
        }
        if (key === 'interval' && nextVal) {
          setSecondaryPanes((panes) => panes.map((p) => ({ ...p, timeframe })));
        }
        return next;
      });
    },
    [selectedPair.symbol, timeframe]
  );

  const persistLayoutsToCloud = useCallback(
    (list) => {
      saveSavedLayouts(list);
      if (!guestPreview && user?._id) {
        userApi.updatePreferences({ chartLayouts: list }).catch(() => {});
      }
    },
    [guestPreview, user]
  );

  const buildCurrentLayoutSnapshot = useCallback(
    (nameOverride) => ({
      id: `lay_${Date.now().toString(36)}`,
      name: (nameOverride || activeLayoutName || 'My Layout').trim(),
      presetId: layoutPresetId,
      sync: layoutSync,
      panes: [
        { id: 'pane-0', symbol: selectedPair.symbol, timeframe },
        ...secondaryPanes.slice(0, Math.max(0, activeLayoutPreset.count - 1)),
      ],
      updatedAt: Date.now(),
    }),
    [activeLayoutName, layoutPresetId, layoutSync, selectedPair.symbol, timeframe, secondaryPanes, activeLayoutPreset.count]
  );

  const handleSaveCurrentLayout = useCallback(() => {
    const snap = buildCurrentLayoutSnapshot(activeLayoutName);
    setActiveLayoutSavedAt(snap.updatedAt);
    setSavedLayouts((prev) => {
      const idx = prev.findIndex((l) => l.name.toLowerCase() === snap.name.toLowerCase());
      const next =
        idx >= 0
          ? prev.map((l, i) => (i === idx ? { ...snap, id: l.id } : l))
          : [snap, ...prev].slice(0, 30);
      persistLayoutsToCloud(next);
      return next;
    });
    toast.success(
      isEn ? `Layout "${snap.name}" saved!` : `Layout « ${snap.name} » sauvegardé !`
    );
  }, [buildCurrentLayoutSnapshot, activeLayoutName, persistLayoutsToCloud, isEn]);

  const handleSaveLayoutAs = useCallback(
    (newName) => {
      const clean = String(newName || '').trim();
      if (!clean) return;
      const snap = buildCurrentLayoutSnapshot(clean);
      setActiveLayoutName(clean);
      setActiveLayoutSavedAt(snap.updatedAt);
      setSavedLayouts((prev) => {
        const filtered = prev.filter((l) => l.name.toLowerCase() !== clean.toLowerCase());
        const next = [snap, ...filtered].slice(0, 30);
        persistLayoutsToCloud(next);
        return next;
      });
      toast.success(
        isEn ? `Layout saved as "${clean}"!` : `Layout enregistré sous « ${clean} » !`
      );
    },
    [buildCurrentLayoutSnapshot, persistLayoutsToCloud, isEn]
  );

  const handleLoadSavedLayout = useCallback(
    (layoutObj) => {
      if (!layoutObj) return;
      const preset = getLayoutPresetById(layoutObj.presetId);
      setActiveLayoutName(layoutObj.name || 'My Layout');
      setActiveLayoutSavedAt(layoutObj.updatedAt || Date.now());
      setLayoutPresetId(preset.id);
      if (layoutObj.sync) setLayoutSync(layoutObj.sync);
      if (Array.isArray(layoutObj.panes) && layoutObj.panes.length > 0) {
        const primary = layoutObj.panes[0];
        if (primary?.symbol) {
          const found = ALL_PAIRS.find((p) => p.symbol === primary.symbol);
          if (found) {
            setSelectedCategory(found.category);
            setSelectedPair(found);
          }
        }
        if (primary?.timeframe) {
          setTimeframe(primary.timeframe);
        }
        if (layoutObj.panes.length > 1) {
          setSecondaryPanes(layoutObj.panes.slice(1));
        }
      }
      setActivePaneIndex(0);
      toast.success(
        isEn ? `Loaded layout "${layoutObj.name}"` : `Layout « ${layoutObj.name} » chargé`
      );
    },
    [isEn]
  );

  const handleDeleteSavedLayout = useCallback(
    (id) => {
      setSavedLayouts((prev) => {
        const next = prev.filter((l) => l.id !== id);
        persistLayoutsToCloud(next);
        return next;
      });
      toast.success(isEn ? 'Layout deleted' : 'Layout supprimé');
    },
    [persistLayoutsToCloud, isEn]
  );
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
  const [drawings, setDrawings] = useState(() => {
    if (sharedAnalysis && Array.isArray(sharedAnalysis.drawings)) {
      return sharedAnalysis.drawings;
    }
    if (guestPreview) return [];
    try {
      const saved = localStorage.getItem('backtest_drawings');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  }); // [{ id, type, price, time, ... }]
  const cloudDrawingsHydratedRef = useRef(false);
  const cloudSyncTimerRef = useRef(null);
  const [renderTick, setRenderTick] = useState(0);

  const captureChartAnalysisDataUrl = useCallback(async () => {
    try {
      const OUT_W = 1200;
      const OUT_H = 630;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = OUT_W;
      outCanvas.height = OUT_H;
      const ctx = outCanvas.getContext('2d');
      if (!ctx) return null;

      ctx.fillStyle = chartBg || '#090d16';
      ctx.fillRect(0, 0, OUT_W, OUT_H);

      // 1. Capture Lightweight Charts candlestick canvas
      const chartCanvas =
        chartInstanceRef.current && typeof chartInstanceRef.current.takeScreenshot === 'function'
          ? chartInstanceRef.current.takeScreenshot()
          : chartContainerRef.current?.querySelector('canvas');

      const headerH = 54;
      const plotW = OUT_W;
      const plotH = OUT_H - headerH;

      if (chartCanvas && chartCanvas.width > 0 && chartCanvas.height > 0) {
        ctx.drawImage(chartCanvas, 0, 0, chartCanvas.width, chartCanvas.height, 0, headerH, plotW, plotH);
      }

      // 2. Composite live SVG drawings overlay (rectangles, trendlines, fibs, texts, positions)
      const svgEl =
        chartContainerRef.current?.parentElement?.querySelector('svg[data-backtest-drawings="true"]') ||
        chartContainerRef.current?.parentElement?.querySelector('svg');
      if (svgEl) {
        try {
          const rect = chartContainerRef.current.getBoundingClientRect();
          const srcW = Math.max(1, Math.round(rect.width || chartCanvas?.width || OUT_W));
          const srcH = Math.max(1, Math.round(rect.height || chartCanvas?.height || plotH));
          const clonedSvg = svgEl.cloneNode(true);
          clonedSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
          clonedSvg.setAttribute('width', String(srcW));
          clonedSvg.setAttribute('height', String(srcH));
          clonedSvg.setAttribute('viewBox', `0 0 ${srcW} ${srcH}`);
          const xml = new XMLSerializer().serializeToString(clonedSvg);
          const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
          const blobUrl = URL.createObjectURL(svgBlob);
          await new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
              try {
                ctx.drawImage(img, 0, 0, srcW, srcH, 0, headerH, plotW, plotH);
              } catch {}
              URL.revokeObjectURL(blobUrl);
              resolve();
            };
            img.onerror = () => {
              URL.revokeObjectURL(blobUrl);
              resolve();
            };
            img.src = blobUrl;
          });
        } catch {}
      }

      // 3. Draw crisp AIScanner top header bar with pair, timeframe & drawings count
      ctx.fillStyle = '#0d1322';
      ctx.fillRect(0, 0, OUT_W, headerH);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, headerH - 1, OUT_W, 1);

      ctx.font = 'bold 22px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('AI', 20, 35);
      ctx.fillStyle = '#34d399';
      ctx.fillText('Scanner', 44, 35);

      ctx.font = 'bold 17px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#e2e8f0';
      const symbolDrawCount = drawings.filter((d) => !d.symbol || d.symbol === selectedPair.symbol).length;
      ctx.fillText(
        `${selectedPair.symbol} · ${String(timeframe).toUpperCase()} · ${symbolDrawCount} ${symbolDrawCount > 1 ? 'analyses' : 'analyse'}`,
        165,
        34
      );

      // Right CTA badge
      ctx.fillStyle = '#10b981';
      ctx.fillRect(OUT_W - 220, 12, 200, 30);
      ctx.font = 'bold 13px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#090d16';
      ctx.fillText('VOIR L’ANALYSE LIVE', OUT_W - 195, 32);

      return outCanvas.toDataURL('image/jpeg', 0.88);
    } catch {
      return null;
    }
  }, [chartBg, drawings, selectedPair.symbol, timeframe]);

  const handleShareAnalysis = useCallback(async () => {
    if (guestPreview) {
      requireAuthForGuest(isEn ? 'sharing your chart analysis' : 'le partage de votre analyse');
      return;
    }
    if (sharingAnalysis) return;
    setSharingAnalysis(true);
    const toastId = toast.loading(
      isEn ? 'Capturing chart photo & generating share link...' : 'Capture de votre analyse et création du lien...'
    );
    try {
      const snapshotDataUrl = await captureChartAnalysisDataUrl();
      const symbolDrawings = drawings.filter((d) => !d.symbol || d.symbol === selectedPair.symbol);
      const currentReplayTime =
        allCandles.length > 0 && replayIndex > 0 && replayIndex < allCandles.length
          ? allCandles[replayIndex - 1]?.time || null
          : null;

      const { data } = await shareApi.createChartShare({
        symbol: selectedPair.symbol,
        symbolLabel: selectedPair.label || selectedPair.symbol,
        timeframe,
        provider: activeProvider,
        chartType,
        drawings: symbolDrawings,
        replayTime: currentReplayTime,
        startDate,
        snapshotDataUrl,
      });

      const payload = data?.data || {};
      const shareUrl = payload.shareUrl || `${window.location.origin}${payload.sharePath || ''}`;
      const imageUrl = payload.imageUrl || snapshotDataUrl;

      try {
        if (navigator.clipboard && shareUrl) {
          await navigator.clipboard.writeText(shareUrl);
        }
      } catch {}

      toast.success(
        isEn
          ? 'Analysis link copied! Anyone opening it sees your chart, photo preview & drawings.'
          : 'Lien de votre analyse copié ! La photo et tous vos tracés seront visibles au clic.',
        { id: toastId }
      );

      setShareAnalysisModal({
        shareUrl,
        imageUrl,
        symbol: selectedPair.symbol,
        timeframe,
        drawingsCount: symbolDrawings.length,
      });
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          (isEn ? 'Unable to generate the share link right now.' : 'Impossible de créer le lien de partage.'),
        { id: toastId }
      );
    } finally {
      setSharingAnalysis(false);
    }
  }, [
    guestPreview,
    requireAuthForGuest,
    sharingAnalysis,
    isEn,
    captureChartAnalysisDataUrl,
    drawings,
    selectedPair.symbol,
    selectedPair.label,
    timeframe,
    activeProvider,
    chartType,
    allCandles,
    replayIndex,
    startDate,
  ]);

  // Crosshair hover candle inspector (full date & time display)
  const [crosshairData, setCrosshairData] = useState(null);

  // SVG Drawing Drag-and-Drop & Stretch state
  const [dragState, setDragState] = useState(null); // { drawingId, handle: 'p1'|'p2'|'tp'|'sl'|'entry'|'width'|'body'|'text', startX, startY, initialDrawing }
  const dragStateRef = useRef(null);
  const commitDragRef = useRef(null);
  const beginDragRef = useRef(null);
  const multiPointRef = useRef(null);
  const multiPointCleanupRef = useRef(null);
  useEffect(() => {
    return () => {
      multiPointCleanupRef.current?.();
      multiPointCleanupRef.current = null;
    };
  }, []);
  useEffect(() => {
    dragStateRef.current = dragState;
  }, [dragState]);

  // Hydrate drawings from user's cloud preferences on login/reconnect so drawings survive logout/device switch
  // IMPORTANT: Never resurrect locally-deleted or older cloud drawings over fresh local state on F5 refresh.
  useEffect(() => {
    if (guestPreview || !user?._id || cloudDrawingsHydratedRef.current) return;
    cloudDrawingsHydratedRef.current = true;
    const userKey = `backtest_drawings_${user._id}`;
    const cloudList = Array.isArray(user?.preferences?.backtestDrawings)
      ? user.preferences.backtestDrawings
      : [];
    let hasScopedLocal = false;
    let scopedLocal = [];
    try {
      const rawScoped = localStorage.getItem(userKey);
      if (rawScoped !== null) {
        hasScopedLocal = true;
        const parsed = JSON.parse(rawScoped);
        if (Array.isArray(parsed)) scopedLocal = parsed;
      }
    } catch {}

    setDrawings((prev) => {
      // If this browser already has authoritative user-scoped drawings (including edits/deletions),
      // preserve them verbatim so F5 refresh never resurrects stale/deleted cloud items.
      if (hasScopedLocal) {
        if (scopedLocal.length > 0) return scopedLocal;
        // Local scoped array is empty: only hydrate from cloud if user hasn't explicitly cleared locally
        const localMetaRaw = localStorage.getItem(`backtest_drawings_meta_${user._id}`);
        if (localMetaRaw) return scopedLocal;
        return cloudList.length > 0 ? cloudList : prev;
      }
      // First login on a fresh browser/device: merge cloud drawings with any pre-existing local drawings
      if (cloudList.length === 0) return prev;
      const byId = new Map();
      for (const item of cloudList) {
        if (item?.id) byId.set(item.id, item);
      }
      for (const item of prev) {
        if (item?.id) byId.set(item.id, item);
      }
      return Array.from(byId.values());
    });
  }, [guestPreview, user]);

  // Persist drawings locally + debounced cloud sync (skip mid-drag to keep 60fps stretching)
  useEffect(() => {
    if (dragState || guestPreview) return;
    try {
      const payload = JSON.stringify(drawings);
      localStorage.setItem('backtest_drawings', payload);
      if (user?._id) {
        localStorage.setItem(`backtest_drawings_${user._id}`, payload);
        localStorage.setItem(`backtest_drawings_meta_${user._id}`, String(Date.now()));
      }
    } catch (e) {
      console.warn('Failed to save backtest drawings:', e);
    }

    if (user?._id && cloudDrawingsHydratedRef.current) {
      if (cloudSyncTimerRef.current) clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = setTimeout(() => {
        userApi.updatePreferences({ backtestDrawings: drawings.slice(-300) }).catch(() => {});
      }, 450);
    }
    return () => {
      if (cloudSyncTimerRef.current) clearTimeout(cloudSyncTimerRef.current);
    };
  }, [drawings, dragState, guestPreview, user]);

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

  const selectedPairSymbolRef = useRef(selectedPair.symbol);
  useEffect(() => { selectedPairSymbolRef.current = selectedPair.symbol; }, [selectedPair.symbol]);

  const timeframeRef = useRef(timeframe);
  useEffect(() => { timeframeRef.current = timeframe; }, [timeframe]);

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

  // Real-time live candle override (instant WebSocket / micro-tick updates at live edge)
  const [liveTickBar, setLiveTickBar] = useState(null);
  const liveBarRef = useRef(null);

  // Current replay or live-ticking bar price
  const currentCandle = useMemo(() => {
    if (liveTickBar && !cutMode && !isPlaying && replayIndex >= allCandles.length) {
      return liveTickBar;
    }
    if (!visibleCandles.length) return null;
    return visibleCandles[visibleCandles.length - 1];
  }, [liveTickBar, cutMode, isPlaying, replayIndex, allCandles.length, visibleCandles]);

  const currentPrice = currentCandle ? currentCandle.close : selectedPair.base;

  // Real-time Account Metrics
  const floatingPnl = useMemo(() => {
    return Math.round(activePositions.reduce((acc, pos) => acc + (pos.pnl || 0), 0) * 100) / 100;
  }, [activePositions]);

  const equity = useMemo(() => {
    return Math.round((balance + floatingPnl) * 100) / 100;
  }, [balance, floatingPnl]);

  const fetchRequestIdRef = useRef(0);

  // Ensure the chart scales prices automatically and focuses cleanly on targetIdx or a preserved viewport
  // (prevents blank viewport when switching pairs with fewer bars AND preserves user's analysis view on F5/TF switch)
  const focusChartAtIndex = useCallback((targetIdx, restoredLogicalRange = null) => {
    const chart = chartInstanceRef.current;
    if (!chart || !targetIdx || targetIdx <= 0) return;
    try {
      chart.priceScale('right').applyOptions({ autoScale: true });
    } catch (_e) {
      // ignore if chart unmounted
    }
    requestAnimationFrame(() => {
      try {
        const ts = chartInstanceRef.current?.timeScale();
        if (
          restoredLogicalRange &&
          Number.isFinite(restoredLogicalRange.from) &&
          Number.isFinite(restoredLogicalRange.to) &&
          restoredLogicalRange.to > restoredLogicalRange.from
        ) {
          ts?.setVisibleLogicalRange(restoredLogicalRange);
        } else {
          ts?.setVisibleLogicalRange({
            from: Math.max(0, targetIdx - 65),
            to: targetIdx + 5,
          });
        }
      } catch (_e) {
        // ignore if chart unmounted
      }
      // Re-sync SVG overlay after Lightweight Charts finishes recalculating price & time scales
      requestAnimationFrame(() => {
        setRenderTick((t) => (t + 1) % 1000000);
      });
    });
  }, []);

  // Load candle data from server or clean continuous generator with timeframe & viewport persistence
  const fetchCandles = useCallback(
    async (preserveCurrentTime = false, { restoreViewport = true } = {}) => {
      const reqId = ++fetchRequestIdRef.current;
      setLoading(true);
      setIsPlaying(false);
      if (!preserveCurrentTime) {
        setCutMode(false);
      }

      // Capture the user's current visible time window BEFORE async fetch so timeframe switches
      // and in-place refreshes keep the user's drawn analysis centered on screen.
      let capturedViewport = null;
      if (restoreViewport && chartInstanceRef.current && allCandlesRef.current.length > 0) {
        try {
          const ts = chartInstanceRef.current.timeScale();
          const lr = ts.getVisibleLogicalRange?.();
          if (lr && Number.isFinite(lr.from) && Number.isFinite(lr.to) && lr.to > lr.from) {
            const curBars = allCandlesRef.current;
            const curBarSec = inferBarIntervalSec(curBars, timeframe);
            const fromTime = logicalToTime(lr.from, curBars, curBarSec);
            const toTime = logicalToTime(lr.to, curBars, curBarSec);
            if (fromTime != null && toTime != null && toTime > fromTime) {
              capturedViewport = { fromTime, toTime };
            }
          }
        } catch {}
      }

      try {
        const curTimestamp = allCandlesRef.current[replayIndexRef.current - 1]?.time || null;
        const snap = await marketApi.snapshot(selectedPair.symbol, timeframe, candleLimit);
        if (reqId !== fetchRequestIdRef.current) return;
        const rawBars = snap.data?.data?.market?.candles || snap.data?.data?.candles || [];
        let sorted =
          rawBars.length > 0
            ? sanitizeCandles(rawBars, selectedPair.base, selectedPair.category, timeframe)
            : [];
        if (sorted.length === 0) {
          sorted = generateRealisticCandles(selectedPair.base, timeframe, 5000);
        }

        if (sorted.length > 0) {
          let newIdx = sorted.length;
          let restoredCutIdx = 0;
          const keepReplayCursor =
            preserveCurrentTime &&
            (cutModeRef.current || replayIndexRef.current < allCandlesRef.current.length);

          // Also restore persisted Replay Cut/Cursor per-symbol on page reload / re-login
          const savedReplayState =
            !guestPreview && !preserveCurrentTime
              ? loadReplayStateForSymbol(selectedPair.symbol)
              : null;

          const targetRestoreTime =
            sharedAnalysis?.replayTime && Number.isFinite(Number(sharedAnalysis.replayTime))
              ? Number(sharedAnalysis.replayTime)
              : keepReplayCursor && curTimestamp
              ? curTimestamp
              : savedReplayState?.replayTime || null;

          if (targetRestoreTime) {
            let closestIdx = -1;
            let minDiff = Infinity;
            for (let i = 0; i < sorted.length; i++) {
              const diff = Math.abs(sorted[i].time - targetRestoreTime);
              if (diff < minDiff) {
                minDiff = diff;
                closestIdx = i;
              }
            }
            if (closestIdx !== -1 && minDiff < 86400 * 7) {
              const candidateIdx = Math.max(15, closestIdx + 1);
              // If restored replay point is already at (or within 2 bars of) the live edge,
              // resume full Live mode so live price ticks & candle oscillation activate immediately.
              if (!keepReplayCursor && !sharedAnalysis?.replayTime && sorted.length - candidateIdx <= 2) {
                newIdx = sorted.length;
                setCutIndex(0);
                clearReplayStateForSymbol(selectedPair.symbol);
              } else {
                newIdx = candidateIdx;
                if (savedReplayState?.cutTime) {
                  let cIdx = closestIdx;
                  let cMin = Infinity;
                  for (let i = 0; i < sorted.length; i++) {
                    const d = Math.abs(sorted[i].time - savedReplayState.cutTime);
                    if (d < cMin) {
                      cMin = d;
                      cIdx = i;
                    }
                  }
                  restoredCutIdx = Math.max(15, cIdx + 1);
                }
              }
            } else {
              newIdx = sorted.length;
              setCutIndex(0);
            }
          } else {
            newIdx = sorted.length;
            setCutIndex(0);
          }
          if (restoredCutIdx > 0) setCutIndex(restoredCutIdx);
          allCandlesRef.current = sorted;
          replayIndexRef.current = newIdx;
          setAllCandles(sorted);
          setReplayIndex(newIdx);

          if (mainSeriesRef.current) {
            const visibleSlice = sorted.slice(0, newIdx);
            const dp = getDecimals(sorted[sorted.length - 1]?.close || selectedPair.base);
            mainSeriesRef.current.applyOptions({
              priceFormat: {
                type: 'price',
                precision: dp,
                minMove: Math.pow(10, -dp),
              },
            });
            setSeriesCandles(mainSeriesRef.current, visibleSlice, chartType);
            // Restore preserved viewport on timeframe switch or browser F5 refresh so drawings stay centered
            const savedVp =
              !restoreViewport || sharedAnalysis
                ? null
                : preserveCurrentTime && capturedViewport
                ? capturedViewport
                : !guestPreview
                ? loadViewportState(selectedPair.symbol)
                : null;
            const nextBarSec = inferBarIntervalSec(visibleSlice, timeframe);
            const restoredRange = savedVp
              ? resolveLogicalRangeFromViewport(savedVp, visibleSlice, nextBarSec)
              : null;
            focusChartAtIndex(newIdx, restoredRange);
          }
        }
      } catch (err) {
        if (reqId !== fetchRequestIdRef.current) return;
        console.warn('Backtest snapshot fetch error, using realistic fallback:', err);
        const fallback = generateRealisticCandles(selectedPair.base, timeframe, 5000);
        allCandlesRef.current = fallback;
        replayIndexRef.current = fallback.length;
        setAllCandles(fallback);
        setCutIndex(0);
        setReplayIndex(fallback.length);
        if (mainSeriesRef.current) {
          const dp = getDecimals(fallback[fallback.length - 1]?.close || selectedPair.base);
          mainSeriesRef.current.applyOptions({
            priceFormat: {
              type: 'price',
              precision: dp,
              minMove: Math.pow(10, -dp),
            },
          });
          setSeriesCandles(mainSeriesRef.current, fallback, chartType);
          focusChartAtIndex(fallback.length);
        }
      } finally {
        if (reqId === fetchRequestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [selectedPair, timeframe, candleLimit, chartType, focusChartAtIndex, guestPreview, sharedAnalysis]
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
  const handleApplyDateRange = (sDate, { closeModal = true, silent = false } = {}) => {
    if (!sDate || !/^\d{4}-\d{2}-\d{2}$/.test(sDate)) return;
    const todayStr = new Date().toISOString().slice(0, 10);
    const boundedStr = sDate > todayStr ? todayStr : sDate < '2000-01-01' ? '2000-01-01' : sDate;
    setStartDate(boundedStr);
    setModalStartDate(boundedStr);
    setIsPlaying(false);
    setCutMode(false);
    const startSec = Math.floor(new Date(`${boundedStr}T00:00:00Z`).getTime() / 1000);
    const nowSec = Math.floor(Date.now() / 1000);

    const applyStartCutData = (bars) => {
      // Keep ALL historical candles up to present so prior periods stay visible and Replay advances freely
      const bounded = bars.filter((c) => c.time <= nowSec);
      const startIdx = bounded.findIndex((c) => c.time >= startSec);
      const hasFutureToReplay = startIdx > 0 && bounded.length - startIdx >= 1;
      if (hasFutureToReplay) {
        allCandlesRef.current = bounded;
        replayIndexRef.current = startIdx;
        setAllCandles(bounded);
        setCutIndex(startIdx);
        setReplayIndex(startIdx);
        if (closeModal) setShowDateRangeModal(false);
        if (mainSeriesRef.current) {
          setSeriesCandles(mainSeriesRef.current, bounded.slice(0, startIdx), chartType);
          focusChartAtIndex(startIdx);
        }
        if (!silent) {
          toast.success(
            isEn
              ? `Cut placed on ${boundedStr}. Press Replay to start backtesting from this exact date.`
              : `Cut positionné automatiquement au ${boundedStr}. Lancez le Replay !`
          );
        }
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
            ? sanitizeCandles(raw, selectedPair.base, selectedPair.category, timeframe)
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

  const handleYmdPartChange = (part, rawVal) => {
    const [curY, curM, curD] = (modalStartDate || startDate || '2025-01-01').split('-').map(Number);
    const y = part === 'year' ? Number(rawVal) : curY;
    const m = part === 'month' ? Number(rawVal) : curM;
    const maxDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const d = Math.min(part === 'day' ? Number(rawVal) : curD, maxDay);
    const pad = (n) => String(n).padStart(2, '0');
    const nextDate = `${y}-${pad(m)}-${pad(d)}`;
    handleApplyDateRange(nextDate, { closeModal: false, silent: true });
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
          const loc = isEn ? 'en-US' : 'fr-FR';
          const dateFormatted = d.toLocaleDateString(loc, {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          });
          const timeFormatted = d.toLocaleTimeString(loc, {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
          setCrosshairData({
            time: timeSec,
            fullDateTime: `${dateFormatted.charAt(0).toUpperCase() + dateFormatted.slice(1)} ${isEn ? 'at' : 'à'} ${timeFormatted}`,
            open: bar.open,
            high: bar.high,
            low: bar.low,
            close: bar.close || bar.value,
          });
        }
      });

      // Pan/zoom viewport sync lives directly inside isolated BacktestDrawingsSvg
      // so panning never re-renders the entire 4,200-line Backtesting component.
      // Persist visible time window (debounced) per symbol so F5 refresh lands on the exact same analysis view.
      let vpSaveTimer = null;
      const handleViewportPersist = () => {
        if (guestPreview || sharedAnalysis) return;
        if (vpSaveTimer) clearTimeout(vpSaveTimer);
        vpSaveTimer = setTimeout(() => {
          const bars = allCandlesRef.current;
          const visCount = Math.min(bars.length, replayIndexRef.current || bars.length);
          if (!bars.length || visCount < 5 || !chartInstanceRef.current) return;
          try {
            const lr = chartInstanceRef.current.timeScale().getVisibleLogicalRange?.();
            if (!lr || !Number.isFinite(lr.from) || !Number.isFinite(lr.to) || lr.to <= lr.from) return;
            const visibleSlice = bars.slice(0, visCount);
            const bSec = inferBarIntervalSec(visibleSlice, timeframeRef.current);
            const fromTime = logicalToTime(lr.from, visibleSlice, bSec);
            const toTime = logicalToTime(lr.to, visibleSlice, bSec);
            if (fromTime != null && toTime != null && toTime > fromTime) {
              saveViewportState(selectedPairSymbolRef.current, {
                fromTime,
                toTime,
                rightMarginBars: Math.max(0, lr.to - (visCount - 1)),
              });
            }
          } catch {}
        }, 350);
      };
      chart.timeScale().subscribeVisibleLogicalRangeChange(handleViewportPersist);

      const handleResize = () => {
        if (chartContainerRef.current && chartInstanceRef.current) {
          const nextW = chartContainerRef.current.clientWidth;
          const nextH = chartContainerRef.current.clientHeight || 740;
          if (nextW > 0 && nextH > 0) {
            chartInstanceRef.current.applyOptions({
              width: nextW,
              height: nextH,
            });
            setRenderTick((t) => (t + 1) % 1000000);
          }
        }
      };
      window.addEventListener('resize', handleResize);
      const containerRo =
        typeof ResizeObserver !== 'undefined' && chartContainerRef.current
          ? new ResizeObserver(() => {
              requestAnimationFrame(handleResize);
            })
          : null;
      if (containerRo && chartContainerRef.current) {
        containerRo.observe(chartContainerRef.current);
      }

      return () => {
        if (vpSaveTimer) clearTimeout(vpSaveTimer);
        try {
          chart.timeScale().unsubscribeVisibleLogicalRangeChange(handleViewportPersist);
        } catch {}
        containerRo?.disconnect();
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
    setSeriesCandles(series, visibleData, chartType);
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

    setSeriesCandles(mainSeriesRef.current, visibleData, chartType);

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
    liveBarRef.current = visibleData[visibleData.length - 1] || null;
    setLiveTickBar(null);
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

  // Real-Time Live Market Price Stream (Deriv WS for Synthetics/Forex/Metals/Indices, Binance WS for Crypto + MT5 micro-tick fallback)
  // Streams live ticks continuously whenever the chart is at the live edge; pauses automatically during Cut/Replay playback.
  useEffect(() => {
    if (cutMode || isPlaying || loading || !allCandles.length || replayIndex < allCandles.length) {
      return undefined;
    }
    if (sharedAnalysis?.replayTime) return undefined;

    const tail = allCandles[allCandles.length - 1];
    if (!tail) return undefined;
    liveBarRef.current = tail;

    const stop = startLivePriceStream({
      symbol: selectedPair.symbol,
      getCurrentPrice: () => liveBarRef.current?.close,
      onPrice: (nextPrice) => {
        const curBar = liveBarRef.current;
        if (!curBar) return;
        const tick = applyLiveTickToBar(curBar, nextPrice, timeframe);
        if (!tick) return;

        liveBarRef.current = tick.bar;

        if (mainSeriesRef.current) {
          try {
            if (LINE_LIKE_CHART_TYPES.has(chartType)) {
              mainSeriesRef.current.update({ time: tick.bar.time, value: tick.bar.close });
            } else {
              mainSeriesRef.current.update(tick.bar);
            }
          } catch {}
        }

        if (Array.isArray(allCandlesRef.current) && allCandlesRef.current.length > 0) {
          if (tick.isNewBar) {
            allCandlesRef.current = [...allCandlesRef.current, tick.bar];
          } else {
            allCandlesRef.current[allCandlesRef.current.length - 1] = tick.bar;
          }
        }

        setLiveTickBar(tick.bar);
      },
    });

    return () => {
      stop();
    };
  }, [cutMode, isPlaying, loading, allCandles, replayIndex, selectedPair.symbol, timeframe, chartType, sharedAnalysis]);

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

  // Reset full chart history (cancel cut if active, or reload live candles in-place without displacing drawings/view)
  const handleResetReplay = () => {
    const wasInReplayCut = cutModeRef.current || cutIndex > 0 || replayIndexRef.current < allCandlesRef.current.length;
    setIsPlaying(false);
    sessionCountedRef.current = false;
    setCutMode(false);
    setCutIndex(0);
    clearReplayStateForSymbol(selectedPair.symbol);
    if (wasInReplayCut) {
      if (allCandlesRef.current.length > 0) {
        const len = allCandlesRef.current.length;
        replayIndexRef.current = len;
        setReplayIndex(len);
        focusChartAtIndex(len);
      }
      fetchCandles(false, { restoreViewport: false });
      toast.success(isEn ? 'Chart reset: full history restored.' : 'Graphique réinitialisé : graphique initial rétabli.');
    } else {
      // Already at live chart: reload candles while preserving exact user viewport & anchored drawings
      fetchCandles(true, { restoreViewport: true });
      toast.success(isEn ? 'Chart refreshed — your analysis stays locked in place.' : 'Graphique actualisé — votre analyse reste intacte.');
    }
  };

  // Jump back to cut point (never reset to empty index 0)
  const handleRestartReplay = () => {
    setIsPlaying(false);
    sessionCountedRef.current = false;
    if (cutIndex > 0 && cutIndex <= allCandlesRef.current.length) {
      replayIndexRef.current = cutIndex;
      setReplayIndex(cutIndex);
      focusChartAtIndex(cutIndex);
      toast.success(isEn ? 'Replay reset to initial cut point.' : 'Replay remis au début du découpage.');
    } else {
      handleResetReplay();
    }
  };

  // Persist active Replay Cut/Cursor timestamp per symbol so F5 / re-login lands on the exact same candle
  useEffect(() => {
    if (guestPreview || !allCandles.length || replayIndex <= 0) return;
    if (replayIndex < allCandles.length || cutIndex > 0) {
      const replayBar = allCandles[Math.min(allCandles.length - 1, replayIndex - 1)];
      const cutBar = cutIndex > 0 ? allCandles[Math.min(allCandles.length - 1, cutIndex - 1)] : null;
      if (replayBar?.time) {
        saveReplayStateForSymbol(selectedPair.symbol, {
          timeframe,
          replayTime: replayBar.time,
          cutTime: cutBar?.time || replayBar.time,
        });
      }
    }
  }, [guestPreview, allCandles, replayIndex, cutIndex, selectedPair.symbol, timeframe]);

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
    if (!tryConsumeDrawingToolQuota()) return;
    const id = Date.now().toString(36);
    const dp = getDecimals(currentPrice);
    const range = currentPrice * 0.008;
    const curTime = currentCandle?.time || Math.floor(Date.now() / 1000);

    const barSec = inferBarIntervalSec(allCandlesRef.current, timeframe);

    if (type === 'horizontal') {
      const d = {
        id,
        symbol: selectedPair.symbol,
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
        symbol: selectedPair.symbol,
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
        symbol: selectedPair.symbol,
        type: 'long_position',
        entry: Number(currentPrice.toFixed(dp)),
        tp,
        sl,
        time: curTime,
        time2: curTime + barSec * 18,
        boxW: 220,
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
        symbol: selectedPair.symbol,
        type: 'short_position',
        entry: Number(currentPrice.toFixed(dp)),
        tp,
        sl,
        time: curTime,
        time2: curTime + barSec * 18,
        boxW: 220,
        color: '#ef4444',
        lineWidth: 1,
        lineStyle: 'solid',
      };
      setDrawings((prev) => [...prev, d]);
      setSelectedDrawingId(id);
      toast.success('Position Courte configurée avec suivi du prix en direct');
    } else {
      // Trendline, Ray, Fibonacci, Gann box, Fib channel
      const d = {
        id,
        symbol: selectedPair.symbol,
        type,
        time: curTime - barSec * 15,
        price: Number((currentPrice - range).toFixed(dp)),
        time2: curTime + barSec * 10,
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
    if (!tryConsumeDrawingToolQuota()) return;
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
  const toUnixSec = useCallback((t) => toUnixSecPure(t), []);

  // Exact timeframe bar spacing inferred from the ACTUALLY loaded bars first (prevents TF switch race corruption)
  const getBarIntervalSec = useCallback(
    () => inferBarIntervalSec(allCandlesRef.current, timeframe),
    [timeframe]
  );

  // Coordinate mapper for drawings overlay (exact binary search inside bars + smooth extrapolation outside)
  const getCoords = useCallback((time, price) => {
    if (!chartInstanceRef.current || !mainSeriesRef.current || time == null || price == null) return null;
    try {
      const ts = chartInstanceRef.current.timeScale();
      const sec = toUnixSec(time) ?? Number(time);
      const y = mainSeriesRef.current.priceToCoordinate(price);
      if (y == null || isNaN(y)) return null;

      let x = null;
      const bars = allCandlesRef.current;
      if (bars.length > 0 && Number.isFinite(sec)) {
        const barSec = inferBarIntervalSec(bars, timeframeRef.current);
        const logical = timeToLogical(sec, bars, barSec);
        if (logical != null && Number.isFinite(logical)) {
          x = ts.logicalToCoordinate(logical);
        }
      } else if (Number.isInteger(sec)) {
        x = ts.timeToCoordinate(sec);
      }
      if (x == null || isNaN(x)) return null;
      return { x, y };
    } catch {
      return null;
    }
  }, [toUnixSec]);

  // Inverse mapper: exact 0px-offset continuous inverse of getCoords (supports whitespace & weekend gaps)
  const getPointFromCoords = useCallback((pixelX, pixelY) => {
    if (!chartInstanceRef.current || !mainSeriesRef.current) return null;
    try {
      const ts = chartInstanceRef.current.timeScale();
      const price = mainSeriesRef.current.coordinateToPrice(pixelY);
      const bars = allCandlesRef.current;
      let logical = ts.coordinateToLogical(pixelX);

      if (logical != null && Number.isFinite(logical) && bars.length > 0) {
        if (magnetModeRef.current !== 'off') {
          logical = Math.round(logical);
        }
        const barSec = inferBarIntervalSec(bars, timeframeRef.current);
        const time = logicalToTime(logical, bars, barSec);
        if (time != null) return { time, price };
      }
      const time = ts.coordinateToTime(pixelX);
      return { time, price };
    } catch {
      return null;
    }
  }, []);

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

  const finishMultiPointPlacement = useCallback((cancelIfShort = false) => {
    const mp = multiPointRef.current;
    multiPointCleanupRef.current?.();
    multiPointCleanupRef.current = null;
    if (!mp) return;
    multiPointRef.current = null;
    setDrawings((prev) => {
      if (cancelIfShort && mp.lockedCount < 2) {
        return prev.filter((item) => item.id !== mp.drawingId);
      }
      return prev.map((item) => {
        if (item.id !== mp.drawingId || !Array.isArray(item.points)) return item;
        const trimmed = item.points.slice(0, Math.min(mp.maxPoints, mp.lockedCount));
        const lastPt = trimmed[trimmed.length - 1] || trimmed[0];
        return {
          ...item,
          points: trimmed,
          time2: lastPt?.time ?? item.time2,
          price2: lastPt?.price ?? item.price2,
        };
      });
    });
    setPendingPoints([]);
    lastFinishPlacementTimeRef.current = performance.now();
    if (!keepDrawingRef.current) {
      activeDrawingToolRef.current = 'none';
      setActiveDrawingTool('none');
    }
  }, []);

  // Direct interactive SVG placement: supports BOTH click-drag-release, click-move-click, AND multi-point step-by-step patterns
  const handleOverlayPointerDown = useCallback((e) => {
    if (e.button === 2) {
      if (multiPointRef.current) finishMultiPointPlacement(true);
      return; // Right-click is strictly for TradingViewContextMenu
    }
    const activeTool = activeDrawingToolRef.current;
    if (!activeTool || activeTool === 'none') return;
    if (dragStateRef.current?.fromPlacement) {
      // Second click finishes 2-click placement cleanly without spawning any duplicate
      commitDragRef.current?.(e.clientX, e.clientY);
      dragStateRef.current = null;
      setDragState(null);
      lastFinishPlacementTimeRef.current = performance.now();
      if (!keepDrawingRef.current) {
        activeDrawingToolRef.current = 'none';
        setActiveDrawingTool('none');
      }
      return;
    }
    if (!multiPointRef.current && performance.now() - lastFinishPlacementTimeRef.current < 80) return;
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

    // Continue active step-by-step Elliott Wave / Harmonic multi-point placement
    if (multiPointRef.current) {
      const mp = multiPointRef.current;
      const nextPt = { time: clickedTime, price: roundedPrice };
      const nextLocked = mp.lockedCount + 1;
      const reachedEnd = nextLocked >= mp.maxPoints;
      setDrawings((prev) =>
        prev.map((item) => {
          if (item.id !== mp.drawingId) return item;
          const pts = Array.isArray(item.points) ? [...item.points] : [{ time: item.time, price: item.price }];
          pts[mp.lockedCount] = nextPt;
          if (!reachedEnd) pts[nextLocked] = nextPt;
          return {
            ...item,
            points: reachedEnd ? pts.slice(0, mp.maxPoints) : pts,
            time2: nextPt.time,
            price2: nextPt.price,
          };
        })
      );
      mp.lockedCount = nextLocked;
      if (reachedEnd) {
        finishMultiPointPlacement(false);
      } else {
        setPendingPoints((prev) => [...prev.slice(0, nextLocked - 1), nextPt]);
      }
      return;
    }

    // Enforce Free Plan cumulative 30-drawing-tool quota before placing any new tool on the chart
    if (!tryConsumeDrawingToolQuota()) return;

    // Start new step-by-step Elliott / XABCD pattern placement (vertex 1 + live cursor vertex 2)
    const multiCfg = MULTI_POINT_PATTERNS[activeTool];
    if (multiCfg) {
      const cfg = draftToolConfigRef.current || {};
      const pt0 = { time: clickedTime, price: roundedPrice };
      const newDrawing = {
        ...cfg,
        id,
        symbol: selectedPair.symbol,
        type: activeTool,
        time: clickedTime,
        price: roundedPrice,
        time2: clickedTime,
        price2: roundedPrice,
        points: [pt0, pt0],
        color: cfg.useCustomColor ? cfg.color : (multiCfg.isElliott ? '#60a5fa' : '#3b82f6'),
        lineWidth: cfg.lineWidth || 2,
        lineStyle: cfg.lineStyle || 'solid',
        fillOpacity: multiCfg.isElliott ? 0 : (cfg.fillOpacity ?? 0.14),
      };
      setDrawings((prev) => [...prev, newDrawing]);
      setSelectedDrawingId(id);
      setPendingPoints([pt0]);
      multiPointRef.current = { drawingId: id, lockedCount: 1, maxPoints: multiCfg.maxPoints, type: activeTool };

      let rafPending = null;
      const onMove = (ev) => {
        if (!multiPointRef.current || !chartContainerRef.current) return;
        const cx = ev.clientX;
        const cy = ev.clientY;
        if (rafPending) cancelAnimationFrame(rafPending);
        rafPending = requestAnimationFrame(() => {
          rafPending = null;
          const curMp = multiPointRef.current;
          if (!curMp || !chartContainerRef.current) return;
          const r = chartContainerRef.current.getBoundingClientRect();
          const mPt = getPointFromCoords(cx - r.left, Math.max(0, Math.min(r.height, cy - r.top)));
          if (!mPt || mPt.price == null || mPt.time == null) return;
          const snP = Number(Number(snapBacktestPrice(mPt.price, mPt.time)).toFixed(getDecimals(mPt.price)));
          const previewPt = { time: mPt.time, price: snP };
          setDrawings((prev) =>
            prev.map((item) => {
              if (item.id !== curMp.drawingId) return item;
              const pts = Array.isArray(item.points) ? [...item.points] : [pt0];
              pts[curMp.lockedCount] = previewPt;
              return { ...item, points: pts, time2: previewPt.time, price2: previewPt.price };
            })
          );
        });
      };
      const onKey = (ev) => {
        if (ev.key === 'Escape') {
          finishMultiPointPlacement(true);
        } else if (ev.key === 'Enter') {
          finishMultiPointPlacement(false);
        }
      };
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('keydown', onKey);
      multiPointCleanupRef.current = () => {
        if (rafPending) cancelAnimationFrame(rafPending);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('keydown', onKey);
      };
      return;
    }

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
      const barSec = getBarIntervalSec();
      // Compute SL/TP from visible chart price span so BOTH top & bottom stretch handles stay inside the viewport
      let slDelta = roundedPrice * 0.002;
      if (mainSeriesRef.current && rect.height > 40) {
        const topVisP = mainSeriesRef.current.coordinateToPrice(0);
        const botVisP = mainSeriesRef.current.coordinateToPrice(rect.height);
        if (topVisP != null && botVisP != null && Math.abs(topVisP - botVisP) > 0) {
          const visSpan = Math.abs(topVisP - botVisP);
          const roomDir = isLong ? Math.abs(topVisP - roundedPrice) : Math.abs(roundedPrice - botVisP);
          const targetTpDist = Math.min(visSpan * 0.3, Math.max(visSpan * 0.12, roomDir * 0.72));
          slDelta = targetTpDist / 3;
        }
      }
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
        time2: clickedTime + barSec * 18,
        boxW: 220,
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
    beginDragRef.current?.(nextDrag);
  }, [getPointFromCoords, snapBacktestPrice, selectedPair.symbol, selectedPair.base, currentCandle, getBarIntervalSec, finishMultiPointPlacement, tryConsumeDrawingToolQuota]);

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

    // If multi-point Elliott / Harmonic placement is in progress, clicking places the next vertex!
    if (multiPointRef.current) {
      handleOverlayPointerDown(e);
      return;
    }

    // If a 2-click placement is still active, this click on the shape/handle finishes placement cleanly!
    if (dragStateRef.current?.fromPlacement) {
      commitDragRef.current?.(e.clientX, e.clientY);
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
    beginDragRef.current?.(nextDrag);
  }, [lockState.drawings, cursorMode, selectedDrawingId, handleOverlayPointerDown]);

  // Unified Pointer-Event drag props (avoids duplicate pointerdown+mousedown+touchstart overhead)
  const makeDragProps = useCallback((drawing, handle) => ({
    onPointerDown: (e) => handleStartDrag(e, drawing, handle),
  }), [handleStartDrag]);

  // Drawing drag listeners & 1:1 pointer tracking now live inside memoized BacktestDrawingsSvg
  // so stretching never re-renders the entire Backtesting view.
  // Toolbar dragging is handled self-contained inside TradingViewDrawingToolbar.

  const guestRefCode = typeof window !== 'undefined' ? (localStorage.getItem('ai_scanner_ref') || '') : '';
  const guestRefQuery = guestRefCode ? `&ref=${encodeURIComponent(guestRefCode)}` : '';
  const guestRedirectQuery = encodeURIComponent('/dashboard/backtesting');

  return (
    <div
      ref={chartWrapperRef}
      className="flex flex-col h-[100dvh] w-full bg-[#090d16] text-gray-200 select-none overflow-hidden"
    >
      {/* Guest Preview / Shared Analysis Top Bar */}
      {(guestPreview || sharedAnalysis) && (
        <div className="flex items-center justify-between gap-2 border-b border-cyan-500/25 bg-[#0b1224] px-3 py-2 text-xs shrink-0 z-40">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-black tracking-tight text-sm whitespace-nowrap">
              <span className="text-white">AI</span>
              <span className="text-emerald-400">Scanner</span>
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-0.5 text-[10px] font-bold text-cyan-300 truncate">
              {sharedAnalysis
                ? isEn
                  ? `Shared analysis by ${sharedAnalysis.authorName || 'AIScanner Trader'} · ${sharedAnalysis.symbol} (${String(sharedAnalysis.timeframe || '1h').toUpperCase()}) · ${Array.isArray(sharedAnalysis.drawings) ? sharedAnalysis.drawings.length : 0} drawings`
                  : `Analyse partagée par ${sharedAnalysis.authorName || 'Trader AIScanner'} · ${sharedAnalysis.symbol} (${String(sharedAnalysis.timeframe || '1h').toUpperCase()}) · ${Array.isArray(sharedAnalysis.drawings) ? sharedAnalysis.drawings.length : 0} tracés`
                : isEn
                  ? 'Backtesting & Replay ×15 · Live Preview'
                  : 'Backtesting & Replay ×15 · Aperçu Live'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <Link
                to="/dashboard/backtesting"
                className="rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-400 px-3 py-1.5 text-[11px] font-black text-slate-950 shadow-md hover:brightness-110 transition whitespace-nowrap"
              >
                {isEn ? 'Open my Backtesting' : 'Ouvrir mon Backtesting'}
              </Link>
            ) : (
              <>
                <Link
                  to={`/login?redirect=${guestRedirectQuery}`}
                  onClick={() => savePostAuthRedirect(sharedAnalysis?.shareId ? `/share/chart/${sharedAnalysis.shareId}` : '/dashboard/backtesting')}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:border-cyan-500/50 hover:text-white transition whitespace-nowrap"
                >
                  {isEn ? 'Sign in' : 'Se connecter'}
                </Link>
                <Link
                  to={`/register?plan=free&source=share&redirect=${guestRedirectQuery}${guestRefQuery}`}
                  onClick={() => savePostAuthRedirect(sharedAnalysis?.shareId ? `/share/chart/${sharedAnalysis.shareId}` : '/dashboard/backtesting')}
                  className="rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-400 px-3 py-1.5 text-[11px] font-black text-slate-950 shadow-md hover:brightness-110 transition whitespace-nowrap"
                >
                  {isEn ? 'Sign up (Free Plan)' : 'S’inscrire (Plan Gratuit)'}
                </Link>
              </>
            )}
          </div>
        </div>
      )}

      {/* 1. TRADINGVIEW TOP NAVBAR (Backtesting Mode: includes Replay & Undo/Redo) */}
      <TradingViewNavbar
        mode="backtesting"
        symbol={selectedPair.symbol}
        symbolLabel={selectedPair.label}
        provider={activeProvider}
        onSelectSymbol={(sym, prov) => {
          const aliasMap = {
            SPX: 'SPX500',
            NDQ: 'NAS100',
            DJI: 'US30',
            DEU40: 'GER40',
            UKX: 'UK100',
            NI225: 'JPN225',
            VOL75: 'Volatility 75 Index',
          };
          const normSym = aliasMap[sym] || sym;
          if (activeLayoutPreset.count > 1 && activePaneIndex > 0 && !layoutSync.symbol) {
            setSecondaryPanes((prev) =>
              prev.map((p, idx) => (idx === activePaneIndex - 1 ? { ...p, symbol: normSym } : p))
            );
            return;
          }
          const found = ALL_PAIRS.find((p) => p.symbol === normSym || p.symbol === sym);
          if (found) {
            setSelectedCategory(found.category);
            setSelectedPair(found);
          } else {
            const catalogHit = TV_RECENT_SYMBOLS.find((s) => s.symbol === normSym || s.symbol === sym);
            const catMap = {
              FOREX: 'forex',
              COMMODITY: 'commodities',
              INDEX: 'indices',
              CRYPTO: 'crypto',
              SYNTHETIC: 'synthetic',
            };
            const guessCat =
              (catalogHit && catMap[catalogHit.category]) ||
              (/XAU|XAG|OIL|GAS|COPPER/i.test(normSym)
                ? 'commodities'
                : /BTC|ETH|SOL|XRP|BNB|ADA|DOGE|AVAX|DOT|LINK/i.test(normSym)
                ? 'crypto'
                : /VOLATILITY|BOOM|CRASH|STEP/i.test(normSym)
                ? 'synthetic'
                : /US30|NAS100|SPX|GER40|UK100|FRA40|JPN225/i.test(normSym)
                ? 'indices'
                : 'forex');
            setSelectedCategory(guessCat);
            setSelectedPair({
              symbol: normSym,
              category: guessCat,
              subgroup: 'Marché',
              label: catalogHit?.name || normSym,
              base: catalogHit?.base || currentPrice || 1.0,
            });
          }
          if (layoutSync.symbol) {
            setSecondaryPanes((prev) => prev.map((p) => ({ ...p, symbol: normSym })));
          }
          if (prov) setActiveProvider(prov);
        }}
        timeframe={timeframe}
        onSelectTimeframe={(tf) => {
          if (activeLayoutPreset.count > 1 && activePaneIndex > 0 && !layoutSync.interval) {
            setSecondaryPanes((prev) =>
              prev.map((p, idx) => (idx === activePaneIndex - 1 ? { ...p, timeframe: tf } : p))
            );
            return;
          }
          handleTimeframeChange(tf);
          if (layoutSync.interval) {
            setSecondaryPanes((prev) => prev.map((p) => ({ ...p, timeframe: tf })));
          }
        }}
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
          if (requireAuthForGuest('le découpage Replay')) return;
          setCutMode((prev) => !prev);
          if (!cutMode) {
            setIsPlaying(false);
            toast('Mode Replay actif : cliquez sur une bougie pour couper et rejouer !', { icon: '✂️' });
          }
        }}
        startDate={startDate}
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
        favoriteSymbols={favoriteSymbols}
        onToggleFavorite={handleToggleFavoriteSymbol}
        layoutPresetId={layoutPresetId}
        onSelectLayoutPreset={handleSelectLayoutPreset}
        layoutSync={layoutSync}
        onToggleLayoutSync={handleToggleLayoutSync}
        activeLayoutName={activeLayoutName}
        activeLayoutSavedAt={activeLayoutSavedAt}
        savedLayouts={savedLayouts}
        onSaveLayout={handleSaveCurrentLayout}
        onSaveLayoutAs={handleSaveLayoutAs}
        onLoadLayout={handleLoadSavedLayout}
        onDeleteSavedLayout={handleDeleteSavedLayout}
        orderflowTools={orderflowTools}
        onToggleOrderflowTool={handleToggleOrderflowTool}
        orderflowLocked={orderflowLocked}
        onOpenOrderflowGuide={handleOpenOrderflowGuide}
        rightSlot={
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setRightPanel((p) => (p === 'watchlist' ? null : 'watchlist'))}
              className={`flex items-center gap-1 rounded-lg border px-1.5 sm:px-2 py-1 text-[10px] sm:text-[11px] font-bold transition shrink-0 ${
                rightPanel === 'watchlist'
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
              }`}
              title={isEn ? 'My Favorite Pairs (Watchlist)' : 'Mes Paires Favorites (Watchlist)'}
            >
              <Star className="h-3 w-3 fill-amber-400 text-amber-400 shrink-0" />
              <span className="hidden 2xl:inline">{isEn ? 'Favorites' : 'Favoris'}</span>
              <span className="font-mono text-[10px]">{favoriteSymbols.length}</span>
            </button>
            <button
              onClick={() => {
                if (requireAuthForGuest('le choix de date de backtesting')) return;
                setShowDateRangeModal(true);
              }}
              className="flex items-center gap-1 rounded-lg border border-gray-700 bg-gray-800/80 px-1.5 sm:px-2 py-1 text-[10px] sm:text-[11px] font-bold text-gray-200 hover:border-brand-500 transition shrink-0"
              title={isEn ? 'Backtest start date (Cut Replay)' : 'Date de début du Backtest (Cut Replay)'}
            >
              <Calendar className="h-3 w-3 text-brand-400 shrink-0" />
              <span className="hidden lg:inline font-mono whitespace-nowrap">
                <span className="hidden 2xl:inline">{isEn ? 'Start: ' : 'Début : '}</span>
                {startDate}
              </span>
            </button>
            <button
              onClick={() => {
                if (requireAuthForGuest('l’enregistrement de stratégies')) return;
                setActiveDrawer(activeDrawer === 'strategies' ? null : 'strategies');
              }}
              className={`flex items-center gap-1 rounded-lg border px-1.5 sm:px-2 py-1 text-[10px] sm:text-[11px] font-bold transition shrink-0 ${
                activeDrawer === 'strategies'
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-gray-700 bg-gray-800/80 text-gray-200 hover:border-emerald-500/60'
              }`}
              title={isEn ? 'Saved Strategies' : 'Mes stratégies enregistrées'}
            >
              <Bookmark className="h-3 w-3 text-emerald-400 shrink-0" />
              <span className="hidden xl:inline">
                {isFreePlan ? `Stratégie (${personalStrategies.length}/1)` : 'Stratégies'}
              </span>
            </button>
            {isFreePlan && !guestPreview && (
              <button
                onClick={() =>
                  setUpgradeModal({
                    title: isEn
                      ? `Free Plan: ${sessionsToday}/${maxSessionsPerDay} sessions · ${drawingToolsUsed}/${maxDrawingTools} tools`
                      : `Plan Gratuit : ${sessionsToday}/${maxSessionsPerDay} sessions · ${drawingToolsUsed}/${maxDrawingTools} outils`,
                    reason: isEn
                      ? 'Your Free Plan includes 10 backtesting sessions/day, 1 saved strategy, and 30 lifetime drawing tools (deleted or active). Upgrade to a paid plan for 100% unlimited access.'
                      : 'Votre Plan Gratuit inclut 10 sessions de backtesting/jour, 1 stratégie enregistrée et 30 utilisations d’outils de tracé (supprimés ou non). Passez à un plan payant pour un accès 100% illimité.',
                  })
                }
                className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-1.5 sm:px-2 py-1 text-[10px] font-bold text-amber-300 hover:bg-amber-500/20 transition shrink-0"
                title={
                  isEn
                    ? 'Free Plan usage: daily sessions & cumulative drawing tools (max 30)'
                    : 'Utilisation Plan Gratuit : sessions du jour & outils tracés cumulés (max 30)'
                }
              >
                <span className="font-mono whitespace-nowrap">
                  {sessionsToday}/{maxSessionsPerDay}
                </span>
                <span className="text-amber-500/60">·</span>
                <span className="font-mono whitespace-nowrap">
                  {isEn ? 'Tools' : 'Outils'} {drawingToolsUsed}/{maxDrawingTools > 0 ? maxDrawingTools : 30}
                </span>
              </button>
            )}
            <button
              onClick={handleShareBacktesting}
              className="flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-1.5 sm:px-2 py-1 text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/20 transition shrink-0"
              title={isEn ? 'Share Backtesting' : 'Partager le Backtesting'}
            >
              <Share2 className="h-3 w-3" />
              <span className="hidden 2xl:inline">{isEn ? 'Share' : 'Partager'}</span>
            </button>
            <button
              onClick={() => navigate('/dashboard')}
              className="flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-1.5 sm:px-2 py-1 text-[11px] font-bold text-indigo-300 hover:bg-indigo-500/25 transition shrink-0"
              title={isEn ? 'Back to Dashboard' : 'Retour au Dashboard'}
            >
              <ArrowLeft className="h-3 w-3" />
              <span className="hidden lg:inline">Dashboard</span>
            </button>
            <div className="hidden 2xl:flex items-center gap-1.5">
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
          </div>
        }
      />

      {/* 2. MAIN WORKSPACE: TradingView Left Sidebar + Central Chart Canvas + Side Drawers */}
      <div className="flex flex-1 min-h-0 relative overflow-hidden">
        <TradingViewLeftSidebar
          activeTool={activeDrawingTool}
          cursorMode={cursorMode}
          onSelectCursor={(c) => {
            setCursorMode(c);
            if (c === 'eraser') toast('Mode Gomme : cliquez sur un dessin pour le supprimer', { icon: '🧹' });
          }}
          onSelectTool={(toolId, label) => {
            if (toolId !== 'none' && toolId !== 'zoom' && requireAuthForGuest('les outils de dessin et d’analyse')) {
              return;
            }
            if (multiPointRef.current) finishMultiPointPlacement(true);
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
            if (!tryConsumeDrawingToolQuota()) return;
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
                onClick={() => {
                  if (requireAuthForGuest('le passage d’ordres en backtesting')) return;
                  setActiveDrawer(activeDrawer === 'order' ? null : 'order');
                }}
                className={`p-1.5 rounded-lg transition ${
                  activeDrawer === 'order' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-[#161f38] hover:text-blue-400'
                }`}
                title="Passer un Ordre"
              >
                <PlusCircle className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  if (requireAuthForGuest('le suivi des positions')) return;
                  setActiveDrawer(activeDrawer === 'positions' ? null : 'positions');
                }}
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

        {/* CENTRAL CHART CANVAS (SINGLE OR MULTI-CHART GRID) + BOTTOM BAR */}
        <div className="relative flex-1 flex flex-col min-w-0 h-full bg-[#090d16] overflow-hidden">
          {/* Floating TradingView Drawing Properties Toolbar (shared across ALL layout panes — never clipped by narrow cells) */}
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
                        Math.max(
                          0,
                          visibleCandles.reduce(
                            (bestIdx, c, idx, arr) =>
                              Math.abs(c.time - (selectedDrawing.time ?? c.time)) <
                              Math.abs(arr[bestIdx].time - (selectedDrawing.time ?? arr[bestIdx].time))
                                ? idx
                                : bestIdx,
                            0
                          )
                        ),
                      idx2:
                        selectedDrawing.idx2 ??
                        Math.max(
                          0,
                          visibleCandles.reduce(
                            (bestIdx, c, idx, arr) =>
                              Math.abs(c.time - (selectedDrawing.time2 ?? selectedDrawing.time ?? c.time)) <
                              Math.abs(arr[bestIdx].time - (selectedDrawing.time2 ?? selectedDrawing.time ?? arr[bestIdx].time))
                                ? idx
                                : bestIdx,
                            0
                          )
                        ),
                    }
                  : {
                      ...draftToolConfig,
                      type: activeDrawingTool,
                    }
              }
              activeToolName={selectedToolMeta?.nameFr || activeDrawingTool}
              symbol={selectedDrawing?.symbol || selectedPair.symbol}
              timeframe={timeframe}
              positionStyle={{ top: '52px', left: '50%', transform: 'translateX(-50%)' }}
              onUpdateDrawing={(id, patch) => {
                if (id === '__draft__') {
                  setDraftToolConfig((prev) => ({ ...prev, ...patch }));
                } else {
                  const enriched = { ...patch };
                  const isCoordEdit = Boolean(enriched._coordsEdited);
                  delete enriched._coordsEdited;

                  const existing = drawings.find((x) => x.id === id);
                  const isPosTool = existing && ['long_position', 'short_position', 'long', 'short'].includes(existing.type);

                  if (isPosTool) {
                    if (enriched.entry != null && enriched.price == null) enriched.price = enriched.entry;
                    if (enriched.price != null && enriched.entry == null) enriched.entry = enriched.price;
                  }

                  if (enriched.anchored === true) {
                    if (existing && (existing.screenX == null || existing.screenY == null)) {
                      const pt = getCoords(existing.time, existing.price);
                      if (pt) {
                        enriched.screenX = pt.x;
                        enriched.screenY = pt.y;
                      }
                    }
                  }
                  if (isCoordEdit && enriched.idx1 != null && visibleCandles[enriched.idx1]) {
                    enriched.time = visibleCandles[enriched.idx1].time;
                  }
                  if (isCoordEdit && enriched.idx2 != null && visibleCandles[enriched.idx2]) {
                    enriched.time2 = visibleCandles[enriched.idx2].time;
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
          <div
            className="flex-1 min-h-0 w-full grid overflow-hidden"
            style={{
              gridTemplateColumns: `repeat(${activeLayoutPreset.cols || 1}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${activeLayoutPreset.rows || 1}, minmax(0, 1fr))`,
              gap: activeLayoutPreset.count > 1 ? '2px' : '0px',
              backgroundColor: '#090d16',
            }}
          >
          <div
            onClick={() => setActivePaneIndex(0)}
            style={activeLayoutPreset.spans?.[0] || undefined}
            className={`relative h-full w-full min-w-0 min-h-0 bg-[#090d16] overflow-hidden ${
              activeLayoutPreset.count > 1
                ? activePaneIndex === 0
                  ? 'border border-cyan-500/80 ring-1 ring-cyan-500/30'
                  : 'border border-[#1e2b4e]'
                : ''
            }`}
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
                if (requireAuthForGuest('le choix de date de backtesting')) return;
                setShowDateRangeModal(true);
              }}
              className="p-1.5 rounded-lg text-cyan-300 hover:bg-gray-800 transition"
              title={isEn ? 'Choose Backtest Start Date' : 'Choisir la date de début (Cut automatique)'}
            >
              <Calendar className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => {
                if (requireAuthForGuest('le découpage Cut Replay')) return;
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
              onClick={handleTogglePlay}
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
                  {MULTI_POINT_PATTERNS[activeDrawingTool]
                    ? ` Point ${Math.min(pendingPoints.length + 1, MULTI_POINT_PATTERNS[activeDrawingTool].maxPoints)} / ${MULTI_POINT_PATTERNS[activeDrawingTool].maxPoints} — Cliquez pour placer chaque sommet (Échap pour terminer).`
                    : pendingPoints.length === 0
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

          {/* Lightweight Chart Container */}
          <div ref={chartContainerRef} className="h-full w-full" />

          {/* Institutional Orderflow Overlay (Volume, Liquidity Heatmap, Liquidity Footprint, Volume Profile) */}
          {!orderflowLocked &&
            (orderflowTools.volume ||
              orderflowTools.liquidityHeatmap ||
              orderflowTools.liquidityFootprint ||
              orderflowTools.volumeProfile) && (
            <BacktestErrorBoundary compact>
              <OrderflowOverlay
                showVolume={orderflowTools.volume}
                showHeatmap={orderflowTools.liquidityHeatmap}
                showFootprint={orderflowTools.liquidityFootprint}
                showVolumeProfile={orderflowTools.volumeProfile}
                isEn={isEn}
                visibleCandles={visibleCandles}
                currentPrice={currentPrice}
                timeframe={timeframe}
                symbol={selectedPair.symbol}
                chartContainerRef={chartContainerRef}
                chartInstanceRef={chartInstanceRef}
                mainSeriesRef={mainSeriesRef}
                renderTick={renderTick}
              />
            </BacktestErrorBoundary>
          )}

          {/* Compact Top-Right Orderflow Quick Selector Pill + Guide button (1-click access on desktop & mobile) */}
          <div className="absolute top-2 right-[72px] z-20 flex flex-col items-end">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenOrderflowGuide('overview');
                }}
                className="flex items-center justify-center rounded-lg border border-[#26355c] bg-[#0d1322]/90 px-1.5 py-1 text-[10px] font-bold text-cyan-300 shadow-md backdrop-blur hover:border-cyan-400/70 hover:text-white transition"
                title={isEn ? 'Orderflow & Liquidity User Guide' : 'Guide d’utilisation : Orderbook, Volume, Heatmap & Footprint'}
              >
                <HelpCircle className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowOrderflowMenu((v) => !v);
                }}
                className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-black shadow-md backdrop-blur transition ${
                  !orderflowLocked &&
                  (orderflowTools.orderbook ||
                    orderflowTools.volume ||
                    orderflowTools.liquidityHeatmap ||
                    orderflowTools.liquidityFootprint ||
                    orderflowTools.volumeProfile)
                    ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                    : 'border-[#26355c] bg-[#0d1322]/90 text-slate-300 hover:border-cyan-500/50 hover:text-white'
                }`}
                title={isEn ? 'Orderflow tools: Orderbook, Volume, Heatmap, Footprint & Volume Profile' : 'Outils Orderflow : Orderbook, Volume, Heatmap, Footprint & Volume Profile'}
              >
                {orderflowLocked && <Lock className="h-2.5 w-2.5 text-amber-400 shrink-0" />}
                <span>Orderflow</span>
                {!orderflowLocked &&
                  (orderflowTools.orderbook ||
                    orderflowTools.volume ||
                    orderflowTools.liquidityHeatmap ||
                    orderflowTools.liquidityFootprint ||
                    orderflowTools.volumeProfile) && (
                    <span className="rounded-full bg-emerald-400 px-1 text-[9px] text-slate-950 font-black">
                      {[
                        orderflowTools.orderbook,
                        orderflowTools.volume,
                        orderflowTools.liquidityHeatmap,
                        orderflowTools.liquidityFootprint,
                        orderflowTools.volumeProfile,
                      ].filter(Boolean).length}
                    </span>
                  )}
              </button>
            </div>
            {showOrderflowMenu && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="mt-1.5 w-64 rounded-xl border border-[#26355c] bg-[#0d1322]/95 p-2 shadow-2xl backdrop-blur-md space-y-1 text-xs"
              >
                <div className="flex items-center justify-between px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-cyan-400">
                  <span>{isEn ? 'Orderflow & Liquidity' : 'Orderflow & Liquidité'}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleOpenOrderflowGuide('overview')}
                      className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/15 px-1.5 py-0.5 text-[9.5px] font-bold normal-case text-cyan-200 hover:bg-cyan-500/25 hover:text-white transition"
                      title={isEn ? 'How to use these tools' : 'Comment utiliser ces outils ?'}
                    >
                      <HelpCircle className="h-3 w-3" />
                      <span>{isEn ? 'Guide' : 'Guide'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOrderflowMenu(false)}
                      className="text-slate-400 hover:text-white p-0.5"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                {[
                  { key: 'orderbook', label: 'Orderbook & Time/Sales', tag: 'DOM' },
                  { key: 'volume', label: 'Volume & Delta', tag: 'VOL' },
                  { key: 'liquidityHeatmap', label: 'Liquidity Heatmap', tag: 'HEAT' },
                  { key: 'liquidityFootprint', label: 'Liquidity Footprint', tag: 'FP' },
                  { key: 'volumeProfile', label: 'Volume Profile', tag: 'VP' },
                ].map((item) => {
                  const active = !orderflowLocked && Boolean(orderflowTools[item.key]);
                  return (
                    <div
                      key={item.key}
                      className={`flex w-full items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition ${
                        active
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/45'
                          : 'bg-[#131b30] text-slate-300 border border-transparent hover:border-[#26355c] hover:text-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleOrderflowTool(item.key)}
                        className="flex flex-1 min-w-0 items-center justify-between gap-1.5 text-left"
                      >
                        <span className="truncate">{item.label}</span>
                        {orderflowLocked ? (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 border border-amber-500/40 px-1.5 py-0.5 text-[9px] font-black text-amber-300 shrink-0">
                            <Lock className="h-2.5 w-2.5" />
                            PRO
                          </span>
                        ) : (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-black shrink-0 ${
                              active ? 'bg-emerald-400 text-slate-950' : 'bg-[#0b101d] text-cyan-300'
                            }`}
                          >
                            {active ? 'ON' : item.tag}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenOrderflowGuide(item.key);
                        }}
                        className="rounded p-1 text-slate-400 hover:bg-cyan-500/20 hover:text-cyan-200 transition shrink-0"
                        title={isEn ? `How to use ${item.label}` : `Comment utiliser ${item.label}`}
                      >
                        <HelpCircle className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() => handleOpenOrderflowGuide('overview')}
                  className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2 py-1.5 text-[10.5px] font-bold text-cyan-200 hover:bg-cyan-500/20 hover:text-white transition"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-cyan-400" />
                  <span>
                    {isEn ? 'How to use these 5 tools?' : 'Comment utiliser ces 5 outils ?'}
                  </span>
                </button>
              </div>
            )}
          </div>

          <BacktestErrorBoundary
            onRecover={() => {
              setActiveDrawingTool('none');
              setSelectedDrawingId(null);
              setDragState(null);
              setPendingPoints([]);
            }}
          >
          {/* Isolated memoized SVG overlay (0ms drag tracking + TradingView cutout text) */}
          <BacktestDrawingsSvg
            drawings={drawings}
            setDrawings={setDrawings}
            selectedPair={selectedPair}
            timeframe={timeframe}
            hideState={hideState}
            activeDrawingTool={activeDrawingTool}
            activeDrawingToolRef={activeDrawingToolRef}
            setActiveDrawingTool={setActiveDrawingTool}
            selectedDrawingId={selectedDrawingId}
            setSelectedDrawingId={setSelectedDrawingId}
            editingTextId={editingTextId}
            setEditingTextId={setEditingTextId}
            setEditingTextDraft={setEditingTextDraft}
            cursorMode={cursorMode}
            keepDrawingRef={keepDrawingRef}
            lockVerticalCursor={lockVerticalCursor}
            lockedCursorTime={lockedCursorTime}
            currentCandle={currentCandle}
            currentPrice={currentPrice}
            visibleCandles={visibleCandles}
            laserPos={laserPos}
            setLaserPos={setLaserPos}
            isBrushing={isBrushing}
            brushPoints={brushPoints}
            chartContainerRef={chartContainerRef}
            chartInstanceRef={chartInstanceRef}
            mainSeriesRef={mainSeriesRef}
            dragState={dragState}
            setDragState={setDragState}
            dragStateRef={dragStateRef}
            commitDragRef={commitDragRef}
            beginDragRef={beginDragRef}
            chartType={chartType}
            lastFinishPlacementTimeRef={lastFinishPlacementTimeRef}
            didDragTextRef={didDragTextRef}
            magnetModeRef={magnetModeRef}
            getCoords={getCoords}
            getPointFromCoords={getPointFromCoords}
            snapBacktestPrice={snapBacktestPrice}
            toUnixSec={toUnixSec}
            formatPrice={formatPrice}
            getDecimals={getDecimals}
            handleOverlayPointerDown={handleOverlayPointerDown}
            handleOverlayPointerMove={handleOverlayPointerMove}
            handleOverlayPointerUp={handleOverlayPointerUp}
            makeDragProps={makeDragProps}
            TEXT_TOOL_TYPES={TEXT_TOOL_TYPES}
            renderTick={renderTick}
          />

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

          {/* Secondary Live Multi-Chart Panes when a 2..16 chart layout is active */}
          {activeLayoutPreset.count > 1 &&
            Array.from({ length: activeLayoutPreset.count - 1 }, (_, idx) => {
              const paneIdx = idx + 1;
              const paneCfg = secondaryPanes[idx] || {
                id: `pane-${paneIdx}`,
                symbol: DEFAULT_SECONDARY_SYMBOLS[paneIdx % DEFAULT_SECONDARY_SYMBOLS.length] || 'GBPJPY',
                timeframe: '15m',
              };
              const spanStyle = activeLayoutPreset.spans?.[paneIdx] || undefined;
              return (
                <div key={paneCfg.id || `pane-${paneIdx}`} style={spanStyle} className="min-w-0 min-h-0 h-full w-full flex bg-[#090d16]">
                  <div className="flex-1 min-w-0 min-h-0 h-full w-full flex flex-col">
                    <BacktestErrorBoundary compact>
                    <MultiChartPane
                      paneIndex={paneIdx}
                      symbol={layoutSync.symbol ? selectedPair.symbol : paneCfg.symbol}
                      timeframe={layoutSync.interval ? timeframe : paneCfg.timeframe}
                      provider={activeProvider}
                      isActive={activePaneIndex === paneIdx}
                      chartBg={chartBg}
                      upColor={upColor}
                      downColor={downColor}
                      favoriteSymbols={favoriteSymbols}
                      allSymbols={ALL_PAIRS}
                      syncDateRange={Boolean(layoutSync.dateRange)}
                      primaryReplayTime={replayIndex < allCandles.length ? currentCandle?.time ?? null : null}
                      drawings={drawings}
                      setDrawings={setDrawings}
                      activeDrawingTool={activeDrawingTool}
                      activeDrawingToolRef={activeDrawingToolRef}
                      setActiveDrawingTool={setActiveDrawingTool}
                      selectedDrawingId={selectedDrawingId}
                      setSelectedDrawingId={setSelectedDrawingId}
                      cursorMode={cursorMode}
                      magnetModeRef={magnetModeRef}
                      keepDrawingRef={keepDrawingRef}
                      lockState={lockState}
                      lockStateRef={lockStateRef}
                      hideState={hideState}
                      draftToolConfigRef={draftToolConfigRef}
                      tryConsumeDrawingToolQuota={tryConsumeDrawingToolQuota}
                      TEXT_TOOL_TYPES={TEXT_TOOL_TYPES}
                      formatPrice={formatPrice}
                      orderflowTools={orderflowTools}
                      onFocus={(i) => setActivePaneIndex(i)}
                      onChangeSymbol={(i, nextSym) => {
                        if (layoutSync.symbol) {
                          const found = ALL_PAIRS.find((p) => p.symbol === nextSym);
                          if (found) {
                            setSelectedCategory(found.category);
                            setSelectedPair(found);
                          }
                          setSecondaryPanes((prev) => prev.map((p) => ({ ...p, symbol: nextSym })));
                        } else {
                          setSecondaryPanes((prev) =>
                            prev.map((p, k) => (k === i - 1 ? { ...p, symbol: nextSym } : p))
                          );
                        }
                      }}
                      onChangeTimeframe={(i, nextTf) => {
                        if (layoutSync.interval) {
                          handleTimeframeChange(nextTf);
                          setSecondaryPanes((prev) => prev.map((p) => ({ ...p, timeframe: nextTf })));
                        } else {
                          setSecondaryPanes((prev) =>
                            prev.map((p, k) => (k === i - 1 ? { ...p, timeframe: nextTf } : p))
                          );
                        }
                      }}
                      onToggleFavorite={handleToggleFavoriteSymbol}
                      onMaximize={(i) => {
                        const target = secondaryPanes[i - 1];
                        if (target?.symbol) {
                          const found = ALL_PAIRS.find((p) => p.symbol === target.symbol);
                          if (found) {
                            setSelectedCategory(found.category);
                            setSelectedPair(found);
                          }
                        }
                        if (target?.timeframe) setTimeframe(target.timeframe);
                        setLayoutPresetId('1x1');
                        setActivePaneIndex(0);
                      }}
                    />
                    </BacktestErrorBoundary>
                  </div>
                </div>
              );
            })}
          </div>

          <TradingViewBottomBar
            activeRange={activeRange}
            onSelectRange={(r) => {
              setActiveRange(r);
              if (chartInstanceRef.current) {
                try {
                  chartInstanceRef.current.priceScale('right').applyOptions({ autoScale: true });
                  chartInstanceRef.current.timeScale().fitContent();
                } catch (_e) {
                  // ignore if unmounted
                }
              }
            }}
            onOpenGoToDate={() => setShowDateRangeModal(true)}
            timezone="UTC-5"
          />
        </div>

        {/* LIVE INSTITUTIONAL ORDERBOOK & TIME/SALES PANEL (when enabled on Paid Plan) */}
        {!orderflowLocked && orderflowTools.orderbook && (
          <BacktestErrorBoundary compact onRecover={() => handleToggleOrderflowTool('orderbook')}>
            <OrderbookPanel
              symbol={selectedPair.symbol}
              currentPrice={currentPrice}
              orderflowTools={orderflowTools}
              onToggleOrderflowTool={handleToggleOrderflowTool}
              onOpenOrderflowGuide={handleOpenOrderflowGuide}
              onClose={() => handleToggleOrderflowTool('orderbook')}
              isEn={isEn}
            />
          </BacktestErrorBoundary>
        )}

        <TradingViewRightSidebar
          activePanel={rightPanel}
          onSelectPanel={(p) => {
            setRightPanel(p);
            if (p === 'objects') setActiveDrawer('tools');
            else if (p === 'alerts') toast(`${tvAlerts.length} alerte(s) active(s)`);
          }}
          alertsCount={tvAlerts.length}
          orderflowActive={
            !orderflowLocked &&
            (orderflowTools.orderbook ||
              orderflowTools.volume ||
              orderflowTools.liquidityHeatmap ||
              orderflowTools.liquidityFootprint ||
              orderflowTools.volumeProfile)
          }
          onToggleOrderbook={() => handleToggleOrderflowTool('orderbook')}
        />

        {/* MY WATCHLIST / FAVORITE PAIRS SIDEBAR PANEL (works on desktop & mobile) */}
        {rightPanel === 'watchlist' && (
          <aside className="absolute top-0 right-0 sm:right-11 bottom-0 w-72 max-w-[88vw] border-l border-[#1e2b4e] bg-[#0b101d] shadow-2xl z-40 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#1e2b4e] px-3.5 py-2.5 bg-[#0d1322]">
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                <h3 className="text-xs font-black text-white">
                  {isEn ? 'My Watchlist (Favorites)' : 'Mes Paires Favorites'}
                </h3>
                <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                  {favoriteSymbols.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRightPanel(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Quick Add / Search Pair to Favorite */}
            <div className="border-b border-[#1e2b4e] p-2.5 bg-[#0d1322]/60">
              <div className="flex items-center gap-2 rounded-lg border border-[#26355c] bg-[#090d16] px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={watchlistSearch}
                  onChange={(e) => setWatchlistSearch(e.target.value)}
                  placeholder={isEn ? 'Add pair to favorites...' : 'Ajouter une paire aux favoris...'}
                  className="w-full bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none"
                />
                {watchlistSearch && (
                  <button type="button" onClick={() => setWatchlistSearch('')} className="text-slate-400 hover:text-white">
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#162038]">
              {watchlistSearch.trim() ? (
                <>
                  <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-cyan-300 bg-[#0d1322]/80">
                    {isEn ? 'Click ★ to add/remove' : 'Cliquez sur ★ pour ajouter / retirer'}
                  </div>
                  {ALL_PAIRS.filter(
                    (p) =>
                      p.symbol.toLowerCase().includes(watchlistSearch.trim().toLowerCase()) ||
                      p.label.toLowerCase().includes(watchlistSearch.trim().toLowerCase())
                  )
                    .slice(0, 25)
                    .map((p) => {
                      const starred = favoriteSymbols.some(
                        (f) => String(f).replace('/', '').toUpperCase() === p.symbol.replace('/', '').toUpperCase()
                      );
                      return (
                        <div
                          key={`wl-search-${p.symbol}`}
                          className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-[#141d34] transition"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCategory(p.category);
                              setSelectedPair(p);
                              if (layoutSync.symbol) {
                                setSecondaryPanes((prev) => prev.map((sp) => ({ ...sp, symbol: p.symbol })));
                              }
                            }}
                            className="flex-1 min-w-0 text-left"
                          >
                            <div className="text-xs font-bold text-white truncate">{p.symbol}</div>
                            <div className="text-[10px] text-slate-400 truncate">{p.label}</div>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleFavoriteSymbol(p.symbol)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-amber-400 transition shrink-0"
                          >
                            <Star className={`h-4 w-4 ${starred ? 'fill-amber-400 text-amber-400' : ''}`} />
                          </button>
                        </div>
                      );
                    })}
                </>
              ) : favoriteSymbols.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  {isEn
                    ? 'No favorite pairs yet. Search above or tap ★ next to any pair to pin it here.'
                    : 'Aucune paire favorite. Recherchez ci-dessus ou cliquez sur ★ à côté d’une paire pour l’épingler ici.'}
                </div>
              ) : (
                favoriteSymbols.map((favSym) => {
                  const p = ALL_PAIRS.find(
                    (item) => item.symbol.replace('/', '').toUpperCase() === String(favSym).replace('/', '').toUpperCase()
                  ) || { symbol: favSym, label: favSym, category: 'forex', base: 1.0 };
                  const isCurrent =
                    selectedPair.symbol.replace('/', '').toUpperCase() === p.symbol.replace('/', '').toUpperCase();
                  return (
                    <div
                      key={`wl-fav-${p.symbol}`}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 transition ${
                        isCurrent ? 'bg-cyan-500/15 border-l-2 border-cyan-400' : 'hover:bg-[#141d34]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (activeLayoutPreset.count > 1 && activePaneIndex > 0 && !layoutSync.symbol) {
                            setSecondaryPanes((prev) =>
                              prev.map((sp, k) => (k === activePaneIndex - 1 ? { ...sp, symbol: p.symbol } : sp))
                            );
                          } else {
                            setSelectedCategory(p.category);
                            setSelectedPair(p);
                            if (layoutSync.symbol) {
                              setSecondaryPanes((prev) => prev.map((sp) => ({ ...sp, symbol: p.symbol })));
                            }
                          }
                        }}
                        className="flex flex-1 items-center gap-2.5 min-w-0 text-left"
                      >
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600/25 border border-indigo-500/40 text-[10px] font-black text-cyan-300 shrink-0">
                          {p.symbol.slice(0, 3).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate">{p.symbol}</div>
                          <div className="text-[10px] text-slate-400 truncate">{p.label}</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleFavoriteSymbol(p.symbol)}
                        className="rounded-lg p-1.5 text-amber-400 hover:bg-rose-500/15 hover:text-rose-400 transition shrink-0"
                        title={isEn ? 'Remove from favorites' : 'Retirer des favoris'}
                      >
                        <Star className="h-3.5 w-3.5 fill-current" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}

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
          <aside className="absolute bottom-16 left-16 w-52 border border-gray-800 bg-[#0d1322] rounded-xl shadow-2xl z-30 p-2 space-y-1 animate-fadeIn">
            <span className="text-[10px] uppercase font-bold text-gray-400 block px-2 py-1">
              Vitesse de Replay
            </span>
            {[0.2, 0.5, 1, 2, 3, 5, 8, 10, 15].map((s) => (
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
                {s}x{' '}
                {s === 1
                  ? '(Normal 1s)'
                  : s < 1
                  ? `(Lent ${1 / s}s)`
                  : s === 15
                  ? '(Turbo Max 15 bougies/s)'
                  : s >= 8
                  ? `(Ultra Rapide ${s} bougies/s)`
                  : `(Rapide ${s} bougies/s)`}
              </button>
            ))}
          </aside>
        )}

        {/* SAVED STRATEGIES DRAWER (Free Plan: max 1 saved strategy; Paid: unlimited) */}
        {activeDrawer === 'strategies' && (
          <aside className="absolute top-12 right-2 sm:right-4 w-[calc(100vw-1rem)] sm:w-96 border border-gray-800 bg-[#0d1322] rounded-2xl shadow-2xl z-30 p-4 space-y-4 animate-fadeIn max-h-[82vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-800 pb-2.5">
              <div className="flex items-center gap-2">
                <Bookmark className="h-4 w-4 text-emerald-400" />
                <span className="font-bold text-xs text-white uppercase tracking-wider">
                  Stratégies Enregistrées
                </span>
                {isFreePlan && (
                  <span className="rounded-full bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    {personalStrategies.length}/1 max
                  </span>
                )}
              </div>
              <button
                onClick={() => setActiveDrawer(null)}
                className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-gray-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBacktestStrategy} className="space-y-2.5">
              <input
                type="text"
                placeholder="Nom de la stratégie (ex: SMC London OB)"
                value={strategyForm.name}
                onChange={(e) => setStrategyForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full rounded-xl border border-gray-700 bg-gray-900 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
              />
              <textarea
                rows={3}
                placeholder="Règles d’entrée, invalidation, gestion du risque..."
                value={strategyForm.rules}
                onChange={(e) => setStrategyForm((p) => ({ ...p, rules: e.target.value }))}
                className="w-full rounded-xl border border-gray-700 bg-gray-900 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
              />
              <Button type="submit" loading={savingStrategy} className="w-full py-2 text-xs font-bold">
                Enregistrer cette stratégie
              </Button>
            </form>

            <div className="space-y-2 pt-2 border-t border-gray-800">
              <span className="text-[10px] uppercase font-bold text-gray-400 block">
                Mes stratégies ({personalStrategies.length})
              </span>
              {personalStrategies.length === 0 ? (
                <p className="text-xs text-gray-500">Aucune stratégie personnelle enregistrée.</p>
              ) : (
                personalStrategies.map((strat) => (
                  <div
                    key={strat._id}
                    className="rounded-xl border border-gray-800 bg-gray-900/80 p-3 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{strat.name}</p>
                      {Array.isArray(strat.rules) && strat.rules.length > 0 && (
                        <p className="mt-1 text-[11px] text-gray-400 line-clamp-2">{strat.rules.join(' · ')}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteBacktestStrategy(strat._id)}
                      className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15 transition shrink-0"
                      title="Supprimer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}

        {/* INTERACTIVE ORDERFLOW & LIQUIDITY USER GUIDE MODAL */}
        <OrderflowGuideModal
          open={Boolean(orderflowGuideTab)}
          initialTab={orderflowGuideTab || 'overview'}
          onClose={() => setOrderflowGuideTab(null)}
          orderflowTools={orderflowTools}
          onToggleOrderflowTool={handleToggleOrderflowTool}
          orderflowLocked={orderflowLocked}
          isEn={isEn}
        />

        {/* UPGRADE MODAL WHEN FREE PLAN QUOTA OR PRO TOOL GATE IS REACHED */}
        {upgradeModal && (
          <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-xl">
              <UpgradeGate
                compact
                featurePath="/dashboard/backtesting"
                title={upgradeModal.title}
                reason={upgradeModal.reason}
                onClose={() => setUpgradeModal(null)}
              />
            </div>
          </div>
        )}

        {/* GUEST AUTH MODAL (shown when a visitor interacts with Backtesting from a shared link) */}
        {guestAuthModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-cyan-500/40 bg-[#0d1428] p-6 text-slate-100 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-black uppercase text-emerald-300">
                    Inscription directe au Plan Gratuit
                  </span>
                  <h3 className="mt-2 text-lg font-black text-white">
                    Connectez-vous pour utiliser {guestAuthModal}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setGuestAuthModal(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Inscrivez-vous directement sur le <strong>Plan Gratuit</strong> (vous pourrez passer à un plan payant plus tard à tout moment) pour utiliser le Replay historique ×15, tracer vos zones, enregistrer vos stratégies et passer vos ordres de backtesting.
              </p>
              <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
                <Link
                  to={`/register?plan=free&source=share&redirect=${guestRedirectQuery}${guestRefQuery}`}
                  onClick={() => savePostAuthRedirect('/dashboard/backtesting')}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-400 px-4 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:brightness-110 transition"
                >
                  S’inscrire au Plan Gratuit
                </Link>
                <Link
                  to={`/login?redirect=${guestRedirectQuery}`}
                  onClick={() => savePostAuthRedirect('/dashboard/backtesting')}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:border-cyan-500/50 transition"
                >
                  Se connecter
                </Link>
              </div>
            </div>
          </div>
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
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 animate-fadeIn"
          onClick={() => setShowDateRangeModal(false)}
        >
          <div
            className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-2xl border border-gray-800 bg-[#0d1322] p-4 sm:p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-brand-400" />
                <h3 className="font-bold text-sm text-white">
                  {isEn ? 'Backtest Start Date (Auto Cut)' : 'Date de Début du Backtest (Cut Automatique)'}
                </h3>
              </div>
              <button onClick={() => setShowDateRangeModal(false)} className="text-gray-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-gray-400 leading-relaxed">
              {isEn
                ? 'Select the year, month, and day (or tap a preset): the chart cuts automatically at that exact date so you can press Replay immediately.'
                : 'Choisissez l’année, le mois et le jour : le graphique est coupé automatiquement et immédiatement à cette date pour lancer votre backtesting.'}
            </p>

            {/* Year / Month / Day Auto-Cut Selectors */}
            {(() => {
              const curYear = new Date().getUTCFullYear();
              const [selY, selM, selD] = (modalStartDate || startDate || '2025-01-01').split('-').map(Number);
              const years = Array.from({ length: curYear - 2000 + 1 }, (_, i) => curYear - i);
              const monthNames = isEn
                ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
                : ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
              const maxDay = new Date(Date.UTC(selY, selM, 0)).getUTCDate();
              const days = Array.from({ length: maxDay }, (_, i) => i + 1);
              return (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">
                      {isEn ? 'Year' : 'Année'}
                    </label>
                    <select
                      value={selY}
                      onChange={(e) => handleYmdPartChange('year', e.target.value)}
                      className="w-full rounded-xl border border-gray-700 bg-gray-800 px-2.5 py-2 text-xs font-bold text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
                    >
                      {years.map((y) => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">
                      {isEn ? 'Month' : 'Mois'}
                    </label>
                    <select
                      value={selM}
                      onChange={(e) => handleYmdPartChange('month', e.target.value)}
                      className="w-full rounded-xl border border-gray-700 bg-gray-800 px-2 py-2 text-xs font-bold text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
                    >
                      {monthNames.map((label, idx) => (
                        <option key={idx + 1} value={idx + 1}>{label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">
                      {isEn ? 'Day' : 'Jour'}
                    </label>
                    <select
                      value={selD}
                      onChange={(e) => handleYmdPartChange('day', e.target.value)}
                      className="w-full rounded-xl border border-gray-700 bg-gray-800 px-2.5 py-2 text-xs font-bold text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
                    >
                      {days.map((d) => (
                        <option key={d} value={d}>{String(d).padStart(2, '0')}</option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })()}

            {/* Direct Calendar Input (auto-cuts & closes immediately when chosen) */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">
                {isEn ? 'Or pick from calendar' : 'Ou choisir sur le calendrier'}
              </label>
              <input
                type="date"
                min="2000-01-01"
                max={new Date().toISOString().slice(0, 10)}
                value={modalStartDate}
                onChange={(e) => handleApplyDateRange(e.target.value, { closeModal: true })}
                className="w-full rounded-xl border border-gray-700 bg-gray-800 px-3 py-2 text-sm font-mono font-bold text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>

            {/* Quick Start Date Presets (auto-cut immediately on tap) */}
            <div className="space-y-1.5">
              <span className="text-[10px] uppercase font-bold text-gray-500">
                {isEn ? 'Quick Start Presets (instant cut):' : 'Dates rapides (coupe immédiate) :'}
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
                      let target = p.fixedDate;
                      if (!target) {
                        const past = new Date();
                        past.setDate(past.getDate() - p.days);
                        target = past.toISOString().slice(0, 10);
                      }
                      handleApplyDateRange(target, { closeModal: true });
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
                {isEn ? 'Close' : 'Fermer'}
              </button>
              <button
                onClick={() => handleApplyDateRange(modalStartDate, { closeModal: true })}
                className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold text-white shadow-lg shadow-brand-600/30 transition"
              >
                {isEn ? 'Cut & Start Replay' : 'Couper & Démarrer'}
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
        onShareAnalysis={handleShareAnalysis}
        onCopyPrice={handleCopyPrice}
        onPasteDrawing={(priceNum) => {
          if (!copiedDrawing) {
            toast(isEn ? 'No drawing copied (use Ctrl+C or Copy on a drawing)' : 'Aucun tracé copié (utilisez Ctrl+C ou Copy sur un tracé)');
            return;
          }
          if (!tryConsumeDrawingToolQuota()) return;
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

      {/* Share Analysis Modal (displays real chart photo preview + copyable/WhatsApp/Telegram link) */}
      {shareAnalysisModal && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShareAnalysisModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-cyan-500/35 bg-[#0d1322] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Share2 className="h-4 w-4 text-cyan-400" />
                <h3 className="text-sm font-black text-white">
                  {isEn ? 'Share Your Chart Analysis' : 'Partager votre analyse graphique'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShareAnalysisModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {shareAnalysisModal.imageUrl && (
              <div className="mt-3 overflow-hidden rounded-xl border border-slate-700/80 bg-slate-950">
                <img
                  src={shareAnalysisModal.imageUrl}
                  alt={`${shareAnalysisModal.symbol} ${shareAnalysisModal.timeframe}`}
                  className="w-full h-auto max-h-56 object-contain"
                />
              </div>
            )}

            <p className="mt-3 text-xs text-slate-300 leading-relaxed">
              {isEn
                ? `Anyone clicking this link will see your ${shareAnalysisModal.symbol} (${String(shareAnalysisModal.timeframe).toUpperCase()}) chart with all ${shareAnalysisModal.drawingsCount} drawn analyses — and social previews display this photo!`
                : `Toute personne qui clique sur ce lien verra votre graphique ${shareAnalysisModal.symbol} (${String(shareAnalysisModal.timeframe).toUpperCase()}) avec vos ${shareAnalysisModal.drawingsCount} tracés — et l'aperçu du lien affichera directement cette photo !`}
            </p>

            <div className="mt-3 flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareAnalysisModal.shareUrl || ''}
                onFocus={(e) => e.target.select()}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-mono text-cyan-300 outline-none"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(shareAnalysisModal.shareUrl);
                    toast.success(isEn ? 'Link copied!' : 'Lien copié !');
                  } catch {
                    toast.error(isEn ? 'Unable to copy link' : 'Impossible de copier le lien');
                  }
                }}
                className="rounded-xl bg-cyan-500 hover:bg-cyan-400 px-3.5 py-2 text-xs font-black text-slate-950 transition shrink-0"
              >
                {isEn ? 'Copy' : 'Copier'}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  (isEn
                    ? `Check out my live ${shareAnalysisModal.symbol} (${String(shareAnalysisModal.timeframe).toUpperCase()}) analysis on AIScanner: `
                    : `Regarde mon analyse ${shareAnalysisModal.symbol} (${String(shareAnalysisModal.timeframe).toUpperCase()}) en direct sur AIScanner : `) +
                    shareAnalysisModal.shareUrl
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 text-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-bold text-white transition"
              >
                WhatsApp
              </a>
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(shareAnalysisModal.shareUrl)}&text=${encodeURIComponent(
                  isEn
                    ? `My ${shareAnalysisModal.symbol} (${String(shareAnalysisModal.timeframe).toUpperCase()}) chart analysis on AIScanner`
                    : `Mon analyse graphique ${shareAnalysisModal.symbol} (${String(shareAnalysisModal.timeframe).toUpperCase()}) sur AIScanner`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 text-center rounded-xl bg-sky-600 hover:bg-sky-500 px-3 py-2 text-xs font-bold text-white transition"
              >
                Telegram
              </a>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <button
                  type="button"
                  onClick={() => {
                    navigator
                      .share({
                        title: `AIScanner — ${shareAnalysisModal.symbol} (${String(shareAnalysisModal.timeframe).toUpperCase()})`,
                        url: shareAnalysisModal.shareUrl,
                      })
                      .catch(() => {});
                  }}
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-100 transition"
                >
                  {isEn ? 'More...' : 'Plus...'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
