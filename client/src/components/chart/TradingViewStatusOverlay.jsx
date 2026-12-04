import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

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
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 text-[12px] text-[#131722] bg-white/80 backdrop-blur-[2px] rounded px-1 py-0.5">
          <span className="flex items-center gap-1.5 font-semibold">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#f23645] text-[8px] font-black text-white">
              {clean.slice(0, 2)}
            </span>
            <span>
              {displaySym} · {String(timeframe).toUpperCase()} · {provider}
            </span>
          </span>

          <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f5e9] px-1.5 py-0.5 text-[10px] font-semibold text-[#089981]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#089981]" />
            Open
          </span>

          {bar && (
            <div className="hidden md:flex items-center gap-1.5 font-mono text-[11px]">
              <span className="text-[#787b86]">
                O<span className={isUp ? 'text-[#089981]' : 'text-[#f23645]'}>{openVal.toFixed(decimals)}</span>
              </span>
              <span className="text-[#787b86]">
                H<span className={isUp ? 'text-[#089981]' : 'text-[#f23645]'}>{highVal.toFixed(decimals)}</span>
              </span>
              <span className="text-[#787b86]">
                L<span className={isUp ? 'text-[#089981]' : 'text-[#f23645]'}>{lowVal.toFixed(decimals)}</span>
              </span>
              <span className="text-[#787b86]">
                C<span className={isUp ? 'text-[#089981]' : 'text-[#f23645]'}>{closeVal.toFixed(decimals)}</span>
              </span>
              <span className={isUp ? 'text-[#089981]' : 'text-[#f23645]'}>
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
              className="flex flex-col items-center justify-center rounded-md border border-[#f23645] bg-white px-3 py-0.5 text-[#f23645] hover:bg-[#f23645]/10 transition shadow-sm min-w-[74px]"
            >
              <span className="font-mono text-[11px] font-bold leading-tight">{sellPrice}</span>
              <span className="text-[9px] font-bold uppercase tracking-wider leading-tight">SELL</span>
            </button>

            <span className="text-[10px] font-mono text-[#787b86]">0.4</span>

            <button
              type="button"
              onClick={onBuy}
              className="flex flex-col items-center justify-center rounded-md border border-[#2962ff] bg-white px-3 py-0.5 text-[#2962ff] hover:bg-[#2962ff]/10 transition shadow-sm min-w-[74px]"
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
          className="flex items-center gap-1 rounded-md border border-[#e0e3eb] bg-white px-2 py-0.5 text-[11px] font-medium text-[#131722] shadow-sm hover:bg-[#f0f3fa] transition"
        >
          <span>{unit}</span>
          <ChevronDown className="h-3 w-3 text-[#787b86]" />
        </button>
      </div>
    </>
  );
}
