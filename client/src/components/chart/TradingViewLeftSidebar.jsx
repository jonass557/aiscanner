import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Crosshair,
  TrendingUp,
  AlignJustify,
  Share2,
  SlidersHorizontal,
  Paintbrush,
  Type,
  Smile,
  Sparkles,
  Ruler,
  ZoomIn,
  Magnet,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Trash2,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  PenTool,
  Check,
  MousePointer,
  CircleDot,
  Eraser,
  PlayCircle,
  Minus,
  SeparatorVertical,
  Plus,
  GitBranch,
  Square,
  Circle,
  Triangle,
  ArrowUpRight,
  ArrowUp,
  ArrowDown,
  Highlighter,
  StickyNote,
  MapPin,
  Table,
  MessageSquare,
  Flag,
  Image as ImageIcon,
  Lightbulb,
  BarChart2,
  Calendar,
  Activity,
  Waves,
  Target,
  Tag,
  Compass,
  MoveDiagonal,
  Layers,
  Star,
  Heart,
} from 'lucide-react';
import {
  TV_CURSOR_TOOLS,
  TV_LINE_TOOLS,
  TV_FIB_GANN_TOOLS,
  TV_PATTERN_TOOLS,
  TV_FORECAST_TOOLS,
  TV_BRUSH_SHAPE_TOOLS,
  TV_TEXT_TOOLS,
  TV_STICKERS,
  TV_EMOJI_CATEGORIES,
  TV_ICON_CATEGORIES,
} from './tradingViewSidebarConstants.js';

