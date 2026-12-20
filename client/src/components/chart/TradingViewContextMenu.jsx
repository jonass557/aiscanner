import { useEffect, useRef, useState } from 'react';
import {
  RotateCcw,
  AlarmPlus,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  Settings,
  Check,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  X,
  Table as TableIcon,
  Layers,
  Share2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useLanguage } from '../../context/LanguageContext.jsx';

/**
 * Exact TradingView Right-Click Chart Context Menu + functional Table View & Object Tree modals.
 */
export default function TradingViewContextMenu({
  open,
  position = { x: 100, y: 100 },
  symbol = 'EURUSD',
  clickedPrice = 0,
  currentPrice = 0,
  decimals = 5,
  drawingsCount = 0,
  canPaste = false,
  lockVerticalCursor = false,
  onClose,
  onResetChartView,
  onShareAnalysis,
  onCopyPrice,
  onPasteDrawing,
  onAddAlert,
  onQuickLimitOrder,
  onQuickStopOrder,
  onOpenAddOrder,
  onToggleLockVerticalCursor,
  onOpenTableView,
  onOpenObjectTree,
  onApplyChartTemplate,
  onSaveChartTemplate,
  onApplyDefaultTemplate,
  onRemoveAllDrawings,
  onOpenSettings,
}) {
  const { lang } = useLanguage();
  const isEn = lang === 'en';
  const menuRef = useRef(null);
  const [tplSubOpen, setTplSubOpen] = useState(false);
  const [savedTemplates, setSavedTemplates] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('tv_chart_templates') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!open) {
      setTplSubOpen(false);
      return;
    }
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        onClose?.();
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open, onClose]);

  if (!open) return null;

  const cleanSym = String(symbol || 'EURUSD').replace('/', '');
  const dp = Math.max(0, Math.min(8, Number(decimals) || 5));
  const priceNum = Number(clickedPrice);
  const priceStr = Number.isFinite(priceNum) ? priceNum.toFixed(dp) : '0.00000';
  const mktNum = Number(currentPrice);
  const isBelowOrEqualMarket = !Number.isFinite(mktNum) || !Number.isFinite(priceNum) || priceNum <= mktNum;

  const menuW = 285;
  const menuH = 490;
  const winW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const winH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const left = Math.max(8, Math.min(position.x, winW - menuW - 12));
  const top = Math.max(8, Math.min(position.y, winH - menuH - 12));
  const subLeftSide = left + menuW + 220 > winW;

  const handleSaveTemplate = () => {
    const name = window.prompt('Nom du Chart Template :', `Template ${savedTemplates.length + 1}`);
    if (!name || !name.trim()) return;
    const tplData = onSaveChartTemplate?.(name.trim());
    if (!tplData) return;
    const next = [...savedTemplates, { id: Date.now().toString(36), name: name.trim(), ...tplData }];
    setSavedTemplates(next);
    try {
      localStorage.setItem('tv_chart_templates', JSON.stringify(next));
    } catch {}
    toast.success(`Chart template "${name.trim()}" enregistré`);
    onClose?.();
  };

  const handleDeleteTemplate = (id, e) => {
    e.stopPropagation();
    const next = savedTemplates.filter((t) => t.id !== id);
    setSavedTemplates(next);
    try {
      localStorage.setItem('tv_chart_templates', JSON.stringify(next));
    } catch {}
  };

  const rowCls =
    'w-full flex items-center justify-between gap-3 px-3 py-1.5 text-left text-[13px] text-[#131722] hover:bg-[#f0f3fa] transition-colors cursor-pointer';

  return (
    <div
      ref={menuRef}
      style={{ left: `${left}px`, top: `${top}px`, width: `${menuW}px` }}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-[9999] rounded-lg border border-slate-200 bg-white py-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.22)] select-none font-sans"
    >
      {/* 1. Reset chart view */}
      <button
        type="button"
        onClick={() => {
          onResetChartView?.();
          onClose?.();
        }}
        className={rowCls}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <RotateCcw className="h-4 w-4 text-slate-600 shrink-0" />
          <span className="truncate">{isEn ? 'Reset chart view' : 'Réinitialiser la vue'}</span>
        </span>
        <span className="text-[11px] text-slate-400 shrink-0">Alt + R</span>
      </button>

      {/* 1b. Share my analysis (captures chart photo + interactive drawings link) */}
      {onShareAnalysis && (
        <button
          type="button"
          onClick={() => {
            onShareAnalysis?.();
            onClose?.();
          }}
          className="w-full flex items-center justify-between gap-3 px-3 py-1.5 text-left text-[13px] font-semibold text-cyan-700 hover:bg-cyan-50 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Share2 className="h-4 w-4 text-cyan-600 shrink-0" />
            <span className="truncate">{isEn ? 'Share my analysis' : 'Partager mon analyse'}</span>
          </span>
          <span className="rounded bg-cyan-100 px-1.5 py-0.5 text-[10px] font-bold text-cyan-700 shrink-0">
            {isEn ? 'Link + Photo' : 'Lien + Photo'}
          </span>
        </button>
      )}

      <div className="my-1 border-t border-slate-100" />

      {/* 2. Copy price */}
      <button
        type="button"
        onClick={() => {
          onCopyPrice?.(priceStr, priceNum);
          onClose?.();
        }}
        className={rowCls}
      >
        <span className="flex items-center gap-2.5 pl-[26px] min-w-0">
          <span className="truncate">Copy price {priceStr}</span>
        </span>
      </button>

      {/* 3. Paste */}
      <button
        type="button"
        onClick={() => {
          onPasteDrawing?.(priceNum);
          onClose?.();
        }}
        className={`${rowCls} ${!canPaste ? 'opacity-50' : ''}`}
      >
        <span className="flex items-center gap-2.5 pl-[26px] min-w-0">
          <span>Paste</span>
        </span>
        <span className="text-[11px] text-slate-400 shrink-0">Ctrl + V</span>
      </button>

      <div className="my-1 border-t border-slate-100" />

      {/* 4. Add alert on SYMBOL at price */}
      <button
        type="button"
        onClick={() => {
          onAddAlert?.(priceNum, priceStr);
          onClose?.();
        }}
        className={rowCls}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <AlarmPlus className="h-4 w-4 text-slate-600 shrink-0" />
          <span className="truncate">Add alert on {cleanSym} at {priceStr}...</span>
        </span>
        <span className="text-[11px] text-slate-400 shrink-0">Alt + A</span>
      </button>

      {/* 5. Buy / Sell limit & stop lines matching TradingView */}
      <button
        type="button"
        onClick={() => {
          onQuickLimitOrder?.(priceNum, priceStr, isBelowOrEqualMarket ? 'BUY_LIMIT' : 'BUY_STOP');
          onClose?.();
        }}
        className={rowCls}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <ChevronUp className="h-4 w-4 text-slate-700 shrink-0" />
          <span className="truncate">
            Buy 1 {cleanSym} @ {priceStr} {isBelowOrEqualMarket ? 'limit' : 'stop'}
          </span>
        </span>
        <span className="text-[11px] text-slate-400 shrink-0">Alt + Shift + B</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onQuickStopOrder?.(priceNum, priceStr, isBelowOrEqualMarket ? 'SELL_STOP' : 'SELL_LIMIT');
          onClose?.();
        }}
        className={rowCls}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <ChevronDown className="h-4 w-4 text-slate-700 shrink-0" />
          <span className="truncate">
            Sell 1 {cleanSym} @ {priceStr} {isBelowOrEqualMarket ? 'stop' : 'limit'}
          </span>
        </span>
      </button>

      {/* 6. Add order on SYMBOL at price... */}
      <button
        type="button"
        onClick={() => {
          onOpenAddOrder?.(priceNum, priceStr);
          onClose?.();
        }}
        className={rowCls}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <FilePlus2 className="h-4 w-4 text-slate-600 shrink-0" />
          <span className="truncate">Add order on {cleanSym} at {priceStr}...</span>
        </span>
        <span className="text-[11px] text-slate-400 shrink-0">Shift + T</span>
      </button>

      <div className="my-1 border-t border-slate-100" />

      {/* 7. Lock vertical cursor line by time */}
      <button
        type="button"
        onClick={() => {
          onToggleLockVerticalCursor?.();
          onClose?.();
        }}
        className={rowCls}
      >
        <span className="flex items-center gap-2.5 pl-[26px] min-w-0">
          <span className="truncate">Lock vertical cursor line by time</span>
        </span>
        {lockVerticalCursor && <Check className="h-4 w-4 text-blue-600 shrink-0" />}
      </button>

      <div className="my-1 border-t border-slate-100" />

      {/* 8. Table view */}
      <button
        type="button"
        onClick={() => {
          onOpenTableView?.();
          onClose?.();
        }}
        className={rowCls}
      >
        <span className="flex items-center gap-2.5 pl-[26px] min-w-0">
          <span>Table view</span>
        </span>
      </button>

      {/* 9. Object tree */}
      <button
        type="button"
        onClick={() => {
          onOpenObjectTree?.();
          onClose?.();
        }}
        className={rowCls}
      >
        <span className="flex items-center gap-2.5 pl-[26px] min-w-0">
          <span>Object tree</span>
        </span>
      </button>

      {/* 10. Chart template > submenu */}
      <div
        className="relative"
        onMouseEnter={() => setTplSubOpen(true)}
        onMouseLeave={() => setTplSubOpen(false)}
      >
        <button
          type="button"
          onClick={() => setTplSubOpen((v) => !v)}
          className={`${rowCls} ${tplSubOpen ? 'bg-[#f0f3fa]' : ''}`}
        >
          <span className="flex items-center gap-2.5 pl-[26px] min-w-0">
            <span>Chart template</span>
          </span>
          <ChevronRight className="h-4 w-4 text-slate-500 shrink-0" />
        </button>

        {tplSubOpen && (
          <div
            style={{ left: subLeftSide ? '-224px' : '100%' }}
            className="absolute top-0 w-56 rounded-lg border border-slate-200 bg-white py-1.5 shadow-2xl z-[10000]"
          >
            <button type="button" onClick={handleSaveTemplate} className={rowCls}>
              <span>Save Chart Template As...</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onApplyDefaultTemplate?.();
                onClose?.();
              }}
              className={rowCls}
            >
              <span>Apply Default Template</span>
            </button>
            <div className="my-1 border-t border-slate-100" />
            {[
              { id: 'dark_inst', name: 'Dark Institutional', chartBg: '#090d16', upColor: '#089981', downColor: '#f23645', gridColor: 'rgba(30, 41, 59, 0.4)' },
              { id: 'tv_light', name: 'TradingView Light', chartBg: '#ffffff', upColor: '#089981', downColor: '#f23645', gridColor: '#e2e8f0' },
              { id: 'midnight', name: 'Midnight Blue', chartBg: '#060913', upColor: '#10b981', downColor: '#f43f5e', gridColor: 'rgba(51, 65, 85, 0.3)' },
            ].map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onApplyChartTemplate?.(preset);
                  onClose?.();
                }}
                className={rowCls}
              >
                <span>{preset.name}</span>
              </button>
            ))}
            {savedTemplates.length > 0 && (
              <>
                <div className="my-1 border-t border-slate-100" />
                {savedTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    onClick={() => {
                      onApplyChartTemplate?.(tpl);
                      onClose?.();
                    }}
                    className={`${rowCls} justify-between`}
                  >
                    <span className="truncate">{tpl.name}</span>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteTemplate(tpl.id, e)}
                      className="text-slate-400 hover:text-rose-600 p-0.5"
                      title="Supprimer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </div>

      <div className="my-1 border-t border-slate-100" />

      {/* 11. Remove N drawings */}
      <button
        type="button"
        disabled={drawingsCount === 0}
        onClick={() => {
          if (drawingsCount > 0) {
            onRemoveAllDrawings?.();
            onClose?.();
          }
        }}
        className={`${rowCls} ${drawingsCount === 0 ? 'opacity-45 cursor-not-allowed' : ''}`}
      >
        <span className="flex items-center gap-2.5 pl-[26px] min-w-0">
          <span>
            Remove {drawingsCount} drawing{drawingsCount === 1 ? '' : 's'}
          </span>
        </span>
      </button>

      <div className="my-1 border-t border-slate-100" />

      {/* 12. Settings... */}
      <button
        type="button"
        onClick={() => {
          onOpenSettings?.();
          onClose?.();
        }}
        className={rowCls}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Settings className="h-4 w-4 text-slate-600 shrink-0" />
          <span>Settings...</span>
        </span>
      </button>
    </div>
  );
}

