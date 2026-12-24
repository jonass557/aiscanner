import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  createChart,
  CandlestickSeries,
  BarSeries,
  LineSeries,
  AreaSeries,
  BaselineSeries,
  HistogramSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
} from 'lightweight-charts';
import {
  Activity,
  RefreshCw,
  Zap,
  TrendingUp,
  TrendingDown,
  Layers,
  ShieldAlert,
  Target,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import Spinner from '../ui/Spinner.jsx';
import { marketApi } from '../../services/endpoints.js';
import { formatPrice } from '../../utils/format.js';
import {
  sanitizeCandles,
  generateRealisticCandles,
  computeStrategicOverlay,
  getDecimals,
} from '../../utils/candleSanitizer.js';
import { startLivePriceStream, applyLiveTickToBar } from '../../utils/liveTickStream.js';
import TradingViewNavbar from '../chart/TradingViewNavbar.jsx';
import TradingViewLeftSidebar from '../chart/TradingViewLeftSidebar.jsx';
import TradingViewStatusOverlay from '../chart/TradingViewStatusOverlay.jsx';
import TradingViewBottomBar from '../chart/TradingViewBottomBar.jsx';
import TradingViewRightSidebar from '../chart/TradingViewRightSidebar.jsx';
import ChartDrawingOverlay from '../chart/ChartDrawingOverlay.jsx';
import TradingViewContextMenu, { ChartTableViewModal, ChartObjectTreeModal } from '../chart/TradingViewContextMenu.jsx';
import TradingViewSettingsModal from '../chart/TradingViewSettingsModal.jsx';
import { DEFAULT_TV_SETTINGS } from '../chart/tradingViewConstants.js';
import { useLanguage } from '../../context/LanguageContext.jsx';

const POPULAR_SYMBOLS = [
  'EUR/USD',
  'GBP/USD',
  'USD/JPY',
  'AUD/USD',
  'USD/CAD',
  'XAU/USD',
  'USOIL',
  'US30',
  'US100',
  'BTC/USD',
  'ETH/USD',
  'VOL75',
  'BOOM1000',
  'CRASH1000',
];

export const normalizeTimeframe = (tf) => {
  if (!tf || tf === 'Unknown') return '1h';
  const raw = String(tf).trim().toLowerCase();
  if (raw === 'm1' || raw === '1m') return '1m';
  if (raw === 'm5' || raw === '5m') return '5m';
  if (raw === 'm15' || raw === '15m') return '15m';
  if (raw === 'm30' || raw === '30m') return '30m';
  if (raw === 'h1' || raw === '1h') return '1h';
  if (raw === 'h2' || raw === '2h') return '2h';
  if (raw === 'h4' || raw === '4h') return '4h';
  if (raw === 'd1' || raw === '1d' || raw === 'daily') return '1d';
  if (raw === 'w1' || raw === '1w' || raw === 'weekly') return '1w';
  return raw;
};

const TIMEFRAMES = [
  { id: '5m', label: 'M5' },
  { id: '15m', label: 'M15' },
  { id: '1h', label: 'H1' },
  { id: '4h', label: 'H4' },
  { id: '1d', label: 'D1' },
];

export default function LiveChart({
  market: initialMarket,
  symbol: initialSymbol,
  timeframe: initialTf,
  tradePlan,
  decision,
  strategy,
  analysis,
  singleSignalMode = true,
}) {
  // Normalize symbol: clean slashes, default to EUR/USD if Unknown
  const normalizedInitialSymbol = useMemo(() => {
    if (!initialSymbol || initialSymbol === 'Unknown') return 'EUR/USD';
    if (initialSymbol.includes('/') || initialSymbol.length > 7) return initialSymbol;
    if (initialSymbol.length === 6 && !initialSymbol.includes('/')) {
      return `${initialSymbol.slice(0, 3)}/${initialSymbol.slice(3)}`;
    }
    return initialSymbol;
  }, [initialSymbol]);

  const [activeSymbol, setActiveSymbol] = useState(normalizedInitialSymbol);
  const [activeTf, setActiveTf] = useState(normalizeTimeframe(initialTf));

  // Synchronize when parent passes new symbol or timeframe
  useEffect(() => {
    if (normalizedInitialSymbol) {
      setActiveSymbol(normalizedInitialSymbol);
    }
  }, [normalizedInitialSymbol]);

  useEffect(() => {
    if (initialTf && initialTf !== 'Unknown') {
      setActiveTf(normalizeTimeframe(initialTf));
    }
  }, [initialTf]);
  const { lang } = useLanguage();
  const isEn = lang === 'en';
  const [candles, setCandles] = useState([]);
  const [chartHeight, setChartHeight] = useState(() => (singleSignalMode ? 440 : 480));
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isRealFeed, setIsRealFeed] = useState(false);
  const [feedSource, setFeedSource] = useState('live');
  const [autoTrace, setAutoTrace] = useState(true);
  const [labelMode, setLabelMode] = useState('clean'); // 'clean' | 'minimal' | 'full'
  const [zoneBoxes, setZoneBoxes] = useState({ supply: null, demand: null });
  const [chartType, setChartType] = useState('candlestick');
  const [activeProvider, setActiveProvider] = useState('OANDA');
  const [activeBroker, setActiveBroker] = useState('aiscanner_paper');
  const [tvAlerts, setTvAlerts] = useState([]);
  const [activeIndicators, setActiveIndicators] = useState({});
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeDrawingTool, setActiveDrawingTool] = useState('none');
  const [cursorMode, setCursorMode] = useState('cross');
  const [pendingSticker, setPendingSticker] = useState(null);
  const [drawings, setDrawings] = useState([]);
  const [magnetMode, setMagnetMode] = useState('off');
  const [snapToIndicators, setSnapToIndicators] = useState(false);
  const [longPressTooltip, setLongPressTooltip] = useState(true);
  const [keepDrawing, setKeepDrawing] = useState(false);
  const [lockState, setLockState] = useState({ drawings: false, indicators: false });
  const [hideState, setHideState] = useState({ drawings: false, indicators: false, positions: false });
  const [alwaysRemoveDrawings, setAlwaysRemoveDrawings] = useState(false);
  const [activeRange, setActiveRange] = useState('1Y');
  const [rightPanel, setRightPanel] = useState(null);
  const [copiedDrawing, setCopiedDrawing] = useState(null);
  const [selectedDrawingId, setSelectedDrawingId] = useState(null);
  const [contextMenu, setContextMenu] = useState({ open: false, x: 0, y: 0, price: 0, time: null });
  const [lockVerticalCursor, setLockVerticalCursor] = useState(false);
  const [tableViewOpen, setTableViewOpen] = useState(false);
  const [objectTreeOpen, setObjectTreeOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [tvSettings, setTvSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('tv_chart_settings_live_v3');
      return saved ? JSON.parse(saved) : DEFAULT_TV_SETTINGS;
    } catch {
      return DEFAULT_TV_SETTINGS;
    }
  });

  const chartWrapperRef = useRef(null);
  const chartContainerRef = useRef(null);
  const chartRef = useRef(null);
  const seriesRef = useRef(null);
  const linesRef = useRef([]);

  const handleApplyTvSettings = useCallback((next) => {
    setTvSettings(next);
    localStorage.setItem('tv_chart_settings_live_v3', JSON.stringify(next));
    if (chartRef.current && next?.canvas) {
      try {
        chartRef.current.applyOptions({
          layout: {
            background: { type: ColorType.Solid, color: next.canvas.backgroundColor || '#090d16' },
            textColor: next.canvas.scalesTextColor || '#94a3b8',
            fontSize: Number(next.canvas.scalesTextSize) || 12,
          },
          grid: {
            vertLines: {
              visible: Boolean(next.canvas.verticalGridLines),
              color: next.canvas.verticalGridColor || 'rgba(30, 41, 59, 0.4)',
            },
            horzLines: {
              visible: Boolean(next.canvas.horizontalGridLines),
              color: next.canvas.horizontalGridColor || 'rgba(30, 41, 59, 0.4)',
            },
          },
        });
      } catch {}
    }
    toast.success('Paramètres TradingView appliqués');
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!chartWrapperRef.current) return;
    if (!document.fullscreenElement) {
      chartWrapperRef.current.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  }, []);

  const handleTakeSnapshot = useCallback(() => {
    try {
      if (chartRef.current && typeof chartRef.current.takeScreenshot === 'function') {
        const canvas = chartRef.current.takeScreenshot();
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = `aiscanner_${activeSymbol.replace('/', '')}_${activeTf}_snapshot.png`;
        a.click();
        toast.success('Snapshot PNG téléchargé !');
        return;
      }
    } catch {}
    toast.error('Impossible de capturer le graphique');
  }, [activeSymbol, activeTf]);

  // Helper for de-cluttering chart labels without removing them
  const getLineTitle = useCallback(
    (compactTitle, fullTitle) => {
      if (labelMode === 'minimal') return '';
      if (labelMode === 'clean') return compactTitle;
      return fullTitle;
    },
    [labelMode]
  );

  // Fetch or update candles
  const fetchMarketCandles = useCallback(async () => {
    try {
      setRefreshing(true);
      let loadedBars = [];
      let real = false;
      let source = 'live';

      const basePrice =
        tradePlan?.entry ? Number(tradePlan.entry) :
        activeSymbol.includes('XAU') ? 2685 :
        activeSymbol.includes('BTC') ? 68500 :
        activeSymbol.includes('US30') ? 43200 :
        (activeSymbol.includes('NAS') || activeSymbol.includes('100') || activeSymbol.includes('USTEC')) ? 20450 :
        (activeSymbol.includes('SPX') || activeSymbol.includes('500')) ? 5800 :
        (activeSymbol.includes('GER') || activeSymbol.includes('DAX')) ? 19500 :
        activeSymbol.includes('ETH') ? 2600 :
        activeSymbol.includes('SOL') ? 175 :
        activeSymbol.includes('JPY') ? 153.2 :
        activeSymbol.includes('GBP') ? 1.295 :
        activeSymbol.includes('VOL75') ? 325000 : 1.085;

      try {
        const snap = await marketApi.snapshot(activeSymbol, activeTf, 1500);
        const marketData = snap.data?.data?.market;
        const raw = marketData?.candles || snap.data?.data?.candles;

        if (Array.isArray(raw) && raw.length > 25) {
          loadedBars = sanitizeCandles(raw, basePrice);
          real = Boolean(marketData?.isRealData);
          source = marketData?.source || 'marché';
        }
      } catch (err) {
        console.warn('Live market snapshot error, generating continuous candles:', err);
      }

      if (!loadedBars || loadedBars.length < 25) {
        loadedBars = generateRealisticCandles(basePrice, activeTf, 500);
        real = false;
        source = 'simulé';
      }

      setCandles(loadedBars);
      setIsRealFeed(real);
      setFeedSource(source);
    } catch {
      // Keep previous data on transient errors
    } finally {
      setRefreshing(false);
    }
  }, [activeSymbol, activeTf, tradePlan?.entry]);

  // Initial load when symbol or timeframe changes
  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    fetchMarketCandles().finally(() => {
      if (isMounted) setLoading(false);
    });
    return () => {
      isMounted = false;
    };
  }, [activeSymbol, activeTf]);

  // Polling every 15 seconds in background
  useEffect(() => {
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchMarketCandles();
    }, 15000);
    return () => clearInterval(id);
  }, [fetchMarketCandles]);

  // Strategic Overlay calculation synchronized with user strategy & scan decision
  const strategicOverlay = useMemo(() => {
    if (!candles || candles.length < 20) return null;

    const stratObj = typeof strategy === 'object' && strategy ? strategy : null;
    const stratName = stratObj?.name || (typeof strategy === 'string' ? strategy : '');
    const stratText = typeof strategy === 'string' ? strategy : (stratObj?.rules || []).join('\n');
    const norm = `${stratName} ${stratText}`.toLowerCase();
    const strategyKey =
      norm.includes('support') || norm.includes('résistance') || norm.includes('resistance') || norm.includes('price action')
        ? 'support_resistance'
        : norm.includes('trend') || norm.includes('ema')
          ? 'trend_following'
          : norm.includes('ict')
            ? 'ict'
            : 'smc';

    return computeStrategicOverlay({
      candles,
      strategyObj: stratObj,
      strategyKey,
      customStrategyText: stratText,
      tradePlan,
      decision: decision || analysis?.decision || null,
    });
  }, [candles, strategy, tradePlan, decision, analysis]);

  // Clear previous lines on chart
  const clearChartLines = () => {
    if (seriesRef.current && linesRef.current.length > 0) {
      linesRef.current.forEach((l) => {
        try {
          seriesRef.current.removePriceLine(l);
        } catch {}
      });
      linesRef.current = [];
    }
  };

  // Initialize Lightweight Charts v5
  useEffect(() => {
    if (!chartContainerRef.current) return;

    if (!chartRef.current) {
      const chart = createChart(chartContainerRef.current, {
        width: chartContainerRef.current.clientWidth,
        height: chartHeight,
        layout: {
          background: { type: ColorType.Solid, color: '#090d16' },
          textColor: '#94a3b8',
          fontSize: 12,
          attributionLogo: false,
        },
        watermark: {
          visible: false,
        },
        grid: {
          vertLines: { color: 'rgba(30, 41, 59, 0.4)' },
          horzLines: { color: 'rgba(30, 41, 59, 0.4)' },
        },
        crosshair: {
          mode: CrosshairMode.Normal,
        },
        rightPriceScale: {
          borderColor: 'rgba(51, 65, 85, 0.6)',
          scaleMargins: { top: 0.14, bottom: 0.14 },
          autoScale: true,
        },
        timeScale: {
          borderColor: 'rgba(51, 65, 85, 0.6)',
          timeVisible: true,
          secondsVisible: false,
          rightOffset: 10,
          barSpacing: 8,
        },
        handleScroll: {
          mouseWheel: true,
          pressedMouseMove: true,
          horzTouchDrag: true,
          vertTouchDrag: true,
        },
        handleScale: {
          axisPressedMouseMove: { time: true, price: true },
          mouseWheel: true,
          pinch: true,
        },
      });

      const series = chart.addSeries(CandlestickSeries, {
        upColor: '#10b981',
        downColor: '#ef4444',
        borderVisible: false,
        wickUpColor: '#10b981',
        wickDownColor: '#ef4444',
      });

      chartRef.current = chart;
      seriesRef.current = series;

      const handleResize = () => {
        if (chartContainerRef.current && chartRef.current) {
          const w = chartContainerRef.current.clientWidth;
          if (w > 20) {
            chartRef.current.applyOptions({ width: w });
          }
        }
      };

      window.addEventListener('resize', handleResize);
      const ro =
        typeof ResizeObserver !== 'undefined' && chartContainerRef.current
          ? new ResizeObserver(() => requestAnimationFrame(handleResize))
          : null;
      if (ro && chartContainerRef.current) ro.observe(chartContainerRef.current);

      return () => {
        ro?.disconnect();
        window.removeEventListener('resize', handleResize);
        chart.remove();
        chartRef.current = null;
        seriesRef.current = null;
      };
    }
  }, []);

  // Update series type / colors when chartType or tvSettings.symbol changes
  useEffect(() => {
    if (!chartRef.current) return;
    const chart = chartRef.current;
    if (seriesRef.current) {
      clearChartLines();
      try {
        chart.removeSeries(seriesRef.current);
      } catch {}
    }
    const upC = tvSettings?.symbol?.bodyUpColor || '#10b981';
    const downC = tvSettings?.symbol?.bodyDownColor || '#ef4444';
    const wickUp = tvSettings?.symbol?.wickUpColor || upC;
    const wickDown = tvSettings?.symbol?.wickDownColor || downC;
    let s;
    if (chartType === 'hollow_candles') {
      s = chart.addSeries(CandlestickSeries, {
        upColor: 'transparent',
        downColor: downC,
        borderVisible: true,
        borderUpColor: upC,
        borderDownColor: downC,
        wickUpColor: wickUp,
        wickDownColor: wickDown,
      });
    } else if (chartType === 'bar' || chartType === 'high_low') {
      s = chart.addSeries(BarSeries, { upColor: upC, downColor: downC });
    } else if (chartType === 'line' || chartType === 'line_markers' || chartType === 'step_line') {
      s = chart.addSeries(LineSeries, {
        color: '#2563eb',
        lineWidth: 2,
        lineType: chartType === 'step_line' ? 1 : 0,
        pointMarkersVisible: chartType === 'line_markers',
      });
    } else if (chartType === 'baseline') {
      const baseVal = candles.length > 0 ? candles[0].close : 1;
      s = chart.addSeries(BaselineSeries, {
        baseValue: { type: 'price', price: baseVal },
        topLineColor: upC,
        bottomLineColor: downC,
      });
    } else if (chartType === 'columns') {
      s = chart.addSeries(HistogramSeries, { color: '#2563eb' });
    } else if (chartType === 'area' || chartType === 'hlc_area') {
      s = chart.addSeries(AreaSeries, {
        topColor: 'rgba(37, 99, 235, 0.4)',
        bottomColor: 'rgba(37, 99, 235, 0.0)',
        lineColor: '#2563eb',
        lineWidth: 2,
      });
    } else {
      s = chart.addSeries(CandlestickSeries, {
        upColor: upC,
        downColor: downC,
        borderVisible: false,
        wickUpColor: wickUp,
        wickDownColor: wickDown,
      });
    }
    seriesRef.current = s;
    if (candles.length > 0) {
      const isLineLike = ['line', 'line_markers', 'step_line', 'area', 'hlc_area', 'baseline', 'columns'].includes(chartType);
      s.setData(isLineLike ? candles.map((c) => ({ time: c.time, value: c.close })) : candles);
    }
  }, [chartType, tvSettings?.symbol]);

  useEffect(() => {
    if (chartRef.current) {
      try {
        chartRef.current.applyOptions({ height: chartHeight });
      } catch {}
    }
  }, [chartHeight]);

  // Update candle data & plot strategic lines (with exact Forex 5-decimal priceFormat + autoscale covering Entry/SL/TP)
  useEffect(() => {
    if (!seriesRef.current || candles.length === 0) return;

    const lastClose = Number(candles[candles.length - 1]?.close || tradePlan?.entry || 1);
    const dp = /JPY/i.test(activeSymbol) ? 3 : getDecimals(lastClose);
    const fmtPx = (v) => (Number.isFinite(Number(v)) ? Number(v).toFixed(dp) : '');

    // Apply exact asset precision (5 decimals for Forex like GBPAUD/EURUSD, 3 for JPY, 2 for Gold/Indices/BTC)
    try {
      seriesRef.current.applyOptions({
        priceFormat: {
          type: 'price',
          precision: dp,
          minMove: Math.pow(10, -dp),
        },
      });
    } catch {}

    const isLineLike = ['line', 'line_markers', 'step_line', 'area', 'hlc_area', 'baseline', 'columns'].includes(chartType);
    seriesRef.current.setData(
      isLineLike ? candles.map((c) => ({ time: c.time, value: c.close })) : candles
    );

    clearChartLines();

    const hasExplicitSignal = Boolean(
      singleSignalMode ||
      (tradePlan?.entry && (tradePlan?.stopLoss || tradePlan?.sl))
    );

    // Collect key plotted levels so Lightweight Charts autoscale ALWAYS shows Entry, SL & TP on screen
    const autoscaleTargets = [];

    if (autoTrace && strategicOverlay) {
      if (hasExplicitSignal) {
        // Mode Signal / Plan IA : afficher ENTRÉE, STOP LOSS et TAKE PROFIT avec précision exacte
        const rawEntry = Number(tradePlan?.entry || strategicOverlay.entry);
        const rawSl = Number(tradePlan?.stopLoss || tradePlan?.sl || strategicOverlay.sl);
        const rawTp = Number(tradePlan?.takeProfit || tradePlan?.takeProfit1 || tradePlan?.tp || strategicOverlay.tp1);
        const rawDir = String(tradePlan?.direction || decision || strategicOverlay.direction || '').toUpperCase();
        const signalDir =
          rawDir === 'BUY' || rawDir === 'SELL'
            ? rawDir
            : Number.isFinite(rawEntry) && Number.isFinite(rawSl)
            ? rawSl < rawEntry
              ? 'BUY'
              : 'SELL'
            : 'BUY';
        const isBuy = signalDir === 'BUY';

        const entryVal = Number.isFinite(rawEntry) && rawEntry > 0 ? Number(rawEntry.toFixed(dp)) : null;
        const slVal = Number.isFinite(rawSl) && rawSl > 0 ? Number(rawSl.toFixed(dp)) : null;

        // Guarantee a valid Take Profit on the profit side even if legacy plan omitted or inverted it
        let tpVal = Number.isFinite(rawTp) && rawTp > 0 ? Number(rawTp.toFixed(dp)) : null;
        if (entryVal != null && slVal != null) {
          const risk = Math.abs(entryVal - slVal);
          const tpWrongSide = tpVal == null || (isBuy ? tpVal <= entryVal : tpVal >= entryVal);
          if (tpWrongSide && risk > 0) {
            const rrMatch = String(tradePlan?.riskRewardRatio || '').match(/(\d+(?:[.,]\d+)?)\s*$/);
            const rrMult = rrMatch ? Math.max(1, parseFloat(rrMatch[1].replace(',', '.'))) : 3;
            tpVal = Number((entryVal + (isBuy ? 1 : -1) * risk * rrMult).toFixed(dp));
          }
        }

        if (entryVal != null) {
          autoscaleTargets.push(entryVal);
          const lineEntry = seriesRef.current.createPriceLine({
            price: entryVal,
            color: '#2563eb',
            lineWidth: 2,
            lineStyle: LineStyle.Solid,
            axisLabelVisible: true,
            title: getLineTitle(
              isBuy ? '▲ ENTRÉE' : '▼ ENTRÉE',
              `ENTRÉE ${signalDir} (${fmtPx(entryVal)})`
            ),
          });
          linesRef.current.push(lineEntry);
        }

        if (slVal != null) {
          autoscaleTargets.push(slVal);
          const lineSl = seriesRef.current.createPriceLine({
            price: slVal,
            color: '#dc2626',
            lineWidth: 2,
            lineStyle: LineStyle.Solid,
            axisLabelVisible: true,
            title: getLineTitle('STOP LOSS', `STOP LOSS (${fmtPx(slVal)})`),
          });
          linesRef.current.push(lineSl);
        }

        if (tpVal != null) {
          autoscaleTargets.push(tpVal);
          const lineTp = seriesRef.current.createPriceLine({
            price: tpVal,
            color: '#16a34a',
            lineWidth: 2,
            lineStyle: LineStyle.Solid,
            axisLabelVisible: true,
            title: getLineTitle('TAKE PROFIT', `TAKE PROFIT (${fmtPx(tpVal)})`),
          });
          linesRef.current.push(lineTp);
        }

        // Ne tracer aucune autre zone ou niveau supplémentaire sur les graphiques de signaux
        setZoneBoxes({ supply: null, demand: null });
      } else {
      // 1. Supply Zone (clean top tag, leave inner zone clear)
      if (strategicOverlay.supplyZone) {
        const top = seriesRef.current.createPriceLine({
          price: strategicOverlay.supplyZone.top,
          color: '#ef4444',
          lineWidth: 1.5,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: getLineTitle('SUPPLY OB', `SUPPLY OB (${strategicOverlay.supplyZone.top})`),
        });
        const btm = seriesRef.current.createPriceLine({
          price: strategicOverlay.supplyZone.bottom,
          color: 'rgba(239, 68, 68, 0.6)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: getLineTitle('', 'SUPPLY OB BOTTOM'),
        });
        linesRef.current.push(top, btm);
      }

      // 2. Demand Zone (leave inner zone clear, clean bottom tag)
      if (strategicOverlay.demandZone) {
        const top = seriesRef.current.createPriceLine({
          price: strategicOverlay.demandZone.top,
          color: 'rgba(16, 185, 129, 0.6)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: getLineTitle('', 'DEMAND OB TOP'),
        });
        const btm = seriesRef.current.createPriceLine({
          price: strategicOverlay.demandZone.bottom,
          color: '#10b981',
          lineWidth: 1.5,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: getLineTitle('DEMAND OB', `DEMAND OB (${strategicOverlay.demandZone.bottom})`),
        });
        linesRef.current.push(top, btm);
      }

      // 3. Liquidity Pools (compact BSL / SSL markers)
      if (Array.isArray(strategicOverlay.liquidityPools)) {
        strategicOverlay.liquidityPools.forEach((liq) => {
          const isBsl = liq.type.includes('BSL') || liq.type.includes('EQH') || liq.type.includes('HIGH');
          const line = seriesRef.current.createPriceLine({
            price: liq.price,
            color: isBsl ? '#38bdf8' : '#f59e0b',
            lineWidth: 1.5,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: true,
            title: getLineTitle(isBsl ? 'BSL' : 'SSL', isEn ? `LIQUIDITY ${liq.type}` : `LIQUIDITÉ ${liq.type}`),
          });
          linesRef.current.push(line);
        });
      }

      // 4. Trade Plan Lines (Clean badges: ▲ ENTRY / ▼ ENTRY, SL, TP1, TP2)
      if (strategicOverlay.entry) {
        autoscaleTargets.push(Number(strategicOverlay.entry));
        const lineEntry = seriesRef.current.createPriceLine({
          price: strategicOverlay.entry,
          color: '#3b82f6',
          lineWidth: 2,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: getLineTitle(
            strategicOverlay.direction === 'BUY' ? '▲ ENTRY' : '▼ ENTRY',
            isEn
              ? `ENTRY ${strategicOverlay.direction} (${fmtPx(strategicOverlay.entry)})`
              : `ENTRÉE ${strategicOverlay.direction} (${fmtPx(strategicOverlay.entry)})`
          ),
        });
        linesRef.current.push(lineEntry);
      }

      if (strategicOverlay.sl) {
        autoscaleTargets.push(Number(strategicOverlay.sl));
        const lineSl = seriesRef.current.createPriceLine({
          price: strategicOverlay.sl,
          color: '#dc2626',
          lineWidth: 1.5,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: getLineTitle('SL', `SL (${fmtPx(strategicOverlay.sl)})`),
        });
        linesRef.current.push(lineSl);
      }

      if (strategicOverlay.tp1) {
        autoscaleTargets.push(Number(strategicOverlay.tp1));
        const lineTp1 = seriesRef.current.createPriceLine({
          price: strategicOverlay.tp1,
          color: '#16a34a',
          lineWidth: 1.5,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: getLineTitle('TP1', `TP1 (${fmtPx(strategicOverlay.tp1)})`),
        });
        linesRef.current.push(lineTp1);
      }

      if (strategicOverlay.tp2) {
        const lineTp2 = seriesRef.current.createPriceLine({
          price: strategicOverlay.tp2,
          color: '#059669',
          lineWidth: 1.5,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: getLineTitle('TP2', `TP2 (${fmtPx(strategicOverlay.tp2)})`),
        });
        linesRef.current.push(lineTp2);
      }

      // Update box overlay coordinates safely
      try {
        const sTop = strategicOverlay.supplyZone ? seriesRef.current.priceToCoordinate(strategicOverlay.supplyZone.top) : null;
        const sBtm = strategicOverlay.supplyZone ? seriesRef.current.priceToCoordinate(strategicOverlay.supplyZone.bottom) : null;
        const dTop = strategicOverlay.demandZone ? seriesRef.current.priceToCoordinate(strategicOverlay.demandZone.top) : null;
        const dBtm = strategicOverlay.demandZone ? seriesRef.current.priceToCoordinate(strategicOverlay.demandZone.bottom) : null;

        setZoneBoxes({
          supply:
            sTop != null && sBtm != null
              ? { top: Math.min(sTop, sBtm), height: Math.max(8, Math.abs(sBtm - sTop)) }
              : null,
          demand:
            dTop != null && dBtm != null
              ? { top: Math.min(dTop, dBtm), height: Math.max(8, Math.abs(dBtm - dTop)) }
              : null,
        });
      } catch {
        // ignore
      }
      } // end else hasExplicitSignal
    }

    // Expand right price-scale autoscale to ALWAYS include Entry, SL & TP so Take Profit is NEVER clipped off-screen!
    const validTargets = autoscaleTargets.filter((v) => Number.isFinite(v) && v > 0);
    try {
      if (validTargets.length > 0) {
        const minTarget = Math.min(...validTargets);
        const maxTarget = Math.max(...validTargets);
        seriesRef.current.applyOptions({
          autoscaleInfoProvider: (original) => {
            const res = original();
            if (!res || !res.priceRange) {
              return { priceRange: { minValue: minTarget, maxValue: maxTarget } };
            }
            const nextMin = Math.min(res.priceRange.minValue, minTarget);
            const nextMax = Math.max(res.priceRange.maxValue, maxTarget);
            const pad = Math.max((nextMax - nextMin) * 0.06, Math.pow(10, -dp) * 5);
            return {
              ...res,
              priceRange: {
                minValue: nextMin - pad,
                maxValue: nextMax + pad,
              },
            };
          },
        });
      } else {
        seriesRef.current.applyOptions({ autoscaleInfoProvider: undefined });
      }
    } catch {}

    if (chartRef.current) {
      try {
        chartRef.current.priceScale('right').applyOptions({ autoScale: true });
        if (singleSignalMode && candles.length > 70) {
          chartRef.current.timeScale().setVisibleLogicalRange({
            from: Math.max(0, candles.length - 68),
            to: candles.length + 10,
          });
        } else {
          chartRef.current.timeScale().fitContent();
        }
      } catch {}
    }
  }, [candles, strategicOverlay, autoTrace, labelMode, getLineTitle, singleSignalMode, isEn, activeSymbol, tradePlan, decision, chartType]);

  const [liveTickBar, setLiveTickBar] = useState(null);
  const liveBarRef = useRef(null);

  useEffect(() => {
    if (!candles || candles.length === 0) {
      liveBarRef.current = null;
      setLiveTickBar(null);
      return undefined;
    }
    liveBarRef.current = candles[candles.length - 1];
    setLiveTickBar(null);

    const stop = startLivePriceStream({
      symbol: activeSymbol,
      getCurrentPrice: () => liveBarRef.current?.close,
      onPrice: (nextPrice) => {
        const curBar = liveBarRef.current;
        if (!curBar) return;
        const tick = applyLiveTickToBar(curBar, nextPrice, activeTf);
        if (!tick) return;
        liveBarRef.current = tick.bar;
        if (seriesRef.current) {
          try {
            const isLineLike = ['line', 'line_markers', 'step_line', 'area', 'hlc_area', 'baseline', 'columns'].includes(chartType);
            seriesRef.current.update(isLineLike ? { time: tick.bar.time, value: tick.bar.close } : tick.bar);
          } catch {}
        }
        setLiveTickBar(tick.bar);
      },
    });

    return () => stop();
  }, [candles, activeSymbol, activeTf, chartType]);

  const lastBar = liveTickBar || candles[candles.length - 1];

  return (
    <div ref={chartWrapperRef} className="card overflow-hidden p-0 border border-gray-200 dark:border-gray-800 shadow-md">
      {/* TradingView Top Navbar (Chart Mode: NO Replay & NO Undo/Redo) */}
      <TradingViewNavbar
        mode="chart"
        symbol={activeSymbol}
        provider={activeProvider}
        onSelectSymbol={(sym, prov) => {
          const formatted = sym.length === 6 && !sym.includes('/') ? `${sym.slice(0, 3)}/${sym.slice(3)}` : sym;
          setActiveSymbol(formatted);
          if (prov) setActiveProvider(prov);
        }}
        timeframe={activeTf}
        onSelectTimeframe={(tf) => setActiveTf(normalizeTimeframe(tf))}
        chartType={chartType}
        onSelectChartType={(ct) => setChartType(ct)}
        activeIndicators={activeIndicators}
        onToggleIndicator={(indId) => {
          setActiveIndicators((prev) => ({ ...prev, [indId]: !prev[indId] }));
          toast.success(`Indicateur "${indId}" mis à jour`);
        }}
        onApplyIndicatorTemplate={(tpl) => setActiveIndicators(tpl || {})}
        alerts={tvAlerts}
        onCreateAlert={(al) => setTvAlerts((prev) => [al, ...prev])}
        onDeleteAlert={(id) => setTvAlerts((prev) => prev.filter((x) => x.id !== id))}
        tvSettings={tvSettings}
        onApplySettings={handleApplyTvSettings}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onTakeSnapshot={handleTakeSnapshot}
        candles={candles}
        currentPrice={lastBar?.close || 0}
        activeBroker={activeBroker}
        onSelectBroker={(id) => setActiveBroker(id)}
        rightSlot={
          <div className="hidden md:flex items-center gap-1.5">
            {refreshing && <RefreshCw className="h-3.5 w-3.5 animate-spin text-brand-500" />}
            {isRealFeed ? (
              <Badge tone="green">
                <Zap className="h-3 w-3" /> Live {feedSource}
              </Badge>
            ) : (
              <Badge tone="yellow">Flux Continu</Badge>
            )}
            <button
              type="button"
              onClick={() => setLabelMode((m) => (m === 'clean' ? 'minimal' : m === 'minimal' ? 'full' : 'clean'))}
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold bg-gray-800 text-gray-300 border border-gray-700 hover:bg-gray-700"
            >
              <Layers className="h-3 w-3 text-brand-500" />
              <span>{labelMode === 'clean' ? 'Épuré' : labelMode === 'minimal' ? 'Axe seul' : 'Complet'}</span>
            </button>
            <button
              onClick={() => setAutoTrace(!autoTrace)}
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                autoTrace ? 'bg-emerald-600 text-white' : 'bg-gray-800 text-gray-400'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              <span>{autoTrace ? 'Tracage' : 'Masqué'}</span>
            </button>
          </div>
        }
      />

      {/* Strategic Status Bar */}
      {strategicOverlay && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-b border-gray-200 dark:border-gray-800 bg-gray-900/40 px-4 py-2 text-xs">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-gray-400 block font-semibold">
              Stratégie Appliquée
            </span>
            <span className="font-bold text-brand-400 truncate block">
              {strategicOverlay.strategyName}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-gray-400 block font-semibold">
              Structure de Marché
            </span>
            <span className="font-bold text-gray-200 truncate block">
              {strategicOverlay.structure}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-gray-400 block font-semibold">
              Biais & Setup
            </span>
            <span
              className={`font-black uppercase ${
                strategicOverlay.direction === 'BUY' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {strategicOverlay.direction} · R:R {strategicOverlay.riskReward}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-gray-400 block font-semibold">
              Score de Réussite
            </span>
            <span className="font-bold text-emerald-400">{strategicOverlay.biasScore}%</span>
          </div>
        </div>
      )}

      {/* Canvas Area with TradingView Left Sidebar */}
      <div className="flex w-full bg-[#090d16] text-slate-200">
        <TradingViewLeftSidebar
          activeTool={activeDrawingTool}
          cursorMode={cursorMode}
          onSelectCursor={(c) => {
            setCursorMode(c);
            setPendingSticker(null);
            if (c === 'eraser') toast('Mode Gomme : cliquez sur un dessin pour le supprimer', { icon: '🧹' });
          }}
          onSelectTool={(toolId, label) => {
            setPendingSticker(null);
            setActiveDrawingTool(toolId);
            if (toolId !== 'none') {
              toast(`Outil actif : ${label || toolId}`, { icon: '✏️' });
            }
          }}
          onSelectEmojiOrSticker={(val, kind) => {
            setActiveDrawingTool('sticker');
            setPendingSticker(val);
            toast(`Cliquez sur le graphique pour placer votre ${kind}`, { icon: val });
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
          indicatorsCount={Object.values(activeIndicators).filter(Boolean).length}
          onRemoveDrawings={() => {
            setDrawings([]);
            toast.success('Dessins supprimés');
          }}
          onRemoveIndicators={() => {
            setActiveIndicators({});
            toast.success('Indicateurs supprimés');
          }}
          onRemoveAll={() => {
            setDrawings([]);
            setActiveIndicators({});
            toast.success('Dessins et indicateurs supprimés');
          }}
          alwaysRemoveDrawings={alwaysRemoveDrawings}
          onToggleAlwaysRemove={() => setAlwaysRemoveDrawings((v) => !v)}
          onAiRange={() => toast('AI Range : cliquez deux points sur le graphique', { icon: '✨' })}
        />
        {/* Central Chart + Bottom Bar */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#090d16]">
          <div
            className="relative flex-1 min-h-[480px] w-full bg-[#090d16]"
            onContextMenu={(e) => {
              e.preventDefault();
              if (!chartContainerRef.current || !seriesRef.current) return;
              const rect = chartContainerRef.current.getBoundingClientRect();
              const px = e.clientX - rect.left;
              const py = e.clientY - rect.top;
              let clickedP = seriesRef.current.coordinateToPrice(py);
              if (clickedP == null || !Number.isFinite(clickedP)) clickedP = lastBar?.close || 1;
              let clickedT = null;
              try {
                clickedT = chartRef.current?.timeScale().coordinateToTime(px) ?? lastBar?.time ?? null;
              } catch {}
              const dp = getDecimals(clickedP || 1);
              setContextMenu({
                open: true,
                x: e.clientX,
                y: e.clientY,
                price: Number(Number(clickedP).toFixed(dp)),
                time: typeof clickedT === 'number' ? clickedT : lastBar?.time ?? null,
              });
            }}
          >
            <TradingViewStatusOverlay
              symbol={activeSymbol}
              timeframe={activeTf}
              provider={activeProvider}
              bar={lastBar}
              decimals={getDecimals(lastBar?.close || 1)}
              showBuySell={!singleSignalMode && tvSettings?.trading?.buySellButtons !== false}
              onSell={() => toast.success(`Ordre SELL ${activeSymbol} @ ${lastBar?.close}`)}
              onBuy={() => toast.success(`Ordre BUY ${activeSymbol} @ ${lastBar?.close}`)}
            />
            <style>{`
              #tv-attr-logo, a[href*="tradingview.com"], [data-tv-attr-logo] {
                display: none !important;
                visibility: hidden !important;
                opacity: 0 !important;
                pointer-events: none !important;
              }
            `}</style>
            <ChartDrawingOverlay
              chartRef={chartRef}
              seriesRef={seriesRef}
              candles={candles}
              symbol={activeSymbol}
              timeframe={activeTf}
              activeTool={activeDrawingTool}
              cursorMode={cursorMode}
              pendingSticker={pendingSticker}
              drawings={drawings}
              setDrawings={setDrawings}
              hidden={hideState.drawings}
              locked={lockState.drawings}
              keepDrawing={keepDrawing}
              magnetMode={magnetMode}
              lockVerticalCursor={lockVerticalCursor}
              onCopyDrawing={(d) => setCopiedDrawing(JSON.parse(JSON.stringify(d)))}
              externalSelectedId={selectedDrawingId}
              onExternalSelectId={setSelectedDrawingId}
              onToolFinished={() => {
                setActiveDrawingTool('none');
                setPendingSticker(null);
              }}
            />
        {loading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/60 backdrop-blur-sm">
            <Spinner />
          </div>
        )}

        {/* Shaded visual zones */}
        {autoTrace && zoneBoxes.supply && (
          <div
            className="pointer-events-none absolute left-0 right-16 z-10 border-y border-red-500/40 bg-red-500/10"
            style={{
              top: `${zoneBoxes.supply.top}px`,
              height: `${zoneBoxes.supply.height}px`,
            }}
          >
            <span className="absolute left-3 top-1 text-[9px] font-bold uppercase tracking-wider text-red-400">
              {strategicOverlay?.supplyZone?.shortLabel || 'SUPPLY ZONE OB'}
            </span>
          </div>
        )}

        {autoTrace && zoneBoxes.demand && (
          <div
            className="pointer-events-none absolute left-0 right-16 z-10 border-y border-emerald-500/40 bg-emerald-500/10"
            style={{
              top: `${zoneBoxes.demand.top}px`,
              height: `${zoneBoxes.demand.height}px`,
            }}
          >
            <span className="absolute left-3 top-1 text-[9px] font-bold uppercase tracking-wider text-emerald-400">
              {strategicOverlay?.demandZone?.shortLabel || 'DEMAND ZONE OB'}
            </span>
          </div>
        )}

        {/* Minimalist Floating HUD: hidden on narrow mobile in signal mode to keep candles crystal clear */}
        {autoTrace && strategicOverlay && (() => {
          const hudDp = /JPY/i.test(activeSymbol) ? 3 : getDecimals(candles[candles.length - 1]?.close || tradePlan?.entry || 1);
          const hudEntry = Number(tradePlan?.entry || strategicOverlay.entry);
          const hudSl = Number(tradePlan?.stopLoss || tradePlan?.sl || strategicOverlay.sl);
          const hudDirRaw = String(tradePlan?.direction || decision || strategicOverlay.direction || '').toUpperCase();
          const hudDir = hudDirRaw === 'BUY' || hudDirRaw === 'SELL' ? hudDirRaw : (hudSl < hudEntry ? 'BUY' : 'SELL');
          const hudIsBuy = hudDir === 'BUY';
          let hudTp = Number(tradePlan?.takeProfit || tradePlan?.takeProfit1 || tradePlan?.tp || strategicOverlay.tp1);
          if (Number.isFinite(hudEntry) && Number.isFinite(hudSl) && hudEntry > 0 && hudSl > 0) {
            const risk = Math.abs(hudEntry - hudSl);
            const badTp = !Number.isFinite(hudTp) || (hudIsBuy ? hudTp <= hudEntry : hudTp >= hudEntry);
            if (badTp && risk > 0) {
              const rrM = String(tradePlan?.riskRewardRatio || '').match(/(\d+(?:[.,]\d+)?)\s*$/);
              const mult = rrM ? Math.max(1, parseFloat(rrM[1].replace(',', '.'))) : 3;
              hudTp = hudEntry + (hudIsBuy ? 1 : -1) * risk * mult;
            }
          }
          const hudRr =
            Number.isFinite(hudEntry) && Number.isFinite(hudSl) && Number.isFinite(hudTp) && Math.abs(hudEntry - hudSl) > 0
              ? `1:${(Math.abs(hudTp - hudEntry) / Math.abs(hudEntry - hudSl)).toFixed(1)}`
              : null;
          return (
          <div className={`absolute top-2.5 right-16 z-10 pointer-events-none flex-wrap gap-1 max-w-[85%] justify-end ${singleSignalMode ? 'hidden md:flex' : 'flex'}`}>
            {Number.isFinite(hudEntry) && hudEntry > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-blue-950/80 backdrop-blur-md border border-blue-500/40 text-[9.5px] font-mono font-bold text-blue-300 shadow">
                {hudIsBuy ? '▲ ENTRÉE' : '▼ ENTRÉE'} {hudEntry.toFixed(hudDp)}
              </span>
            )}
            {Number.isFinite(hudSl) && hudSl > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-rose-950/80 backdrop-blur-md border border-rose-500/40 text-[9.5px] font-mono font-bold text-rose-300 shadow">
                SL {hudSl.toFixed(hudDp)}
              </span>
            )}
            {Number.isFinite(hudTp) && hudTp > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-950/80 backdrop-blur-md border border-emerald-500/40 text-[9.5px] font-mono font-bold text-emerald-300 shadow">
                TP {hudTp.toFixed(hudDp)}
              </span>
            )}
            {hudRr && (
              <span className="px-2 py-0.5 rounded-md bg-slate-900/85 backdrop-blur-md border border-cyan-500/40 text-[9.5px] font-mono font-bold text-cyan-300 shadow">
                R:R {hudRr}
              </span>
            )}
            {!(singleSignalMode || (tradePlan?.entry && (tradePlan?.stopLoss || tradePlan?.sl))) && strategicOverlay.supplyZone && (
              <span className="px-2 py-0.5 rounded-md bg-red-950/70 backdrop-blur-md border border-red-500/30 text-[9px] font-mono font-semibold text-red-300 shadow">
                OB SUPPLY
              </span>
            )}
            {!(singleSignalMode || (tradePlan?.entry && (tradePlan?.stopLoss || tradePlan?.sl))) && strategicOverlay.demandZone && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-950/70 backdrop-blur-md border border-emerald-500/30 text-[9px] font-mono font-semibold text-emerald-300 shadow">
                OB DEMAND
              </span>
            )}
          </div>
          );
        })()}

          <div ref={chartContainerRef} style={{ height: `${chartHeight}px` }} className="w-full touch-pan-x touch-pan-y" />
          {/* Interactive Chart Stretch & Zoom Bar */}
          <div className="flex items-center justify-between border-t border-slate-800/80 bg-[#0b1020] px-3 py-1 text-[11px] text-slate-400">
            <div
              className="flex items-center gap-1.5 cursor-ns-resize select-none hover:text-white transition touch-none"
              title="Glisser verticalement pour étirer la hauteur du graphique"
              onPointerDown={(e) => {
                e.preventDefault();
                const startY = e.clientY;
                const startH = chartHeight;
                const onMove = (mv) => setChartHeight(Math.max(300, Math.min(920, startH + (mv.clientY - startY))));
                const onUp = () => {
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
              }}
            >
              <span>↕</span>
              <span className="font-semibold">Étirer graphique ({chartHeight}px)</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  try {
                    const r = chartRef.current?.timeScale().getVisibleLogicalRange();
                    if (r) {
                      const span = (r.to - r.from) * 0.25;
                      chartRef.current.timeScale().setVisibleLogicalRange({ from: r.from - span, to: r.to + span * 0.2 });
                    }
                  } catch {}
                }}
                className="rounded px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
                title="Dézoomer horizontalement"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    const r = chartRef.current?.timeScale().getVisibleLogicalRange();
                    if (r) {
                      const span = (r.to - r.from) * 0.2;
                      chartRef.current.timeScale().setVisibleLogicalRange({ from: r.from + span, to: r.to - span * 0.2 });
                    }
                  } catch {}
                }}
                className="rounded px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
                title="Zoomer / Étirer les bougies"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => {
                  setChartHeight((h) => (h >= 620 ? 440 : 640));
                  try {
                    chartRef.current?.priceScale('right').applyOptions({ autoScale: true });
                    chartRef.current?.timeScale().fitContent();
                  } catch {}
                }}
                className="rounded px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-brand-400 font-semibold"
                title="Agrandir / Réinitialiser la vue"
              >
                {chartHeight >= 620 ? 'Réduire' : 'Agrandir'}
              </button>
            </div>
          </div>
          </div>
          <TradingViewBottomBar
            activeRange={activeRange}
            onSelectRange={(r) => {
              setActiveRange(r);
              if (chartRef.current) {
                try {
                  chartRef.current.timeScale().fitContent();
                } catch {}
              }
            }}
            onOpenGoToDate={() => toast('Sélectionnez la plage sur le graphique', { icon: '📅' })}
            timezone="UTC-5"
          />
        </div>
        <TradingViewRightSidebar
          activePanel={rightPanel}
          onSelectPanel={(p) => setRightPanel(p)}
          alertsCount={tvAlerts.length}
        />
      </div>

      {/* Bottom Confluences Footer */}
      {strategicOverlay?.confluences?.length > 0 && (
        <div className="border-t border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/40 p-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs text-gray-600 dark:text-gray-300">
            <span className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Confluences Synchronisées :
            </span>
            {strategicOverlay.confluences.map((c, i) => (
              <span key={i} className="flex items-center gap-1 text-[11px]">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                <span>{c}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      <TradingViewContextMenu
        open={contextMenu.open}
        position={{ x: contextMenu.x, y: contextMenu.y }}
        symbol={activeSymbol}
        clickedPrice={contextMenu.price}
        currentPrice={lastBar?.close || 0}
        decimals={getDecimals(lastBar?.close || 1)}
        drawingsCount={drawings.length}
        canPaste={Boolean(copiedDrawing)}
        lockVerticalCursor={lockVerticalCursor}
        onClose={() => setContextMenu((prev) => ({ ...prev, open: false }))}
        onResetChartView={() => {
          try {
            chartRef.current?.timeScale().fitContent();
            chartRef.current?.priceScale('right').applyOptions({ autoScale: true });
            toast.success('Vue du graphique réinitialisée');
          } catch {}
        }}
        onCopyPrice={(priceStr) => {
          try { navigator.clipboard?.writeText(String(priceStr)); } catch {}
          toast.success(`Prix ${priceStr} copié`);
        }}
        onPasteDrawing={(priceNum) => {
          if (!copiedDrawing) {
            toast('Aucun tracé copié');
            return;
          }
          const cloned = {
            ...JSON.parse(JSON.stringify(copiedDrawing)),
            id: Date.now().toString(36),
            price: priceNum || copiedDrawing.price,
            p1: copiedDrawing.p1 ? { ...copiedDrawing.p1, price: priceNum || copiedDrawing.p1.price } : undefined,
          };
          setDrawings((prev) => [...prev, cloned]);
          setSelectedDrawingId(cloned.id);
          toast.success('Tracé collé');
        }}
        onAddAlert={(priceNum, priceStr) => {
          setTvAlerts((prev) => [
            { id: Date.now().toString(36), symbol: activeSymbol, timeframe: activeTf, price: priceNum, message: `${activeSymbol} @ ${priceStr}`, active: true },
            ...prev,
          ]);
          toast.success(`Alerte ajoutée sur ${activeSymbol} à ${priceStr}`);
        }}
        onQuickLimitOrder={(priceNum, priceStr, oType) => {
          if (seriesRef.current) {
            const line = seriesRef.current.createPriceLine({
              price: priceNum,
              color: oType.startsWith('BUY') ? '#10b981' : '#ef4444',
              lineWidth: 1.5,
              lineStyle: LineStyle.Dashed,
              axisLabelVisible: true,
              title: `${oType.replace('_', ' ')} @ ${priceStr}`,
            });
            linesRef.current.push(line);
          }
          toast.success(`Ordre ${oType.replace('_', ' ')} (1 lot) ${activeSymbol} @ ${priceStr}`);
        }}
        onQuickStopOrder={(priceNum, priceStr, oType) => {
          if (seriesRef.current) {
            const line = seriesRef.current.createPriceLine({
              price: priceNum,
              color: oType.startsWith('BUY') ? '#10b981' : '#ef4444',
              lineWidth: 1.5,
              lineStyle: LineStyle.Dashed,
              axisLabelVisible: true,
              title: `${oType.replace('_', ' ')} @ ${priceStr}`,
            });
            linesRef.current.push(line);
          }
          toast.success(`Ordre ${oType.replace('_', ' ')} (1 lot) ${activeSymbol} @ ${priceStr}`);
        }}
        onOpenAddOrder={(_, priceStr) => toast(`Ordre prêt pour ${activeSymbol} @ ${priceStr}`, { icon: '📊' })}
        onToggleLockVerticalCursor={() => {
          setLockVerticalCursor((v) => {
            const next = !v;
            if (chartRef.current) {
              try {
                chartRef.current.applyOptions({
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
        onSaveChartTemplate={() => ({ chartType, tvSettings })}
        onApplyDefaultTemplate={() => {
          handleApplyTvSettings(DEFAULT_TV_SETTINGS);
          toast.success('Template par défaut appliqué');
        }}
        onApplyChartTemplate={(tpl) => {
          if (tpl.tvSettings) handleApplyTvSettings(tpl.tvSettings);
          else if (tpl.chartBg) {
            handleApplyTvSettings({
              ...tvSettings,
              symbol: { ...tvSettings.symbol, bodyUpColor: tpl.upColor || '#089981', bodyDownColor: tpl.downColor || '#f23645' },
              canvas: { ...tvSettings.canvas, backgroundColor: tpl.chartBg, verticalGridColor: tpl.gridColor || '#1e293b', horizontalGridColor: tpl.gridColor || '#1e293b' },
            });
          }
        }}
        onRemoveAllDrawings={() => {
          setDrawings([]);
          toast.success('Tous les tracés supprimés');
        }}
        onOpenSettings={() => setSettingsModalOpen(true)}
      />

      <ChartTableViewModal
        open={tableViewOpen}
        onClose={() => setTableViewOpen(false)}
        candles={candles}
        symbol={activeSymbol}
        timeframe={activeTf}
        decimals={getDecimals(lastBar?.close || 1)}
      />

      <ChartObjectTreeModal
        open={objectTreeOpen}
        onClose={() => setObjectTreeOpen(false)}
        drawings={drawings}
        selectedDrawingId={selectedDrawingId}
        onSelectDrawing={(id) => {
          setSelectedDrawingId(id);
          setObjectTreeOpen(false);
        }}
        onToggleHide={(id) => setDrawings((prev) => prev.map((d) => (d.id === id ? { ...d, hidden: !d.hidden } : d)))}
        onToggleLock={(id) => setDrawings((prev) => prev.map((d) => (d.id === id ? { ...d, locked: !d.locked } : d)))}
        onDeleteDrawing={(id) => setDrawings((prev) => prev.filter((d) => d.id !== id))}
        onClearAll={() => setDrawings([])}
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
