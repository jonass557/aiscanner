import { useEffect, useRef, useState } from 'react';
import { Activity, BookOpen, Flame, HelpCircle, Layers, X } from 'lucide-react';
import { startOrderbookStream } from '../../utils/orderflowEngine.js';

/**
 * Institutional Order Book (DOM — Depth of Market) + Live Time & Sales Tape
 * Mirrors the pro TradingView / Exocharts right-side panel with instant toggles
 * for Heatmap, Footprint & Volume overlays.
 */
export default function OrderbookPanel({
  symbol = 'EURUSD',
  currentPrice = 0,
  orderflowTools = {},
  onToggleOrderflowTool,
  onOpenOrderflowGuide,
  onClose,
  isEn = false,
}) {
  const priceRef = useRef(currentPrice);
  useEffect(() => {
    priceRef.current = currentPrice;
  }, [currentPrice]);

  const [book, setBook] = useState({
    asks: [],
    bids: [],
    spread: 0,
    buyPct: 50,
    sellPct: 50,
    mid: currentPrice,
    dp: 5,
    source: 'live-dom',
  });
  const [trades, setTrades] = useState([]);

  useEffect(() => {
    setTrades([]);
    const stop = startOrderbookStream({
      symbol,
      getMidPrice: () => priceRef.current,
      onBook: (nextBook) => setBook(nextBook),
      onTrade: (tr) => {
        setTrades((prev) => [tr, ...prev].slice(0, 32));
      },
    });
    return () => stop();
  }, [symbol]);

  const dp = book.dp ?? 5;

  return (
    <aside className="absolute sm:relative top-0 right-0 bottom-0 w-64 max-w-[84vw] sm:w-64 shrink-0 border-l border-[#1e2b4e] bg-[#0b101d] text-slate-200 shadow-2xl z-30 flex flex-col overflow-hidden select-none">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#1e2b4e] bg-[#0d1322] px-3 py-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <BookOpen className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
          <span className="text-xs font-black text-white truncate">
            Order book · {symbol}
          </span>
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {onOpenOrderflowGuide && (
            <button
              type="button"
              onClick={() => onOpenOrderflowGuide('orderbook')}
              className="rounded-md p-1 text-cyan-300 hover:bg-cyan-500/20 hover:text-white transition"
              title={isEn ? 'How to read Orderbook & Orderflow' : 'Guide d’utilisation : Orderbook & Orderflow'}
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition"
            title={isEn ? 'Close Orderbook' : 'Fermer l’Orderbook'}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Quick Overlay Switches (Volume, Liquidity Heatmap, Liquidity Footprint) */}
      {onToggleOrderflowTool && (
        <div className="grid grid-cols-3 gap-1 border-b border-[#1e2b4e] bg-[#0d1322]/70 px-2 py-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleOrderflowTool('volume')}
            className={`flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10px] font-bold transition ${
              orderflowTools.volume
                ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300'
                : 'border-[#26355c] bg-[#131b30] text-slate-400 hover:text-white'
            }`}
          >
            <Activity className="h-3 w-3 shrink-0" />
            <span>Volume</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleOrderflowTool('liquidityHeatmap')}
            className={`flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10px] font-bold transition ${
              orderflowTools.liquidityHeatmap
                ? 'border-amber-500/60 bg-amber-500/20 text-amber-300'
                : 'border-[#26355c] bg-[#131b30] text-slate-400 hover:text-white'
            }`}
          >
            <Flame className="h-3 w-3 shrink-0" />
            <span>Heatmap</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleOrderflowTool('liquidityFootprint')}
            className={`flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10px] font-bold transition ${
              orderflowTools.liquidityFootprint
                ? 'border-cyan-500/60 bg-cyan-500/20 text-cyan-200'
                : 'border-[#26355c] bg-[#131b30] text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="h-3 w-3 shrink-0" />
            <span>Footprint</span>
          </button>
        </div>
      )}

      {/* Buyer vs Seller Imbalance Pressure Bar */}
      <div className="px-2.5 py-1.5 border-b border-[#1e2b4e] bg-[#0a0f1c] shrink-0">
        <div className="flex items-center justify-between text-[10px] font-bold mb-1">
          <span className="text-emerald-400">
            {isEn ? 'Bids' : 'Acheteurs'} {book.buyPct}%
          </span>
          <span className="text-rose-400">
            {book.sellPct}% {isEn ? 'Asks' : 'Vendeurs'}
          </span>
        </div>
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="bg-emerald-500 transition-all duration-300"
            style={{ width: `${book.buyPct}%` }}
          />
          <div
            className="bg-rose-500 transition-all duration-300"
            style={{ width: `${book.sellPct}%` }}
          />
        </div>
      </div>

      {/* DEPTH OF MARKET (ASKS + SPREAD + BIDS) */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="grid grid-cols-3 px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wider text-slate-500 border-b border-[#1e2b4e]/60 shrink-0">
          <span>{isEn ? 'Price' : 'Prix'}</span>
          <span className="text-right">{isEn ? 'Size' : 'Volume'}</span>
          <span className="text-right">Total</span>
        </div>

        {/* Asks (Sell Walls) */}
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col justify-end py-0.5 font-mono text-[10.5px]">
          {book.asks.slice(-8).map((row) => (
            <div
              key={`ask-${row.price}`}
              className="relative grid grid-cols-3 items-center px-2.5 py-[2px] hover:bg-rose-500/10"
            >
              <div
                className="pointer-events-none absolute right-0 top-0 bottom-0 bg-rose-500/20"
                style={{ width: `${row.depthPct}%` }}
              />
              <span className={`relative z-10 font-bold ${row.isWall ? 'text-rose-300' : 'text-rose-400'}`}>
                {row.price.toFixed(dp)}
              </span>
              <span className={`relative z-10 text-right ${row.isWall ? 'text-amber-300 font-bold' : 'text-slate-200'}`}>
                {row.size.toFixed(2)}
              </span>
              <span className="relative z-10 text-right text-slate-400">
                {row.total.toFixed(1)}
              </span>
            </div>
          ))}
        </div>

        {/* Live Mid-Price & Spread Divider */}
        <div className="flex items-center justify-between border-y border-[#26355c] bg-[#131b30] px-2.5 py-1.5 font-mono shrink-0">
          <span className="text-xs font-black text-white">
            {Number(book.mid || currentPrice || 0).toFixed(dp)}
          </span>
          <span className="rounded bg-[#0b101d] px-1.5 py-0.5 text-[9.5px] font-bold text-slate-400">
            Spread {Number(book.spread || 0).toFixed(dp)}
          </span>
        </div>

        {/* Bids (Buy Walls) */}
        <div className="flex-1 min-h-0 overflow-y-auto py-0.5 font-mono text-[10.5px]">
          {book.bids.slice(0, 8).map((row) => (
            <div
              key={`bid-${row.price}`}
              className="relative grid grid-cols-3 items-center px-2.5 py-[2px] hover:bg-emerald-500/10"
            >
              <div
                className="pointer-events-none absolute right-0 top-0 bottom-0 bg-emerald-500/20"
                style={{ width: `${row.depthPct}%` }}
              />
              <span className={`relative z-10 font-bold ${row.isWall ? 'text-emerald-300' : 'text-emerald-400'}`}>
                {row.price.toFixed(dp)}
              </span>
              <span className={`relative z-10 text-right ${row.isWall ? 'text-amber-300 font-bold' : 'text-slate-200'}`}>
                {row.size.toFixed(2)}
              </span>
              <span className="relative z-10 text-right text-slate-400">
                {row.total.toFixed(1)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* LIVE TIME & SALES TAPE (matches right bottom section of user screenshot) */}
      <div className="h-[38%] min-h-[140px] border-t border-[#1e2b4e] flex flex-col overflow-hidden bg-[#090d16] shrink-0">
        <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[#1e2b4e]/80 bg-[#0d1322] shrink-0">
          <span className="text-[11px] font-bold text-white">Time &amp; sales</span>
          <span className="text-[9.5px] font-mono text-slate-400">
            {book.source === 'binance-ws' ? 'LIVE WS' : 'REAL-TIME'}
          </span>
        </div>
        <div className="flex-1 overflow-y-auto font-mono text-[10.5px] divide-y divide-[#131b30]/60">
          {trades.map((t) => (
            <div key={t.id} className="grid grid-cols-3 items-center px-2.5 py-[2px]">
              <span className={`font-bold ${t.side === 'buy' ? 'text-emerald-400' : 'text-rose-400'}`}>
                {Number(t.price).toFixed(dp)}
              </span>
              <span className="text-right text-slate-200">{Number(t.size).toFixed(3)}</span>
              <span className="text-right text-slate-500 text-[9.5px]">{t.time}</span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
