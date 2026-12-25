import { useEffect, useRef, useState } from 'react';
import { Activity, BarChart3, BookOpen, Flame, HelpCircle, Layers, X } from 'lucide-react';
import { startOrderbookStream } from '../../utils/orderflowEngine.js';

/**
 * Institutional Order Book (DOM — Depth of Market) + Live Time & Sales Tape
 * Shows exact Buy/Sell resting lot concentration per price level with placement time,
 * highlights biggest institutional walls, buyer/seller imbalance, and live executed orders.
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
    totalAskLots: 0,
    totalBidLots: 0,
    topAskWall: null,
    topBidWall: null,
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
        setTrades((prev) => [tr, ...prev].slice(0, 36));
      },
    });
    return () => stop();
  }, [symbol]);

  const dp = book.dp ?? 5;

  return (
    <aside className="absolute sm:relative top-0 right-0 bottom-0 w-72 max-w-[88vw] sm:w-72 shrink-0 border-l border-[#1e2b4e] bg-[#0b101d] text-slate-200 shadow-2xl z-30 flex flex-col overflow-hidden select-none">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#1e2b4e] bg-[#0d1322] px-3 py-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <BookOpen className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
          <span className="text-xs font-black text-white truncate">
            Orderbook (DOM) · {symbol}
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

      {/* Quick Overlay Switches (Volume, Heatmap, Footprint, Volume Profile) */}
      {onToggleOrderflowTool && (
        <div className="grid grid-cols-4 gap-1 border-b border-[#1e2b4e] bg-[#0d1322]/70 px-2 py-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleOrderflowTool('volume')}
            className={`flex items-center justify-center gap-0.5 rounded-md border px-1 py-1 text-[9.5px] font-bold transition ${
              orderflowTools.volume
                ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300'
                : 'border-[#26355c] bg-[#131b30] text-slate-400 hover:text-white'
            }`}
          >
            <Activity className="h-2.5 w-2.5 shrink-0" />
            <span>Vol</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleOrderflowTool('liquidityHeatmap')}
            className={`flex items-center justify-center gap-0.5 rounded-md border px-1 py-1 text-[9.5px] font-bold transition ${
              orderflowTools.liquidityHeatmap
                ? 'border-amber-500/60 bg-amber-500/20 text-amber-300'
                : 'border-[#26355c] bg-[#131b30] text-slate-400 hover:text-white'
            }`}
          >
            <Flame className="h-2.5 w-2.5 shrink-0" />
            <span>Heat</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleOrderflowTool('liquidityFootprint')}
            className={`flex items-center justify-center gap-0.5 rounded-md border px-1 py-1 text-[9.5px] font-bold transition ${
              orderflowTools.liquidityFootprint
                ? 'border-cyan-500/60 bg-cyan-500/20 text-cyan-200'
                : 'border-[#26355c] bg-[#131b30] text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="h-2.5 w-2.5 shrink-0" />
            <span>FP</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleOrderflowTool('volumeProfile')}
            className={`flex items-center justify-center gap-0.5 rounded-md border px-1 py-1 text-[9.5px] font-bold transition ${
              orderflowTools.volumeProfile
                ? 'border-yellow-500/60 bg-yellow-500/20 text-yellow-200'
                : 'border-[#26355c] bg-[#131b30] text-slate-400 hover:text-white'
            }`}
          >
            <BarChart3 className="h-2.5 w-2.5 shrink-0" />
            <span>VP</span>
          </button>
        </div>
      )}

      {/* Buyer vs Seller Imbalance Pressure Bar + Total Lots */}
      <div className="px-2.5 py-1.5 border-b border-[#1e2b4e] bg-[#0a0f1c] shrink-0 space-y-1">
        <div className="flex items-center justify-between text-[10px] font-bold">
          <span className="text-emerald-400">
            {isEn ? 'Buyers' : 'Acheteurs'} {book.buyPct}% ({book.totalBidLots || 0} lots)
          </span>
          <span className="text-rose-400">
            ({book.totalAskLots || 0} lots) {book.sellPct}% {isEn ? 'Sellers' : 'Vendeurs'}
          </span>
        </div>
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div className="bg-emerald-500 transition-all duration-300" style={{ width: `${book.buyPct}%` }} />
          <div className="bg-rose-500 transition-all duration-300" style={{ width: `${book.sellPct}%` }} />
        </div>
        {(book.topAskWall || book.topBidWall) && (
          <div className="flex items-center justify-between text-[9px] font-mono text-slate-400 pt-0.5">
            {book.topBidWall && (
              <span className="text-emerald-300/90 truncate">
                Mur BID: {book.topBidWall.price.toFixed(dp)} ({book.topBidWall.lots}L)
              </span>
            )}
            {book.topAskWall && (
              <span className="text-rose-300/90 truncate">
                Mur ASK: {book.topAskWall.price.toFixed(dp)} ({book.topAskWall.lots}L)
              </span>
            )}
          </div>
        )}
      </div>

      {/* DEPTH OF MARKET LADDER (Ordres Vendeurs -> Prix Actuel -> Ordres Acheteurs + Heure) */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="grid grid-cols-3 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-slate-500 border-b border-[#1e2b4e]/60 shrink-0">
          <span>{isEn ? 'Price' : 'Prix'}</span>
          <span className="text-right">{isEn ? 'Orders (Lots)' : 'Ordres (Lots)'}</span>
          <span className="text-right">{isEn ? 'Time' : 'Heure'}</span>
        </div>

        {/* Asks (Ordres Vendeurs au-dessus du prix actuel) */}
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col justify-end py-0.5 font-mono text-[10px]">
          {book.asks.slice(-8).map((row) => (
            <div
              key={`ask-${row.price}`}
              className="relative grid grid-cols-3 items-center px-2.5 py-[2.5px] hover:bg-rose-500/10"
            >
              <div
                className={`pointer-events-none absolute right-0 top-0 bottom-0 ${
                  row.isWall ? 'bg-rose-500/30' : 'bg-rose-500/18'
                }`}
                style={{ width: `${row.depthPct}%` }}
              />
              <span className={`relative z-10 font-bold ${row.isWall ? 'text-rose-200' : 'text-rose-400'}`}>
                {row.price.toFixed(dp)}
              </span>
              <span
                className={`relative z-10 text-right ${
                  row.isWall ? 'text-amber-300 font-black' : 'text-rose-200'
                }`}
              >
                {row.lots ?? Math.round(row.size * 30)} {isEn ? 'sell' : 'lots V'}
              </span>
              <span className="relative z-10 text-right text-slate-400 text-[9px]">
                {row.placedAt || '--:--:--'}
              </span>
            </div>
          ))}
        </div>

        {/* Live Mid-Price (Prix Actuel) & Spread Divider */}
        <div className="flex items-center justify-between border-y border-blue-500/50 bg-blue-600/25 px-2.5 py-1.5 font-mono shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-black text-white">
              {Number(book.mid || currentPrice || 0).toFixed(dp)}
            </span>
            <span className="rounded bg-blue-500/30 px-1 py-0.5 text-[8.5px] font-bold text-blue-200 uppercase">
              {isEn ? 'Current' : 'Prix actuel'}
            </span>
          </div>
          <span className="rounded bg-[#0b101d] px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
            Sp {Number(book.spread || 0).toFixed(dp)}
          </span>
        </div>

        {/* Bids (Ordres Acheteurs sous le prix actuel) */}
        <div className="flex-1 min-h-0 overflow-y-auto py-0.5 font-mono text-[10px]">
          {book.bids.slice(0, 8).map((row) => (
            <div
              key={`bid-${row.price}`}
              className="relative grid grid-cols-3 items-center px-2.5 py-[2.5px] hover:bg-emerald-500/10"
            >
              <div
                className={`pointer-events-none absolute right-0 top-0 bottom-0 ${
                  row.isWall ? 'bg-emerald-500/30' : 'bg-emerald-500/18'
                }`}
                style={{ width: `${row.depthPct}%` }}
              />
              <span className={`relative z-10 font-bold ${row.isWall ? 'text-emerald-200' : 'text-emerald-400'}`}>
                {row.price.toFixed(dp)}
              </span>
              <span
                className={`relative z-10 text-right ${
                  row.isWall ? 'text-amber-300 font-black' : 'text-emerald-200'
                }`}
              >
                {row.lots ?? Math.round(row.size * 30)} {isEn ? 'buy' : 'lots A'}
              </span>
              <span className="relative z-10 text-right text-slate-400 text-[9px]">
                {row.placedAt || '--:--:--'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* LIVE TIME & SALES (Ordres exécutés en direct avec sens, nombre de lots & heure) */}
      <div className="h-[34%] min-h-[128px] border-t border-[#1e2b4e] flex flex-col overflow-hidden bg-[#090d16] shrink-0">
        <div className="flex items-center justify-between px-2.5 py-1 border-b border-[#1e2b4e]/80 bg-[#0d1322] shrink-0">
          <span className="text-[10.5px] font-bold text-white">
            {isEn ? 'Live Orders (Time & Sales)' : 'Ordres en direct (Heure)'}
          </span>
          <span className="text-[9px] font-mono text-emerald-400">
            {book.source === 'binance-ws' ? 'LIVE WS' : 'TEMPS RÉEL'}
          </span>
        </div>
        <div className="flex-1 overflow-y-auto font-mono text-[10px] divide-y divide-[#131b30]/60">
          {trades.map((t) => {
            const isBuy = t.side === 'buy';
            const lotDisplay = t.lots ?? Math.max(1, Math.round(Number(t.size) * 25));
            return (
              <div key={t.id} className="grid grid-cols-4 items-center px-2 py-[2px] gap-1">
                <span
                  className={`text-[8.5px] font-black uppercase ${
                    isBuy ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {isBuy ? (isEn ? 'BUY' : 'ACHAT') : isEn ? 'SELL' : 'VENTE'}
                </span>
                <span className="font-bold text-slate-200">{Number(t.price).toFixed(dp)}</span>
                <span className={`text-right font-bold ${isBuy ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {lotDisplay}L
                </span>
                <span className="text-right text-slate-500 text-[9px]">{t.time}</span>
              </div>
            );
          })}
        </div>
        <div className="px-2 py-1 border-t border-[#1e2b4e]/60 bg-[#0a0f1c] text-[8.5px] text-slate-500 leading-tight shrink-0">
          {isEn
            ? 'Note: Resting limit orders can be cancelled anytime (spoofing).'
            : 'Info : les ordres en attente peuvent être annulés — confirmez avec Footprint.'}
        </div>
      </div>
    </aside>
  );
}