/**
 * Reusable Table View Modal (OHLCV candle data viewer triggered from Right-Click -> Table view)
 */
export function ChartTableViewModal({ open, onClose, candles = [], symbol = 'EURUSD', timeframe = 'H1', decimals = 5 }) {
  if (!open) return null;
  const rows = [...candles].slice(-200).reverse();
  const dp = Math.max(0, Math.min(8, Number(decimals) || 5));

  return (
    <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="w-full max-w-3xl max-h-[82vh] rounded-2xl border border-slate-700 bg-[#0d1322] text-slate-100 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <TableIcon className="h-4 w-4 text-blue-400" />
            <h3 className="text-sm font-bold text-white">
              Table View — {symbol} ({timeframe}) · {rows.length} dernières bougies
            </h3>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="sticky top-0 bg-[#131b31] text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-2.5">Date / Heure</th>
                <th className="px-3 py-2.5 text-right">Open</th>
                <th className="px-3 py-2.5 text-right">High</th>
                <th className="px-3 py-2.5 text-right">Low</th>
                <th className="px-3 py-2.5 text-right">Close</th>
                <th className="px-4 py-2.5 text-right">Var %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {rows.map((c, idx) => {
                const o = Number(c.open ?? c.close ?? 0);
                const h = Number(c.high ?? c.close ?? 0);
                const l = Number(c.low ?? c.close ?? 0);
                const cl = Number(c.close ?? 0);
                const pct = o > 0 ? ((cl - o) / o) * 100 : 0;
                const isBull = cl >= o;
                const ts = typeof c.time === 'number' ? new Date(c.time * 1000) : new Date(c.time);
                return (
                  <tr key={idx} className="hover:bg-slate-800/40">
                    <td className="px-4 py-2 text-slate-300">{ts.toLocaleString('fr-FR')}</td>
                    <td className="px-3 py-2 text-right">{o.toFixed(dp)}</td>
                    <td className="px-3 py-2 text-right text-emerald-400">{h.toFixed(dp)}</td>
                    <td className="px-3 py-2 text-right text-rose-400">{l.toFixed(dp)}</td>
                    <td className={`px-3 py-2 text-right font-bold ${isBull ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {cl.toFixed(dp)}
                    </td>
                    <td className={`px-4 py-2 text-right ${isBull ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {pct >= 0 ? '+' : ''}{pct.toFixed(2)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/**
 * Reusable Object Tree Modal (lists all placed drawings with hide/lock/delete & select)
 */
export function ChartObjectTreeModal({
  open,
  onClose,
  drawings = [],
  selectedDrawingId,
  onSelectDrawing,
  onToggleHide,
  onToggleLock,
  onDeleteDrawing,
  onClearAll,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="w-full max-w-md max-h-[75vh] rounded-2xl border border-slate-700 bg-[#0d1322] text-slate-100 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-blue-400" />
            <h3 className="text-sm font-bold text-white">Object Tree ({drawings.length})</h3>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-3 space-y-1.5">
          {drawings.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">Aucun objet ou tracé sur ce graphique.</p>
          ) : (
            drawings.map((d) => (
              <div
                key={d.id}
                onClick={() => onSelectDrawing?.(d.id)}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs cursor-pointer transition ${
                  selectedDrawingId === d.id
                    ? 'border-blue-500 bg-blue-500/15 text-white'
                    : 'border-slate-800 bg-slate-900/60 text-slate-200 hover:bg-slate-800/80'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold uppercase tracking-wide text-[11px] truncate">
                    {String(d.type || 'drawing').replace(/_/g, ' ')}
                    {d.text ? ` — ${d.text}` : ''}
                  </div>
                  {(d.entry ?? d.price) != null && (
                    <div className="text-[10px] font-mono text-slate-400">
                      @ {Number(d.entry ?? d.price).toFixed(4)}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => onToggleHide?.(d.id)}
                    className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-300"
                    title={d.hidden ? 'Afficher' : 'Masquer'}
                  >
                    {d.hidden ? <EyeOff className="h-3.5 w-3.5 text-amber-400" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLock?.(d.id)}
                    className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-300"
                    title={d.locked ? 'Déverrouiller' : 'Verrouiller'}
                  >
                    {d.locked ? <Lock className="h-3.5 w-3.5 text-amber-400" /> : <Unlock className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDrawing?.(d.id)}
                    className="p-1.5 rounded-lg hover:bg-rose-950/60 text-rose-400"
                    title="Supprimer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {drawings.length > 0 && (
          <div className="border-t border-slate-800 p-3 flex justify-end">
            <button
              type="button"
              onClick={() => {
                onClearAll?.();
                onClose?.();
              }}
              className="flex items-center gap-1.5 rounded-xl bg-rose-950/50 border border-rose-900/60 px-3 py-1.5 text-xs font-bold text-rose-400 hover:bg-rose-900/60"
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove all ({drawings.length})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
