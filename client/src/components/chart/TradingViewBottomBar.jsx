import { useState, useEffect } from 'react';
import { Calendar } from 'lucide-react';

const RANGE_BUTTONS = ['1D', '5D', '1M', '3M', '6M', 'YTD', '1Y', '5Y', 'All'];

export default function TradingViewBottomBar({
  activeRange = '1Y',
  onSelectRange,
  onOpenGoToDate,
  timezone = 'UTC-5',
}) {
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString('en-GB', { hour12: false }));

  useEffect(() => {
    const id = setInterval(() => {
      setClock(new Date().toLocaleTimeString('en-GB', { hour12: false }));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="flex items-center justify-between h-8 border-t border-[#1e2b4e] bg-[#0d1322] px-3 text-[11px] font-medium text-slate-300 select-none shrink-0">
      <div className="flex items-center gap-0.5 overflow-x-auto scrollbar-none">
        {RANGE_BUTTONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => onSelectRange?.(r)}
            className={`rounded px-2 py-1 transition ${
              activeRange === r
                ? 'bg-[#1f2b4d] font-bold text-white'
                : 'text-slate-300 hover:bg-[#161f38] hover:text-white'
            }`}
          >
            {r}
          </button>
        ))}
        <div className="mx-1.5 h-4 w-[1px] bg-[#1e2b4e]" />
        <button
          type="button"
          onClick={onOpenGoToDate}
          className="rounded p-1 text-slate-300 hover:bg-[#161f38] hover:text-white transition"
          title="Go to date..."
        >
          <Calendar className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="hidden sm:flex items-center gap-3 text-[11px] text-slate-300 font-mono tabular-nums shrink-0">
        <span>
          {clock} {timezone}
        </span>
      </div>
    </div>
  );
}
