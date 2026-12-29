import { useState, useMemo, useRef, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  Search,
  CandlestickChart,
  Plus,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Sliders,
  AlarmClock,
  Rewind,
  Undo2,
  Redo2,
  LayoutTemplate,
  Settings,
  Maximize2,
  Minimize2,
  Camera,
  Lightbulb,
  X,
  Gauge,
  Sun,
  Newspaper,
  Users,
  Copy,
  Pencil,
  Download,
  FolderOpen,
  Sparkles,
  ArrowRight,
  Check,
  TrendingUp,
  TrendingDown,
  Bell,
  Trash2,
  BarChart2,
  Layers,
  Calendar,
  Star,
  Save,
  Lock,
  HelpCircle,
} from 'lucide-react';
import {
  DATA_PROVIDERS,
  TV_RECENT_SYMBOLS,
  TV_TIMEFRAME_GROUPS,
  TV_CHART_TYPES,
  TV_INDICATORS_LIST,
  TV_BROKERS,
  getProviderRowsForSymbol,
} from './tradingViewConstants.js';
import TradingViewSettingsModal from './TradingViewSettingsModal.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import {
  LAYOUT_GRID_ROWS,
  getLayoutPresetById,
  formatRelativeTime,
} from '../../utils/chartLayouts.js';

function LayoutGridThumb({ preset, active = false, size = 22 }) {
  const rects = preset?.rects || [[0, 0, 100, 100]];
  const strokeColor = active ? '#10b981' : 'currentColor';
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className="shrink-0">
      {rects.map(([x, y, w, h], idx) => (
        <rect
          key={idx}
          x={x + 4}
          y={y + 4}
          width={Math.max(4, w - 8)}
          height={Math.max(4, h - 8)}
          rx="6"
          fill={active ? 'rgba(16, 185, 129, 0.14)' : 'transparent'}
          stroke={strokeColor}
          strokeWidth="7"
        />
      ))}
    </svg>
  );
}

