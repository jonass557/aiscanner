import { useState } from 'react';
import { ChevronDown, ScanLine } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext.jsx';

export default function TradingViewStatusOverlay({
  symbol = 'CADCHF',
  timeframe = '1W',
  provider = 'OANDA',
  bar = null,
  decimals = 5,
  onSell,
  onBuy,
  showBuySell = true,
}) {
  const { branding } = useTheme();
  const [unit, setUnit] = useState(() => (symbol.length >= 6 ? symbol.slice(3, 6).toUpperCase() : 'USD'));
  const clean = (symbol || 'EURUSD').replace('/', '').toUpperCase();
  const displaySym = clean.length === 6 ? `${clean.slice(0, 3)}/${clean.slice(3, 6)}` : clean;

  const openVal = Number(bar?.open ?? 0);
  const highVal = Number(bar?.high ?? 0);
  const lowVal = Number(bar?.low ?? 0);
  const closeVal = Number(bar?.close ?? 0);
  const diff = closeVal - openVal;
  const pct = openVal > 0 ? (diff / openVal) * 100 : 0;
  const isUp = diff >= 0;

  const spreadStep = Math.pow(10, -decimals) * 4;
  const sellPrice = (closeVal - spreadStep / 2).toFixed(decimals);
  const buyPrice = (closeVal + spreadStep / 2).toFixed(decimals);

  return (
    <>
      {/* Top-Left Status Line + SELL / BUY Buttons */}
      <div className="pointer-events-none absolute left-3 top-2.5 z-10 flex flex-col gap-1.5 select-none max-w-[82%]">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 text-[12px] text-slate-200 bg-[#090d16]/75 backdrop-blur-sm rounded px-1.5 py-0.5 border border-[#1e2b4e]/60">
          <span className="flex items-center gap-1.5 font-semibold">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-indigo-600 text-[8px] font-black text-white">
              {clean.slice(0, 2)}
            </span>
            <span>
              {displaySym} · {String(timeframe).toUpperCase()} · {provider}
            </span>
          </span>

          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Open
          </span>

          {bar && (
            <div className="hidden md:flex items-center gap-1.5 font-mono text-[11px]">
              <span className="text-slate-400">
                O<span className={isUp ? 'text-emerald-400' : 'text-rose-400'}>{openVal.toFixed(decimals)}</span>
              </span>
              <span className="text-slate-400">
                H<span className={isUp ? 'text-emerald-400' : 'text-rose-400'}>{highVal.toFixed(decimals)}</span>
              </span>
              <span className="text-slate-400">
                L<span className={isUp ? 'text-emerald-400' : 'text-rose-400'}>{lowVal.toFixed(decimals)}</span>
              </span>
              <span className="text-slate-400">
                C<span className={isUp ? 'text-emerald-400' : 'text-rose-400'}>{closeVal.toFixed(decimals)}</span>
              </span>
              <span className={isUp ? 'text-emerald-400' : 'text-rose-400'}>
                {isUp ? '+' : ''}
                {diff.toFixed(decimals)} ({isUp ? '+' : ''}
                {pct.toFixed(2)}%)
              </span>
            </div>
          )}
        </div>

        {/* SELL / BUY One-Click Buttons */}
        {showBuySell && closeVal > 0 && (
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onSell}
              className="flex flex-col items-center justify-center rounded-md border border-rose-500/70 bg-[#0d1322]/90 px-3 py-0.5 text-rose-400 hover:bg-rose-500/15 transition shadow-sm min-w-[74px]"
            >
              <span className="font-mono text-[11px] font-bold leading-tight">{sellPrice}</span>
              <span className="text-[9px] font-bold uppercase tracking-wider leading-tight">SELL</span>
            </button>

            <span className="text-[10px] font-mono text-slate-400">0.4</span>

            <button
              type="button"
              onClick={onBuy}
              className="flex flex-col items-center justify-center rounded-md border border-blue-500/70 bg-[#0d1322]/90 px-3 py-0.5 text-blue-400 hover:bg-blue-500/15 transition shadow-sm min-w-[74px]"
            >
              <span className="font-mono text-[11px] font-bold leading-tight">{buyPrice}</span>
              <span className="text-[9px] font-bold uppercase tracking-wider leading-tight">BUY</span>
            </button>
          </div>
        )}
      </div>

      {/* Top-Right Currency Unit Pill */}
      <div className="absolute right-20 top-2.5 z-10 select-none">
        <button
          type="button"
          onClick={() => setUnit((u) => (u === 'USD' ? (clean.slice(3, 6) || 'CHF') : 'USD'))}
          className="flex items-center gap-1 rounded-md border border-[#1e2b4e] bg-[#0d1322]/90 px-2 py-0.5 text-[11px] font-medium text-slate-200 shadow-sm hover:bg-[#161f38] transition"
        >
          <span>{unit}</span>
          <ChevronDown className="h-3 w-3 text-slate-400" />
        </button>
      </div>

      {/* Bottom-Left AIScanner Brand Logo + Name (exact TradingView watermark position) */}
      <div className="pointer-events-none absolute bottom-8 left-3 z-10 flex items-center gap-2 select-none opacity-85">
        {branding?.logoUrl ? (
          <img
            src={branding.logoUrl}
            alt="AIScanner"
            className="h-6 w-6 rounded-md object-cover shadow"
          />
        ) : (
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-indigo-500 via-cyan-500 to-emerald-400 text-white shadow">
            <ScanLine className="h-3.5 w-3.5" />
          </span>
        )}
        <span className="text-base font-black tracking-tight leading-none">
          <span className="text-white">AI</span>
          <span className="text-emerald-400">Scanner</span>
        </span>
      </div>
    </>
  );
}
