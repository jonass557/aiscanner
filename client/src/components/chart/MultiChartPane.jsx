import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createChart, CandlestickSeries, ColorType, CrosshairMode } from 'lightweight-charts';
import {
  Calendar,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Scissors,
  SkipBack,
  SkipForward,
  Star,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { marketApi } from '../../services/endpoints.js';
import { sanitizeCandles, generateRealisticCandles, getDecimals } from '../../utils/candleSanitizer.js';
import { startLivePriceStream, applyLiveTickToBar } from '../../utils/liveTickStream.js';
import {
  toUnixSec as toUnixSecPure,
  inferBarIntervalSec,
  timeToLogical,
  logicalToTime,
  logicalToExactCoordinate,
} from '../../utils/chartCoords.js';
import { ADVANCED_1PT_TOOLS, MULTI_POINT_PATTERNS } from './SharedAdvancedDrawings.jsx';
import BacktestDrawingsSvg from './BacktestDrawingsSvg.jsx';
import OrderflowOverlay from './OrderflowOverlay.jsx';

const PANE_TIMEFRAMES = ['1m', '5m', '15m', '30m', '1h', '2h', '4h', '1d'];
const REPLAY_SPEEDS = [1, 2, 4, 8, 15];
const DEFAULT_TEXT_TOOL_TYPES = [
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

/**
 * Full-height, live-streaming, Replay-capable & full-drawing-enabled secondary chart pane
 * used when the user chooses a multi-chart layout (2..16 charts) inside "My Layout".
 */
export default function MultiChartPane({
  paneIndex,
  symbol = 'GBPJPY',
  timeframe = '1h',
  provider = 'OANDA',
  isActive = false,
  chartBg = '#090d16',
  upColor = '#10b981',
  downColor = '#ef4444',
  favoriteSymbols = [],
  allSymbols = [],
  syncDateRange = false,
  primaryReplayTime = null,
  // Shared drawing tools state from Backtesting workspace
  drawings = [],
  setDrawings,
  activeDrawingTool = 'none',
  activeDrawingToolRef,
  setActiveDrawingTool,
  selectedDrawingId = null,
  setSelectedDrawingId,
  cursorMode = 'cross',
  magnetModeRef,
  keepDrawingRef,
  lockState = { drawings: false, indicators: false },
  lockStateRef,
  hideState = { drawings: false, indicators: false, positions: false },
  draftToolConfigRef,
  tryConsumeDrawingToolQuota,
  TEXT_TOOL_TYPES = DEFAULT_TEXT_TOOL_TYPES,
  formatPrice: formatPriceProp,
  orderflowTools = {},
  onFocus,
  onChangeSymbol,
  onChangeTimeframe,
  onToggleFavorite,
  onMaximize,
}) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const seriesRef = useRef(null);
  const allBarsRef = useRef([]);
  const liveBarRef = useRef(null);
  const cutModeRef = useRef(false);
  const timeframeRef = useRef(timeframe);
  useEffect(() => {
    timeframeRef.current = timeframe;
  }, [timeframe]);

  // Isolated per-pane drag, brush, multi-point & text editing refs/state (never collides with Pane 0)
  const [dragState, setDragState] = useState(null);
  const dragStateRef = useRef(null);
  useEffect(() => {
    dragStateRef.current = dragState;
  }, [dragState]);
  const commitDragRef = useRef(null);
  const beginDragRef = useRef(null);
  const lastFinishPlacementTimeRef = useRef(0);
  const didDragTextRef = useRef(false);
  const multiPointRef = useRef(null);
  const multiPointCleanupRef = useRef(null);
  const [isBrushing, setIsBrushing] = useState(false);
  const [brushPoints, setBrushPoints] = useState([]);
  const [laserPos, setLaserPos] = useState(null);
  const [editingTextId, setEditingTextId] = useState(null);
  const [editingTextDraft, setEditingTextDraft] = useState('');
  const [renderTick, setRenderTick] = useState(0);

  // Local fallback refs if optional parent refs aren't supplied
  const localActiveToolRef = useRef(activeDrawingTool);
  useEffect(() => {
    localActiveToolRef.current = activeDrawingTool;
  }, [activeDrawingTool]);
  const effActiveToolRef = activeDrawingToolRef || localActiveToolRef;

  const localMagnetRef = useRef('off');
  const effMagnetRef = magnetModeRef || localMagnetRef;

  const localKeepRef = useRef(false);
  const effKeepRef = keepDrawingRef || localKeepRef;

  const localLockRef = useRef(lockState);
  useEffect(() => {
    localLockRef.current = lockState;
  }, [lockState]);
  const effLockRef = lockStateRef || localLockRef;

  const localDraftRef = useRef({});
  const effDraftRef = draftToolConfigRef || localDraftRef;

  useEffect(() => {
    return () => {
      multiPointCleanupRef.current?.();
      multiPointCleanupRef.current = null;
    };
  }, []);

  const [loading, setLoading] = useState(true);
  const [allBars, setAllBars] = useState([]);
  const [replayIndex, setReplayIndex] = useState(0);
  const [cutIndex, setCutIndex] = useState(0);
  const [cutMode, setCutMode] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [cutDateInput, setCutDateInput] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 2);
    return d.toISOString().slice(0, 10);
  });
  const [liveBar, setLiveBar] = useState(null);
  const [openPrice, setOpenPrice] = useState(null);

  useEffect(() => {
    cutModeRef.current = cutMode;
  }, [cutMode]);

  const symMeta = useMemo(
    () =>
      allSymbols.find((p) => p.symbol === symbol) || {
        symbol,
        label: symbol,
        base: /JPY/i.test(symbol)
          ? 155
          : /XAU/i.test(symbol)
          ? 2650
          : /BTC/i.test(symbol)
          ? 68000
          : /VOLATILITY/i.test(symbol)
          ? 80500
          : 1.08,
        category: 'forex',
      },
    [allSymbols, symbol]
  );

  const visibleCandles = useMemo(() => {
    if (!allBars.length || replayIndex <= 0) return [];
    return allBars.slice(0, Math.min(allBars.length, replayIndex));
  }, [allBars, replayIndex]);

  const isFav = favoriteSymbols.includes(symbol);
  const isInReplay = allBars.length > 0 && replayIndex > 0 && replayIndex < allBars.length;
  const activeBar = isInReplay
    ? allBars[Math.min(allBars.length - 1, Math.max(0, replayIndex - 1))]
    : liveBar || allBars[allBars.length - 1] || null;
  const currentPrice = activeBar?.close ?? symMeta.base;
  const dp = getDecimals(currentPrice);

  const formatPrice = useCallback(
    (p) => {
      if (typeof formatPriceProp === 'function') return formatPriceProp(p);
      if (p == null || !Number.isFinite(Number(p))) return '';
      const dec = getDecimals(Number(p));
      return Number(p).toFixed(dec);
    },
    [formatPriceProp]
  );

  const toUnixSec = useCallback((t) => toUnixSecPure(t), []);

  const getCoords = useCallback(
    (time, price) => {
      if (!chartRef.current || !seriesRef.current || time == null || price == null) return null;
      try {
        const ts = chartRef.current.timeScale();
        const sec = toUnixSec(time) ?? Number(time);
        const y = seriesRef.current.priceToCoordinate(price);
        if (y == null || Number.isNaN(y)) return null;

        let x = null;
        const bars = allBarsRef.current;
        if (bars.length > 0 && Number.isFinite(sec)) {
          const barSec = inferBarIntervalSec(bars, timeframeRef.current);
          const logical = timeToLogical(sec, bars, barSec);
          if (logical != null && Number.isFinite(logical)) {
            x = logicalToExactCoordinate(ts, logical);
          }
        } else if (Number.isInteger(sec)) {
          x = ts.timeToCoordinate(sec);
        }
        if (x == null || Number.isNaN(x)) return null;
        return { x, y };
      } catch {
        return null;
      }
    },
    [toUnixSec]
  );

  const getPointFromCoords = useCallback(
    (pixelX, pixelY) => {
      if (!chartRef.current || !seriesRef.current) return null;
      try {
        const ts = chartRef.current.timeScale();
        const price = seriesRef.current.coordinateToPrice(pixelY);
        const bars = allBarsRef.current;
        let logical = ts.coordinateToLogical(pixelX);

        if (logical != null && Number.isFinite(logical) && bars.length > 0) {
          if (effMagnetRef.current !== 'off') {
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
    },
    [effMagnetRef]
  );

  const snapBacktestPrice = useCallback(
    (rawPrice, timeSec) => {
      if (effMagnetRef.current === 'off' || !allBarsRef.current.length || !Number.isFinite(rawPrice)) {
        return rawPrice;
      }
      const tNum = toUnixSec(timeSec);
      const bar = allBarsRef.current.find((c) => c.time === tNum);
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
    },
    [effMagnetRef, toUnixSec]
  );

  const focusTail = useCallback((idx) => {
    const chart = chartRef.current;
    if (!chart || !idx || idx <= 0) return;
    requestAnimationFrame(() => {
      try {
        chart.priceScale('right').applyOptions({ autoScale: true });
        chart.timeScale().setVisibleLogicalRange({
          from: Math.max(0, idx - 65),
          to: idx + 5,
        });
      } catch {}
      requestAnimationFrame(() => {
        setRenderTick((t) => (t + 1) % 1000000);
      });
    });
  }, []);

  // Initialize Lightweight Charts instance for this pane (fills 100% width & height with ResizeObserver)
  useEffect(() => {
    if (!containerRef.current) return undefined;
    const el = containerRef.current;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: chartBg || '#090d16' },
        textColor: '#94a3b8',
        fontSize: 10,
      },
      grid: {
        vertLines: { color: 'rgba(30, 41, 59, 0.35)' },
        horzLines: { color: 'rgba(30, 41, 59, 0.35)' },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: '#1e293b', autoScale: true },
      timeScale: { borderColor: '#1e293b', timeVisible: true, secondsVisible: false },
      width: Math.max(200, el.clientWidth || 320),
      height: Math.max(180, el.clientHeight || 360),
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor,
      downColor,
      borderVisible: false,
      wickUpColor: upColor,
      wickDownColor: downColor,
    });

    chartRef.current = chart;
    seriesRef.current = series;

    // Click handler: deselect drawing when clicking empty space, OR place Replay Cut when Cut Mode is active
    const handleChartClick = (param) => {
      if (!cutModeRef.current && (!effActiveToolRef.current || effActiveToolRef.current === 'none')) {
        setSelectedDrawingId?.(null);
        setEditingTextId(null);
      }

      if (!cutModeRef.current || !param || !allBarsRef.current.length) return;
      let targetSec = null;
      if (typeof param.time === 'number') {
        targetSec = param.time;
      } else if (param.time && typeof param.time === 'object' && param.time.year) {
        targetSec = Math.floor(Date.UTC(param.time.year, param.time.month - 1, param.time.day) / 1000);
      }
      if (targetSec == null && param.point) {
        const fromScale = chart.timeScale().coordinateToTime(param.point.x);
        if (typeof fromScale === 'number') targetSec = fromScale;
      }
      if (targetSec == null) return;

      const bars = allBarsRef.current;
      let bestIdx = -1;
      let minDiff = Infinity;
      for (let i = 0; i < bars.length; i += 1) {
        const diff = Math.abs(bars[i].time - targetSec);
        if (diff < minDiff) {
          minDiff = diff;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        const nextCut = Math.max(15, bestIdx + 1);
        setCutIndex(nextCut);
        setReplayIndex(nextCut);
        setCutMode(false);
        setIsPlaying(false);
        toast.success(`Replay coupé à la bougie #${nextCut} (${symbol})`, { icon: '✂️' });
      }
    };
    chart.subscribeClick(handleChartClick);

    const syncSize = () => {
      const w = Math.floor(el.clientWidth);
      const h = Math.floor(el.clientHeight);
      if (w > 20 && h > 20) {
        try {
          chart.applyOptions({ width: w, height: h });
          setRenderTick((t) => (t + 1) % 1000000);
        } catch {}
      }
    };

    const rafId = requestAnimationFrame(syncSize);
    const ro = new ResizeObserver(syncSize);
    ro.observe(el);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      try {
        chart.unsubscribeClick(handleChartClick);
        chart.remove();
      } catch {}
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, [chartBg, upColor, downColor, symbol, effActiveToolRef, setSelectedDrawingId]);

  // Fetch deep historical candles for this pane (supports full Backtesting & Replay)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setIsPlaying(false);
    setCutMode(false);
    setCutIndex(0);

    const load = async () => {
      let bars = [];
      try {
        const snap = await marketApi.snapshot(symbol, timeframe, 5000);
        const raw = snap.data?.data?.market?.candles || snap.data?.data?.candles || [];
        if (Array.isArray(raw) && raw.length > 15) {
          bars = sanitizeCandles(raw, symMeta.base, symMeta.category, timeframe);
        }
      } catch {}

      if (!bars || bars.length < 15) {
        bars = generateRealisticCandles(symMeta.base, timeframe, 1500);
      }
      if (cancelled || !seriesRef.current) return;

      allBarsRef.current = bars;
      const tail = bars[bars.length - 1];
      const decimals = getDecimals(tail?.close || symMeta.base);
      try {
        seriesRef.current.applyOptions({
          priceFormat: { type: 'price', precision: decimals, minMove: Math.pow(10, -decimals) },
        });
        seriesRef.current.setData(bars);
      } catch {}

      liveBarRef.current = tail;
      setAllBars(bars);
      setReplayIndex(bars.length);
      setLiveBar(tail);
      setOpenPrice(tail?.open ?? null);
      setLoading(false);
      focusTail(bars.length);
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [symbol, timeframe, symMeta.base, symMeta.category, focusTail]);

  // Update series slice whenever replayIndex changes (Cut / Step / Play / Reset)
  useEffect(() => {
    if (!seriesRef.current || !allBars.length || replayIndex <= 0) return;
    const slice = allBars.slice(0, Math.min(allBars.length, replayIndex));
    if (!slice.length) return;
    try {
      seriesRef.current.setData(slice);
    } catch {}
    const tail = slice[slice.length - 1];
    liveBarRef.current = tail;
    setLiveBar(tail);
    setOpenPrice(tail?.open ?? null);
    setRenderTick((t) => (t + 1) % 1000000);
  }, [allBars, replayIndex]);

  // Optional Replay synchronization when "Sync in Layout -> Date range" is enabled
  useEffect(() => {
    if (!syncDateRange || !primaryReplayTime || !allBars.length) return;
    let bestIdx = -1;
    let minDiff = Infinity;
    for (let i = 0; i < allBars.length; i += 1) {
      const diff = Math.abs(allBars[i].time - primaryReplayTime);
      if (diff < minDiff) {
        minDiff = diff;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0 && minDiff < 86400 * 7) {
      setIsPlaying(false);
      setReplayIndex(Math.max(15, bestIdx + 1));
    }
  }, [syncDateRange, primaryReplayTime, allBars]);

  // Live streaming ticks ONLY when at the live edge (pauses cleanly during Replay / Cut)
  useEffect(() => {
    if (loading || cutMode || isPlaying || isInReplay || !allBars.length) return undefined;
    const tail = allBars[allBars.length - 1];
    if (!tail) return undefined;
    liveBarRef.current = tail;

    const stopStream = startLivePriceStream({
      symbol,
      getCurrentPrice: () => liveBarRef.current?.close,
      onPrice: (nextPrice) => {
        if (!liveBarRef.current) return;
        const tick = applyLiveTickToBar(liveBarRef.current, nextPrice, timeframe);
        if (!tick) return;
        liveBarRef.current = tick.bar;
        try {
          seriesRef.current?.update(tick.bar);
        } catch {}
        if (Array.isArray(allBarsRef.current) && allBarsRef.current.length > 0) {
          if (tick.isNewBar) {
            allBarsRef.current = [...allBarsRef.current, tick.bar];
          } else {
            allBarsRef.current[allBarsRef.current.length - 1] = tick.bar;
          }
        }
        setLiveBar(tick.bar);
      },
    });

    return () => {
      stopStream();
    };
  }, [loading, cutMode, isPlaying, isInReplay, allBars, symbol, timeframe]);

  // ---------------------------------------------------------------------------
  // Full Interactive Drawing Placement & Drag Handlers (identical to Pane 0)
  // ---------------------------------------------------------------------------

  const finishMultiPointPlacement = useCallback(
    (cancelIfShort = false) => {
      const mp = multiPointRef.current;
      multiPointCleanupRef.current?.();
      multiPointCleanupRef.current = null;
      if (!mp) return;
      multiPointRef.current = null;
      setDrawings?.((prev) => {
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
      lastFinishPlacementTimeRef.current = performance.now();
      if (!effKeepRef.current) {
        effActiveToolRef.current = 'none';
        setActiveDrawingTool?.('none');
      }
    },
    [setDrawings, effKeepRef, effActiveToolRef, setActiveDrawingTool]
  );

  const handleOverlayPointerDown = useCallback(
    (e) => {
      if (e.button === 2) {
        if (multiPointRef.current) finishMultiPointPlacement(true);
        return;
      }
      const activeTool = effActiveToolRef.current;
      if (!activeTool || activeTool === 'none' || !setDrawings) return;
      onFocus?.(paneIndex);

      if (dragStateRef.current?.fromPlacement) {
        commitDragRef.current?.(e.clientX, e.clientY);
        dragStateRef.current = null;
        setDragState(null);
        lastFinishPlacementTimeRef.current = performance.now();
        if (!effKeepRef.current) {
          effActiveToolRef.current = 'none';
          setActiveDrawingTool?.('none');
        }
        return;
      }
      if (!multiPointRef.current && performance.now() - lastFinishPlacementTimeRef.current < 80) return;

      e.stopPropagation();
      if (e.cancelable) e.preventDefault();
      if (effLockRef.current?.drawings) {
        toast('Les dessins sont verrouillés', { icon: '🔒' });
        return;
      }
      if (!containerRef.current) return;

      const rect = containerRef.current.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const pt = getPointFromCoords(px, py);
      const rawPrice =
        pt?.price != null && Number.isFinite(pt.price) ? pt.price : activeBar?.close || symMeta.base;
      const clickedTime = pt?.time ?? (activeBar?.time || Math.floor(Date.now() / 1000));
      const clickedPrice = snapBacktestPrice(rawPrice, clickedTime);
      const id = `${Date.now().toString(36)}_p${paneIndex}`;
      const priceDec = getDecimals(clickedPrice);
      const roundedPrice = Number(Number(clickedPrice).toFixed(priceDec));

      // Continue active multi-point Elliott / Harmonic placement
      if (multiPointRef.current) {
        const mp = multiPointRef.current;
        const nextPt = { time: clickedTime, price: roundedPrice };
        const nextLocked = mp.lockedCount + 1;
        const reachedEnd = nextLocked >= mp.maxPoints;
        setDrawings((prev) =>
          prev.map((item) => {
            if (item.id !== mp.drawingId) return item;
            const pts = Array.isArray(item.points)
              ? [...item.points]
              : [{ time: item.time, price: item.price }];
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
        if (reachedEnd) finishMultiPointPlacement(false);
        return;
      }

      // Enforce Free Plan drawing tool quota consistently across all layout panes
      if (typeof tryConsumeDrawingToolQuota === 'function' && !tryConsumeDrawingToolQuota()) {
        return;
      }

      // Multi-point Elliott / XABCD patterns
      const multiCfg = MULTI_POINT_PATTERNS[activeTool];
      if (multiCfg) {
        const cfg = effDraftRef.current || {};
        const pt0 = { time: clickedTime, price: roundedPrice };
        const newDrawing = {
          ...cfg,
          id,
          symbol,
          type: activeTool,
          time: clickedTime,
          price: roundedPrice,
          time2: clickedTime,
          price2: roundedPrice,
          points: [pt0, pt0],
          color: cfg.useCustomColor ? cfg.color : multiCfg.isElliott ? '#60a5fa' : '#3b82f6',
          lineWidth: cfg.lineWidth || 2,
          lineStyle: cfg.lineStyle || 'solid',
          fillOpacity: multiCfg.isElliott ? 0 : cfg.fillOpacity ?? 0.14,
        };
        setDrawings((prev) => [...prev, newDrawing]);
        setSelectedDrawingId?.(id);
        multiPointRef.current = {
          drawingId: id,
          lockedCount: 1,
          maxPoints: multiCfg.maxPoints,
          type: activeTool,
        };

        let rafPending = null;
        const onMove = (ev) => {
          if (!multiPointRef.current || !containerRef.current) return;
          const cx = ev.clientX;
          const cy = ev.clientY;
          if (rafPending) cancelAnimationFrame(rafPending);
          rafPending = requestAnimationFrame(() => {
            rafPending = null;
            const curMp = multiPointRef.current;
            if (!curMp || !containerRef.current) return;
            const r = containerRef.current.getBoundingClientRect();
            const mPt = getPointFromCoords(cx - r.left, Math.max(0, Math.min(r.height, cy - r.top)));
            if (!mPt || mPt.price == null || mPt.time == null) return;
            const snP = Number(
              Number(snapBacktestPrice(mPt.price, mPt.time)).toFixed(getDecimals(mPt.price))
            );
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
          if (ev.key === 'Escape') finishMultiPointPlacement(true);
          else if (ev.key === 'Enter') finishMultiPointPlacement(false);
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

      // Freehand Brush / Highlighter
      if (['brush', 'highlighter', 'path', 'polyline'].includes(activeTool)) {
        setIsBrushing(true);
        setBrushPoints([{ x: px, y: py }]);
        return;
      }

      // Text / Callout / Note / Price Label tools
      if (TEXT_TOOL_TYPES.includes(activeTool)) {
        const initialText = activeTool === 'price_label' ? String(roundedPrice) : '';
        const newDrawing = {
          id,
          symbol,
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
        setSelectedDrawingId?.(id);
        setEditingTextId(id);
        setEditingTextDraft(initialText);
        if (!effKeepRef.current) {
          effActiveToolRef.current = 'none';
          setActiveDrawingTool?.('none');
        }
        return;
      }

      // Long / Short Position tools
      if (
        activeTool === 'long_position' ||
        activeTool === 'short_position' ||
        activeTool === 'long' ||
        activeTool === 'short'
      ) {
        const isLong = activeTool === 'long_position' || activeTool === 'long';
        const normalizedPosType = isLong ? 'long_position' : 'short_position';
        const barSec = inferBarIntervalSec(allBarsRef.current, timeframeRef.current);
        let slDelta = roundedPrice * 0.002;
        if (seriesRef.current && rect.height > 40) {
          const topVisP = seriesRef.current.coordinateToPrice(0);
          const botVisP = seriesRef.current.coordinateToPrice(rect.height);
          if (topVisP != null && botVisP != null && Math.abs(topVisP - botVisP) > 0) {
            const visSpan = Math.abs(topVisP - botVisP);
            const roomDir = isLong ? Math.abs(topVisP - roundedPrice) : Math.abs(roundedPrice - botVisP);
            const targetTpDist = Math.min(visSpan * 0.3, Math.max(visSpan * 0.12, roomDir * 0.72));
            slDelta = targetTpDist / 3;
          }
        }
        const tp = Number((roundedPrice + (isLong ? 1 : -1) * slDelta * 3).toFixed(priceDec));
        const sl = Number((roundedPrice + (isLong ? -1 : 1) * slDelta).toFixed(priceDec));
        const newDrawing = {
          id,
          symbol,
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
        setSelectedDrawingId?.(id);
        if (!effKeepRef.current) {
          effActiveToolRef.current = 'none';
          setActiveDrawingTool?.('none');
        }
        toast.success(
          isLong ? `Position Longue configurée (${symbol})` : `Position Courte configurée (${symbol})`
        );
        return;
      }

      // 1-point tools (Horizontal, Vertical, Crossline, Anchored VWAP, Arrows, Table)
      if (ADVANCED_1PT_TOOLS.includes(activeTool) || activeTool === 'table') {
        const newDrawing = {
          id,
          symbol,
          type: activeTool,
          price: roundedPrice,
          time: clickedTime,
          color:
            activeTool === 'anchored_vwap'
              ? '#f59e0b'
              : activeTool === 'arrow_up'
              ? '#10b981'
              : activeTool === 'arrow_down'
              ? '#ef4444'
              : '#3b82f6',
          lineWidth: 2,
          lineStyle: 'solid',
          ...(activeTool === 'table' ? { text: 'Critère | Statut\nTendance | Validée\nR:R | 1:3' } : {}),
          ...(activeTool === 'horizontal' ? { label: `Ligne @ ${formatPrice(roundedPrice)}` } : {}),
        };
        setDrawings((prev) => [...prev, newDrawing]);
        setSelectedDrawingId?.(id);
        if (!effKeepRef.current) {
          effActiveToolRef.current = 'none';
          setActiveDrawingTool?.('none');
        }
        return;
      }

      // All 2-point tools (Trendline, Ray, Fibonacci, Rectangle, Channels, Measure, AI Range, Shapes...)
      const cfg = effDraftRef.current || {};
      const newDrawing = {
        ...cfg,
        id,
        symbol,
        type: activeTool,
        time: clickedTime,
        price: roundedPrice,
        time2: clickedTime,
        price2: roundedPrice,
        color: cfg.useCustomColor
          ? cfg.color
          : activeTool === 'fibonacci'
          ? '#2962ff'
          : activeTool === 'rectangle'
          ? '#6366f1'
          : '#3b82f6',
        lineWidth: cfg.lineWidth || 2,
        lineStyle: cfg.lineStyle || 'solid',
        fillOpacity: cfg.fillOpacity ?? 0.16,
        fibLevels: cfg.fibLevels || [0, 0.5, 0.62, 0.705, 0.79, 1.0],
      };
      setDrawings((prev) => [...prev, newDrawing]);
      setSelectedDrawingId?.(id);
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
    },
    [
      paneIndex,
      symbol,
      symMeta.base,
      activeBar,
      onFocus,
      setDrawings,
      setSelectedDrawingId,
      setActiveDrawingTool,
      effActiveToolRef,
      effKeepRef,
      effLockRef,
      effDraftRef,
      getPointFromCoords,
      snapBacktestPrice,
      finishMultiPointPlacement,
      tryConsumeDrawingToolQuota,
      TEXT_TOOL_TYPES,
      formatPrice,
    ]
  );

  const handleOverlayPointerMove = useCallback(
    (e) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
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
    },
    [cursorMode, isBrushing, laserPos]
  );

  const handleOverlayPointerUp = useCallback(() => {
    if (!isBrushing) return;
    setIsBrushing(false);
    if (brushPoints.length > 1 && setDrawings) {
      const id = `${Date.now().toString(36)}_p${paneIndex}`;
      const tool = effActiveToolRef.current;
      setDrawings((prev) => [
        ...prev,
        {
          id,
          symbol,
          type: tool === 'highlighter' ? 'highlighter' : 'brush',
          points: brushPoints,
          color: tool === 'highlighter' ? 'rgba(250, 204, 21, 0.45)' : '#38bdf8',
        },
      ]);
      setSelectedDrawingId?.(id);
    }
    setBrushPoints([]);
    if (!effKeepRef.current) {
      effActiveToolRef.current = 'none';
      setActiveDrawingTool?.('none');
    }
  }, [
    isBrushing,
    brushPoints,
    paneIndex,
    symbol,
    setDrawings,
    setSelectedDrawingId,
    effActiveToolRef,
    effKeepRef,
    setActiveDrawingTool,
  ]);

  const handleStartDrag = useCallback(
    (e, drawing, handle) => {
      if (e.button === 2) return;
      e.stopPropagation();
      if (e.cancelable) e.preventDefault();
      onFocus?.(paneIndex);

      if (multiPointRef.current) {
        handleOverlayPointerDown(e);
        return;
      }

      if (dragStateRef.current?.fromPlacement) {
        commitDragRef.current?.(e.clientX, e.clientY);
        dragStateRef.current = null;
        setDragState(null);
        lastFinishPlacementTimeRef.current = performance.now();
        if (!effKeepRef.current) {
          effActiveToolRef.current = 'none';
          setActiveDrawingTool?.('none');
        }
        return;
      }

      if (cursorMode === 'eraser' && !effLockRef.current?.drawings && !drawing.locked) {
        setDrawings?.((prev) => prev.filter((x) => x.id !== drawing.id));
        if (selectedDrawingId === drawing.id) setSelectedDrawingId?.(null);
        toast.success('Outil effacé');
        return;
      }

      setSelectedDrawingId?.(drawing.id);
      if (drawing.locked || lockState?.drawings) return;

      const nextDrag = {
        drawingId: drawing.id,
        handle,
        startX: e.clientX ?? 0,
        startY: e.clientY ?? 0,
        initialDrawing: { ...drawing },
        fromPlacement: false,
        moved: false,
      };
      dragStateRef.current = nextDrag;
      setDragState(nextDrag);
      beginDragRef.current?.(nextDrag);
    },
    [
      paneIndex,
      onFocus,
      cursorMode,
      effLockRef,
      effKeepRef,
      effActiveToolRef,
      lockState?.drawings,
      selectedDrawingId,
      setDrawings,
      setSelectedDrawingId,
      setActiveDrawingTool,
      handleOverlayPointerDown,
    ]
  );

  const makeDragProps = useCallback(
    (drawing, handle) => ({
      onPointerDown: (e) => handleStartDrag(e, drawing, handle),
    }),
    [handleStartDrag]
  );

  // ---------------------------------------------------------------------------
  // Replay playback loop for this secondary pane
  // ---------------------------------------------------------------------------

  const stepForward = useCallback(() => {
    setReplayIndex((prev) => {
      if (!allBarsRef.current.length) return prev;
      if (prev >= allBarsRef.current.length) {
        setIsPlaying(false);
        return prev;
      }
      return prev + 1;
    });
  }, []);

  const stepBackward = useCallback(() => {
    setReplayIndex((prev) => (prev > 15 ? prev - 1 : prev));
  }, []);

  useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = setInterval(stepForward, 1000 / playbackSpeed);
    return () => clearInterval(timer);
  }, [isPlaying, playbackSpeed, stepForward]);

  const handleTogglePlay = (e) => {
    e.stopPropagation();
    if (!allBars.length) return;
    if (!isPlaying && replayIndex >= allBars.length) {
      const autoStart = Math.max(15, allBars.length - 60);
      setCutIndex(autoStart);
      setReplayIndex(autoStart);
      focusTail(autoStart);
    }
    setIsPlaying((p) => !p);
  };

  const handleRestartCut = (e) => {
    e.stopPropagation();
    setIsPlaying(false);
    if (cutIndex > 0 && cutIndex <= allBars.length) {
      setReplayIndex(cutIndex);
      focusTail(cutIndex);
    } else if (allBars.length > 0) {
      const autoStart = Math.max(15, allBars.length - 60);
      setCutIndex(autoStart);
      setReplayIndex(autoStart);
      focusTail(autoStart);
    }
  };

  const handleResetLive = (e) => {
    e.stopPropagation();
    setIsPlaying(false);
    setCutMode(false);
    setCutIndex(0);
    if (allBars.length > 0) {
      setReplayIndex(allBars.length);
      focusTail(allBars.length);
    }
  };

  const handleApplyCutDate = (dateStr) => {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !allBars.length) return;
    setCutDateInput(dateStr);
    const targetSec = Math.floor(new Date(`${dateStr}T00:00:00Z`).getTime() / 1000);
    const idx = allBars.findIndex((c) => c.time >= targetSec);
    if (idx > 0 && idx < allBars.length) {
      const cutAt = Math.max(15, idx);
      setIsPlaying(false);
      setCutMode(false);
      setCutIndex(cutAt);
      setReplayIndex(cutAt);
      setShowDatePicker(false);
      focusTail(cutAt);
      toast.success(`Backtesting positionné au ${dateStr} (${symbol})`);
    } else {
      toast.error(`Aucune bougie disponible pour ${dateStr} sur ${symbol} (${timeframe.toUpperCase()})`);
    }
  };

  const diff = activeBar && openPrice ? activeBar.close - openPrice : 0;
  const pct = openPrice ? (diff / openPrice) * 100 : 0;
  const isUp = diff >= 0;

  const favOptions = allSymbols.filter((p) => favoriteSymbols.includes(p.symbol));
  const otherOptions = allSymbols.filter((p) => !favoriteSymbols.includes(p.symbol));

  const paneSelectedPair = useMemo(
    () => ({ symbol, base: symMeta.base, label: symMeta.label || symbol }),
    [symbol, symMeta.base, symMeta.label]
  );

  return (
    <div
      onClick={() => onFocus?.(paneIndex)}
      className={`relative flex flex-1 h-full w-full flex-col min-w-0 min-h-0 overflow-hidden bg-[#090d16] border transition-colors ${
        isActive ? 'border-cyan-500/80 ring-1 ring-cyan-500/30' : 'border-[#1e2b4e]'
      }`}
    >
      {/* Compact TradingView-style Pane Header */}
      <div className="flex items-center justify-between gap-1.5 border-b border-[#1e2b4e]/80 bg-[#0d1322]/95 px-2 py-1 text-[11px] shrink-0 z-20">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite?.(symbol);
            }}
            className="p-0.5 text-slate-400 hover:text-amber-400 transition shrink-0"
            title={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          >
            <Star className={`h-3 w-3 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
          </button>

          <select
            value={symbol}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onChangeSymbol?.(paneIndex, e.target.value)}
            className="max-w-[125px] truncate rounded bg-[#161f38] border border-[#26355c] px-1.5 py-0.5 text-[11px] font-bold text-white focus:outline-none focus:border-cyan-400 cursor-pointer"
          >
            {favOptions.length > 0 && (
              <optgroup label="★ Favoris">
                {favOptions.map((p) => (
                  <option key={`fav-${p.symbol}`} value={p.symbol}>
                    ★ {p.symbol}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Tous les marchés">
              {otherOptions.map((p) => (
                <option key={p.symbol} value={p.symbol}>
                  {p.symbol}
                </option>
              ))}
            </optgroup>
          </select>

          <select
            value={String(timeframe).toLowerCase()}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onChangeTimeframe?.(paneIndex, e.target.value)}
            className="rounded bg-[#161f38] border border-cyan-500/35 px-1.5 py-0.5 text-[10px] font-extrabold text-cyan-200 focus:outline-none cursor-pointer"
          >
            {PANE_TIMEFRAMES.map((tf) => (
              <option key={tf} value={tf}>
                {tf.toUpperCase()}
              </option>
            ))}
          </select>

          <span className="hidden xl:inline text-[10px] text-slate-400 truncate">{provider}</span>

          {isInReplay || cutMode ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/40 px-1.5 py-0.5 text-[9px] font-bold text-amber-300 shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
              Replay
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400 shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Live
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeBar && (
            <span className={`font-mono text-[10px] font-bold ${isUp ? 'text-emerald-400' : 'text-rose-400'}`}>
              {Number(activeBar.close).toFixed(dp)} ({isUp ? '+' : ''}
              {pct.toFixed(2)}%)
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMaximize?.(paneIndex);
            }}
            className="rounded p-1 text-slate-400 hover:bg-[#182342] hover:text-white transition"
            title="Agrandir ce graphique en plein écran"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Full-Height Candlestick Canvas + Full Interactive Drawing Overlay + Backtesting Replay Bar */}
      <div className="relative flex-1 min-h-0 w-full h-full bg-[#090d16]">
        {loading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#090d16]/75 text-[11px] font-semibold text-slate-400">
            Chargement {symbol}...
          </div>
        )}

        {/* Cut Mode Banner */}
        {cutMode && (
          <div className="absolute top-2 left-2 right-2 z-20 flex items-center justify-between gap-2 rounded-lg border border-amber-500/50 bg-amber-500/15 px-2.5 py-1.5 backdrop-blur">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300 truncate">
              <Scissors className="h-3.5 w-3.5 shrink-0 animate-bounce" />
              <span className="truncate">Cliquez sur une bougie pour couper et lancer le Backtesting</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setCutMode(false);
              }}
              className="rounded bg-amber-500 px-2 py-0.5 text-[10px] font-black text-slate-950 hover:bg-amber-400 shrink-0"
            >
              Annuler
            </button>
          </div>
        )}

        {/* Quick Date Cut Popover */}
        {showDatePicker && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-12 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-[#0d1322]/95 px-2.5 py-2 shadow-2xl backdrop-blur-md"
          >
            <input
              type="date"
              value={cutDateInput}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setCutDateInput(e.target.value)}
              className="rounded-lg border border-[#26355c] bg-[#161f38] px-2 py-1 text-[11px] font-mono text-white focus:outline-none focus:border-cyan-400"
            />
            <button
              type="button"
              onClick={() => handleApplyCutDate(cutDateInput)}
              className="rounded-lg bg-cyan-500 px-2.5 py-1 text-[11px] font-black text-slate-950 hover:bg-cyan-400 transition"
            >
              Couper
            </button>
          </div>
        )}

        {/* Full-bleed Lightweight Charts Mount */}
        <div ref={containerRef} className="absolute inset-0 h-full w-full" />

        {/* Institutional Orderflow Overlay (Volume, Liquidity Heatmap, Liquidity Footprint) */}
        {(orderflowTools?.volume || orderflowTools?.liquidityHeatmap || orderflowTools?.liquidityFootprint) && (
          <OrderflowOverlay
            showVolume={Boolean(orderflowTools.volume)}
            showHeatmap={Boolean(orderflowTools.liquidityHeatmap)}
            showFootprint={Boolean(orderflowTools.liquidityFootprint)}
            visibleCandles={visibleCandles}
            currentPrice={currentPrice}
            timeframe={timeframe}
            symbol={symbol}
            chartContainerRef={containerRef}
            chartInstanceRef={chartRef}
            mainSeriesRef={seriesRef}
            renderTick={renderTick}
          />
        )}

        {/* Full Interactive TradingView SVG Drawings Overlay (EVERY tool works seamlessly on this pane!) */}
        {setDrawings && (
          <BacktestDrawingsSvg
            drawings={drawings}
            setDrawings={setDrawings}
            selectedPair={paneSelectedPair}
            timeframe={timeframe}
            hideState={hideState}
            activeDrawingTool={activeDrawingTool}
            activeDrawingToolRef={effActiveToolRef}
            setActiveDrawingTool={setActiveDrawingTool}
            selectedDrawingId={selectedDrawingId}
            setSelectedDrawingId={(id) => {
              onFocus?.(paneIndex);
              setSelectedDrawingId?.(id);
            }}
            editingTextId={editingTextId}
            setEditingTextId={setEditingTextId}
            setEditingTextDraft={setEditingTextDraft}
            cursorMode={cursorMode}
            keepDrawingRef={effKeepRef}
            lockVerticalCursor={false}
            lockedCursorTime={null}
            currentCandle={activeBar}
            currentPrice={currentPrice}
            visibleCandles={visibleCandles}
            laserPos={laserPos}
            setLaserPos={setLaserPos}
            isBrushing={isBrushing}
            brushPoints={brushPoints}
            chartContainerRef={containerRef}
            chartInstanceRef={chartRef}
            mainSeriesRef={seriesRef}
            dragState={dragState}
            setDragState={setDragState}
            dragStateRef={dragStateRef}
            commitDragRef={commitDragRef}
            beginDragRef={beginDragRef}
            chartType="candlestick"
            lastFinishPlacementTimeRef={lastFinishPlacementTimeRef}
            didDragTextRef={didDragTextRef}
            magnetModeRef={effMagnetRef}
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
        )}

        {/* Inline On-Chart Text Editor for Text/Callout/Note tools placed on this pane */}
        {(() => {
          if (!editingTextId || !setDrawings) return null;
          const ed = drawings.find((d) => d.id === editingTextId && (!d.symbol || d.symbol === symbol));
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
              className="absolute z-30 min-w-[140px] max-w-[280px] rounded-lg border-2 border-blue-500 px-2 py-1 shadow-2xl focus:outline-none resize"
              style={{
                left: `${Math.max(8, pos.x - 8)}px`,
                top: `${Math.max(8, pos.y - fSize - 4)}px`,
                color: ed.textColor || ed.color || '#f8fafc',
                opacity: ed.textOpacity ?? 1,
                fontSize: `${fSize}px`,
                fontWeight: ed.textBold || ed.isBold ? 'bold' : 'normal',
                fontStyle: ed.textItalic ? 'italic' : 'normal',
                backgroundColor: ed.showBg ? ed.bgColor || ed.fillColor || '#1e293b' : 'rgba(15, 23, 42, 0.92)',
                whiteSpace: ed.textWrap ? 'pre-wrap' : 'pre',
              }}
            />
          );
        })()}

        {/* Compact Floating Backtesting & Replay Control Bar (aligned identically to main chart) */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 rounded-xl border border-[#26355c] bg-[#0f1629]/95 px-2 py-1 shadow-xl backdrop-blur-md text-slate-200"
        >
          <button
            type="button"
            onClick={() => setShowDatePicker((v) => !v)}
            className={`p-1 rounded-lg transition ${
              showDatePicker ? 'bg-cyan-500/25 text-cyan-200' : 'text-cyan-300 hover:bg-gray-800'
            }`}
            title="Choisir la date de début du Backtesting"
          >
            <Calendar className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setCutMode((v) => !v);
            }}
            className={`p-1 rounded-lg transition ${
              cutMode ? 'bg-amber-500 text-black font-black animate-pulse' : 'text-gray-300 hover:bg-gray-800'
            }`}
            title="Couper le graphique (Cut Replay)"
          >
            <Scissors className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={stepBackward}
            className="p-1 rounded-lg text-gray-300 hover:bg-gray-800 hover:text-white transition"
            title="Reculer d'une bougie"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleTogglePlay}
            className={`p-1 rounded-lg transition ${
              isPlaying ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white hover:bg-emerald-500'
            }`}
            title={isPlaying ? 'Pause Replay' : 'Lancer le Backtesting / Replay'}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={stepForward}
            className="p-1 rounded-lg text-gray-300 hover:bg-gray-800 hover:text-white transition"
            title="Avancer d'une bougie"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              setPlaybackSpeed((s) => REPLAY_SPEEDS[(REPLAY_SPEEDS.indexOf(s) + 1) % REPLAY_SPEEDS.length])
            }
            className="px-1.5 py-0.5 rounded-lg text-[10px] font-black text-gray-200 hover:bg-gray-800 transition"
            title="Vitesse du Replay (1x / 2x / 4x / 8x / 15x)"
          >
            {playbackSpeed}x
          </button>
          <button
            type="button"
            onClick={handleRestartCut}
            className="p-1 rounded-lg text-gray-300 hover:bg-gray-800 hover:text-amber-400 transition"
            title="Revenir au point de découpage"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetLive}
            className="p-1 rounded-lg text-cyan-400 hover:bg-cyan-950/40 transition"
            title="Rétablir le graphique Live complet"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
