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
    <div className="flex items-center justify-between h-8 border-t border-[#e0e3eb] bg-white px-3 text-[11px] font-medium text-[#131722] select-none shrink-0">
      <div className="flex items-center gap-0.5 overflow-x-auto scrollbar-none">
        {RANGE_BUTTONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => onSelectRange?.(r)}
            className={`rounded px-2 py-1 transition ${
              activeRange === r
                ? 'bg-[#f0f3fa] font-bold text-[#131722]'
                : 'text-[#131722] hover:bg-[#f0f3fa]'
            }`}
          >
            {r}
          </button>
        ))}
        <div className="mx-1.5 h-4 w-[1px] bg-[#e0e3eb]" />
        <button
          type="button"
          onClick={onOpenGoToDate}
          className="rounded p-1 text-[#131722] hover:bg-[#f0f3fa] transition"
          title="Go to date..."
        >
          <Calendar className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="hidden sm:flex items-center gap-3 text-[11px] text-[#131722] font-mono tabular-nums shrink-0">
        <span>
          {clock} {timezone}
        </span>
      </div>
    </div>
  );
}