export default function TradingViewNavbar({
  mode = 'chart', // 'backtesting' | 'chart'
  symbol = 'EURUSD',
  symbolLabel = '',
  provider = 'OANDA',
  onSelectSymbol,
  onCompareSymbol,
  timeframe = '1h',
  onSelectTimeframe,
  chartType = 'candlestick',
  onSelectChartType,
  activeIndicators = {},
  onToggleIndicator,
  onApplyIndicatorTemplate,
  alerts = [],
  onCreateAlert,
  onDeleteAlert,
  isReplayActive = false,
  onToggleReplay,
  startDate = '',
  onOpenStartDate,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  tvSettings,
  onApplySettings,
  isFullscreen = false,
  onToggleFullscreen,
  onTakeSnapshot,
  candles = [],
  currentPrice = 0,
  onSelectBroker,
  activeBroker = 'aiscanner_paper',
  onOpenOrderPanel,
  favoriteSymbols = [],
  onToggleFavorite,
  layoutPresetId = '1x1',
  onSelectLayoutPreset,
  layoutSync = { symbol: false, interval: false, dateRange: false, crosshair: false },
  onToggleLayoutSync,
  activeLayoutName = 'My Layout',
  activeLayoutSavedAt = null,
  savedLayouts = [],
  onSaveLayout,
  onSaveLayoutAs,
  onLoadLayout,
  onDeleteSavedLayout,
  orderflowTools = {},
  onToggleOrderflowTool,
  orderflowLocked = false,
  onOpenOrderflowGuide,
  rightSlot = null,
}) {
  const { lang } = useLanguage();
  const isEn = lang === 'en';
  const isBacktesting = mode === 'backtesting';
  const [openMenu, setOpenMenu] = useState(null); // 'symbol' | 'switchData' | 'compare' | 'timeframe' | 'chartType' | 'indicators' | 'alert' | 'layoutGrid' | 'layoutMenu' | 'quickSearch' | 'settings' | 'shareIdea' | 'trade'
  const [analysisModal, setAnalysisModal] = useState(null); // null | 'technicals' | 'seasonals' | 'news' | 'community'
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsInput, setSaveAsInput] = useState('');
  const [loadLayoutModalOpen, setLoadLayoutModalOpen] = useState(false);

  // Symbol Search state
  const [symQuery, setSymQuery] = useState('');
  const [symCategory, setSymCategory] = useState('All');
  const [symSourceFilter, setSymSourceFilter] = useState('All sources');

  // Compare state
  const [compareQuery, setCompareQuery] = useState('');

  // Timeframe state
  const [customTfValue, setCustomTfValue] = useState('');
  const [showCustomTfInput, setShowCustomTfInput] = useState(false);
  const [collapsedTfGroups, setCollapsedTfGroups] = useState({});

  // Indicators state
  const [indTab, setIndTab] = useState('indicators');
  const [indSearch, setIndSearch] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [savedTemplates, setSavedTemplates] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('tv_indicator_templates') || '[]');
    } catch {
      return [];
    }
  });

  // Alert state
  const [alertPrompt, setAlertPrompt] = useState('');
  const [manualAlertMode, setManualAlertMode] = useState(false);
  const [manualAlertPrice, setManualAlertPrice] = useState('');
  const [manualAlertCondition, setManualAlertCondition] = useState('crossing');

  // Layout state
  const [layoutName, setLayoutName] = useState(() => localStorage.getItem('tv_layout_name') || 'Anonyme');
  const [autosave, setAutosave] = useState(true);
  const [shareLayout, setShareLayout] = useState(false);
  const [recentLayouts, setRecentLayouts] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('tv_recent_layouts') || '[]');
      return stored.length > 0 ? stored : [{ name: 'Anonyme', info: `${symbol}, ${timeframe}` }];
    } catch {
      return [{ name: 'Anonyme', info: `${symbol}, ${timeframe}` }];
    }
  });
  const [renameMode, setRenameMode] = useState(false);
  const [renameInput, setRenameInput] = useState('');

  // Quick search state
  const [quickQuery, setQuickQuery] = useState('');

  // Share Idea state
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaDirection, setIdeaDirection] = useState('LONG');
  const [ideaNotes, setIdeaNotes] = useState('');
  const [communityIdeas, setCommunityIdeas] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('tv_community_ideas') || '[]');
    } catch {
      return [];
    }
  });

  const navRef = useRef(null);
  const scrollStripRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollIndicators = () => {
    const el = scrollStripRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScroll - el.scrollLeft > 4);
  };

  useEffect(() => {
    const el = scrollStripRef.current;
    if (!el) return undefined;
    updateScrollIndicators();
    const raf = requestAnimationFrame(updateScrollIndicators);
    window.addEventListener('resize', updateScrollIndicators);
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateScrollIndicators);
      ro.observe(el);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateScrollIndicators);
      ro?.disconnect();
    };
  }, [symbol, timeframe, isBacktesting, activeLayoutName, favoriteSymbols?.length]);

  const scrollHeaderBy = (delta) => {
    const el = scrollStripRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleHeaderWheel = (e) => {
    const el = scrollStripRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 2) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
      updateScrollIndicators();
    }
  };

  // Close dropdowns on outside click
  useEffect(() => {
    const handleOutside = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) {
        if (
          ['switchData', 'timeframe', 'chartType', 'indicators', 'alert', 'layout', 'layoutGrid', 'layoutMenu'].includes(
            openMenu
          )
        ) {
          setOpenMenu(null);
        }
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openMenu]);

  // Ctrl+S shortcut for Save Layout
  useEffect(() => {
    const handleKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (typeof onSaveLayout === 'function') {
          onSaveLayout();
        } else {
          localStorage.setItem('tv_layout_name', layoutName);
          toast.success(`Layout "${layoutName}" sauvegardé`);
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [layoutName, onSaveLayout]);

  const cleanSymbol = (symbol || 'EURUSD').replace('/', '').toUpperCase();

  const tfDisplay = useMemo(() => {
    const raw = String(timeframe || '1h').toUpperCase();
    if (raw === 'W1' || raw === '1W') return 'W';
    if (raw === 'D1' || raw === '1D') return 'D';
    if (raw === 'MN' || raw === '1M_MO') return 'M';
    if (raw === 'H1' || raw === '1H') return '1h';
    if (raw === 'H4' || raw === '4H') return '4h';
    return timeframe;
  }, [timeframe]);

  const providerRows = useMemo(() => {
    const baseTarget = symQuery.trim() ? symQuery.trim().toUpperCase() : cleanSymbol;
    const rows = getProviderRowsForSymbol(baseTarget, symbolLabel);
    return rows.filter((r) => {
      if (symSourceFilter !== 'All sources' && r.provider !== symSourceFilter) return false;
      return true;
    });
  }, [symQuery, cleanSymbol, symbolLabel, symSourceFilter]);

  const normalizedFavSet = useMemo(
    () => new Set((favoriteSymbols || []).map((f) => String(f).replace('/', '').toUpperCase())),
    [favoriteSymbols]
  );

  const isSymbolFavorited = (sym) => normalizedFavSet.has(String(sym || '').replace('/', '').toUpperCase());

  const filteredCatalog = useMemo(() => {
    const q = symQuery.trim().toLowerCase();
    return TV_RECENT_SYMBOLS.filter((s) => {
      if (symCategory === 'Favorites') {
        if (!normalizedFavSet.has(String(s.symbol).replace('/', '').toUpperCase())) return false;
      } else if (symCategory !== 'All' && s.category !== symCategory.toUpperCase()) {
        return false;
      }
      if (symSourceFilter !== 'All sources' && s.provider !== symSourceFilter) return false;
      if (!q) return true;
      return s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q);
    });
  }, [symQuery, symCategory, symSourceFilter, normalizedFavSet]);

  const activePreset = useMemo(() => getLayoutPresetById(layoutPresetId), [layoutPresetId]);

  const handleDownloadChartData = () => {
    if (!candles || candles.length === 0) {
      toast.error('Aucune donnée de bougie à exporter');
      return;
    }
    const header = 'time,open,high,low,close,volume\n';
    const rows = candles
      .map(
        (c) =>
          `${new Date((c.time || 0) * 1000).toISOString()},${c.open},${c.high},${c.low},${c.close},${c.volume || 0}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cleanSymbol}_${timeframe}_data.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Données exportées (${candles.length} bougies)`);
    setOpenMenu(null);
  };

  const handleSaveIndicatorTemplate = () => {
    const name = templateName.trim() || `Template ${savedTemplates.length + 1}`;
    const next = [...savedTemplates, { id: Date.now(), name, indicators: { ...activeIndicators } }];
    setSavedTemplates(next);
    localStorage.setItem('tv_indicator_templates', JSON.stringify(next));
    setTemplateName('');
    toast.success(`Template "${name}" enregistré`);
    setOpenMenu(null);
  };

  const handleQuickAlert = (text) => {
    const priceNum = Number(currentPrice) || 1.0;
    onCreateAlert?.({
      id: Date.now(),
      symbol: cleanSymbol,
      condition: 'crossing',
      price: priceNum,
      message: text,
      createdAt: new Date().toISOString(),
    });
    toast.success(`Alerte créée : ${text}`);
    setAlertPrompt('');
    setOpenMenu(null);
  };

  const handleManualAlertSubmit = (e) => {
    e.preventDefault();
    const p = parseFloat(manualAlertPrice || currentPrice);
    if (!p || Number.isNaN(p)) {
      toast.error('Prix invalide');
      return;
    }
    onCreateAlert?.({
      id: Date.now(),
      symbol: cleanSymbol,
      condition: manualAlertCondition,
      price: p,
      message: `${cleanSymbol} ${manualAlertCondition} ${p}`,
      createdAt: new Date().toISOString(),
    });
    toast.success(`Alerte ${cleanSymbol} @ ${p} activée`);
    setManualAlertMode(false);
    setManualAlertPrice('');
    setOpenMenu(null);
  };

  const handlePublishIdea = (e) => {
    e.preventDefault();
    if (!ideaTitle.trim()) {
      toast.error('Veuillez entrer un titre pour votre idée');
      return;
    }
    const newIdea = {
      id: Date.now(),
      symbol: cleanSymbol,
      timeframe: tfDisplay,
      direction: ideaDirection,
      title: ideaTitle.trim(),
      notes: ideaNotes.trim(),
      price: currentPrice,
      createdAt: new Date().toLocaleString('fr-FR'),
    };
    const next = [newIdea, ...communityIdeas].slice(0, 30);
    setCommunityIdeas(next);
    localStorage.setItem('tv_community_ideas', JSON.stringify(next));
    setIdeaTitle('');
    setIdeaNotes('');
    setOpenMenu(null);
    toast.success('Idée publiée dans la communauté !');
  };

  // Technicals calculation from live candles
  const technicalsSummary = useMemo(() => {
    if (!candles || candles.length < 15) {
      return { buy: 10, neutral: 6, sell: 4, verdict: 'Buy', rsi: 54.2, ema20: currentPrice };
    }
    const closes = candles.slice(-50).map((c) => Number(c.close));
    const last = closes[closes.length - 1];
    const prev = closes[closes.length - 2] || last;
    const avg20 = closes.slice(-20).reduce((a, b) => a + b, 0) / Math.min(20, closes.length);
    const avg50 = closes.reduce((a, b) => a + b, 0) / closes.length;
    let gains = 0;
    let losses = 0;
    for (let i = Math.max(1, closes.length - 14); i < closes.length; i++) {
      const diff = closes[i] - closes[i - 1];
      if (diff >= 0) gains += diff;
      else losses -= diff;
    }
    const rs = losses === 0 ? 100 : gains / losses;
    const rsi = Number((100 - 100 / (1 + rs)).toFixed(1));
    const bullish = last > avg20 && last > avg50;
    const buy = bullish ? 15 : last > prev ? 10 : 5;
    const sell = bullish ? 4 : last < prev ? 14 : 9;
    const neutral = 26 - buy - sell;
    const verdict = buy > sell + 2 ? 'Strong Buy' : buy > sell ? 'Buy' : sell > buy + 2 ? 'Strong Sell' : 'Neutral';
    return { buy, neutral, sell, verdict, rsi, ema20: avg20 };
  }, [candles, currentPrice]);

  const showProviderSection =
    symCategory === 'All' ||
    (symQuery.trim().length > 0 && symQuery.trim().toUpperCase() === cleanSymbol);

  const CATEGORY_DISPLAY_LABELS = {
    Favorites: isEn ? 'My Favorite Pairs' : 'Mes Paires Favorites',
    All: isEn ? 'All Pairs & Markets' : 'Toutes les Paires & Marchés',
    Forex: isEn ? 'Forex Pairs (Majors, Minors & Exotics)' : 'Paires Forex (Majeures, Mineures & Exotiques)',
    Index: isEn ? 'Global Stock Indices' : 'Indices Boursiers Mondiaux',
    Commodity: isEn ? 'Metals & Commodities' : 'Métaux & Matières Premières',
    Crypto: isEn ? 'Cryptocurrencies' : 'Crypto-Monnaies',
    Synthetic: isEn ? 'Synthetic Indices (Deriv)' : 'Indices Synthétiques (Deriv)',
  };

  return (
    <div
      ref={navRef}
      className={`relative shrink-0 w-full min-h-[44px] flex items-center border-b border-[#1e2b4e] bg-[#0d1322] text-xs text-slate-200 select-none ${
        openMenu || analysisModal ? 'z-[120]' : 'z-40'
      }`}
    >
      {/* Left scroll button (appears automatically when scrolled right) */}
      {canScrollLeft && (
        <button
          type="button"
          onClick={() => scrollHeaderBy(-180)}
          aria-label={isEn ? 'Scroll toolbar left' : 'Défiler la barre vers la gauche'}
          className="absolute left-0 top-0 bottom-0 z-20 flex items-center justify-center w-7 bg-gradient-to-r from-[#0d1322] via-[#0d1322]/95 to-transparent text-cyan-300 hover:text-white transition"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      )}

      {/* UNIFIED HORIZONTALLY SCROLLABLE HEADER (smooth touch swipe left <-> right on mobile & PC wheel/arrows) */}
      <div
        ref={scrollStripRef}
        onScroll={updateScrollIndicators}
        onWheel={handleHeaderWheel}
        className="flex flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto overflow-y-hidden touch-pan-x min-w-0 px-2 sm:px-3 py-1.5"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none', WebkitOverflowScrolling: 'touch' }}
      >
        {/* 1. PAIR PILL + FAVORITE STAR + SWITCH DATA ICON */}
        <div className="flex items-center rounded-full bg-[#161f38] border border-[#26355c] p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'symbol' ? null : 'symbol')}
            className="flex items-center gap-1.5 rounded-full px-2 sm:px-2.5 py-1 font-extrabold text-white hover:bg-[#1f2b4d] transition whitespace-nowrap shrink-0"
            title={lang === 'en' ? 'Change pair / View providers' : 'Changer de paire / Voir les fournisseurs'}
          >
            <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span className="tracking-wide text-[11px] sm:text-xs">{cleanSymbol}</span>
            <span className="hidden md:inline text-[10px] font-semibold text-slate-400 shrink-0">
              {provider}
            </span>
          </button>
          {onToggleFavorite && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(symbol);
              }}
              className="flex items-center justify-center rounded-full p-1 text-slate-400 hover:text-amber-400 transition shrink-0"
              title={
                isSymbolFavorited(symbol)
                  ? isEn
                    ? 'Remove from favorites'
                    : 'Retirer des favoris'
                  : isEn
                  ? 'Add to favorites'
                  : 'Ajouter aux favoris'
              }
            >
              <Star
                className={`h-3.5 w-3.5 ${
                  isSymbolFavorited(symbol) ? 'fill-amber-400 text-amber-400' : ''
                }`}
              />
            </button>
          )}
          <div className="h-4 w-[1px] bg-[#26355c] shrink-0" />
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'switchData' ? null : 'switchData')}
            className={`flex items-center justify-center rounded-full p-1.5 transition shrink-0 ${
              openMenu === 'switchData' || analysisModal
                ? 'bg-indigo-600 text-white'
                : 'text-slate-300 hover:bg-[#1f2b4d] hover:text-white'
            }`}
            title="Switch data (Chart, Technicals, Seasonals, News, Community)"
          >
            <CandlestickChart className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 2. TIMEFRAME SELECTOR */}
        <button
          type="button"
          onClick={() => setOpenMenu(openMenu === 'timeframe' ? null : 'timeframe')}
          className={`flex items-center gap-0.5 rounded-lg border px-2 py-1 font-extrabold text-[11px] sm:text-xs shrink-0 whitespace-nowrap transition ${
            openMenu === 'timeframe'
              ? 'border-cyan-400 bg-cyan-500/25 text-white'
              : 'border-cyan-500/45 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 hover:text-white'
          }`}
          title={lang === 'en' ? 'Change Timeframe (M1, M5, M15, H1, H4, D1...)' : 'Changer le Timeframe (M1, M5, M15, H1, H4, D1...)'}
        >
          <span>{tfDisplay}</span>
          <ChevronDown className="h-3 w-3 text-cyan-300" />
        </button>

        {/* 3. PLUS (+) COMPARE / ADD SYMBOL */}
        <button
          type="button"
          onClick={() => setOpenMenu(openMenu === 'compare' ? null : 'compare')}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#26355c] bg-[#161f38] text-slate-200 hover:bg-[#1f2b4d] hover:text-white transition"
          title={lang === 'en' ? 'Compare or add symbol' : 'Comparer ou ajouter un symbole'}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <div className="h-4 w-[1px] bg-[#1e2b4e] shrink-0 mx-0.5" />

        {/* 4. CANDLE / CHART TYPE SELECTOR */}
        <button
          type="button"
          onClick={() => setOpenMenu(openMenu === 'chartType' ? null : 'chartType')}
          className={`flex items-center gap-1 rounded-lg px-2 py-1 shrink-0 transition ${
            openMenu === 'chartType'
              ? 'bg-[#1f2b4d] text-white'
              : 'text-slate-300 hover:bg-[#161f38] hover:text-white'
          }`}
          title="Style de bougies / graphique"
        >
          <CandlestickChart className="h-4 w-4" />
        </button>

        <div className="h-4 w-[1px] bg-[#1e2b4e] shrink-0 mx-0.5" />

        {/* 5. INDICATORS + TEMPLATE DROPDOWN */}
        <button
          type="button"
          onClick={() => setOpenMenu(openMenu === 'indicators' ? null : 'indicators')}
          className={`flex items-center gap-1.5 rounded-lg px-2 py-1 font-semibold shrink-0 whitespace-nowrap transition ${
            openMenu === 'indicators'
              ? 'bg-[#1f2b4d] text-white'
              : 'text-slate-200 hover:bg-[#161f38] hover:text-white'
          }`}
          title="Indicators & Templates"
        >
          <Sliders className="h-3.5 w-3.5 text-indigo-400" />
          <span>Indicators</span>
          <ChevronDown className="h-3 w-3 text-slate-400" />
        </button>

        {/* 6. ALERT ICON */}
        <button
          type="button"
          onClick={() => setOpenMenu(openMenu === 'alert' ? null : 'alert')}
          className={`flex items-center gap-1.5 rounded-lg px-2 py-1 font-semibold shrink-0 whitespace-nowrap transition relative ${
            openMenu === 'alert'
              ? 'bg-[#1f2b4d] text-white'
              : 'text-slate-200 hover:bg-[#161f38] hover:text-white'
          }`}
          title="Créer une alerte"
        >
          <AlarmClock className="h-3.5 w-3.5 text-amber-400" />
          <span>Alert</span>
          {alerts.length > 0 && (
            <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-black text-slate-950">
              {alerts.length}
            </span>
          )}
        </button>

        {/* 7. REPLAY & START DATE BUTTONS (UNIQUEMENT SUR BACKTESTING) */}
        {isBacktesting && (
          <>
            <button
              type="button"
              onClick={onToggleReplay}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold shrink-0 whitespace-nowrap transition ${
                isReplayActive
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/30'
                  : 'text-slate-200 hover:bg-[#161f38] hover:text-white'
              }`}
              title="Bar Replay (Couper / Rejouer le marché)"
            >
              <Rewind className="h-3.5 w-3.5" />
              <span>Replay</span>
            </button>
            {onOpenStartDate && (
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onOpenStartDate();
                }}
                className="flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2 py-1 font-semibold text-cyan-300 hover:bg-cyan-500/20 shrink-0 whitespace-nowrap transition"
                title="Date de début du Backtest (Couper automatiquement)"
              >
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                <span>{startDate ? `Date (${startDate})` : 'Date début'}</span>
              </button>
            )}
          </>
        )}

        {/* 8. UNDO / REDO ARROWS (UNIQUEMENT SUR BACKTESTING) */}
        {isBacktesting && (
          <>
            <div className="h-4 w-[1px] bg-[#1e2b4e] shrink-0 mx-0.5" />
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className="p-1.5 rounded-lg text-slate-300 hover:bg-[#161f38] hover:text-white disabled:opacity-35 transition shrink-0"
              title="Annuler (Undo)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              className="p-1.5 rounded-lg text-slate-300 hover:bg-[#161f38] hover:text-white disabled:opacity-35 transition shrink-0"
              title="Rétablir (Redo)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        <div className="h-4 w-[1px] bg-[#1e2b4e] shrink-0 mx-0.5" />

        {/* 9. MY LAYOUT CONTROL */}
        {(onSelectLayoutPreset || onSaveLayout) && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'layoutGrid' ? null : 'layoutGrid')}
              className={`flex items-center justify-center rounded-lg border p-1 transition shrink-0 ${
                openMenu === 'layoutGrid' || activePreset.count > 1
                  ? 'border-emerald-500/80 bg-emerald-500/20 text-emerald-300 shadow-[0_0_8px_rgba(16,185,129,0.2)]'
                  : 'border-[#2b3c66] bg-[#161f38] text-slate-100 hover:border-emerald-500/50 hover:bg-[#1f2b4d] hover:text-white'
              }`}
              title={isEn ? 'Select chart layout grid (1 to 16 charts)' : 'Choisir la grille multi-graphiques (1 à 16 graphiques)'}
              aria-label="Select chart layout grid"
            >
              <LayoutGridThumb preset={activePreset} active={openMenu === 'layoutGrid' || activePreset.count > 1} size={18} />
            </button>
            <button
              type="button"
              onClick={() => {
                setSaveAsOpen(false);
                setOpenMenu(openMenu === 'layoutMenu' ? null : 'layoutMenu');
              }}
              className={`flex items-center gap-1 rounded-lg border px-2 py-1 font-bold shrink-0 whitespace-nowrap transition ${
                openMenu === 'layoutMenu'
                  ? 'border-emerald-500/70 bg-[#1f2b4d] text-white'
                  : 'border-[#26355c] bg-[#131b30] text-slate-100 hover:border-emerald-500/40 hover:bg-[#1a2542] hover:text-white'
              }`}
              title={isEn ? 'Save, rename or load chart layouts' : 'Enregistrer ou charger un layout de graphiques'}
            >
              <span className="max-w-[92px] truncate">{activeLayoutName || 'My Layout'}</span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
              <ChevronDown className="h-3 w-3 text-slate-300 shrink-0" />
            </button>
          </div>
        )}

        <div className="h-4 w-[1px] bg-[#1e2b4e] shrink-0 mx-0.5" />

        {/* 10. QUICK SEARCH */}
        <button
          type="button"
          onClick={() => setOpenMenu(openMenu === 'quickSearch' ? null : 'quickSearch')}
          className="p-1.5 rounded-lg text-slate-300 hover:bg-[#161f38] hover:text-white transition shrink-0"
          title="Quick Search (Outils, Paires, Actions)"
        >
          <Search className="h-3.5 w-3.5" />
        </button>

        {/* 11. SETTINGS */}
        <button
          type="button"
          onClick={() => setOpenMenu(openMenu === 'settings' ? null : 'settings')}
          className="p-1.5 rounded-lg text-slate-300 hover:bg-[#161f38] hover:text-white transition shrink-0"
          title="Settings (Symbol, Status line, Scales, Canvas, Trading, Alerts, Events)"
        >
          <Settings className="h-3.5 w-3.5" />
        </button>

        {/* 12. FULLSCREEN MODE */}
        <button
          type="button"
          onClick={onToggleFullscreen}
          className="p-1.5 rounded-lg text-slate-300 hover:bg-[#161f38] hover:text-white transition shrink-0"
          title="Fullscreen mode"
        >
          {isFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
        </button>

        {/* 13. TAKE SNAPSHOT */}
        <button
          type="button"
          onClick={onTakeSnapshot}
          className="p-1.5 rounded-lg text-slate-300 hover:bg-[#161f38] hover:text-white transition shrink-0"
          title="Take a snapshot (PNG)"
        >
          <Camera className="h-3.5 w-3.5" />
        </button>

        {/* 14. SHARE YOUR IDEA WITH TRADE COMMUNITY */}
        <button
          type="button"
          onClick={() => setOpenMenu(openMenu === 'shareIdea' ? null : 'shareIdea')}
          className="p-1.5 rounded-lg text-slate-300 hover:bg-[#161f38] hover:text-amber-300 transition shrink-0"
          title="Share your idea with trading community"
        >
          <Lightbulb className="h-3.5 w-3.5" />
        </button>

        {/* 15. TRADE WITH YOUR BROKERS */}
        <button
          type="button"
          onClick={() => setOpenMenu(openMenu === 'trade' ? null : 'trade')}
          className="rounded-full border border-[#2b3c66] bg-[#161f38] px-3 py-1 text-xs font-bold text-white hover:bg-[#223056] transition shrink-0 whitespace-nowrap"
          title="Trade with your brokers"
        >
          Trade
        </button>

        {/* OPTIONAL RIGHT SLOT (Favorites, Date, Strategies, Share, Dashboard, Balance/Equity) */}
        {rightSlot && (
          <>
            <div className="h-4 w-[1px] bg-[#1e2b4e] shrink-0 mx-0.5" />
            <div className="flex items-center gap-1.5 shrink-0 pr-5">{rightSlot}</div>
          </>
        )}
      </div>

      {/* Right scroll button (appears automatically when more tools exist to the right) */}
      {canScrollRight && (
        <button
          type="button"
          onClick={() => scrollHeaderBy(180)}
          aria-label={isEn ? 'Scroll toolbar right' : 'Défiler la barre vers la droite'}
          className="absolute right-0 top-0 bottom-0 z-20 flex items-center justify-center w-7 bg-gradient-to-l from-[#0d1322] via-[#0d1322]/95 to-transparent text-cyan-300 hover:text-white transition"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      )}

      {/* ==================== DROPDOWNS & MODALS ==================== */}

      {/* 1. SYMBOL SEARCH MODAL (PROVIDERS) */}
      {openMenu === 'symbol' && (
        <div
          className="fixed inset-0 z-[130] flex items-start justify-center bg-black/70 backdrop-blur-sm pt-12 sm:pt-14 p-2 sm:p-3"
          onClick={() => setOpenMenu(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85dvh] flex flex-col rounded-xl border border-[#26355c] bg-[#0f1629] text-slate-100 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-[#1e2b4e] px-4 py-3">
              <Search className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={symQuery}
                onChange={(e) => setSymQuery(e.target.value)}
                placeholder="Rechercher une paire (ex: CADCHF, EURUSD, XAUUSD, SPX)..."
                className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
              />
              {symQuery && (
                <button
                  type="button"
                  onClick={() => setSymQuery('')}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpenMenu(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2 border-b border-[#1e2b4e] px-4 py-2.5 bg-[#0b1120]">
              {['Favorites', 'All', 'Forex', 'Index', 'Commodity', 'Crypto', 'Synthetic'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSymCategory(cat)}
                  className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    symCategory === cat
                      ? cat === 'Favorites'
                        ? 'bg-amber-400 text-slate-950 font-black'
                        : 'bg-white text-slate-900 font-bold'
                      : cat === 'Favorites'
                      ? 'bg-amber-500/15 border border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
                      : 'bg-[#161f38] text-slate-300 hover:bg-[#1f2b4d]'
                  }`}
                >
                  {cat === 'Favorites' ? (
                    <>
                      <Star className="h-3 w-3 fill-current" />
                      <span>
                        {isEn ? 'Favorites' : 'Favoris'} ({favoriteSymbols.length})
                      </span>
                    </>
                  ) : (
                    cat
                  )}
                </button>
              ))}
              <select
                value={symSourceFilter}
                onChange={(e) => setSymSourceFilter(e.target.value)}
                className="ml-auto rounded-full border border-[#26355c] bg-[#161f38] px-3 py-1 text-xs text-slate-200 focus:outline-none"
              >
                <option value="All sources">All sources</option>
                {DATA_PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Category Pairs + Optional Provider List */}
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#1a2442]">
              <div className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-cyan-300 bg-[#0b1120] flex items-center justify-between">
                <span>{CATEGORY_DISPLAY_LABELS[symCategory] || symCategory}</span>
                <span className="text-slate-400">{filteredCatalog.length} symbole(s)</span>
              </div>
              {filteredCatalog.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-slate-400">
                  Aucun symbole trouvé pour cette recherche dans « {symCategory} ».
                </div>
              ) : (
                filteredCatalog.map((item) => {
                  const starred = isSymbolFavorited(item.symbol);
                  return (
                    <div
                      key={`${item.symbol}-cat`}
                      className={`flex w-full items-center justify-between px-4 py-2.5 hover:bg-[#182342] transition ${
                        item.symbol.toUpperCase() === cleanSymbol ? 'bg-[#162244]/70' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSymbol?.(item.symbol, item.provider);
                          setOpenMenu(null);
                        }}
                        className="flex flex-1 items-center gap-3 min-w-0 text-left"
                      >
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[9px] font-black text-white"
                          style={{ backgroundColor: item.badgeColor }}
                        >
                          {item.badgeText || item.symbol.slice(0, 3)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-blue-400 truncate">{item.symbol}</span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold text-slate-400 shrink-0">
                              {item.category}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">{item.name}</div>
                        </div>
                      </button>
                      <div className="flex items-center gap-2 shrink-0 ml-2">
                        <span className="text-xs text-slate-400">{item.provider}</span>
                        {onToggleFavorite && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavorite(item.symbol);
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-amber-400 transition"
                            title={
                              starred
                                ? isEn
                                  ? 'Remove from favorites'
                                  : 'Retirer des favoris'
                                : isEn
                                ? 'Add to favorites'
                                : 'Ajouter aux favoris'
                            }
                          >
                            <Star className={`h-4 w-4 ${starred ? 'fill-amber-400 text-amber-400' : ''}`} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {showProviderSection && (
                <>
                  <div className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-[#0b1120]">
                    Fournisseurs disponibles pour {symQuery.trim().toUpperCase() || cleanSymbol}
                  </div>
                  {providerRows.map((row) => (
                    <button
                      key={`${row.symbol}-${row.provider}`}
                      type="button"
                      onClick={() => {
                        onSelectSymbol?.(row.symbol, row.provider);
                        setOpenMenu(null);
                      }}
                      className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-[#182342] transition text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-black text-white"
                          style={{ backgroundColor: row.color }}
                        >
                          {row.symbol.slice(0, 3)}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-blue-400">{row.symbol}</div>
                          <div className="text-[11px] text-slate-400 truncate">{row.description}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs text-slate-300 font-medium">{row.providerName}</span>
                        {row.badge && (
                          <span className="rounded-full bg-slate-800 border border-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {row.badge}
                          </span>
                        )}
                        <span
                          className="flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-black text-white"
                          style={{ backgroundColor: row.color }}
                        >
                          {row.short.slice(0, 2)}
                        </span>
                      </div>
                    </button>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. SWITCH DATA (CHART, TECHNICALS, SEASONALS, NEWS, COMMUNITY) */}
      {openMenu === 'switchData' && (
        <div className="fixed inset-x-2 top-12 w-auto max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-5rem)] overflow-y-auto sm:absolute sm:inset-x-auto sm:left-3 sm:top-full sm:mt-1 sm:w-52 rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl z-[130]">
          <button
            type="button"
            onClick={() => {
              setAnalysisModal(null);
              setOpenMenu(null);
            }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
              !analysisModal ? 'bg-white text-slate-900 font-bold' : 'text-slate-200 hover:bg-[#182342]'
            }`}
          >
            <CandlestickChart className="h-4 w-4" />
            <span>Chart</span>
          </button>
          <div className="my-1.5 border-t border-[#1e2b4e]" />
          <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            ANALYSIS
          </div>
          {[
            { id: 'technicals', label: 'Technicals', icon: Gauge },
            { id: 'seasonals', label: 'Seasonals', icon: Sun },
            { id: 'news', label: 'News', icon: Newspaper },
            { id: 'community', label: 'Community', icon: Users },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setAnalysisModal(item.id);
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-slate-200 hover:bg-[#182342] transition"
              >
                <Icon className="h-4 w-4 text-slate-400" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* 3. COMPARE / ADD SYMBOL (+) MODAL */}
      {openMenu === 'compare' && (
        <div
          className="fixed inset-0 z-[130] flex items-start justify-center bg-black/70 backdrop-blur-sm pt-12 sm:pt-14 p-2 sm:p-3"
          onClick={() => setOpenMenu(null)}
        >
          <div
            className="w-full max-w-xl max-h-[85dvh] flex flex-col rounded-xl border border-[#26355c] bg-[#0f1629] text-slate-100 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-[#1e2b4e] px-4 py-3">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={compareQuery}
                onChange={(e) => setCompareQuery(e.target.value)}
                placeholder="Symbol, ISIN, or CUSIP"
                className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpenMenu(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-[#0b1120]">
              RECENT SYMBOLS
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#1a2442]">
              {TV_RECENT_SYMBOLS.filter(
                (s) =>
                  !compareQuery.trim() ||
                  s.symbol.toLowerCase().includes(compareQuery.toLowerCase()) ||
                  s.name.toLowerCase().includes(compareQuery.toLowerCase())
              ).map((item) => (
                <button
                  key={item.symbol}
                  type="button"
                  onClick={() => {
                    if (onCompareSymbol) onCompareSymbol(item.symbol);
                    else onSelectSymbol?.(item.symbol, item.provider);
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-[#182342] transition text-left"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-black text-white"
                      style={{ backgroundColor: item.badgeColor }}
                    >
                      {item.badgeText || item.symbol.slice(0, 3)}
                    </span>
                    <div>
                      <div className="text-xs font-bold text-white">{item.symbol}</div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <span>{item.name}</span>
                        <span className="rounded bg-slate-800 px-1 py-0.5 text-[9px] font-semibold">
                          {item.category}
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="text-xs text-slate-400 font-medium">{item.provider}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. TIMEFRAME DROPDOWN */}
      {openMenu === 'timeframe' && (
        <div className="fixed inset-x-2 top-12 w-auto max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-5rem)] overflow-y-auto sm:absolute sm:inset-x-auto sm:left-36 sm:top-full sm:mt-1 sm:w-56 sm:max-h-[420px] rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl z-[130]">
          <button
            type="button"
            onClick={() => setShowCustomTfInput((v) => !v)}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-[#182342]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add custom interval...</span>
          </button>
          {showCustomTfInput && (
            <div className="flex items-center gap-1 px-2 py-1.5">
              <input
                type="text"
                value={customTfValue}
                onChange={(e) => setCustomTfValue(e.target.value)}
                placeholder="ex: 2h, 45m, 3d"
                className="w-full rounded border border-slate-700 bg-[#0b1120] px-2 py-1 text-xs text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (customTfValue.trim()) {
                    onSelectTimeframe?.(customTfValue.trim());
                    setCustomTfValue('');
                    setShowCustomTfInput(false);
                    setOpenMenu(null);
                  }
                }}
                className="rounded bg-indigo-600 px-2 py-1 text-xs font-bold text-white"
              >
                OK
              </button>
            </div>
          )}

          {TV_TIMEFRAME_GROUPS.map((grp) => {
            const collapsed = Boolean(collapsedTfGroups[grp.key]);
            return (
              <div key={grp.key} className="mt-1 border-t border-[#1e2b4e] pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedTfGroups((prev) => ({ ...prev, [grp.key]: !collapsed }))
                  }
                  className="flex w-full items-center justify-between px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-white"
                >
                  <span>{grp.label}</span>
                  {collapsed ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronUp className="h-3 w-3" />
                  )}
                </button>
                {!collapsed &&
                  grp.items.map((tf) => {
                    const active =
                      String(timeframe).toLowerCase() === tf.id.toLowerCase() ||
                      String(timeframe).toLowerCase() === tf.chartTf.toLowerCase();
                    return (
                      <button
                        key={tf.id}
                        type="button"
                        onClick={() => {
                          onSelectTimeframe?.(isBacktesting ? tf.id : tf.chartTf);
                          setOpenMenu(null);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-xs transition ${
                          active
                            ? 'bg-indigo-600/30 text-white font-bold'
                            : 'text-slate-300 hover:bg-[#182342]'
                        }`}
                      >
                        <span>{tf.label}</span>
                        <span className="text-[10px] text-slate-500">{tf.short}</span>
                      </button>
                    );
                  })}
              </div>
            );
          })}
        </div>
      )}

      {/* 5. CHART TYPE (CANDLES) DROPDOWN */}
      {openMenu === 'chartType' && (
        <div className="fixed inset-x-2 top-12 w-auto max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-5rem)] overflow-y-auto sm:absolute sm:inset-x-auto sm:left-48 sm:top-full sm:mt-1 sm:w-56 sm:max-h-[420px] rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl z-[130]">
          {TV_CHART_TYPES.map((ct, idx) => {
            const prevGroup = idx > 0 ? TV_CHART_TYPES[idx - 1].group : ct.group;
            const active = chartType === ct.id;
            return (
              <div key={ct.id}>
                {ct.group !== prevGroup && <div className="my-1 border-t border-[#1e2b4e]" />}
                <button
                  type="button"
                  onClick={() => {
                    onSelectChartType?.(ct.id);
                    setOpenMenu(null);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs transition ${
                    active
                      ? 'bg-white text-slate-900 font-bold'
                      : 'text-slate-200 hover:bg-[#182342]'
                  }`}
                >
                  <BarChart2 className="h-3.5 w-3.5 shrink-0 opacity-80" />
                  <span>{ct.label}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* 6. INDICATORS & TEMPLATES DROPDOWN */}
      {openMenu === 'indicators' && (
        <div className="fixed inset-x-2 top-12 w-auto max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-5rem)] overflow-y-auto sm:absolute sm:inset-x-auto sm:left-56 sm:top-full sm:mt-1 sm:w-80 rounded-xl border border-[#26355c] bg-[#0f1629] p-3 shadow-2xl z-[130]">
          {/* Segmented Tabs: Indicators | Templates */}
          <div className="grid grid-cols-2 rounded-lg bg-[#0b1120] p-1 mb-3 border border-[#1e2b4e]">
            <button
              type="button"
              onClick={() => setIndTab('indicators')}
              className={`rounded-md py-1.5 text-xs font-bold transition ${
                indTab === 'indicators' ? 'bg-white text-slate-900 shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Indicators
            </button>
            <button
              type="button"
              onClick={() => setIndTab('templates')}
              className={`rounded-md py-1.5 text-xs font-bold transition ${
                indTab === 'templates' ? 'bg-white text-slate-900 shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Templates
            </button>
          </div>

          {indTab === 'indicators' ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2 rounded-lg border border-[#26355c] bg-[#0b1120] px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={indSearch}
                  onChange={(e) => setIndSearch(e.target.value)}
                  placeholder={lang === 'en' ? 'Search indicator...' : 'Rechercher un indicateur...'}
                  className="w-full bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none"
                />
              </div>
              <div className="max-h-[55dvh] sm:max-h-72 overflow-y-auto space-y-1">
                {onToggleOrderflowTool && (
                  <div className="mb-2 pb-2 border-b border-[#1e2b4e] space-y-1">
                    <div className="flex items-center justify-between px-1 py-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400">
                        {isEn ? 'ORDERFLOW & LIQUIDITY (PRO)' : 'ORDERFLOW & LIQUIDITÉ (PRO)'}
                      </span>
                      {onOpenOrderflowGuide && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            onOpenOrderflowGuide('overview');
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300 hover:bg-cyan-500/20 hover:text-white transition"
                          title={isEn ? 'How to use Orderflow tools' : 'Guide d’utilisation des outils Orderflow'}
                        >
                          <HelpCircle className="h-3 w-3" />
                          <span>{isEn ? 'Guide' : 'Guide'}</span>
                        </button>
                      )}
                    </div>
                    {[
                      {
                        id: 'orderbook',
                        name: isEn ? 'Orderbook & Time & Sales (DOM)' : 'Orderbook & Time & Sales (Carnet d’ordres)',
                        badge: 'DOM',
                      },
                      {
                        id: 'volume',
                        name: isEn ? 'Volume & Delta Histogram' : 'Volume & Delta (Histogramme)',
                        badge: 'VOL',
                      },
                      {
                        id: 'liquidityHeatmap',
                        name: isEn ? 'Liquidity Heatmap (Resting Walls)' : 'Liquidity Heatmap (Zones de Liquidité)',
                        badge: 'HEAT',
                      },
                      {
                        id: 'liquidityFootprint',
                        name: isEn ? 'Liquidity Footprint (Bid × Ask Clusters)' : 'Liquidity Footprint (Clusters Bid × Ask)',
                        badge: 'FP',
                      },
                      {
                        id: 'volumeProfile',
                        name: isEn ? 'Volume Profile (VAH · POC · VAL)' : 'Volume Profile (VAH · POC · VAL)',
                        badge: 'VP',
                      },
                    ]
                      .filter(
                        (item) =>
                          !indSearch.trim() ||
                          item.name.toLowerCase().includes(indSearch.toLowerCase()) ||
                          item.id.toLowerCase().includes(indSearch.toLowerCase())
                      )
                      .map((item) => {
                        const isOn = !orderflowLocked && Boolean(orderflowTools?.[item.id]);
                        return (
                          <div
                            key={item.id}
                            className={`flex w-full items-center gap-1 rounded-lg px-2 py-1.5 text-xs transition ${
                              isOn
                                ? 'bg-emerald-600/20 text-emerald-200 border border-emerald-500/45 font-bold'
                                : 'text-slate-200 hover:bg-[#182342] border border-transparent'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onToggleOrderflowTool(item.id);
                                if (orderflowLocked) setOpenMenu(null);
                              }}
                              className="flex flex-1 min-w-0 items-center justify-between gap-2 text-left"
                            >
                              <span className="truncate">{item.name}</span>
                              <span className="flex items-center gap-1 shrink-0">
                                {orderflowLocked ? (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 border border-amber-500/40 px-1.5 py-0.5 text-[9px] font-black text-amber-300">
                                    <Lock className="h-2.5 w-2.5" />
                                    PRO
                                  </span>
                                ) : (
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[9px] font-black ${
                                      isOn ? 'bg-emerald-500 text-slate-950' : 'bg-[#161f38] text-cyan-300'
                                    }`}
                                  >
                                    {isOn ? 'ON' : item.badge}
                                  </span>
                                )}
                              </span>
                            </button>
                            {onOpenOrderflowGuide && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenu(null);
                                  onOpenOrderflowGuide(item.id);
                                }}
                                className="rounded p-1 text-slate-400 hover:bg-cyan-500/20 hover:text-cyan-200 transition shrink-0"
                                title={isEn ? `How to use ${item.name}` : `Comment utiliser ${item.name}`}
                              >
                                <HelpCircle className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}
                <div className="px-1 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  FAVORITE INDICATORS
                </div>
                {TV_INDICATORS_LIST.filter(
                  (i) =>
                    !indSearch.trim() ||
                    i.name.toLowerCase().includes(indSearch.toLowerCase())
                ).map((ind) => {
                  const isOn = Boolean(activeIndicators[ind.id]);
                  return (
                    <button
                      key={ind.id}
                      type="button"
                      onClick={() => {
                        onToggleIndicator?.(ind.id);
                        setOpenMenu(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs transition ${
                        isOn
                          ? 'bg-indigo-600/25 text-indigo-300 border border-indigo-500/40 font-semibold'
                          : 'text-slate-200 hover:bg-[#182342]'
                      }`}
                    >
                      <span className="truncate">{ind.name}</span>
                      {isOn && <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="Nom du template..."
                  className="flex-1 rounded-lg border border-[#26355c] bg-[#0b1120] px-2.5 py-1.5 text-xs text-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveIndicatorTemplate}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500"
                >
                  Save
                </button>
              </div>
              <div className="max-h-52 overflow-y-auto space-y-1">
                {savedTemplates.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    Aucun template sauvegardé
                  </p>
                ) : (
                  savedTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="flex items-center justify-between rounded-lg bg-[#161f38] px-3 py-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onApplyIndicatorTemplate?.(tpl.indicators);
                          toast.success(`Template "${tpl.name}" appliqué`);
                          setOpenMenu(null);
                        }}
                        className="font-semibold text-white hover:text-indigo-400 text-left flex-1"
                      >
                        {tpl.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = savedTemplates.filter((x) => x.id !== tpl.id);
                          setSavedTemplates(next);
                          localStorage.setItem('tv_indicator_templates', JSON.stringify(next));
                        }}
                        className="text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 7. ALERT POPOVER (AI ALERTS BETA + CREATE MANUALLY) */}
      {openMenu === 'alert' && (
        <div className="fixed inset-x-2 top-12 w-auto max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-5rem)] overflow-y-auto sm:absolute sm:inset-x-auto sm:left-64 sm:top-full sm:mt-1 sm:w-80 rounded-xl border border-[#26355c] bg-[#0f1629] p-3.5 shadow-2xl z-[130] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-white">AI alerts</span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
                BETA
              </span>
            </div>
            <button
              type="button"
              onClick={() => setManualAlertMode((m) => !m)}
              className="flex items-center gap-1 text-xs font-semibold text-indigo-400 hover:text-indigo-300"
            >
              <span>{manualAlertMode ? 'AI presets' : 'Create manually'}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {!manualAlertMode ? (
            <>
              <div className="space-y-1 border-t border-[#1e2b4e] pt-2">
                {[
                  'Alert on Trendline',
                  'Alert on Short position',
                  'Alert on Fib retracement',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleQuickAlert(preset)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-slate-200 hover:bg-[#182342] transition"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                    <span>{preset}</span>
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (alertPrompt.trim()) handleQuickAlert(alertPrompt.trim());
                }}
                className="flex items-center gap-1.5 rounded-xl border border-[#26355c] bg-[#0b1120] p-1.5"
              >
                <input
                  type="text"
                  value={alertPrompt}
                  onChange={(e) => setAlertPrompt(e.target.value)}
                  placeholder="Alert me when..."
                  className="flex-1 bg-transparent px-2 text-xs text-white placeholder-slate-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1f2b4d] text-white hover:bg-indigo-600 transition"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>
            </>
          ) : (
            <form onSubmit={handleManualAlertSubmit} className="space-y-2.5 border-t border-[#1e2b4e] pt-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Condition ({cleanSymbol})
                </label>
                <select
                  value={manualAlertCondition}
                  onChange={(e) => setManualAlertCondition(e.target.value)}
                  className="w-full rounded-lg border border-[#26355c] bg-[#0b1120] px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="crossing">Crossing</option>
                  <option value="crossing_up">Crossing Up</option>
                  <option value="crossing_down">Crossing Down</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Prix cible
                </label>
                <input
                  type="number"
                  step="any"
                  value={manualAlertPrice}
                  onChange={(e) => setManualAlertPrice(e.target.value)}
                  placeholder={String(currentPrice || '')}
                  className="w-full rounded-lg border border-[#26355c] bg-[#0b1120] px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-indigo-600 py-2 text-xs font-bold text-white hover:bg-indigo-500"
              >
                Créer l&apos;alerte
              </button>
            </form>
          )}

          {alerts.length > 0 && (
            <div className="border-t border-[#1e2b4e] pt-2 max-h-32 overflow-y-auto space-y-1">
              {alerts.map((al) => (
                <div
                  key={al.id}
                  className="flex items-center justify-between rounded-lg bg-[#161f38] px-2.5 py-1.5 text-[11px]"
                >
                  <span className="truncate text-slate-200">{al.message}</span>
                  <button
                    type="button"
                    onClick={() => onDeleteAlert?.(al.id)}
                    className="text-slate-400 hover:text-rose-400 ml-2"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 8A. LAYOUT GRID PICKER POPOVER (1 to 16 charts + SYNC IN LAYOUT — Screenshot 1) */}
      {openMenu === 'layoutGrid' && (
        <div className="fixed inset-x-2 top-12 w-auto max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-5rem)] overflow-y-auto sm:absolute sm:inset-x-auto sm:right-24 sm:top-full sm:mt-1 sm:w-80 rounded-xl border border-[#26355c] bg-[#0b0f19] p-2 shadow-2xl z-[130] text-xs">
          <div className="divide-y divide-[#1a2234]">
            {LAYOUT_GRID_ROWS.map((row) => (
              <div key={row.count} className="flex items-center gap-2.5 py-1.5 px-1">
                <span className="w-5 text-center text-[11px] font-bold text-slate-400 shrink-0">
                  {row.count}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {row.presets.map((preset) => {
                    const isSelected = preset.id === activePreset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onSelectLayoutPreset?.(preset.id);
                          setOpenMenu(null);
                        }}
                        title={preset.label}
                        className={`flex h-7 w-7 items-center justify-center rounded-md border transition ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.25)]'
                            : 'border-transparent text-slate-400 hover:border-[#26355c] hover:bg-[#161f38] hover:text-white'
                        }`}
                      >
                        <LayoutGridThumb preset={preset} active={isSelected} size={20} />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* SYNC IN LAYOUT toggles */}
          <div className="mt-2 border-t border-[#1e2b4e] pt-2.5 px-1 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              SYNC IN LAYOUT
            </div>
            {[
              { key: 'symbol', label: 'Symbol' },
              { key: 'interval', label: 'Interval' },
              { key: 'dateRange', label: 'Date range' },
              { key: 'crosshair', label: 'Crosshair' },
            ].map((item) => {
              const checked = Boolean(layoutSync?.[item.key]);
              return (
                <div key={item.key} className="flex items-center justify-between py-0.5 text-slate-200">
                  <span className="text-xs font-medium">{item.label}</span>
                  <button
                    type="button"
                    onClick={() => onToggleLayoutSync?.(item.key)}
                    className={`h-5 w-9 rounded-full p-0.5 transition ${
                      checked ? 'bg-emerald-500' : 'bg-slate-700'
                    }`}
                  >
                    <div
                      className={`h-4 w-4 rounded-full bg-white shadow transition ${
                        checked ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 8B. MY LAYOUT ARROW DROPDOWN (Save layout, Save layout as..., Active Layout card, Load chart layout... — Screenshot 2) */}
      {openMenu === 'layoutMenu' && (
        <div className="fixed inset-x-2 top-12 w-auto max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-5rem)] overflow-y-auto sm:absolute sm:inset-x-auto sm:right-16 sm:top-full sm:mt-1 sm:w-64 rounded-xl border border-[#26355c] bg-[#0b0f19] p-1.5 shadow-2xl z-[130] text-xs">
          <button
            type="button"
            onClick={() => {
              onSaveLayout?.();
              setOpenMenu(null);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-slate-100 hover:bg-[#161f38] transition"
          >
            <Save className="h-4 w-4 text-slate-400" />
            <span className="font-medium">Save layout</span>
          </button>

          {!saveAsOpen ? (
            <button
              type="button"
              onClick={() => {
                setSaveAsInput(activeLayoutName || 'My Layout');
                setSaveAsOpen(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-slate-100 hover:bg-[#161f38] transition"
            >
              <Copy className="h-4 w-4 text-slate-400" />
              <span className="font-medium">Save layout as...</span>
            </button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = saveAsInput.trim();
                if (!clean) return;
                onSaveLayoutAs?.(clean);
                setSaveAsOpen(false);
                setOpenMenu(null);
              }}
              className="flex items-center gap-1.5 px-2 py-1.5"
            >
              <input
                type="text"
                autoFocus
                value={saveAsInput}
                onChange={(e) => setSaveAsInput(e.target.value)}
                placeholder="Layout name..."
                className="flex-1 rounded-lg border border-cyan-500/50 bg-[#0f1629] px-2.5 py-1.5 text-xs text-white focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-black text-slate-950 hover:bg-emerald-400 transition"
              >
                OK
              </button>
            </form>
          )}

          <div className="my-1.5 border-t border-[#1e2b4e]" />

          <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            CHART LAYOUTS
          </div>

          {/* Active Layout Highlight Card (emerald green matching Screenshot 2) */}
          <div className="mx-1 my-1 rounded-lg bg-emerald-600/85 px-3 py-2.5 text-white shadow-inner">
            <div className="text-sm font-bold truncate">{activeLayoutName || 'My Layout'}</div>
            <div className="text-[11px] text-emerald-100/90 mt-0.5">
              {activePreset.label} · {formatRelativeTime(activeLayoutSavedAt, isEn)}
            </div>
          </div>

          <div className="my-1.5 border-t border-[#1e2b4e]" />

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              setLoadLayoutModalOpen(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-slate-100 hover:bg-[#161f38] transition"
          >
            <FolderOpen className="h-4 w-4 text-slate-400" />
            <span className="font-medium">Load chart layout...</span>
          </button>
        </div>
      )}

      {/* 8C. LOAD CHART LAYOUT MODAL */}
      {loadLayoutModalOpen && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setLoadLayoutModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#26355c] bg-[#0d1322] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#1e2b4e] pb-3">
              <div className="flex items-center gap-2">
                <FolderOpen className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-black text-white">
                  {isEn ? 'Load Chart Layout' : 'Charger un Layout'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLoadLayoutModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 max-h-72 overflow-y-auto space-y-2">
              {savedLayouts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#26355c] py-8 px-4 text-center text-xs text-slate-400">
                  {isEn
                    ? 'No saved layouts yet. Use "Save layout" or "Save layout as..." to store your favorite multi-chart grids.'
                    : 'Aucun layout enregistré pour l’instant. Utilisez « Save layout » ou « Save layout as... » pour sauvegarder vos grilles.'}
                </div>
              ) : (
                savedLayouts.map((lay) => {
                  const p = getLayoutPresetById(lay.presetId);
                  const isCurrent = lay.name === activeLayoutName;
                  return (
                    <div
                      key={lay.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition ${
                        isCurrent
                          ? 'border-emerald-500/60 bg-emerald-500/15'
                          : 'border-[#1e2b4e] bg-[#131b31] hover:border-cyan-500/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onLoadLayout?.(lay);
                          setLoadLayoutModalOpen(false);
                        }}
                        className="flex flex-1 items-center gap-2.5 min-w-0 text-left"
                      >
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0b1120] border border-[#26355c] text-emerald-400 shrink-0">
                          <LayoutGridThumb preset={p} active={isCurrent} size={18} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{lay.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {p.label} · {Array.isArray(lay.panes) ? lay.panes.map((x) => x.symbol).slice(0, 3).join(', ') : ''} · {formatRelativeTime(lay.updatedAt, isEn)}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSavedLayout?.(lay.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 transition shrink-0"
                        title={isEn ? 'Delete layout' : 'Supprimer le layout'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 9. QUICK SEARCH MODAL */}
      {openMenu === 'quickSearch' && (
        <div
          className="fixed inset-0 z-[130] flex items-start justify-center bg-black/70 backdrop-blur-sm pt-12 sm:pt-16 p-2 sm:p-3"
          onClick={() => setOpenMenu(null)}
        >
          <div
            className="w-full max-w-lg max-h-[85dvh] flex flex-col rounded-xl border border-[#26355c] bg-[#0f1629] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-[#1e2b4e] px-4 py-3">
              <Search className="h-4 w-4 text-indigo-400" />
              <input
                type="text"
                autoFocus
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Quick Search : symbole, timeframe, indicateur, settings..."
                className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpenMenu(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-2 space-y-1">
              {[
                { label: 'Ouvrir Settings du graphique', action: () => setOpenMenu('settings') },
                { label: 'Créer une Alerte Prix', action: () => setOpenMenu('alert') },
                { label: 'Télécharger les données CSV', action: handleDownloadChartData },
                { label: 'Prendre un Snapshot PNG', action: () => { onTakeSnapshot?.(); setOpenMenu(null); } },
                ...TV_RECENT_SYMBOLS.slice(0, 6).map((s) => ({
                  label: `Aller sur ${s.symbol} (${s.name})`,
                  action: () => {
                    onSelectSymbol?.(s.symbol, s.provider);
                    setOpenMenu(null);
                  },
                })),
              ]
                .filter(
                  (cmd) =>
                    !quickQuery.trim() ||
                    cmd.label.toLowerCase().includes(quickQuery.toLowerCase())
                )
                .map((cmd, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={cmd.action}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-slate-200 hover:bg-[#182342] text-left"
                  >
                    <Search className="h-3.5 w-3.5 text-slate-400" />
                    <span>{cmd.label}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* 10. SETTINGS MODAL */}
      <TradingViewSettingsModal
        isOpen={openMenu === 'settings'}
        onClose={() => setOpenMenu(null)}
        settings={tvSettings}
        onApply={(next) => onApplySettings?.(next)}
      />

      {/* 11. SHARE IDEA MODAL */}
      {openMenu === 'shareIdea' && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 backdrop-blur-sm p-2 sm:p-3"
          onClick={() => setOpenMenu(null)}
        >
          <div
            className="w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-xl border border-[#26355c] bg-[#0f1629] p-4 sm:p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-bold text-white">
                  Share your idea with trading community
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpenMenu(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handlePublishIdea} className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  Paire : <strong className="text-white">{cleanSymbol}</strong> ({tfDisplay})
                </span>
                <div className="flex gap-1.5">
                  {['LONG', 'SHORT'].map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setIdeaDirection(dir)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                        ideaDirection === dir
                          ? dir === 'LONG'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-rose-600 text-white'
                          : 'bg-[#161f38] text-slate-400'
                      }`}
                    >
                      {dir}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={ideaTitle}
                onChange={(e) => setIdeaTitle(e.target.value)}
                placeholder="Titre de votre idée (ex: Cassure structure haussière H1)"
                className="w-full rounded-lg border border-[#26355c] bg-[#0b1120] px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
              />
              <textarea
                rows={3}
                value={ideaNotes}
                onChange={(e) => setIdeaNotes(e.target.value)}
                placeholder="Analyse, zones clés, invalidation..."
                className="w-full rounded-lg border border-[#26355c] bg-[#0b1120] px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-indigo-600 py-2 text-xs font-bold text-white hover:bg-indigo-500 transition"
              >
                Publier l&apos;idée
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 12. TRADE WITH YOUR BROKERS MODAL */}
      {openMenu === 'trade' && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 backdrop-blur-sm p-2 sm:p-3"
          onClick={() => setOpenMenu(null)}
        >
          <div
            className="w-full max-w-lg max-h-[85dvh] flex flex-col rounded-xl border border-[#26355c] bg-[#0f1629] p-4 sm:p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Trade with your brokers</h3>
                <p className="text-[11px] text-slate-400">
                  Sélectionnez votre courtier ou simulateur d&apos;exécution
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenMenu(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {TV_BROKERS.map((br) => {
                const selected = activeBroker === br.id;
                return (
                  <button
                    key={br.id}
                    type="button"
                    onClick={() => {
                      onSelectBroker?.(br.id);
                      if (onOpenOrderPanel) onOpenOrderPanel();
                      toast.success(`Broker actif : ${br.name}`);
                      setOpenMenu(null);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                      selected
                        ? 'border-emerald-500 bg-emerald-500/10'
                        : 'border-[#1e2b4e] bg-[#0b1120] hover:bg-[#161f38]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-xs font-black text-white"
                        style={{ backgroundColor: br.color }}
                      >
                        {br.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div>
                        <div className="text-xs font-bold text-white">{br.name}</div>
                        <div className="text-[11px] text-slate-400">{br.desc}</div>
                      </div>
                    </div>
                    <span className="rounded-full bg-[#161f38] px-2.5 py-1 text-[10px] font-bold text-emerald-400">
                      {selected ? 'Actif' : br.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 13. ANALYSIS MODAL (TECHNICALS / SEASONALS / NEWS / COMMUNITY) */}
      {analysisModal && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 backdrop-blur-sm p-2 sm:p-3"
          onClick={() => setAnalysisModal(null)}
        >
          <div
            className="w-full max-w-lg max-h-[85dvh] overflow-y-auto rounded-xl border border-[#26355c] bg-[#0f1629] p-4 sm:p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#1e2b4e] pb-3">
              <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                {cleanSymbol} · {analysisModal}
              </h3>
              <button
                type="button"
                onClick={() => setAnalysisModal(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {analysisModal === 'technicals' && (
              <div className="space-y-4 text-xs">
                <div className="flex items-center justify-between rounded-xl bg-[#0b1120] p-4 border border-[#1e2b4e]">
                  <div>
                    <div className="text-slate-400">Résumé Technique</div>
                    <div className="text-lg font-black text-emerald-400 mt-1">
                      {technicalsSummary.verdict}
                    </div>
                  </div>
                  <div className="flex gap-4 text-center">
                    <div>
                      <div className="text-rose-400 font-black text-base">{technicalsSummary.sell}</div>
                      <div className="text-[10px] text-slate-400">Sell</div>
                    </div>
                    <div>
                      <div className="text-slate-300 font-black text-base">{technicalsSummary.neutral}</div>
                      <div className="text-[10px] text-slate-400">Neutral</div>
                    </div>
                    <div>
                      <div className="text-emerald-400 font-black text-base">{technicalsSummary.buy}</div>
                      <div className="text-[10px] text-slate-400">Buy</div>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-[#161f38] p-3">
                    <div className="text-slate-400">RSI (14)</div>
                    <div className="text-sm font-bold text-white mt-0.5">{technicalsSummary.rsi}</div>
                  </div>
                  <div className="rounded-lg bg-[#161f38] p-3">
                    <div className="text-slate-400">SMA (20)</div>
                    <div className="text-sm font-bold text-white mt-0.5">
                      {Number(technicalsSummary.ema20 || 0).toFixed(4)}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {analysisModal === 'seasonals' && (
              <div className="grid grid-cols-4 gap-2 text-xs">
                {['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'].map(
                  (m, idx) => {
                    const val = (((idx * 7 + cleanSymbol.charCodeAt(0)) % 9) - 3.5).toFixed(2);
                    const pos = Number(val) >= 0;
                    return (
                      <div
                        key={m}
                        className={`rounded-lg p-2.5 text-center border ${
                          pos
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                            : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                        }`}
                      >
                        <div className="text-[10px] text-slate-400">{m}</div>
                        <div className="font-bold mt-0.5">
                          {pos ? '+' : ''}
                          {val}%
                        </div>
                      </div>
                    );
                  }
                )}
              </div>
            )}

            {analysisModal === 'news' && (
              <div className="space-y-2.5 text-xs">
                {[
                  { title: `${cleanSymbol} : Volatilité attendue sur les annonces macroéconomiques`, time: 'Il y a 18 min' },
                  { title: `Flux institutionnel & liquidité sur ${cleanSymbol} (${provider})`, time: 'Il y a 1 h' },
                  { title: `Niveaux clés surveillés par les traders sur ${tfDisplay}`, time: 'Il y a 3 h' },
                ].map((n, i) => (
                  <div key={i} className="rounded-lg bg-[#161f38] p-3 border border-[#1e2b4e]">
                    <div className="font-semibold text-white">{n.title}</div>
                    <div className="text-[10px] text-slate-400 mt-1">{n.time}</div>
                  </div>
                ))}
              </div>
            )}

            {analysisModal === 'community' && (
              <div className="space-y-2.5 max-h-72 overflow-y-auto text-xs">
                {communityIdeas.length === 0 ? (
                  <p className="text-center text-slate-400 py-4">
                    Aucune idée publiée pour l&apos;instant. Cliquez sur l&apos;ampoule pour partager la vôtre !
                  </p>
                ) : (
                  communityIdeas.map((idea) => (
                    <div key={idea.id} className="rounded-lg bg-[#161f38] p-3 border border-[#1e2b4e]">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">
                          {idea.symbol} · {idea.title}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            idea.direction === 'LONG'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {idea.direction}
                        </span>
                      </div>
                      {idea.notes && <p className="text-slate-300 mt-1">{idea.notes}</p>}
                      <div className="text-[10px] text-slate-500 mt-1">{idea.createdAt}</div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
