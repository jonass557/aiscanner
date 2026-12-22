import { useCallback, useEffect, useRef, useState } from 'react';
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

const PANE_TIMEFRAMES = ['1m', '5m', '15m', '30m', '1h', '2h', '4h', '1d'];
const REPLAY_SPEEDS = [1, 2, 4, 8];

/**
 * Full-height, live-streaming & Replay-capable secondary chart pane used when the user
 * chooses a multi-chart layout (2, 3, 4, 6, 8, 9, 12, 16 charts) inside "My Layout".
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

  const symMeta = allSymbols.find((p) => p.symbol === symbol) || {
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
  };
  const isFav = favoriteSymbols.includes(symbol);
  const isInReplay = allBars.length > 0 && replayIndex > 0 && replayIndex < allBars.length;
  const activeBar = isInReplay
    ? allBars[Math.min(allBars.length - 1, Math.max(0, replayIndex - 1))]
    : liveBar || allBars[allBars.length - 1] || null;
  const dp = getDecimals(activeBar?.close || symMeta.base);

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

    // Click handler for Cut Replay mode on this pane
    const handleChartClick = (param) => {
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
  }, [chartBg, upColor, downColor, symbol]);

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
        setLiveBar(tick.bar);
      },
    });

    return () => {
      stopStream();
    };
  }, [loading, cutMode, isPlaying, isInReplay, allBars, symbol, timeframe]);

  // Replay playback loop for this secondary pane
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
      // Auto-start Replay 60 bars back if user presses Play directly on live chart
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

  // Ordered dropdown: Favorites first, then rest
  const favOptions = allSymbols.filter((p) => favoriteSymbols.includes(p.symbol));
  const otherOptions = allSymbols.filter((p) => !favoriteSymbols.includes(p.symbol));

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

      {/* Full-Height Candlestick Canvas + Embedded Backtesting Replay Bar */}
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
            title="Vitesse du Replay (1x / 2x / 4x / 8x)"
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
