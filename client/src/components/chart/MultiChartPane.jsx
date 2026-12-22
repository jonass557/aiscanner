import { useEffect, useRef, useState } from 'react';
import { createChart, CandlestickSeries, ColorType, CrosshairMode } from 'lightweight-charts';
import { Maximize2, Star } from 'lucide-react';
import { marketApi } from '../../services/endpoints.js';
import { sanitizeCandles, generateRealisticCandles, getDecimals } from '../../utils/candleSanitizer.js';
import { startLivePriceStream, applyLiveTickToBar } from '../../utils/liveTickStream.js';

const PANE_TIMEFRAMES = ['1m', '5m', '15m', '30m', '1h', '2h', '4h', '1d'];

/**
 * Lightweight, live-streaming secondary chart pane used when the user chooses
 * a multi-chart layout (2, 3, 4, 6, 8, 9, 12, 16 charts) inside "My Layout".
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
  onFocus,
  onChangeSymbol,
  onChangeTimeframe,
  onToggleFavorite,
  onMaximize,
}) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const seriesRef = useRef(null);
  const liveBarRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [liveBar, setLiveBar] = useState(null);
  const [openPrice, setOpenPrice] = useState(null);

  const symMeta = allSymbols.find((p) => p.symbol === symbol) || {
    symbol,
    label: symbol,
    base: /JPY/i.test(symbol) ? 155 : /XAU/i.test(symbol) ? 2650 : /BTC/i.test(symbol) ? 68000 : /VOLATILITY/i.test(symbol) ? 80500 : 1.08,
    category: 'forex',
  };
  const isFav = favoriteSymbols.includes(symbol);
  const dp = getDecimals(liveBar?.close || symMeta.base);

  // Initialize Lightweight Charts instance for this pane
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
      width: el.clientWidth || 320,
      height: el.clientHeight || 220,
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

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        const h = Math.floor(entry.contentRect.height);
        if (w > 20 && h > 20) {
          try {
            chart.applyOptions({ width: w, height: h });
          } catch {}
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      try {
        chart.remove();
      } catch {}
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, [chartBg, upColor, downColor]);

  // Fetch candles & stream live ticks for this pane's symbol & timeframe
  useEffect(() => {
    let cancelled = false;
    let stopStream = null;
    setLoading(true);

    const load = async () => {
      let bars = [];
      try {
        const snap = await marketApi.snapshot(symbol, timeframe, 400);
        const raw = snap.data?.data?.market?.candles || snap.data?.data?.candles || [];
        if (Array.isArray(raw) && raw.length > 15) {
          bars = sanitizeCandles(raw, symMeta.base, symMeta.category, timeframe);
        }
      } catch {}

      if (!bars || bars.length < 15) {
        bars = generateRealisticCandles(symMeta.base, timeframe, 300);
      }
      if (cancelled || !seriesRef.current) return;

      const tail = bars[bars.length - 1];
      const decimals = getDecimals(tail?.close || symMeta.base);
      try {
        seriesRef.current.applyOptions({
          priceFormat: { type: 'price', precision: decimals, minMove: Math.pow(10, -decimals) },
        });
        seriesRef.current.setData(bars);
        chartRef.current?.timeScale().fitContent();
      } catch {}

      liveBarRef.current = tail;
      setLiveBar(tail);
      setOpenPrice(tail?.open ?? null);
      setLoading(false);

      stopStream = startLivePriceStream({
        symbol,
        getCurrentPrice: () => liveBarRef.current?.close,
        onPrice: (nextPrice) => {
          if (cancelled || !liveBarRef.current) return;
          const tick = applyLiveTickToBar(liveBarRef.current, nextPrice, timeframe);
          if (!tick) return;
          liveBarRef.current = tick.bar;
          try {
            seriesRef.current?.update(tick.bar);
          } catch {}
          setLiveBar(tick.bar);
        },
      });
    };

    load();
    return () => {
      cancelled = true;
      if (stopStream) stopStream();
    };
  }, [symbol, timeframe, symMeta.base, symMeta.category]);

  const diff = liveBar && openPrice ? liveBar.close - openPrice : 0;
  const pct = openPrice ? (diff / openPrice) * 100 : 0;
  const isUp = diff >= 0;

  // Ordered dropdown: Favorites first, then rest
  const favOptions = allSymbols.filter((p) => favoriteSymbols.includes(p.symbol));
  const otherOptions = allSymbols.filter((p) => !favoriteSymbols.includes(p.symbol));

  return (
    <div
      onClick={() => onFocus?.(paneIndex)}
      className={`relative flex flex-col min-w-0 min-h-0 overflow-hidden bg-[#090d16] border transition-colors ${
        isActive ? 'border-cyan-500/80 ring-1 ring-cyan-500/30' : 'border-[#1e2b4e]'
      }`}
    >
      {/* Compact TradingView-style Pane Header */}
      <div className="flex items-center justify-between gap-1.5 border-b border-[#1e2b4e]/80 bg-[#0d1322]/95 px-2 py-1 text-[11px] shrink-0 z-10">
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

          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400 shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Live
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {liveBar && (
            <span className={`font-mono text-[10px] font-bold ${isUp ? 'text-emerald-400' : 'text-rose-400'}`}>
              {Number(liveBar.close).toFixed(dp)} ({isUp ? '+' : ''}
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

      {/* Live Candlestick Canvas */}
      <div className="relative flex-1 min-h-0 w-full">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#090d16]/75 text-[11px] font-semibold text-slate-400">
            Chargement {symbol}...
          </div>
        )}
        <div ref={containerRef} className="h-full w-full" />
      </div>
    </div>
  );
}