export default function TradingViewLeftSidebar({
  activeTool = 'none',
  cursorMode = 'cross',
  onSelectCursor,
  onSelectTool,
  onSelectEmojiOrSticker,
  magnetMode = 'off', // 'off' | 'weak' | 'strong'
  onChangeMagnetMode,
  snapToIndicators = false,
  onToggleSnapToIndicators,
  longPressTooltip = true,
  onToggleLongPressTooltip,
  keepDrawing = false,
  onToggleKeepDrawing,
  lockState = { drawings: false, indicators: false },
  onChangeLockState,
  hideState = { drawings: false, indicators: false, positions: false },
  onChangeHideState,
  drawingsCount = 0,
  indicatorsCount = 0,
  onRemoveDrawings,
  onRemoveIndicators,
  onRemoveAll,
  alwaysRemoveDrawings = false,
  onToggleAlwaysRemove,
  onAiRange,
  topSlot = null,
}) {
  const [openFlyout, setOpenFlyout] = useState(null); // 'cursor'|'lines'|'fib'|'patterns'|'forecast'|'brush'|'text'|'emoji'|'magnet'|'lock'|'hide'|'remove'
  const [groupTools, setGroupTools] = useState({
    lines: { id: 'trendline', label: 'Trendline' },
    fib: { id: 'fibonacci', label: 'Fib Retracement' },
    patterns: { id: 'xabcd', label: 'XABCD Pattern' },
    forecast: { id: 'long_position', label: 'Long Position' },
    brush: { id: 'rectangle', label: 'Rectangle' },
    text: { id: 'text', label: 'Text' },
  });
  const [lastSticker, setLastSticker] = useState(null);
  const [localLongPressTooltip, setLocalLongPressTooltip] = useState(longPressTooltip);
  const effectiveLongPressTooltip = onToggleLongPressTooltip ? longPressTooltip : localLongPressTooltip;
  const [emojiTab, setEmojiTab] = useState('emojis'); // 'emojis' | 'stickers' | 'icons'
  const [emojiCat, setEmojiCat] = useState('smiles');
  const [iconCat, setIconCat] = useState('recent');
  const [recentIcons, setRecentIcons] = useState(['$']);
  const [favTools, setFavTools] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('tv_fav_tools') || '["trendline","fibonacci"]');
    } catch {
      return ['trendline', 'fibonacci'];
    }
  });
  const toggleFavTool = (toolId, e) => {
    e.stopPropagation();
    setFavTools((prev) => {
      const next = prev.includes(toolId) ? prev.filter((id) => id !== toolId) : [...prev, toolId];
      localStorage.setItem('tv_fav_tools', JSON.stringify(next));
      return next;
    });
  };
  const railRef = useRef(null);
  const scrollRef = useRef(null);
  const flyoutRef = useRef(null);
  const [flyoutPos, setFlyoutPos] = useState({ left: 54, top: 12 });
  const [scrollCue, setScrollCue] = useState({ up: false, down: false });

  const updateScrollCue = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setScrollCue({
      up: el.scrollTop > 8,
      down: el.scrollTop + el.clientHeight < el.scrollHeight - 8,
    });
  }, []);

  useEffect(() => {
    const raf = requestAnimationFrame(updateScrollCue);
    window.addEventListener('resize', updateScrollCue);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateScrollCue);
    };
  }, [updateScrollCue, topSlot]);

  const toggleFlyout = useCallback(
    (name, e) => {
      if (openFlyout === name) {
        setOpenFlyout(null);
        return;
      }
      const target = e?.currentTarget;
      const anchor = target?.closest?.('[data-rail-item]') || target;
      const rect = anchor?.getBoundingClientRect?.();
      if (rect && typeof window !== 'undefined') {
        const estHeight = name === 'emoji' ? 380 : name === 'remove' ? 200 : 340;
        const maxTop = Math.max(8, window.innerHeight - estHeight);
        setFlyoutPos({
          left: Math.min(rect.right + 6, Math.max(8, window.innerWidth - 296)),
          top: Math.max(8, Math.min(rect.top, maxTop)),
        });
      }
      setOpenFlyout(name);
    },
    [openFlyout]
  );

  useEffect(() => {
    const handleOutside = (e) => {
      const inRail = railRef.current && railRef.current.contains(e.target);
      const inFlyout = flyoutRef.current && flyoutRef.current.contains(e.target);
      if (!inRail && !inFlyout) {
        setOpenFlyout(null);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpenFlyout(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const isToolInGroup = (groupObj) =>
    Object.values(groupObj).some((arr) => arr.some((t) => t.id === activeTool));

  const getToolIcon = (toolId) => {
    const map = {
      trendline: MoveDiagonal,
      ray: ArrowUpRight,
      info_line: Activity,
      extended_line: MoveDiagonal,
      trend_angle: Compass,
      horizontal: Minus,
      horizontal_ray: Minus,
      vertical: SeparatorVertical,
      crossline: Plus,
      parallel_channel: Layers,
      regression_trend: TrendingUp,
      flat_channel: Layers,
      disjoint_channel: GitBranch,
      pitchfork: GitBranch,
      schiff_pitchfork: GitBranch,
      modified_schiff_pitchfork: GitBranch,
      inside_pitchfork: GitBranch,
      fibonacci: AlignJustify,
      fib_extension: AlignJustify,
      fib_channel: Layers,
      fib_timezone: SeparatorVertical,
      fib_fan: Compass,
      fib_trend_time: SeparatorVertical,
      fib_circles: Circle,
      fib_spiral: CircleDot,
      fib_arcs: Waves,
      fib_wedge: Triangle,
      pitchfan: Compass,
      gann_box: Table,
      gann_square_fixed: Square,
      gann_square: Square,
      gann_fan: Compass,
      xabcd: Share2,
      cypher: Share2,
      head_shoulders: Activity,
      abcd: Share2,
      triangle_pattern: Triangle,
      three_drives: Waves,
      elliott_impulse: Waves,
      elliott_correction: Waves,
      elliott_triangle: Triangle,
      elliott_double: Waves,
      elliott_triple: Waves,
      cyclic_lines: SeparatorVertical,
      time_cycles: Waves,
      sine_line: Waves,
      long_position: SlidersHorizontal,
      short_position: SlidersHorizontal,
      position_forecast: Target,
      bars_pattern: BarChart2,
      ghost_feed: BarChart2,
      sector: Compass,
      anchored_vwap: Activity,
      fixed_vp: BarChart2,
      anchored_vp: BarChart2,
      price_range: Ruler,
      date_range: Calendar,
      date_price_range: Square,
      brush: Paintbrush,
      highlighter: Highlighter,
      arrow_marker: ArrowUpRight,
      arrow_line: ArrowUpRight,
      arrow_up: ArrowUp,
      arrow_down: ArrowDown,
      rectangle: Square,
      rotated_rectangle: Square,
      path: Share2,
      circle: Circle,
      ellipse: Circle,
      polyline: Share2,
      triangle: Triangle,
      arc: Waves,
      curve: Waves,
      double_curve: Waves,
      text: Type,
      note: StickyNote,
      price_note: StickyNote,
      pin: MapPin,
      table: Table,
      callout: MessageSquare,
      comment: MessageSquare,
      price_label: Tag,
      signpost: Flag,
      flag_mark: Flag,
      image: ImageIcon,
      post: MessageSquare,
      idea_note: Lightbulb,
    };
    return map[toolId] || PenTool;
  };

  const renderGroupedMenu = (groupObj, groupKey) => (
    <div className="w-64 max-h-[440px] overflow-y-auto rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl text-xs">
      {Object.entries(groupObj).map(([section, items], idx) => (
        <div key={section} className={idx > 0 ? 'mt-1.5 border-t border-[#1e2b4e] pt-1.5' : ''}>
          <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {section}
          </div>
          {items.map((item) => {
            const active = activeTool === item.id;
            const ToolIcon = getToolIcon(item.id);
            const isFav = favTools.includes(item.id);
            return (
              <div
                key={item.id}
                onClick={() => {
                  if (groupKey) {
                    setGroupTools((prev) => ({
                      ...prev,
                      [groupKey]: { id: item.id, label: item.label },
                    }));
                  }
                  onSelectTool?.(item.id, item.label);
                  setOpenFlyout(null);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    if (groupKey) {
                      setGroupTools((prev) => ({
                        ...prev,
                        [groupKey]: { id: item.id, label: item.label },
                      }));
                    }
                    onSelectTool?.(item.id, item.label);
                    setOpenFlyout(null);
                  }
                }}
                className={`group/item flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left cursor-pointer transition ${
                  active
                    ? 'bg-indigo-600/30 text-white font-bold border border-indigo-500/40'
                    : 'text-slate-200 hover:bg-[#182342]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <ToolIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="flex items-center gap-1.5 ml-2 shrink-0">
                  {item.shortcut && (
                    <span className="text-[10px] text-slate-400">{item.shortcut}</span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => toggleFavTool(item.id, e)}
                    title="Ajouter / retirer des favoris"
                    className={`p-0.5 rounded transition ${
                      isFav
                        ? 'text-amber-400 opacity-100'
                        : 'text-slate-500 opacity-0 group-hover/item:opacity-100 hover:text-amber-300'
                    }`}
                  >
                    <Star className={`h-3 w-3 ${isFav ? 'fill-amber-400' : ''}`} />
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );

  const railBtnClass = (isActive) =>
    `group relative flex h-9 w-9 items-center justify-center rounded-lg transition ${
      isActive
        ? 'bg-[#1f2b4d] text-white shadow-sm ring-1 ring-indigo-500/40'
        : 'text-slate-300 hover:bg-[#161f38] hover:text-white'
    }`;

  const activeEmojiCatObj =
    TV_EMOJI_CATEGORIES.find((c) => c.id === emojiCat) || TV_EMOJI_CATEGORIES[0];

  return (
    <aside
      ref={railRef}
      className="relative w-12 h-full min-h-0 shrink-0 border-r border-[#1e2b4e] bg-[#0d1322] flex flex-col items-center z-30 select-none"
    >
      {scrollCue.up && (
        <button
          type="button"
          aria-label="Défiler vers le haut"
          onClick={() => scrollRef.current?.scrollBy({ top: -180, behavior: 'smooth' })}
          className="w-full flex items-center justify-center py-0.5 bg-[#0d1322]/95 border-b border-[#1e2b4e]/80 text-indigo-300 hover:text-white transition shrink-0"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
      )}
      <div
        ref={scrollRef}
        onScroll={updateScrollCue}
        className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden touch-pan-y flex flex-col items-center py-2 pb-20 gap-0.5"
        style={{ WebkitOverflowScrolling: 'touch', scrollbarWidth: 'thin', scrollbarColor: '#334155 transparent' }}
      >
      {/* Optional Backtesting Quick Slots (Order / Positions / History) */}
      {topSlot && (
        <div className="flex flex-col items-center gap-1 pb-1.5 mb-1 border-b border-[#1e2b4e] w-full">
          {topSlot}
        </div>
      )}

      {/* 1. CROSS / CURSOR */}
      <div data-rail-item className="relative flex items-center shrink-0">
        <button
          type="button"
          onClick={() => {
            if (cursorMode === 'eraser') onSelectCursor?.('cross');
            onSelectTool?.('none');
            setOpenFlyout(null);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            toggleFlyout('cursor', e);
          }}
          className={railBtnClass(activeTool === 'none' || openFlyout === 'cursor')}
          title="Cross / Cursor (clic droit ou flèche pour options)"
        >
          {cursorMode === 'dot' ? (
            <CircleDot className="h-4 w-4" />
          ) : cursorMode === 'arrow' ? (
            <MousePointer className="h-4 w-4" />
          ) : cursorMode === 'eraser' ? (
            <Eraser className="h-4 w-4" />
          ) : (
            <Crosshair className="h-4 w-4" />
          )}
        </button>
        <span
          role="button"
          tabIndex={0}
          aria-label="Menu curseur"
          onClick={(e) => {
            e.stopPropagation();
            toggleFlyout('cursor', e);
          }}
          className="absolute right-0 bottom-0 flex h-3.5 w-3.5 items-end justify-end pr-0.5 pb-0.5 text-slate-400 hover:text-white cursor-pointer z-10"
        >
          <ChevronRight className="h-2.5 w-2.5" />
        </span>
      </div>

      {/* 2. TRENDLINE / LINES & CHANNELS */}
      <div data-rail-item className="relative flex items-center shrink-0">
        <button
          type="button"
          onClick={() => {
            const t = groupTools.lines;
            onSelectTool?.(t.id, t.label);
            setOpenFlyout(null);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            toggleFlyout('lines', e);
          }}
          className={railBtnClass(isToolInGroup(TV_LINE_TOOLS) || openFlyout === 'lines')}
          title={`${groupTools.lines.label} (clic direct pour activer · flèche pour liste)`}
        >
          {groupTools.lines.id === 'trendline' ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <line x1="6.5" y1="17.5" x2="17.5" y2="6.5" />
              <circle cx="5" cy="19" r="2" />
              <circle cx="19" cy="5" r="2" />
            </svg>
          ) : (
            (() => { const Ico = getToolIcon(groupTools.lines.id); return <Ico className="h-4 w-4" />; })()
          )}
        </button>
        <span
          role="button"
          tabIndex={0}
          aria-label="Liste lignes"
          onClick={(e) => {
            e.stopPropagation();
            toggleFlyout('lines', e);
          }}
          className="absolute right-0 bottom-0 flex h-3.5 w-3.5 items-end justify-end pr-0.5 pb-0.5 text-slate-400 hover:text-white cursor-pointer z-10"
        >
          <ChevronRight className="h-2.5 w-2.5" />
        </span>
      </div>

      {/* 3. FIB RETRACEMENT & GANN */}
      <div data-rail-item className="relative flex items-center shrink-0">
        <button
          type="button"
          onClick={() => {
            const t = groupTools.fib;
            onSelectTool?.(t.id, t.label);
            setOpenFlyout(null);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            toggleFlyout('fib', e);
          }}
          className={railBtnClass(isToolInGroup(TV_FIB_GANN_TOOLS) || openFlyout === 'fib')}
          title={`${groupTools.fib.label} (clic direct pour activer · flèche pour liste)`}
        >
          {groupTools.fib.id === 'fibonacci' ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
              <line x1="4" y1="5" x2="17" y2="5" />
              <circle cx="19" cy="5" r="1.8" />
              <line x1="4" y1="9.5" x2="20" y2="9.5" />
              <line x1="4" y1="14" x2="20" y2="14" />
              <circle cx="5" cy="18.5" r="1.8" />
              <line x1="7" y1="18.5" x2="20" y2="18.5" />
            </svg>
          ) : (
            (() => { const Ico = getToolIcon(groupTools.fib.id); return <Ico className="h-4 w-4" />; })()
          )}
        </button>
        <span
          role="button"
          tabIndex={0}
          aria-label="Liste Fibonacci"
          onClick={(e) => {
            e.stopPropagation();
            toggleFlyout('fib', e);
          }}
          className="absolute right-0 bottom-0 flex h-3.5 w-3.5 items-end justify-end pr-0.5 pb-0.5 text-slate-400 hover:text-white cursor-pointer z-10"
        >
          <ChevronRight className="h-2.5 w-2.5" />
        </span>
      </div>

      {/* 4. XABCD PATTERN / ELLIOTT / CYCLES */}
      <div data-rail-item className="relative flex items-center shrink-0">
        <button
          type="button"
          onClick={() => {
            const t = groupTools.patterns;
            onSelectTool?.(t.id, t.label);
            setOpenFlyout(null);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            toggleFlyout('patterns', e);
          }}
          className={railBtnClass(isToolInGroup(TV_PATTERN_TOOLS) || openFlyout === 'patterns')}
          title={`${groupTools.patterns.label} (clic direct pour activer · flèche pour Elliott / XABCD)`}
        >
          {groupTools.patterns.id === 'xabcd' ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="4,18 9,7 13,12 17,8 20,17" />
              <line x1="4" y1="18" x2="13" y2="12" />
              <line x1="13" y1="12" x2="20" y2="17" />
              <line x1="9" y1="7" x2="17" y2="8" />
              <circle cx="4" cy="18" r="1.6" fill="currentColor" />
              <circle cx="9" cy="7" r="1.6" fill="currentColor" />
              <circle cx="13" cy="12" r="1.6" fill="currentColor" />
              <circle cx="17" cy="8" r="1.6" fill="currentColor" />
              <circle cx="20" cy="17" r="1.6" fill="currentColor" />
            </svg>
          ) : (
            (() => { const Ico = getToolIcon(groupTools.patterns.id); return <Ico className="h-4 w-4" />; })()
          )}
        </button>
        <span
          role="button"
          tabIndex={0}
          aria-label="Liste patterns"
          onClick={(e) => {
            e.stopPropagation();
            toggleFlyout('patterns', e);
          }}
          className="absolute right-0 bottom-0 flex h-3.5 w-3.5 items-end justify-end pr-0.5 pb-0.5 text-slate-400 hover:text-white cursor-pointer z-10"
        >
          <ChevronRight className="h-2.5 w-2.5" />
        </span>
      </div>

      {/* 5. LONG POSITION / FORECASTING / VOLUME / MEASURERS */}
      <div data-rail-item className="relative flex items-center shrink-0">
        <button
          type="button"
          onClick={() => {
            const t = groupTools.forecast;
            onSelectTool?.(t.id, t.label);
            setOpenFlyout(null);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            toggleFlyout('forecast', e);
          }}
          className={railBtnClass(isToolInGroup(TV_FORECAST_TOOLS) || openFlyout === 'forecast')}
          title={`${groupTools.forecast.label} (clic direct pour activer · flèche pour Short / Volume)`}
        >
          {groupTools.forecast.id === 'long_position' || groupTools.forecast.id === 'short_position' ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="5" cy="6.5" r="1.7" />
              <line x1="6.8" y1="6.5" x2="20" y2="6.5" />
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="11,7.5 11,11.2 14,11.2" strokeWidth="1.5" />
              <circle cx="5" cy="17.5" r="1.7" />
              <line x1="6.8" y1="17.5" x2="20" y2="17.5" />
            </svg>
          ) : (
            (() => { const Ico = getToolIcon(groupTools.forecast.id); return <Ico className="h-4 w-4" />; })()
          )}
        </button>
        <span
          role="button"
          tabIndex={0}
          aria-label="Liste positions"
          onClick={(e) => {
            e.stopPropagation();
            toggleFlyout('forecast', e);
          }}
          className="absolute right-0 bottom-0 flex h-3.5 w-3.5 items-end justify-end pr-0.5 pb-0.5 text-slate-400 hover:text-white cursor-pointer z-10"
        >
          <ChevronRight className="h-2.5 w-2.5" />
        </span>
      </div>

      {/* 6. RECTANGLE / BRUSHES / ARROWS / SHAPES */}
      <div data-rail-item className="relative flex items-center shrink-0">
        <button
          type="button"
          onClick={() => {
            const t = groupTools.brush;
            onSelectTool?.(t.id, t.label);
            setOpenFlyout(null);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            toggleFlyout('brush', e);
          }}
          className={railBtnClass(isToolInGroup(TV_BRUSH_SHAPE_TOOLS) || openFlyout === 'brush')}
          title={`${groupTools.brush.label} (clic direct pour activer · flèche pour pinceau / formes)`}
        >
          {groupTools.brush.id === 'rectangle' ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <line x1="7.5" y1="6" x2="16.5" y2="6" />
              <line x1="7.5" y1="18" x2="16.5" y2="18" />
              <line x1="6" y1="7.5" x2="6" y2="16.5" />
              <line x1="18" y1="7.5" x2="18" y2="16.5" />
              <circle cx="6" cy="6" r="1.7" />
              <circle cx="18" cy="6" r="1.7" />
              <circle cx="6" cy="18" r="1.7" />
              <circle cx="18" cy="18" r="1.7" />
            </svg>
          ) : (
            (() => { const Ico = getToolIcon(groupTools.brush.id); return <Ico className="h-4 w-4" />; })()
          )}
        </button>
        <span
          role="button"
          tabIndex={0}
          aria-label="Liste formes"
          onClick={(e) => {
            e.stopPropagation();
            toggleFlyout('brush', e);
          }}
          className="absolute right-0 bottom-0 flex h-3.5 w-3.5 items-end justify-end pr-0.5 pb-0.5 text-slate-400 hover:text-white cursor-pointer z-10"
        >
          <ChevronRight className="h-2.5 w-2.5" />
        </span>
      </div>

      {/* 7. TEXT & NOTES */}
      <div data-rail-item className="relative flex items-center shrink-0">
        <button
          type="button"
          onClick={() => {
            const t = groupTools.text;
            onSelectTool?.(t.id, t.label);
            setOpenFlyout(null);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            toggleFlyout('text', e);
          }}
          className={railBtnClass(isToolInGroup(TV_TEXT_TOOLS) || openFlyout === 'text')}
          title={`${groupTools.text.label} (clic direct pour activer · flèche pour notes)`}
        >
          {groupTools.text.id === 'text' ? (
            <span className="font-serif text-[17px] leading-none font-normal">T</span>
          ) : (
            (() => { const Ico = getToolIcon(groupTools.text.id); return <Ico className="h-4 w-4" />; })()
          )}
        </button>
        <span
          role="button"
          tabIndex={0}
          aria-label="Liste texte"
          onClick={(e) => {
            e.stopPropagation();
            toggleFlyout('text', e);
          }}
          className="absolute right-0 bottom-0 flex h-3.5 w-3.5 items-end justify-end pr-0.5 pb-0.5 text-slate-400 hover:text-white cursor-pointer z-10"
        >
          <ChevronRight className="h-2.5 w-2.5" />
        </span>
      </div>

      {/* 8. ICONS / EMOJIS / STICKERS */}
      <div data-rail-item className="relative flex items-center shrink-0">
        <button
          type="button"
          onClick={(e) => {
            if (lastSticker) {
              onSelectEmojiOrSticker?.(lastSticker.val, lastSticker.kind, lastSticker.label);
              setOpenFlyout(null);
            } else {
              toggleFlyout('emoji', e);
            }
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            toggleFlyout('emoji', e);
          }}
          className={railBtnClass(activeTool === 'sticker' || openFlyout === 'emoji')}
          title="Icons, Emojis & Stickers"
        >
          {emojiTab === 'stickers' ? (
            <StickyNote className="h-4 w-4" />
          ) : (
            <Heart className="h-4 w-4" />
          )}
        </button>
        <span
          role="button"
          tabIndex={0}
          aria-label="Menu icônes"
          onClick={(e) => {
            e.stopPropagation();
            toggleFlyout('emoji', e);
          }}
          className="absolute right-0 bottom-0 flex h-3.5 w-3.5 items-end justify-end pr-0.5 pb-0.5 text-slate-400 hover:text-white cursor-pointer z-10"
        >
          <ChevronRight className="h-2.5 w-2.5" />
        </span>
      </div>

      <div className="my-1 h-[1px] w-7 shrink-0 bg-[#1e2b4e]" />

      {/* 9. AI RANGE */}
      <button
        type="button"
        onClick={() => {
          onAiRange?.();
          onSelectTool?.('ai_range', 'AI Range');
        }}
        className={`${railBtnClass(activeTool === 'ai_range')} shrink-0`}
        title="AI Range"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <line x1="4" y1="5" x2="4" y2="19" />
          <line x1="20" y1="5" x2="20" y2="19" />
          <path d="M12 7l1.5 3.5L17 12l-3.5 1.5L12 17l-1.5-3.5L7 12l3.5-1.5Z" />
        </svg>
      </button>

      {/* 10. MEASURE */}
      <button
        type="button"
        onClick={() => onSelectTool?.('measure', 'Measure')}
        className={`${railBtnClass(activeTool === 'measure' || activeTool === 'ruler')} shrink-0`}
        title="Measure (Prix / Pips / Temps)"
      >
        <Ruler className="h-4 w-4" />
      </button>

      {/* 11. ZOOM */}
      <button
        type="button"
        onClick={() => onSelectTool?.('zoom', 'Zoom In')}
        className={`${railBtnClass(activeTool === 'zoom')} shrink-0`}
        title="Zoom In"
      >
        <ZoomIn className="h-4 w-4" />
      </button>

      <div className="my-1 h-[1px] w-7 shrink-0 bg-[#1e2b4e]" />

      {/* 12. MAGNET MODE SNAPS */}
      <div data-rail-item className="relative flex items-center shrink-0">
        <button
          type="button"
          onClick={() => {
            onChangeMagnetMode?.(magnetMode === 'off' ? 'weak' : 'off');
            setOpenFlyout(null);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            toggleFlyout('magnet', e);
          }}
          className={railBtnClass(magnetMode !== 'off' || openFlyout === 'magnet')}
          title={`Magnet mode snaps (${magnetMode})`}
        >
          <Magnet className={`h-4 w-4 ${magnetMode === 'strong' ? 'text-indigo-400' : ''}`} />
        </button>
        <span
          role="button"
          tabIndex={0}
          aria-label="Options magnétisme"
          onClick={(e) => {
            e.stopPropagation();
            toggleFlyout('magnet', e);
          }}
          className="absolute right-0 bottom-0 flex h-3.5 w-3.5 items-end justify-end pr-0.5 pb-0.5 text-slate-400 hover:text-white cursor-pointer z-10"
        >
          <ChevronRight className="h-2.5 w-2.5" />
        </span>
      </div>

      {/* 13. KEEP DRAWING */}
      <button
        type="button"
        onClick={onToggleKeepDrawing}
        className={`${railBtnClass(keepDrawing)} shrink-0`}
        title="Stay in Drawing Mode (Keep drawing)"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13.5 4.5l3 3-9 9H4.5v-3l9-9Z" />
          <rect x="13" y="13" width="6.5" height="6" rx="1.2" />
          <path d="M14.7 13v-1.5a1.5 1.5 0 0 1 3 0V13" />
        </svg>
      </button>

      {/* 14. LOCK DRAWINGS AND INDICATORS */}
      <div data-rail-item className="relative flex items-center shrink-0">
        <button
          type="button"
          onClick={() => {
            onChangeLockState?.({ ...lockState, drawings: !lockState.drawings });
            setOpenFlyout(null);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            toggleFlyout('lock', e);
          }}
          className={railBtnClass(
            lockState.drawings || lockState.indicators || openFlyout === 'lock'
          )}
          title="Lock drawings and indicators"
        >
          {lockState.drawings || lockState.indicators ? (
            <Lock className="h-4 w-4 text-amber-400" />
          ) : (
            <Unlock className="h-4 w-4" />
          )}
        </button>
        <span
          role="button"
          tabIndex={0}
          aria-label="Options verrouillage"
          onClick={(e) => {
            e.stopPropagation();
            toggleFlyout('lock', e);
          }}
          className="absolute right-0 bottom-0 flex h-3.5 w-3.5 items-end justify-end pr-0.5 pb-0.5 text-slate-400 hover:text-white cursor-pointer z-10"
        >
          <ChevronRight className="h-2.5 w-2.5" />
        </span>
      </div>

      {/* 15. HIDE ALL DRAWINGS */}
      <div data-rail-item className="relative flex items-center shrink-0">
        <button
          type="button"
          onClick={() => {
            onChangeHideState?.({ ...hideState, drawings: !hideState.drawings });
            setOpenFlyout(null);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            toggleFlyout('hide', e);
          }}
          className={railBtnClass(
            hideState.drawings ||
              hideState.indicators ||
              hideState.positions ||
              openFlyout === 'hide'
          )}
          title="Hide drawings, indicators, positions and orders"
        >
          {hideState.drawings || hideState.indicators || hideState.positions ? (
            <EyeOff className="h-4 w-4 text-amber-400" />
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 11s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
              <circle cx="12" cy="11" r="2.5" />
              <path d="M16 19l4-4" strokeWidth="1.6" />
            </svg>
          )}
        </button>
        <span
          role="button"
          tabIndex={0}
          aria-label="Options masquage"
          onClick={(e) => {
            e.stopPropagation();
            toggleFlyout('hide', e);
          }}
          className="absolute right-0 bottom-0 flex h-3.5 w-3.5 items-end justify-end pr-0.5 pb-0.5 text-slate-400 hover:text-white cursor-pointer z-10"
        >
          <ChevronRight className="h-2.5 w-2.5" />
        </span>
      </div>

      <div className="my-1 h-[1px] w-7 shrink-0 bg-[#1e2b4e]" />

      {/* 16. REMOVE */}
      <div data-rail-item className="relative flex items-center shrink-0">
        <button
          type="button"
          onClick={(e) => toggleFlyout('remove', e)}
          className={railBtnClass(openFlyout === 'remove')}
          title="Remove Drawings / Indicators"
        >
          <Trash2 className="h-4 w-4" />
          <ChevronRight className="absolute right-0.5 bottom-0.5 h-2.5 w-2.5 text-slate-500" />
        </button>
      </div>
      </div>

      {scrollCue.down && (
        <button
          type="button"
          aria-label="Défiler vers le bas pour plus d'outils"
          onClick={() => scrollRef.current?.scrollBy({ top: 180, behavior: 'smooth' })}
          className="w-full flex items-center justify-center py-1 bg-[#0d1322]/95 border-t border-[#1e2b4e] text-indigo-300 hover:text-white transition shrink-0"
          title="Faire défiler pour découvrir plus d'outils"
        >
          <ChevronDown className="h-3.5 w-3.5 animate-bounce" />
        </button>
      )}

      {/* Detached fixed flyout menu so scrolling the rail never clips submenus */}
      {openFlyout && (
        <div
          ref={flyoutRef}
          style={{
            position: 'fixed',
            left: `${flyoutPos.left}px`,
            top: `${flyoutPos.top}px`,
            maxHeight: 'calc(100dvh - 16px)',
          }}
          className="z-[95] overflow-y-auto"
        >
          {openFlyout === 'cursor' && (
            <div className="w-56 rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl text-xs">
              {TV_CURSOR_TOOLS.map((c) => {
                const active = cursorMode === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onSelectCursor?.(c.id);
                      onSelectTool?.('none');
                      setOpenFlyout(null);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                      active ? 'bg-white text-slate-900 font-bold' : 'text-slate-200 hover:bg-[#182342]'
                    }`}
                  >
                    {c.id === 'cross' && <Crosshair className="h-3.5 w-3.5" />}
                    {c.id === 'dot' && <CircleDot className="h-3.5 w-3.5" />}
                    {c.id === 'arrow' && <MousePointer className="h-3.5 w-3.5" />}
                    {c.id === 'demonstration' && <PlayCircle className="h-3.5 w-3.5" />}
                    {c.id === 'eraser' && <Eraser className="h-3.5 w-3.5" />}
                    <span>{c.label}</span>
                  </button>
                );
              })}
              <div className="my-1 border-t border-[#1e2b4e]" />
              <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] text-slate-300">
                <span>Values tooltip on long press</span>
                <button
                  type="button"
                  onClick={() => {
                    if (onToggleLongPressTooltip) onToggleLongPressTooltip();
                    else setLocalLongPressTooltip((v) => !v);
                  }}
                  className={`h-4 w-7 rounded-full p-0.5 transition ${
                    effectiveLongPressTooltip ? 'bg-emerald-500' : 'bg-slate-700'
                  }`}
                >
                  <div
                    className={`h-3 w-3 rounded-full bg-white transition ${
                      effectiveLongPressTooltip ? 'translate-x-3' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          )}

          {openFlyout === 'lines' && renderGroupedMenu(TV_LINE_TOOLS, 'lines')}
          {openFlyout === 'fib' && renderGroupedMenu(TV_FIB_GANN_TOOLS, 'fib')}
          {openFlyout === 'patterns' && renderGroupedMenu(TV_PATTERN_TOOLS, 'patterns')}
          {openFlyout === 'forecast' && renderGroupedMenu(TV_FORECAST_TOOLS, 'forecast')}
          {openFlyout === 'brush' && renderGroupedMenu(TV_BRUSH_SHAPE_TOOLS, 'brush')}
          {openFlyout === 'text' && renderGroupedMenu(TV_TEXT_TOOLS, 'text')}

          {openFlyout === 'emoji' && (
            <div className="w-80 rounded-xl border border-[#26355c] bg-[#0f1629] shadow-2xl flex flex-col overflow-hidden">
              {emojiTab === 'emojis' && (
                <>
                  <div className="flex items-center justify-between border-b border-[#1e2b4e] px-2 py-1.5 bg-[#0b1120]">
                    {TV_EMOJI_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setEmojiCat(cat.id)}
                        className={`rounded-md px-1.5 py-1 text-sm transition ${
                          emojiCat === cat.id
                            ? 'bg-[#1f2b4d] ring-1 ring-indigo-500'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                        title={cat.label}
                      >
                        {cat.icon}
                      </button>
                    ))}
                  </div>
                  <div className="px-3 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {activeEmojiCatObj.label}
                  </div>
                  <div className="grid grid-cols-8 gap-1 p-2.5 max-h-64 overflow-y-auto">
                    {activeEmojiCatObj.emojis.map((em, idx) => (
                      <button
                        key={`${em}-${idx}`}
                        type="button"
                        onClick={() => {
                          setLastSticker({ val: em, kind: 'emoji', label: null });
                          onSelectEmojiOrSticker?.(em, 'emoji');
                          setOpenFlyout(null);
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-lg hover:bg-[#182342] transition"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {emojiTab === 'stickers' && (
                <div className="p-2.5 max-h-72 overflow-y-auto">
                  <div className="px-1 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    TRADINGVIEW STICKERS
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {TV_STICKERS.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setLastSticker({ val: st.emoji, kind: 'sticker', label: st.label });
                          onSelectEmojiOrSticker?.(st.emoji, 'sticker', st.label);
                          setOpenFlyout(null);
                        }}
                        className="flex flex-col items-center justify-center rounded-xl border border-[#1e2b4e] bg-[#161f38] p-2.5 hover:border-indigo-500 transition"
                      >
                        <span className="text-lg">{st.emoji}</span>
                        <span className="text-[10px] font-bold text-slate-300 mt-1 truncate w-full text-center">
                          {st.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {emojiTab === 'icons' && (
                <>
                  <div className="flex items-center justify-between border-b border-[#1e2b4e] px-2 py-1.5 bg-[#0b1120]">
                    {TV_ICON_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setIconCat(cat.id)}
                        className={`rounded-md px-1.5 py-1 text-sm transition ${
                          iconCat === cat.id
                            ? 'bg-[#1f2b4d] ring-1 ring-indigo-500'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                        title={cat.label}
                      >
                        {cat.icon}
                      </button>
                    ))}
                  </div>
                  <div className="p-2.5 max-h-64 overflow-y-auto space-y-3">
                    {TV_ICON_CATEGORIES.map((cat) => {
                      const list = cat.id === 'recent' ? recentIcons : cat.items;
                      if (!list.length) return null;
                      return (
                        <div key={cat.id}>
                          <div className="px-1 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {cat.label}
                          </div>
                          <div className="grid grid-cols-8 gap-1">
                            {list.map((ic, idx) => (
                              <button
                                key={`${cat.id}-${ic}-${idx}`}
                                type="button"
                                onClick={() => {
                                  setRecentIcons((prev) => [ic, ...prev.filter((x) => x !== ic)].slice(0, 8));
                                  setLastSticker({ val: ic, kind: 'icon', label: null });
                                  onSelectEmojiOrSticker?.(ic, 'icon');
                                  setOpenFlyout(null);
                                }}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-base text-slate-100 hover:bg-[#182342] transition"
                              >
                                {ic}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              <div className="grid grid-cols-3 border-t border-[#1e2b4e] bg-[#0b1120] text-xs font-semibold">
                {[
                  { id: 'emojis', label: 'Emojis' },
                  { id: 'stickers', label: 'Stickers' },
                  { id: 'icons', label: 'Icons' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setEmojiTab(t.id)}
                    className={`py-2 transition border-b-2 ${
                      emojiTab === t.id
                        ? 'border-indigo-500 text-white font-bold'
                        : 'border-transparent text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {openFlyout === 'magnet' && (
            <div className="w-52 rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl text-xs">
              {[
                { id: 'weak', label: 'Weak magnet', strong: false },
                { id: 'strong', label: 'Strong magnet', strong: true },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onChangeMagnetMode?.(magnetMode === m.id ? 'off' : m.id);
                    setOpenFlyout(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 ${
                    magnetMode === m.id
                      ? 'bg-white text-slate-900 font-bold'
                      : 'text-slate-200 hover:bg-[#182342]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Magnet className={`h-3.5 w-3.5 ${m.strong ? 'text-indigo-500' : ''}`} />
                    <span>{m.label}</span>
                  </span>
                  {magnetMode === m.id && <Check className="h-3.5 w-3.5" />}
                </button>
              ))}
              <div className="my-1 border-t border-[#1e2b4e]" />
              <div className="flex items-center justify-between px-2.5 py-2 text-slate-300">
                <span>Snap to indicators</span>
                <button
                  type="button"
                  onClick={() => onToggleSnapToIndicators?.()}
                  className={`h-4 w-7 rounded-full p-0.5 transition ${
                    snapToIndicators ? 'bg-emerald-500' : 'bg-slate-600'
                  }`}
                >
                  <div
                    className={`h-3 w-3 rounded-full bg-white transition ${
                      snapToIndicators ? 'translate-x-3' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          )}

          {openFlyout === 'lock' && (
            <div className="w-56 rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl text-xs">
              <button
                type="button"
                onClick={() =>
                  onChangeLockState?.({ ...lockState, drawings: !lockState.drawings })
                }
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-slate-200 hover:bg-[#182342]"
              >
                <span>Lock drawings</span>
                {lockState.drawings && <Check className="h-3.5 w-3.5 text-emerald-400" />}
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeLockState?.({ ...lockState, indicators: !lockState.indicators })
                }
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-slate-200 hover:bg-[#182342]"
              >
                <span>Lock indicators</span>
                {lockState.indicators && <Check className="h-3.5 w-3.5 text-emerald-400" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  const allLocked = !(lockState.drawings && lockState.indicators);
                  onChangeLockState?.({ drawings: allLocked, indicators: allLocked });
                  setOpenFlyout(null);
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-slate-200 hover:bg-[#182342]"
              >
                <span>Lock all</span>
                {lockState.drawings && lockState.indicators && (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                )}
              </button>
            </div>
          )}

          {openFlyout === 'hide' && (
            <div className="w-56 rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl text-xs">
              <button
                type="button"
                onClick={() =>
                  onChangeHideState?.({ ...hideState, drawings: !hideState.drawings })
                }
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-slate-200 hover:bg-[#182342]"
              >
                <span>Hide drawings</span>
                {hideState.drawings && <Check className="h-3.5 w-3.5 text-emerald-400" />}
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeHideState?.({ ...hideState, indicators: !hideState.indicators })
                }
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-slate-200 hover:bg-[#182342]"
              >
                <span>Hide indicators</span>
                {hideState.indicators && <Check className="h-3.5 w-3.5 text-emerald-400" />}
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeHideState?.({ ...hideState, positions: !hideState.positions })
                }
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-slate-200 hover:bg-[#182342]"
              >
                <span>Hide positions and orders</span>
                {hideState.positions && <Check className="h-3.5 w-3.5 text-emerald-400" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  const hideAll = !(
                    hideState.drawings &&
                    hideState.indicators &&
                    hideState.positions
                  );
                  onChangeHideState?.({
                    drawings: hideAll,
                    indicators: hideAll,
                    positions: hideAll,
                  });
                  setOpenFlyout(null);
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-slate-200 hover:bg-[#182342]"
              >
                <span>Hide all</span>
                {hideState.drawings && hideState.indicators && hideState.positions && (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                )}
              </button>
            </div>
          )}

          {openFlyout === 'remove' && (
            <div className="w-60 rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl text-xs">
              <button
                type="button"
                onClick={() => {
                  onRemoveDrawings?.();
                  setOpenFlyout(null);
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-slate-200 hover:bg-rose-600/20 hover:text-rose-300"
              >
                <span>Remove {drawingsCount} drawings</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onRemoveIndicators?.();
                  setOpenFlyout(null);
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-slate-200 hover:bg-rose-600/20 hover:text-rose-300"
              >
                <span>Remove {indicatorsCount} indicators</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onRemoveAll?.();
                  setOpenFlyout(null);
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-slate-200 hover:bg-rose-600/20 hover:text-rose-300"
              >
                <span>
                  Remove {drawingsCount} drawings and {indicatorsCount} indicators
                </span>
              </button>
              <div className="my-1 border-t border-[#1e2b4e]" />
              <button
                type="button"
                onClick={() => {
                  onToggleAlwaysRemove?.();
                  setOpenFlyout(null);
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-slate-200 hover:bg-[#182342]"
              >
                <span>Always remove drawings</span>
                {alwaysRemoveDrawings && <Check className="h-3.5 w-3.5 text-emerald-400" />}
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
