import {
  Bookmark,
  BookOpen,
  AlarmClock,
  Layers,
  Sparkles,
  Calendar,
  Rss,
  Bell,
  MessageSquare,
  LayoutGrid,
  HelpCircle,
} from 'lucide-react';

export default function TradingViewRightSidebar({
  activePanel = null,
  onSelectPanel,
  alertsCount = 0,
  orderflowActive = false,
  onToggleOrderbook,
}) {
  const items = [
    { id: 'watchlist', icon: Bookmark, title: 'Watchlist & Details' },
    { id: 'orderbook', icon: BookOpen, title: 'Orderbook, Volume, Heatmap & Footprint (Orderflow)' },
    { id: 'alerts', icon: AlarmClock, title: 'Alerts', badge: alertsCount > 0 ? alertsCount : null },
    { id: 'objects', icon: Layers, title: 'Object Tree' },
    { id: 'divider1', divider: true },
    { id: 'screener', icon: Sparkles, title: 'AI Signals' },
    { id: 'calendar', icon: Calendar, title: 'Economic Calendar' },
    { id: 'ideas', icon: Rss, title: 'Community Ideas' },
    { id: 'notifications', icon: Bell, title: 'Notifications' },
    { id: 'chat', icon: MessageSquare, title: 'Trading Chat' },
    { id: 'apps', icon: LayoutGrid, title: 'Tools' },
  ];

  return (
    <aside className="hidden sm:flex w-11 shrink-0 border-l border-[#1e2b4e] bg-[#0d1322] flex-col items-center justify-between py-2 select-none z-20">
      <div className="flex flex-col items-center gap-1 w-full">
        {items.map((it) => {
          if (it.divider) {
            return <div key={it.id} className="my-1.5 h-[1px] w-6 bg-[#1e2b4e]" />;
          }
          const Icon = it.icon;
          const active = it.id === 'orderbook' ? orderflowActive : activePanel === it.id;
          return (
            <button
              key={it.id}
              type="button"
              onClick={() => {
                if (it.id === 'orderbook' && onToggleOrderbook) {
                  onToggleOrderbook();
                } else {
                  onSelectPanel?.(active ? null : it.id);
                }
              }}
              className={`relative flex h-9 w-9 items-center justify-center rounded-lg transition ${
                active
                  ? it.id === 'orderbook'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'bg-[#1f2b4d] text-indigo-400'
                  : 'text-slate-300 hover:bg-[#161f38] hover:text-white'
              }`}
              title={it.title}
            >
              <Icon className="h-[18px] w-[18px] stroke-[1.75]" />
              {it.badge && (
                <span className="absolute top-1 right-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                  {it.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => onSelectPanel?.('help')}
        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-[#161f38] hover:text-white transition"
        title="Help Center"
      >
        <HelpCircle className="h-[18px] w-[18px] stroke-[1.75]" />
      </button>
    </aside>
  );
}
