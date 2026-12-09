import { useState, useRef, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  LayoutTemplate,
  PenTool,
  PaintBucket,
  Settings,
  AlarmClock,
  Lock,
  Unlock,
  Trash2,
  MoreHorizontal,
  ChevronDown,
  ChevronRight,
  Layers,
  Copy,
  EyeOff,
  ArrowLeftRight,
  Plus,
  X,
  TrendingUp,
  Anchor,
} from 'lucide-react';

// Exact 10x8 TradingView color grid from screenshots
const TV_COLOR_GRID = [
  ['#ffffff', '#e0e3eb', '#b2b5be', '#9598a1', '#787b86', '#5d606b', '#434651', '#2a2e39', '#131722', '#000000'],
  ['#f23645', '#ff9800', '#ffeb3b', '#4caf50', '#089981', '#00bcd4', '#2962ff', '#673ab7', '#9c27b0', '#e91e63'],
  ['#fccbcd', '#ffe0b2', '#fff9c4', '#c8e6c9', '#ace5dc', '#b2ebf2', '#bbd9fb', '#d1c4e9', '#e1bee7', '#f8bbd0'],
  ['#faa1a4', '#ffcc80', '#fff59d', '#a5d6a7', '#70ccbd', '#80deea', '#90bff9', '#b39ddb', '#ce93d8', '#f48fb1'],
  ['#f77c80', '#ffb74d', '#fff176', '#81c784', '#42bda8', '#4dd0e1', '#5b9cf6', '#9575cd', '#ba68c8', '#f06292'],
  ['#f7525f', '#ffa726', '#ffee58', '#66bb6a', '#22ab94', '#26c6da', '#3179f5', '#7e57c2', '#ab47bc', '#ec407a'],
  ['#b22833', '#f57c00', '#fbc02d', '#388e3c', '#056656', '#0097a7', '#1848cc', '#512da8', '#7b1fa2', '#c2185b'],
  ['#801922', '#e65100', '#f57f17', '#1b5e20', '#00332a', '#006064', '#0c3299', '#311b92', '#4a148c', '#880e4f'],
];

const DEFAULT_VISIBILITY = {
  ticks: { enabled: true, min: 1, max: 1000 },
  seconds: { enabled: true, min: 1, max: 59 },
  minutes: { enabled: true, min: 1, max: 59 },
  hours: { enabled: true, min: 1, max: 24 },
  days: { enabled: true, min: 1, max: 366 },
  weeks: { enabled: true, min: 1, max: 52 },
  months: { enabled: true, min: 1, max: 12 },
  ranges: { enabled: true },
};

const FIB_PRESET_LEVELS = [
  0, 0.236, 0.382, 0.5, 0.618, 0.62, 0.705, 0.786, 0.79, 1,
  1.272, 1.414, 1.618, 2, 2.272, 2.414, 2.618, 3, 3.272, 3.414,
  3.618, 4, 4.236, 4.272, 4.414, 4.618, 4.764,
];

const FIB_DEFAULT_COLOR_MAP = {
  1: '#787b86',
  0.236: '#f77c80',
  0.382: '#ffb74d',
  0.5: '#4caf50',
  0.618: '#089981',
  0.62: '#089981',
  0.705: '#2962ff',
  0.786: '#9598a1',
  0.79: '#00bcd4',
  0: '#f23645',
  3.618: '#ba68c8',
  4.236: '#f48fb1',
  1.272: '#ffb74d',
  1.414: '#f77c80',
  1.618: '#2962ff',
  2.272: '#ffb74d',
  2.414: '#81c784',
  2: '#70ccbd',
  2.618: '#ab47bc',
  3: '#4dd0e1',
  3.272: '#9598a1',
  3.414: '#5b9cf6',
  4: '#f77c80',
  4.272: '#ba68c8',
  4.414: '#f06292',
  4.618: '#ffb74d',
  4.764: '#70ccbd',
};

const tfToMinutes = (timeframe = 'H1') => {
  const tf = String(timeframe).toUpperCase().trim();
  if (/^M\d+$/.test(tf) && tf !== 'MN') return parseInt(tf.slice(1), 10);
  if (/^\d+M$/.test(tf) && !/^1M$/.test(tf)) return parseInt(tf, 10);
  if (/^H\d+$/.test(tf)) return parseInt(tf.slice(1), 10) * 60;
  if (/^\d+H$/.test(tf)) return parseInt(tf, 10) * 60;
  if (/^D/.test(tf) || tf === '1D') return 1440;
  if (/^W/.test(tf) || tf === '1W') return 10080;
  if (tf === 'MN' || tf === '1M') return 43200;
  if (/^\d+S$/.test(tf)) return 0.5;
  return 60;
};

export function isDrawingVisibleOnTimeframe(drawing, timeframe = 'H1') {
  if (!drawing) return false;
  if (drawing.hidden) return false;
  const vis = drawing.visibility;
  if (!vis) return true;
  const tfMins = tfToMinutes(timeframe);
  if (vis.minMinutes != null && tfMins < vis.minMinutes) return false;
  if (vis.maxMinutes != null && tfMins > vis.maxMinutes) return false;
  const tf = String(timeframe).toUpperCase();
  if (/^\d+T$/.test(tf) && vis.ticks && !vis.ticks.enabled) return false;
  if (/^\d+S$/.test(tf) && vis.seconds && !vis.seconds.enabled) return false;
  if (/^M\d+$/.test(tf) && tf !== 'MN') {
    const val = parseInt(tf.slice(1), 10);
    if (vis.minutes && (!vis.minutes.enabled || val < vis.minutes.min || val > vis.minutes.max)) {
      return false;
    }
  }
  if (/^H\d+$/.test(tf)) {
    const val = parseInt(tf.slice(1), 10);
    if (vis.hours && (!vis.hours.enabled || val < vis.hours.min || val > vis.hours.max)) {
      return false;
    }
  }
  if (/^D\d*$/.test(tf) || tf === '1D') {
    if (vis.days && !vis.days.enabled) return false;
  }
  if (/^W\d*$/.test(tf) || tf === '1W') {
    if (vis.weeks && !vis.weeks.enabled) return false;
  }
  if (tf === 'MN' || /^\d+M$/.test(tf)) {
    if (vis.months && !vis.months.enabled) return false;
  }
  return true;
}

export default function TradingViewDrawingToolbar({
  drawing,
  activeToolName = '',
  symbol = 'EURUSD',
  timeframe = 'H1',
  positionStyle,
  onStartDrag,
  onUpdateDrawing,
  onDeleteDrawing,
  onReorderDrawing, // (id, 'front'|'back'|'forward'|'backward')
  onCloneDrawing,
  onCopyDrawing,
  onCreateAlert,
  onPlaceLimitOrder,
}) {
  const [openMenu, setOpenMenu] = useState(null); // 'template' | 'lineColor' | 'fillColor' | 'targetColor' | 'width' | 'more' | 'visualOrder' | 'visIntervals'
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [settingsTab, setSettingsTab] = useState('style'); // 'style' | 'coordinates' | 'visibility' | 'inputs'
  const [draft, setDraft] = useState(null);
  const [coordsEdited, setCoordsEdited] = useState(false);
  const [moreSubmenu, setMoreSubmenu] = useState(null); // 'order' | 'intervals'

  // Drawing Templates (persisted in localStorage)
  const [savedTemplates, setSavedTemplates] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('tv_drawing_templates') || '[]');
    } catch {
      return [];
    }
  });

  // Alert draft state
  const [alertTrigger, setAlertTrigger] = useState('Once only');
  const [alertCondition, setAlertCondition] = useState('Crossing');
  const [alertLevel, setAlertLevel] = useState(0.5);
  const [alertMessage, setAlertMessage] = useState('');

  const barRef = useRef(null);
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);
  const [dragPos, setDragPos] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('tv_drawing_toolbar_pos') || 'null');
      return saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) ? saved : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const handleOutside = (e) => {
      if (barRef.current && !barRef.current.contains(e.target)) {
        setOpenMenu(null);
        setMoreSubmenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  // Keep saved toolbar position clamped inside its chart container across resizes / device rotation
  useEffect(() => {
    if (!dragPos || !barRef.current) return;
    const clampToParent = () => {
      const bar = barRef.current;
      const parent = bar?.offsetParent;
      if (!bar || !parent) return;
      const pRect = parent.getBoundingClientRect();
      const bRect = bar.getBoundingClientRect();
      const maxX = Math.max(4, pRect.width - bRect.width - 4);
      const maxY = Math.max(4, pRect.height - bRect.height - 4);
      const nx = Math.max(4, Math.min(maxX, dragPos.x));
      const ny = Math.max(4, Math.min(maxY, dragPos.y));
      if (nx !== dragPos.x || ny !== dragPos.y) {
        setDragPos({ x: nx, y: ny });
      }
    };
    clampToParent();
    window.addEventListener('resize', clampToParent);
    return () => window.removeEventListener('resize', clampToParent);
  }, [dragPos]);

  useEffect(() => {
    const getXY = (ev) =>
      ev.touches && ev.touches[0]
        ? { x: ev.touches[0].clientX, y: ev.touches[0].clientY }
        : { x: ev.clientX ?? 0, y: ev.clientY ?? 0 };

    const onMove = (ev) => {
      const st = dragRef.current;
      if (!st || !barRef.current) return;
      const { x, y } = getXY(ev);
      const dx = x - st.startX;
      const dy = y - st.startY;
      if (!st.active) {
        if (Math.hypot(dx, dy) < st.threshold) return;
        st.active = true;
        suppressClickRef.current = true;
        setOpenMenu(null);
      }
      if (ev.cancelable) ev.preventDefault();
      const maxX = Math.max(4, st.parentW - st.barW - 4);
      const maxY = Math.max(4, st.parentH - st.barH - 4);
      const next = {
        x: Math.round(Math.max(4, Math.min(maxX, st.origX + dx))),
        y: Math.round(Math.max(4, Math.min(maxY, st.origY + dy))),
      };
      setDragPos(next);
      try {
        sessionStorage.setItem('tv_drawing_toolbar_pos', JSON.stringify(next));
      } catch (_err) {
        // ignore storage quota / private mode errors
      }
    };

    const onEnd = () => {
      if (dragRef.current) {
        dragRef.current = null;
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  const handleBarPointerDown = (e) => {
    if (e.button === 2) return;
    if (e.target.closest('input, select, textarea, [data-toolbar-popover]')) return;
    e.stopPropagation();
    const bar = barRef.current;
    const parent = bar?.offsetParent;
    if (!bar || !parent) return;
    const pRect = parent.getBoundingClientRect();
    const bRect = bar.getBoundingClientRect();
    const isGrip = Boolean(e.target.closest('[data-drag-grip]'));
    if (isGrip && e.cancelable) e.preventDefault();
    const cx = e.touches && e.touches[0] ? e.touches[0].clientX : (e.clientX ?? 0);
    const cy = e.touches && e.touches[0] ? e.touches[0].clientY : (e.clientY ?? 0);
    dragRef.current = {
      active: isGrip,
      threshold: isGrip ? 0 : 7,
      startX: cx,
      startY: cy,
      origX: bRect.left - pRect.left,
      origY: bRect.top - pRect.top,
      parentW: pRect.width,
      parentH: pRect.height,
      barW: bRect.width,
      barH: bRect.height,
    };
    if (isGrip) onStartDrag?.(e);
  };

  if (!drawing) return null;

  const isFib = drawing.type === 'fibonacci';
  const isPosition =
    drawing.type === 'long_position' ||
    drawing.type === 'short_position' ||
    drawing.type === 'long' ||
    drawing.type === 'short';
  const isRectangle =
    drawing.type === 'rectangle' ||
    drawing.type === 'rotated_rectangle' ||
    drawing.type === 'circle' ||
    drawing.type === 'ellipse';
  const TEXT_TOOL_TYPES = [
    'text',
    'anchored_text',
    'note',
    'price_note',
    'pin',
    'callout',
    'comment',
    'price_label',
    'signpost',
    'flag_mark',
    'idea_note',
    'post',
  ];
  const isTextTool = TEXT_TOOL_TYPES.includes(drawing.type);
  const isLineTool = !isPosition && !isFib && !isRectangle && !isTextTool;
  const TV_FONT_SIZES = [8, 10, 11, 12, 14, 16, 18, 20, 22, 24, 28, 32, 40];
  const LINE_TOOL_TITLES = {
    text: 'Text',
    anchored_text: 'Anchored text',
    note: 'Note',
    price_note: 'Price note',
    pin: 'Pin',
    callout: 'Callout',
    comment: 'Comment',
    price_label: 'Price label',
    signpost: 'Signpost',
    flag_mark: 'Flag mark',
    idea_note: 'Idea',
    post: 'Image / Post',
    trendline: 'Trendline',
    ray: 'Ray',
    info_line: 'Info line',
    extended_line: 'Extended line',
    trend_angle: 'Trend angle',
    horizontal: 'Horizontal line',
    horizontal_ray: 'Horizontal ray',
    vertical: 'Vertical line',
    crossline: 'Cross line',
    parallel_channel: 'Parallel channel',
    disjoint_channel: 'Disjoint channel',
    flat_bottom: 'Flat top/bottom',
    regression_trend: 'Regression trend',
    arrow: 'Arrow',
  };
  const lineToolTitle = LINE_TOOL_TITLES[drawing.type] || String(drawing.type || 'Trendline').replace(/_/g, ' ');
  const isLongPos = drawing.type === 'long_position' || drawing.type === 'long';
  const lineColor = drawing.color || (isPosition ? '#787b86' : isRectangle ? '#673ab7' : '#2962ff');
  const fillColor = drawing.fillColor || drawing.bgColor || (isPosition ? '#f23645' : isRectangle ? '#f23645' : isTextTool ? '#1e293b' : drawing.color || '#2962ff');
  const stopColor = drawing.slColor || '#f23645';
  const profitColor = drawing.tpColor || '#089981';
  const textColor = drawing.textColor || (isTextTool ? (drawing.color || '#f8fafc') : isRectangle ? '#9c27b0' : isLineTool ? '#000000' : '#ffffff');
  const fontSizeVal = Number(drawing.fontSize) || (isLineTool ? 18 : isRectangle || isTextTool ? 14 : 12);
  const lineWidth = drawing.lineWidth ?? (isPosition || isRectangle || isLineTool ? 1 : 2);
  const lineStyle = drawing.lineStyle || 'solid';
  const fillOpacityPct = Math.round((drawing.fillOpacity ?? 0.2) * 100);
  const stopOpacityPct = Math.round((drawing.slOpacity ?? 0.2) * 100);
  const profitOpacityPct = Math.round((drawing.tpOpacity ?? 0.2) * 100);
  const textOpacityPct = Math.round((drawing.textOpacity ?? 1) * 100);
  const lineOpacityPct = Math.round((drawing.lineOpacity ?? 1) * 100);

  const getFibLevelPrice = (lvl) => {
    const p1 = Number(drawing.price) || 0;
    const p2 = Number(drawing.price2 ?? drawing.price) || p1;
    const effectiveLvl = drawing.reverse ? 1 - Number(lvl) : Number(lvl);
    return p2 + (p1 - p2) * effectiveLvl;
  };

  const openSettings = () => {
    const currentLevels = Array.isArray(drawing.fibLevels) && drawing.fibLevels.length > 0
      ? drawing.fibLevels
      : [0, 0.5, 0.62, 0.705, 0.79, 1];
    const entryVal = drawing.entry ?? drawing.price ?? 0;
    const tpVal = drawing.tp ?? drawing.price2 ?? 0;
    const slVal = drawing.sl ?? drawing.slPrice ?? 0;
    setDraft(JSON.parse(JSON.stringify({
      ...drawing,
      entry: entryVal,
      price: drawing.price ?? entryVal,
      tp: tpVal,
      sl: slVal,
      color: lineColor,
      fillColor,
      lineWidth,
      lineStyle,
      fillOpacity: drawing.fillOpacity ?? (isTextTool ? 0.85 : 0.2),
      showBg: drawing.showBg ?? (isTextTool ? false : true),
      bgColor: drawing.bgColor || fillColor,
      showBorder: drawing.showBorder ?? false,
      borderColor: drawing.borderColor || '#94a3b8',
      textWrap: drawing.textWrap ?? false,
      anchored: drawing.anchored ?? (drawing.type === 'anchored_text'),
      showMiddleLine: drawing.showMiddleLine ?? false,
      middleLineColor: drawing.middleLineColor || '#ce93d8',
      middleLineStyle: drawing.middleLineStyle || 'dashed',
      textColor,
      textOpacity: drawing.textOpacity ?? 1,
      textBold: drawing.textBold ?? false,
      textItalic: drawing.textItalic ?? false,
      textVAlign: drawing.textVAlign || (isLineTool ? 'Middle' : 'Top'),
      textHAlign: drawing.textHAlign || (isLineTool ? 'Center' : 'Left'),
      lineEndLeft: drawing.lineEndLeft || 'normal',
      lineEndRight: drawing.lineEndRight || (drawing.type === 'arrow' ? 'arrow' : 'normal'),
      showMiddlePoint: drawing.showMiddlePoint ?? false,
      lineStats: drawing.lineStats || 'Hidden',
      lineStatsPos: drawing.lineStatsPos || 'Right',
      accountSize: drawing.accountSize ?? 1000,
      accountCurrency: drawing.accountCurrency || 'Default',
      lotSize: drawing.lotSize ?? 1,
      riskValue: drawing.riskValue ?? 25.0,
      riskUnit: drawing.riskUnit || '%',
      leverage: drawing.leverage ?? 10000.0,
      slColor: drawing.slColor || '#f23645',
      slOpacity: drawing.slOpacity ?? 0.2,
      tpColor: drawing.tpColor || '#089981',
      tpOpacity: drawing.tpOpacity ?? 0.2,
      showPriceLabels: drawing.showPriceLabels ?? true,
      statsMode: drawing.statsMode || 'TP price offset, TP P&L, Qty, Ratio',
      compactStats: drawing.compactStats ?? false,
      alwaysShowStats: drawing.alwaysShowStats ?? false,
      visibility: drawing.visibility || DEFAULT_VISIBILITY,
      fibLevels: currentLevels,
      fibLevelColors: { ...FIB_DEFAULT_COLOR_MAP, ...(drawing.fibLevelColors || {}) },
      showTrendLine: drawing.showTrendLine ?? true,
      trendLineColor: drawing.trendLineColor || '#787b86',
      trendLineStyle: drawing.trendLineStyle || 'dashed',
      extend: drawing.extend || (drawing.extendRight ? 'right' : 'none'),
      useCustomColor: drawing.useCustomColor ?? false,
      showBackground: drawing.showBackground ?? ((drawing.fillOpacity ?? 0.2) > 0),
      showPrices: drawing.showPrices ?? true,
      showLevels: drawing.showLevels ?? true,
      levelsMode: drawing.levelsMode || 'Values',
      labelsHAlign: drawing.labelsHAlign || 'Right',
      labelsVAlign: drawing.labelsVAlign || 'Middle',
      showText: drawing.showText ?? true,
      fontSize: drawing.fontSize || (isRectangle || isTextTool ? 14 : isLineTool ? 18 : 12),
      fibLogScale: drawing.fibLogScale ?? false,
    })));
    setCoordsEdited(false);
    setSettingsTab(isPosition ? 'inputs' : isTextTool ? 'text' : 'style');
    setShowSettingsModal(true);
    setOpenMenu(null);
  };

  const openAlert = () => {
    const activeLevels = Array.isArray(drawing.fibLevels) && drawing.fibLevels.length > 0
      ? drawing.fibLevels
      : [0, 0.5, 0.62, 0.705, 0.79, 1];
    const defaultLvl = activeLevels.includes(0.5) ? 0.5 : activeLevels[0];
    setAlertLevel(defaultLvl);
    const entryVal = drawing.entry ?? drawing.price ?? 0;
    const lvlPrice = isFib ? getFibLevelPrice(defaultLvl) : entryVal;
    if (isPosition) {
      setAlertCondition('Hits level');
      setAlertMessage(
        `${symbol}, ${timeframe} ${isLongPos ? 'long position' : 'short position'}, price hits Entry (${Number(entryVal).toFixed(5)}) / SL (${Number(drawing.sl ?? drawing.slPrice ?? 0).toFixed(5)}) / TP (${Number(drawing.tp ?? drawing.price2 ?? 0).toFixed(5)})`
      );
    } else if (isRectangle) {
      setAlertCondition('Entering rectangle');
      setAlertMessage(`${symbol}, ${timeframe} Entering rectangle`);
    } else {
      setAlertCondition('Crossing');
      const label = isFib
        ? `${symbol}, ${timeframe} Crossing Fib retracement level ${defaultLvl} (${lvlPrice.toFixed(5)})`
        : isLineTool
        ? `${symbol}, ${timeframe} Crossing ${lineToolTitle.toLowerCase()}`
        : `${symbol}, ${timeframe} ${drawing.type} (${Number(entryVal).toFixed(4)})`;
      setAlertMessage(label);
    }
    setShowAlertModal(true);
    setOpenMenu(null);
  };

  const handleSaveTemplateAs = () => {
    const name = window.prompt('Save Drawing Template As...', `${drawing.type} Custom`);
    if (!name || !name.trim()) return;
    const tpl = {
      id: Date.now().toString(36),
      name: name.trim(),
      color: drawing.color,
      fillColor: drawing.fillColor,
      bgColor: drawing.bgColor,
      showBg: drawing.showBg,
      showBorder: drawing.showBorder,
      borderColor: drawing.borderColor,
      textWrap: drawing.textWrap,
      anchored: drawing.anchored,
      showMiddleLine: drawing.showMiddleLine,
      middleLineColor: drawing.middleLineColor,
      middleLineStyle: drawing.middleLineStyle,
      textBold: drawing.textBold,
      textItalic: drawing.textItalic,
      textVAlign: drawing.textVAlign,
      textHAlign: drawing.textHAlign,
      tpColor: drawing.tpColor,
      tpOpacity: drawing.tpOpacity,
      slColor: drawing.slColor,
      slOpacity: drawing.slOpacity,
      textColor: drawing.textColor,
      textOpacity: drawing.textOpacity,
      accountSize: drawing.accountSize,
      lotSize: drawing.lotSize,
      riskValue: drawing.riskValue,
      riskUnit: drawing.riskUnit,
      leverage: drawing.leverage,
      showPriceLabels: drawing.showPriceLabels,
      statsMode: drawing.statsMode,
      compactStats: drawing.compactStats,
      alwaysShowStats: drawing.alwaysShowStats,
      lineWidth: drawing.lineWidth,
      lineStyle: drawing.lineStyle,
      fillOpacity: drawing.fillOpacity,
      lineOpacity: drawing.lineOpacity,
      fibLevels: drawing.fibLevels,
      fibLevelColors: drawing.fibLevelColors,
      showTrendLine: drawing.showTrendLine,
      trendLineColor: drawing.trendLineColor,
      trendLineStyle: drawing.trendLineStyle,
      extend: drawing.extend,
      useCustomColor: drawing.useCustomColor,
      showPrices: drawing.showPrices,
      showLevels: drawing.showLevels,
      levelsMode: drawing.levelsMode,
      labelsHAlign: drawing.labelsHAlign,
      labelsVAlign: drawing.labelsVAlign,
      fontSize: drawing.fontSize,
      reverse: drawing.reverse,
      visibility: drawing.visibility,
    };
    const next = [tpl, ...savedTemplates.filter((t) => t.name !== tpl.name)];
    setSavedTemplates(next);
    localStorage.setItem('tv_drawing_templates', JSON.stringify(next));
    toast.success(`Template "${tpl.name}" sauvegardé`);
    setOpenMenu(null);
  };

  const handleApplyDefaultTemplate = () => {
    onUpdateDrawing(drawing.id, {
      color: isFib ? '#2962ff' : isPosition ? '#787b86' : isRectangle ? '#673ab7' : '#3b82f6',
      fillColor: isRectangle ? '#f23645' : undefined,
      showBg: true,
      showMiddleLine: false,
      middleLineColor: '#ce93d8',
      middleLineStyle: 'dashed',
      textBold: false,
      textItalic: false,
      textVAlign: 'Top',
      textHAlign: 'Left',
      tpColor: '#089981',
      tpOpacity: 0.2,
      slColor: '#f23645',
      slOpacity: 0.2,
      textColor: isRectangle ? '#9c27b0' : '#ffffff',
      textOpacity: 1,
      showPriceLabels: true,
      compactStats: false,
      alwaysShowStats: false,
      lineWidth: isPosition || isRectangle ? 1 : 2,
      lineStyle: 'solid',
      fillOpacity: 0.2,
      lineOpacity: 1,
      fibLevels: [0, 0.5, 0.62, 0.705, 0.79, 1],
      fibLevelColors: { ...FIB_DEFAULT_COLOR_MAP },
      showTrendLine: true,
      trendLineColor: '#787b86',
      trendLineStyle: 'dashed',
      extend: 'none',
      extendRight: false,
      useCustomColor: false,
      showBackground: true,
      showPrices: true,
      showLevels: true,
      levelsMode: 'Values',
      labelsHAlign: 'Right',
      labelsVAlign: 'Middle',
      fontSize: isRectangle ? 14 : 12,
      visibility: DEFAULT_VISIBILITY,
      reverse: false,
    });
    toast.success('Template par défaut appliqué');
    setOpenMenu(null);
  };

  const renderColorPalette = (currentColor, currentOpacityPct, onPickColor, onChangeOpacity) => (
    <div
      data-toolbar-popover
      className="fixed inset-x-2 top-14 w-auto max-w-[calc(100vw-1rem)] sm:inset-x-auto sm:absolute sm:left-0 sm:top-full sm:mt-1.5 sm:w-64 rounded-xl border border-[#26355c] bg-[#0f1629] p-3 shadow-2xl z-[120] space-y-2.5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="space-y-1">
        {TV_COLOR_GRID.map((row, rIdx) => (
          <div key={rIdx} className="grid grid-cols-10 gap-1">
            {row.map((hex) => {
              const selected = currentColor?.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onPickColor(hex)}
                  className={`h-5 w-5 rounded border transition ${
                    selected ? 'ring-2 ring-white scale-110 border-white' : 'border-slate-700/60 hover:scale-110'
                  }`}
                  style={{ backgroundColor: hex }}
                  title={hex}
                />
              );
            })}
          </div>
        ))}
      </div>

      <div className="border-t border-[#1e2b4e] pt-2 flex items-center justify-between">
        <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer hover:text-white">
          <Plus className="h-4 w-4" />
          <span>Custom</span>
          <input
            type="color"
            value={currentColor || '#2962ff'}
            onChange={(e) => onPickColor(e.target.value)}
            className="sr-only"
          />
        </label>
        <span className="font-mono text-[10px] text-slate-400">{currentColor}</span>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] text-slate-300">
          <span>Opacity</span>
          <span className="font-mono font-bold text-white">{currentOpacityPct}%</span>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          value={currentOpacityPct}
          onChange={(e) => onChangeOpacity(Number(e.target.value))}
          className="w-full accent-indigo-500 cursor-pointer"
        />
      </div>
    </div>
  );

  return (
    <>
      <div
        ref={barRef}
        style={dragPos ? { left: `${dragPos.x}px`, top: `${dragPos.y}px` } : positionStyle}
        className="absolute z-40 flex flex-wrap sm:flex-nowrap max-w-[calc(100%-8px)] items-center gap-0.5 rounded-xl border border-[#26355c] bg-[#0f1629]/95 px-1.5 py-1 shadow-2xl backdrop-blur-md text-xs text-slate-200 select-none touch-none"
        onPointerDown={handleBarPointerDown}
        onTouchStart={(e) => {
          e.stopPropagation();
          if (!dragRef.current) handleBarPointerDown(e);
        }}
        onClickCapture={(e) => {
          if (suppressClickRef.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Grip */}
        <button
          type="button"
          data-drag-grip
          className="flex h-8 w-7 items-center justify-center rounded-lg text-slate-300 bg-[#161f38]/80 hover:bg-[#1f2b4d] hover:text-white cursor-grab active:cursor-grabbing touch-none shrink-0"
          title="Glisser pour déplacer la barre d'outils"
        >
          ⋮⋮
        </button>

        {/* 1. TEMPLATE */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'template' ? null : 'template')}
            className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
              openMenu === 'template' ? 'bg-[#1f2b4d] text-white' : 'hover:bg-[#182342]'
            }`}
            title="Template (Save / Apply Default)"
          >
            <LayoutTemplate className="h-4 w-4" />
          </button>
          {openMenu === 'template' && (
            <div className="absolute left-0 top-full mt-1.5 w-56 rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl z-[90]">
              <button
                type="button"
                onClick={handleSaveTemplateAs}
                className="w-full rounded-lg px-3 py-2 text-left text-xs text-slate-200 hover:bg-[#182342]"
              >
                Save Drawing Template As...
              </button>
              <button
                type="button"
                onClick={handleApplyDefaultTemplate}
                className="w-full rounded-lg px-3 py-2 text-left text-xs text-slate-200 hover:bg-[#182342]"
              >
                Apply Default Drawing Template
              </button>
              {savedTemplates.length > 0 && (
                <div className="mt-1 border-t border-[#1e2b4e] pt-1">
                  <div className="px-3 py-1 text-[10px] font-bold uppercase text-slate-400">
                    Saved Templates
                  </div>
                  {savedTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        onUpdateDrawing(drawing.id, {
                          color: tpl.color,
                          fillColor: tpl.fillColor,
                          bgColor: tpl.bgColor,
                          showBg: tpl.showBg,
                          showBorder: tpl.showBorder,
                          borderColor: tpl.borderColor,
                          textWrap: tpl.textWrap,
                          anchored: tpl.anchored,
                          textBold: tpl.textBold,
                          textItalic: tpl.textItalic,
                          tpColor: tpl.tpColor,
                          tpOpacity: tpl.tpOpacity,
                          slColor: tpl.slColor,
                          slOpacity: tpl.slOpacity,
                          textColor: tpl.textColor,
                          textOpacity: tpl.textOpacity,
                          accountSize: tpl.accountSize,
                          lotSize: tpl.lotSize,
                          riskValue: tpl.riskValue,
                          riskUnit: tpl.riskUnit,
                          leverage: tpl.leverage,
                          showPriceLabels: tpl.showPriceLabels,
                          statsMode: tpl.statsMode,
                          compactStats: tpl.compactStats,
                          alwaysShowStats: tpl.alwaysShowStats,
                          lineWidth: tpl.lineWidth,
                          lineStyle: tpl.lineStyle,
                          fillOpacity: tpl.fillOpacity,
                          lineOpacity: tpl.lineOpacity,
                          fibLevels: tpl.fibLevels || drawing.fibLevels,
                          fibLevelColors: tpl.fibLevelColors || drawing.fibLevelColors,
                          showTrendLine: tpl.showTrendLine,
                          trendLineColor: tpl.trendLineColor,
                          trendLineStyle: tpl.trendLineStyle,
                          extend: tpl.extend,
                          useCustomColor: tpl.useCustomColor,
                          showPrices: tpl.showPrices,
                          showLevels: tpl.showLevels,
                          levelsMode: tpl.levelsMode,
                          labelsHAlign: tpl.labelsHAlign,
                          labelsVAlign: tpl.labelsVAlign,
                          fontSize: tpl.fontSize,
                          visibility: tpl.visibility || drawing.visibility,
                        });
                        toast.success(`Template "${tpl.name}" appliqué`);
                        setOpenMenu(null);
                      }}
                      className="w-full rounded-lg px-3 py-1.5 text-left text-xs text-indigo-300 hover:bg-[#182342]"
                    >
                      {tpl.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {isPosition ? (
          <>
            {/* POSITION 2. TEXT COLOR (T) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'textColor' ? null : 'textColor')}
                className={`flex flex-col items-center justify-center h-7 w-7 rounded-lg transition ${
                  openMenu === 'textColor' ? 'bg-[#1f2b4d] text-white' : 'hover:bg-[#182342]'
                }`}
                title="Text color"
              >
                <span className="font-serif text-[13px] font-bold leading-none">T</span>
                <span className="h-1 w-4 rounded-full mt-0.5 border border-slate-600/50" style={{ backgroundColor: textColor }} />
              </button>
              {openMenu === 'textColor' &&
                renderColorPalette(
                  textColor,
                  textOpacityPct,
                  (hex) => onUpdateDrawing(drawing.id, { textColor: hex }),
                  (op) => onUpdateDrawing(drawing.id, { textOpacity: op / 100 })
                )}
            </div>

            {/* POSITION 3. STOP BACKGROUND COLOR */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'stopColor' ? null : 'stopColor')}
                className={`flex flex-col items-center justify-center h-7 w-7 rounded-lg transition ${
                  openMenu === 'stopColor' ? 'bg-[#1f2b4d]' : 'hover:bg-[#182342]'
                }`}
                title="Stop background color"
              >
                <PaintBucket className="h-3.5 w-3.5" />
                <span
                  className="h-1 w-4 rounded-full mt-0.5"
                  style={{
                    backgroundColor: stopColor,
                    backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 2px, rgba(255,255,255,0.28) 2px, rgba(255,255,255,0.28) 4px)',
                  }}
                />
              </button>
              {openMenu === 'stopColor' &&
                renderColorPalette(
                  stopColor,
                  stopOpacityPct,
                  (hex) => onUpdateDrawing(drawing.id, { slColor: hex }),
                  (op) => onUpdateDrawing(drawing.id, { slOpacity: op / 100 })
                )}
            </div>

            {/* POSITION 4. PROFIT BACKGROUND COLOR */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'profitColor' ? null : 'profitColor')}
                className={`flex flex-col items-center justify-center h-7 w-7 rounded-lg transition ${
                  openMenu === 'profitColor' ? 'bg-[#1f2b4d]' : 'hover:bg-[#182342]'
                }`}
                title="Profit background color"
              >
                <PaintBucket className="h-3.5 w-3.5" />
                <span
                  className="h-1 w-4 rounded-full mt-0.5"
                  style={{
                    backgroundColor: profitColor,
                    backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 2px, rgba(255,255,255,0.28) 2px, rgba(255,255,255,0.28) 4px)',
                  }}
                />
              </button>
              {openMenu === 'profitColor' &&
                renderColorPalette(
                  profitColor,
                  profitOpacityPct,
                  (hex) => onUpdateDrawing(drawing.id, { tpColor: hex }),
                  (op) => onUpdateDrawing(drawing.id, { tpOpacity: op / 100 })
                )}
            </div>

            {/* POSITION 5. CREATE LIMIT ORDER */}
            <button
              type="button"
              onClick={() => {
                if (onPlaceLimitOrder) {
                  onPlaceLimitOrder(drawing);
                } else {
                  toast.success(
                    `Ordre Limit ${isLongPos ? 'BUY' : 'SELL'} ${symbol} @ ${Number(drawing.entry ?? drawing.price ?? 0).toFixed(5)} (TP ${Number(drawing.tp ?? 0).toFixed(5)} / SL ${Number(drawing.sl ?? 0).toFixed(5)})`
                  );
                }
              }}
              className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[#182342] text-indigo-400 transition"
              title="Create limit order"
            >
              <TrendingUp className="h-4 w-4" />
            </button>
          </>
        ) : isRectangle ? (
          <>
            {/* RECTANGLE 2. LINE TOOL (Border color + opacity) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'lineColor' ? null : 'lineColor')}
                className={`flex flex-col items-center justify-center h-7 w-7 rounded-lg transition ${
                  openMenu === 'lineColor' ? 'bg-[#1f2b4d]' : 'hover:bg-[#182342]'
                }`}
                title="Line tool color"
              >
                <PenTool className="h-3.5 w-3.5" />
                <span className="h-1 w-4 rounded-full mt-0.5" style={{ backgroundColor: lineColor }} />
              </button>
              {openMenu === 'lineColor' &&
                renderColorPalette(
                  lineColor,
                  lineOpacityPct,
                  (hex) => onUpdateDrawing(drawing.id, { color: hex, useCustomColor: true }),
                  (op) => onUpdateDrawing(drawing.id, { lineOpacity: op / 100 })
                )}
            </div>

            {/* RECTANGLE 3. LINE TOOL BACKGROUND */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'fillColor' ? null : 'fillColor')}
                className={`flex flex-col items-center justify-center h-7 w-7 rounded-lg transition ${
                  openMenu === 'fillColor' ? 'bg-[#1f2b4d]' : 'hover:bg-[#182342]'
                }`}
                title="Line tool background"
              >
                <PaintBucket className="h-3.5 w-3.5" />
                <span
                  className="h-1 w-4 rounded-full mt-0.5"
                  style={{
                    backgroundColor: fillColor,
                    backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 2px, rgba(255,255,255,0.28) 2px, rgba(255,255,255,0.28) 4px)',
                  }}
                />
              </button>
              {openMenu === 'fillColor' &&
                renderColorPalette(
                  fillColor,
                  fillOpacityPct,
                  (hex) => onUpdateDrawing(drawing.id, { fillColor: hex, showBg: true }),
                  (op) => onUpdateDrawing(drawing.id, { fillOpacity: op / 100, showBg: op > 0 })
                )}
            </div>

            {/* RECTANGLE 4. TEXT COLOR (T) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'textColor' ? null : 'textColor')}
                className={`flex flex-col items-center justify-center h-7 w-7 rounded-lg transition ${
                  openMenu === 'textColor' ? 'bg-[#1f2b4d] text-white' : 'hover:bg-[#182342]'
                }`}
                title="Text color"
              >
                <span className="font-serif text-[13px] font-bold leading-none">T</span>
                <span className="h-1 w-4 rounded-full mt-0.5 border border-slate-600/50" style={{ backgroundColor: textColor }} />
              </button>
              {openMenu === 'textColor' &&
                renderColorPalette(
                  textColor,
                  textOpacityPct,
                  (hex) => onUpdateDrawing(drawing.id, { textColor: hex }),
                  (op) => onUpdateDrawing(drawing.id, { textOpacity: op / 100 })
                )}
            </div>

            {/* RECTANGLE 5. LINE TOOL WIDTH */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'width' ? null : 'width')}
                className={`flex items-center gap-1.5 h-7 px-2 rounded-lg font-mono text-[11px] font-bold transition ${
                  openMenu === 'width' ? 'bg-[#1f2b4d] text-white' : 'hover:bg-[#182342]'
                }`}
                title="Line tool width"
              >
                <span className="w-3.5 bg-current rounded-full" style={{ height: `${Math.min(4, Math.max(1, lineWidth))}px` }} />
                <span>{lineWidth}px</span>
              </button>
              {openMenu === 'width' && (
                <div className="absolute left-0 top-full mt-1.5 w-32 rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl z-[90] space-y-1">
                  {[1, 2, 3, 4].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        onUpdateDrawing(drawing.id, { lineWidth: w });
                        setOpenMenu(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 ${
                        lineWidth === w ? 'bg-indigo-600/30 text-white' : 'hover:bg-[#182342]'
                      }`}
                    >
                      <span className="flex-1 bg-current rounded-full mr-2" style={{ height: `${w}px` }} />
                      <span className="text-[11px] font-mono">{w}px</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* RECTANGLE 6. STYLE (Separate Solid / Dashed / Dotted dropdown) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'lineStyle' ? null : 'lineStyle')}
                className={`flex items-center justify-center h-7 w-8 rounded-lg transition ${
                  openMenu === 'lineStyle' ? 'bg-[#1f2b4d] text-white' : 'hover:bg-[#182342]'
                }`}
                title="Style (Line, Dashed line, Dotted line)"
              >
                <svg width="18" height="4" viewBox="0 0 18 4">
                  <line
                    x1="1"
                    y1="2"
                    x2="17"
                    y2="2"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeDasharray={lineStyle === 'dashed' ? '4,3' : lineStyle === 'dotted' ? '2,2' : 'none'}
                  />
                </svg>
              </button>
              {openMenu === 'lineStyle' && (
                <div className="absolute left-0 top-full mt-1.5 w-40 rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl z-[90] space-y-1">
                  {[
                    { id: 'solid', label: 'Line', dash: 'none' },
                    { id: 'dashed', label: 'Dashed line', dash: '4,3' },
                    { id: 'dotted', label: 'Dotted line', dash: '2,2' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        onUpdateDrawing(drawing.id, { lineStyle: s.id });
                        setOpenMenu(null);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs ${
                        lineStyle === s.id ? 'bg-indigo-600/30 text-white font-semibold' : 'text-slate-200 hover:bg-[#182342]'
                      }`}
                    >
                      <svg width="20" height="4" viewBox="0 0 20 4">
                        <line x1="1" y1="2" x2="19" y2="2" stroke="currentColor" strokeWidth="2" strokeDasharray={s.dash} />
                      </svg>
                      <span>{s.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : isFib ? (
          <>
            {/* FIB 2. LINE TOOL COLOR (Rainbow underline) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'lineColor' ? null : 'lineColor')}
                className={`flex flex-col items-center justify-center h-7 w-7 rounded-lg transition ${
                  openMenu === 'lineColor' ? 'bg-[#1f2b4d]' : 'hover:bg-[#182342]'
                }`}
                title="Line tool color"
              >
                <PenTool className="h-3.5 w-3.5" />
                <span
                  className="h-1 w-4 rounded-full mt-0.5"
                  style={{
                    background:
                      !drawing.useCustomColor
                        ? 'linear-gradient(90deg, #ff3b30, #ff9500, #ffcc00, #4cd964, #5ac8fa, #007aff, #af52de)'
                        : lineColor,
                  }}
                />
              </button>
              {openMenu === 'lineColor' &&
                renderColorPalette(
                  lineColor,
                  lineOpacityPct,
                  (hex) => onUpdateDrawing(drawing.id, { color: hex, useCustomColor: true }),
                  (op) => onUpdateDrawing(drawing.id, { lineOpacity: op / 100 })
                )}
            </div>

            {/* FIB 3. LINE TOOL WIDTH */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'width' ? null : 'width')}
                className={`flex items-center gap-1.5 h-7 px-2 rounded-lg font-mono text-[11px] font-bold transition ${
                  openMenu === 'width' ? 'bg-[#1f2b4d] text-white' : 'hover:bg-[#182342]'
                }`}
                title="Line tool width"
              >
                <span className="w-3.5 bg-current rounded-full" style={{ height: `${Math.min(4, Math.max(1, lineWidth))}px` }} />
                <span>{lineWidth}px</span>
              </button>
              {openMenu === 'width' && (
                <div className="absolute left-0 top-full mt-1.5 w-32 rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl z-[90] space-y-1">
                  {[1, 2, 3, 4].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        onUpdateDrawing(drawing.id, { lineWidth: w });
                        setOpenMenu(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 ${
                        lineWidth === w ? 'bg-indigo-600/30 text-white' : 'hover:bg-[#182342]'
                      }`}
                    >
                      <span className="flex-1 bg-current rounded-full mr-2" style={{ height: `${w}px` }} />
                      <span className="text-[11px] font-mono">{w}px</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : isTextTool ? (
          <>
            {/* TEXT TOOL 2. TEXT COLOR (T) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'textColor' ? null : 'textColor')}
                className={`flex flex-col items-center justify-center h-7 w-7 rounded-lg transition ${
                  openMenu === 'textColor' ? 'bg-[#1f2b4d] text-white' : 'hover:bg-[#182342]'
                }`}
                title="Text color"
              >
                <span className="font-serif text-[13px] font-bold leading-none">T</span>
                <span className="h-1 w-4 rounded-full mt-0.5 border border-slate-600/50" style={{ backgroundColor: textColor }} />
              </button>
              {openMenu === 'textColor' &&
                renderColorPalette(
                  textColor,
                  textOpacityPct,
                  (hex) => onUpdateDrawing(drawing.id, { textColor: hex, color: hex }),
                  (op) => onUpdateDrawing(drawing.id, { textOpacity: op / 100 })
                )}
            </div>

            {/* TEXT TOOL 3. FONT SIZE (8..40) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'fontSize' ? null : 'fontSize')}
                className={`flex items-center justify-center h-7 min-w-[30px] px-2 rounded-lg text-xs font-semibold transition ${
                  openMenu === 'fontSize' ? 'bg-[#1f2b4d] text-white' : 'hover:bg-[#182342]'
                }`}
                title="Font size"
              >
                {fontSizeVal}
              </button>
              {openMenu === 'fontSize' && (
                <div className="absolute left-0 top-full mt-1.5 w-20 max-h-72 overflow-y-auto rounded-xl border border-[#26355c] bg-[#0f1629] py-1 shadow-2xl z-[90]">
                  {TV_FONT_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => {
                        onUpdateDrawing(drawing.id, { fontSize: sz });
                        setOpenMenu(null);
                      }}
                      className={`flex w-full items-center px-3 py-1.5 text-left text-xs transition ${
                        fontSizeVal === sz ? 'bg-[#1e2b4e] text-white font-bold' : 'text-slate-200 hover:bg-[#182342]'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            {/* TRENDLINE / LINE TOOL 2. LINE TOOL COLOR */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'lineColor' ? null : 'lineColor')}
                className={`flex flex-col items-center justify-center h-7 w-7 rounded-lg transition ${
                  openMenu === 'lineColor' ? 'bg-[#1f2b4d]' : 'hover:bg-[#182342]'
                }`}
                title="Line tool"
              >
                <PenTool className="h-3.5 w-3.5" />
                <span className="h-1 w-4 rounded-full mt-0.5" style={{ backgroundColor: lineColor }} />
              </button>
              {openMenu === 'lineColor' &&
                renderColorPalette(
                  lineColor,
                  lineOpacityPct,
                  (hex) => onUpdateDrawing(drawing.id, { color: hex, useCustomColor: true }),
                  (op) => onUpdateDrawing(drawing.id, { lineOpacity: op / 100 })
                )}
            </div>

            {/* TRENDLINE / LINE TOOL 3. TEXT COLOR (T) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'textColor' ? null : 'textColor')}
                className={`flex flex-col items-center justify-center h-7 w-7 rounded-lg transition ${
                  openMenu === 'textColor' ? 'bg-[#1f2b4d] text-white' : 'hover:bg-[#182342]'
                }`}
                title="Text color"
              >
                <span className="font-serif text-[13px] font-bold leading-none">T</span>
                <span className="h-1 w-4 rounded-full mt-0.5 border border-slate-600/50" style={{ backgroundColor: textColor }} />
              </button>
              {openMenu === 'textColor' &&
                renderColorPalette(
                  textColor,
                  textOpacityPct,
                  (hex) => onUpdateDrawing(drawing.id, { textColor: hex }),
                  (op) => onUpdateDrawing(drawing.id, { textOpacity: op / 100 })
                )}
            </div>

            {/* TRENDLINE / LINE TOOL 4. LINE TOOL WIDTH */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'width' ? null : 'width')}
                className={`flex items-center gap-1.5 h-7 px-2 rounded-lg font-mono text-[11px] font-bold transition ${
                  openMenu === 'width' ? 'bg-[#1f2b4d] text-white' : 'hover:bg-[#182342]'
                }`}
                title="Line tool width"
              >
                <span className="w-3.5 bg-current rounded-full" style={{ height: `${Math.min(4, Math.max(1, lineWidth))}px` }} />
                <span>{lineWidth}px</span>
              </button>
              {openMenu === 'width' && (
                <div className="absolute left-0 top-full mt-1.5 w-32 rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl z-[90] space-y-1">
                  {[1, 2, 3, 4].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        onUpdateDrawing(drawing.id, { lineWidth: w });
                        setOpenMenu(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 ${
                        lineWidth === w ? 'bg-indigo-600/30 text-white' : 'hover:bg-[#182342]'
                      }`}
                    >
                      <span className="flex-1 bg-current rounded-full mr-2" style={{ height: `${w}px` }} />
                      <span className="text-[11px] font-mono">{w}px</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* TRENDLINE / LINE TOOL 5. STYLE */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'lineStyle' ? null : 'lineStyle')}
                className={`flex items-center justify-center h-7 w-8 rounded-lg transition ${
                  openMenu === 'lineStyle' ? 'bg-[#1f2b4d] text-white' : 'hover:bg-[#182342]'
                }`}
                title="Style (Line, Dashed line, Dotted line)"
              >
                <svg width="18" height="4" viewBox="0 0 18 4">
                  <line
                    x1="1"
                    y1="2"
                    x2="17"
                    y2="2"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeDasharray={lineStyle === 'dashed' ? '4,3' : lineStyle === 'dotted' ? '2,2' : 'none'}
                  />
                </svg>
              </button>
              {openMenu === 'lineStyle' && (
                <div className="absolute left-0 top-full mt-1.5 w-40 rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl z-[90] space-y-1">
                  {[
                    { id: 'solid', label: 'Line', dash: 'none' },
                    { id: 'dashed', label: 'Dashed line', dash: '4,3' },
                    { id: 'dotted', label: 'Dotted line', dash: '2,2' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        onUpdateDrawing(drawing.id, { lineStyle: s.id });
                        setOpenMenu(null);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs ${
                        lineStyle === s.id ? 'bg-indigo-600/30 text-white font-semibold' : 'text-slate-200 hover:bg-[#182342]'
                      }`}
                    >
                      <svg width="20" height="4" viewBox="0 0 20 4">
                        <line x1="1" y1="2" x2="19" y2="2" stroke="currentColor" strokeWidth="2" strokeDasharray={s.dash} />
                      </svg>
                      <span>{s.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* 6. SETTINGS */}
        <button
          type="button"
          onClick={openSettings}
          className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[#182342] transition"
          title={isTextTool ? 'Settings (Text, Visibility)' : 'Settings (Style, Coordinates, Visibility)'}
        >
          <Settings className="h-4 w-4" />
        </button>

        {/* 7. ADD ALERT (hidden for Text tool) */}
        {!isTextTool && (
          <button
            type="button"
            onClick={openAlert}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[#182342] text-amber-400 transition"
            title="Add Alert"
          >
            <AlarmClock className="h-4 w-4" />
          </button>
        )}

        {/* 8. LOCK */}
        <button
          type="button"
          onClick={() => {
            const nextLocked = !drawing.locked;
            onUpdateDrawing(drawing.id, { locked: nextLocked });
            toast.success(nextLocked ? 'Outil verrouillé' : 'Outil déverrouillé');
          }}
          className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
            drawing.locked ? 'bg-amber-500/20 text-amber-400' : 'hover:bg-[#182342]'
          }`}
          title={drawing.locked ? 'Unlock' : 'Lock'}
        >
          {drawing.locked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
        </button>

        {/* 8b. ANCHOR DRAWING (Text tools only) */}
        {isTextTool && (
          <button
            type="button"
            onClick={() => {
              const nextAnchored = !drawing.anchored;
              onUpdateDrawing(drawing.id, { anchored: nextAnchored });
              toast.success(nextAnchored ? 'Texte ancré à l’écran' : 'Texte ancré au graphique (prix/temps)');
            }}
            className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
              drawing.anchored ? 'bg-indigo-600/30 text-indigo-300' : 'hover:bg-[#182342]'
            }`}
            title="Anchor drawing"
          >
            <Anchor className="h-4 w-4" />
          </button>
        )}

        {/* 9. REMOVE */}
        <button
          type="button"
          onClick={() => onDeleteDrawing(drawing.id)}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-rose-400 hover:bg-rose-950/50 transition"
          title="Remove"
        >
          <Trash2 className="h-4 w-4" />
        </button>

        {/* 10. MORE (•••) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setOpenMenu(openMenu === 'more' ? null : 'more');
              setMoreSubmenu(null);
            }}
            className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
              openMenu === 'more' ? 'bg-[#1f2b4d] text-white' : 'hover:bg-[#182342]'
            }`}
            title="More (Visual order, Visibility on intervals, Clone, Copy, Hide)"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {openMenu === 'more' && (
            <div className="absolute right-0 top-full mt-1.5 w-60 rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl z-[90] text-xs">
              {/* Visual order > */}
              <div
                className="relative"
                onMouseEnter={() => setMoreSubmenu('order')}
              >
                <button
                  type="button"
                  onClick={() => setMoreSubmenu(moreSubmenu === 'order' ? null : 'order')}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-slate-200 hover:bg-[#182342]"
                >
                  <span className="flex items-center gap-2">
                    <Layers className="h-3.5 w-3.5 text-slate-400" />
                    <span>Visual order</span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                </button>
                {moreSubmenu === 'order' && (
                  <div className="absolute right-full top-0 mr-1 w-44 rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl">
                    {[
                      { id: 'front', label: 'Bring to front' },
                      { id: 'back', label: 'Send to back' },
                      { id: 'forward', label: 'Bring forward' },
                      { id: 'backward', label: 'Send backward' },
                    ].map((ord) => (
                      <button
                        key={ord.id}
                        type="button"
                        onClick={() => {
                          onReorderDrawing?.(drawing.id, ord.id);
                          setOpenMenu(null);
                        }}
                        className="w-full rounded-lg px-3 py-1.5 text-left text-slate-200 hover:bg-[#182342]"
                      >
                        {ord.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Visibility on intervals > */}
              <div
                className="relative"
                onMouseEnter={() => setMoreSubmenu('intervals')}
              >
                <button
                  type="button"
                  onClick={() => setMoreSubmenu(moreSubmenu === 'intervals' ? null : 'intervals')}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-slate-200 hover:bg-[#182342]"
                >
                  <span className="pl-5">Visibility on intervals</span>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                </button>
                {moreSubmenu === 'intervals' && (
                  <div className="absolute right-full top-0 mr-1 w-56 rounded-xl border border-[#26355c] bg-[#0f1629] p-1.5 shadow-2xl">
                    <button
                      type="button"
                      onClick={() => {
                        const mins = tfToMinutes(timeframe);
                        onUpdateDrawing(drawing.id, {
                          visibility: { ...DEFAULT_VISIBILITY, minMinutes: mins, maxMinutes: null },
                        });
                        toast.success(`Visible sur ${timeframe} et intervalles supérieurs`);
                        setOpenMenu(null);
                      }}
                      className="w-full rounded-lg px-3 py-1.5 text-left text-slate-200 hover:bg-[#182342]"
                    >
                      Current interval and above
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const mins = tfToMinutes(timeframe);
                        onUpdateDrawing(drawing.id, {
                          visibility: { ...DEFAULT_VISIBILITY, minMinutes: null, maxMinutes: mins },
                        });
                        toast.success(`Visible sur ${timeframe} et intervalles inférieurs`);
                        setOpenMenu(null);
                      }}
                      className="w-full rounded-lg px-3 py-1.5 text-left text-slate-200 hover:bg-[#182342]"
                    >
                      Current interval and below
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const mins = tfToMinutes(timeframe);
                        onUpdateDrawing(drawing.id, {
                          visibility: { ...DEFAULT_VISIBILITY, minMinutes: mins, maxMinutes: mins },
                        });
                        toast.success(`Visible uniquement sur ${timeframe}`);
                        setOpenMenu(null);
                      }}
                      className="w-full rounded-lg px-3 py-1.5 text-left text-slate-200 hover:bg-[#182342]"
                    >
                      Current interval only
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateDrawing(drawing.id, { visibility: DEFAULT_VISIBILITY });
                        toast.success('Visible sur tous les intervalles');
                        setOpenMenu(null);
                      }}
                      className="w-full rounded-lg px-3 py-1.5 text-left text-slate-200 hover:bg-[#182342]"
                    >
                      All intervals
                    </button>
                  </div>
                )}
              </div>

              <div className="my-1 border-t border-[#1e2b4e]" />

              <button
                type="button"
                onClick={() => {
                  onCloneDrawing?.(drawing);
                  setOpenMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-slate-200 hover:bg-[#182342]"
              >
                <span className="flex items-center gap-2">
                  <Copy className="h-3.5 w-3.5 text-slate-400" />
                  <span>Clone</span>
                </span>
                <span className="text-[10px] text-slate-500">Ctrl + Drag</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onCopyDrawing?.(drawing);
                  setOpenMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-slate-200 hover:bg-[#182342]"
              >
                <span className="pl-5">Copy</span>
                <span className="text-[10px] text-slate-500">Ctrl + C</span>
              </button>

              {(isPosition || isFib) && (
                <>
                  <div className="my-1 border-t border-[#1e2b4e]" />
                  <button
                    type="button"
                    onClick={() => {
                      if (isFib) {
                        onUpdateDrawing(drawing.id, {
                          price: drawing.price2,
                          price2: drawing.price,
                        });
                      } else if (isPosition) {
                        const nextType =
                          drawing.type === 'long_position'
                            ? 'short_position'
                            : drawing.type === 'short_position'
                            ? 'long_position'
                            : drawing.type === 'long'
                            ? 'short'
                            : 'long';
                        const entryVal = drawing.entry ?? drawing.price ?? 0;
                        const oldTp = drawing.tp ?? drawing.price2 ?? entryVal;
                        const oldSl = drawing.sl ?? drawing.slPrice ?? entryVal;
                        const tpDist = Math.abs(oldTp - entryVal);
                        const slDist = Math.abs(oldSl - entryVal);
                        const nextIsLong = nextType === 'long_position' || nextType === 'long';
                        const nextTp = nextIsLong ? entryVal + tpDist : entryVal - tpDist;
                        const nextSl = nextIsLong ? entryVal - slDist : entryVal + slDist;
                        onUpdateDrawing(drawing.id, {
                          type: nextType,
                          tp: nextTp,
                          price2: nextTp,
                          sl: nextSl,
                          slPrice: nextSl,
                        });
                      }
                      toast.success('Sens inversé');
                      setOpenMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-slate-200 hover:bg-[#182342]"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5 text-slate-400" />
                    <span>Reverse</span>
                  </button>
                </>
              )}

              <div className="my-1 border-t border-[#1e2b4e]" />

              <button
                type="button"
                onClick={() => {
                  onUpdateDrawing(drawing.id, { hidden: true });
                  toast.success('Outil masqué');
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-slate-200 hover:bg-[#182342]"
              >
                <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                <span>Hide</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* SETTINGS MODAL (Style, Coordinates, Visibility) */}
      {showSettingsModal && draft && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3"
          onClick={() => setShowSettingsModal(false)}
        >
          <div
            className="flex flex-col w-full max-w-[460px] max-h-[88vh] rounded-xl border border-[#26355c] bg-[#0f1629] text-slate-100 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1e2b4e]">
              <h3 className="text-base font-bold text-white capitalize">
                {isPosition
                  ? isLongPos
                    ? 'Long position'
                    : 'Short position'
                  : isFib
                  ? 'Fib retracement'
                  : isRectangle
                  ? 'Rectangle'
                  : lineToolTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-6 px-5 border-b border-[#1e2b4e] bg-[#0b1120] text-xs font-bold">
              {(isPosition
                ? [
                    { id: 'inputs', label: 'Inputs' },
                    { id: 'style', label: 'Style' },
                    { id: 'visibility', label: 'Visibility' },
                  ]
                : isTextTool
                ? [
                    { id: 'text', label: 'Text' },
                    { id: 'visibility', label: 'Visibility' },
                  ]
                : (isRectangle || isLineTool)
                ? [
                    { id: 'style', label: 'Style' },
                    { id: 'text', label: 'Text' },
                    { id: 'coordinates', label: 'Coordinates' },
                    { id: 'visibility', label: 'Visibility' },
                  ]
                : [
                    { id: 'style', label: 'Style' },
                    { id: 'coordinates', label: 'Coordinates' },
                    { id: 'visibility', label: 'Visibility' },
                  ]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSettingsTab(tab.id)}
                  className={`py-2.5 border-b-2 transition ${
                    settingsTab === tab.id
                      ? 'border-white text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {settingsTab === 'inputs' && isPosition && (() => {
                const entryNum = Number(draft.entry ?? draft.price) || 0;
                const tpNum = Number(draft.tp ?? draft.price2) || 0;
                const slNum = Number(draft.sl ?? draft.slPrice) || 0;
                const tickMult = Math.abs(entryNum) >= 20 ? 100 : 100000;
                const tpTicks = Math.round(Math.abs(tpNum - entryNum) * tickMult);
                const slTicks = Math.round(Math.abs(entryNum - slNum) * tickMult);
                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-300 w-28">Account size</span>
                      <div className="flex-1 grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          step="any"
                          value={draft.accountSize ?? 1000}
                          onChange={(e) => setDraft({ ...draft, accountSize: parseFloat(e.target.value) || 0 })}
                          className="rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                        />
                        <select
                          value={draft.accountCurrency || 'Default'}
                          onChange={(e) => setDraft({ ...draft, accountCurrency: e.target.value })}
                          className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1.5 text-slate-200"
                        >
                          {['Default', 'USD', 'EUR', 'GBP', 'CHF'].map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-300 w-28">Lot size</span>
                      <input
                        type="number"
                        step="0.01"
                        value={draft.lotSize ?? 1}
                        onChange={(e) => setDraft({ ...draft, lotSize: parseFloat(e.target.value) || 0 })}
                        className="flex-1 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-300 w-28">Risk</span>
                      <div className="flex-1 grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          step="any"
                          value={draft.riskValue ?? 25}
                          onChange={(e) => setDraft({ ...draft, riskValue: parseFloat(e.target.value) || 0 })}
                          className="rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                        />
                        <select
                          value={draft.riskUnit || '%'}
                          onChange={(e) => setDraft({ ...draft, riskUnit: e.target.value })}
                          className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1.5 text-slate-200"
                        >
                          <option value="%">%</option>
                          <option value="USD">USD</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-300 w-28">Entry price</span>
                      <input
                        type="number"
                        step="any"
                        value={draft.entry ?? draft.price ?? ''}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value) || 0;
                          setDraft({ ...draft, entry: v, price: v });
                        }}
                        className="flex-1 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-300 w-28">Leverage</span>
                      <input
                        type="number"
                        step="1"
                        value={draft.leverage ?? 10000}
                        onChange={(e) => setDraft({ ...draft, leverage: parseFloat(e.target.value) || 1 })}
                        className="flex-1 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                      />
                    </div>

                    <div className="border-t border-[#1e2b4e] pt-3 space-y-2.5">
                      <div className="text-[10px] font-bold uppercase text-slate-400">PROFIT LEVEL</div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-300 w-28">Ticks</span>
                        <input
                          type="number"
                          step="1"
                          value={tpTicks}
                          onChange={(e) => {
                            const t = parseInt(e.target.value, 10) || 0;
                            const nextTp = Number(
                              (isLongPos ? entryNum + t / tickMult : entryNum - t / tickMult).toFixed(5)
                            );
                            setDraft({ ...draft, tp: nextTp, price2: nextTp });
                          }}
                          className="flex-1 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-300 w-28">Price</span>
                        <input
                          type="number"
                          step="any"
                          value={draft.tp ?? draft.price2 ?? ''}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value) || 0;
                            setDraft({ ...draft, tp: v, price2: v });
                          }}
                          className="flex-1 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                        />
                      </div>
                    </div>

                    <div className="border-t border-[#1e2b4e] pt-3 space-y-2.5">
                      <div className="text-[10px] font-bold uppercase text-slate-400">STOP LEVEL</div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-300 w-28">Ticks</span>
                        <input
                          type="number"
                          step="1"
                          value={slTicks}
                          onChange={(e) => {
                            const t = parseInt(e.target.value, 10) || 0;
                            const nextSl = Number(
                              (isLongPos ? entryNum - t / tickMult : entryNum + t / tickMult).toFixed(5)
                            );
                            setDraft({ ...draft, sl: nextSl, slPrice: nextSl });
                          }}
                          className="flex-1 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-300 w-28">Price</span>
                        <input
                          type="number"
                          step="any"
                          value={draft.sl ?? draft.slPrice ?? ''}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value) || 0;
                            setDraft({ ...draft, sl: v, slPrice: v });
                          }}
                          className="flex-1 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                        />
                      </div>
                    </div>

                    <div className="border-t border-[#1e2b4e] pt-3">
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                        Note / Label
                      </label>
                      <input
                        type="text"
                        value={draft.text || ''}
                        onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                        className="w-full rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white"
                      />
                    </div>
                  </div>
                );
              })()}
              {settingsTab === 'style' && (
                <div className="space-y-3.5">
                  {isFib ? (
                    <>
                      {/* Trend line */}
                      <div className="flex items-center justify-between gap-3">
                        <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                          <input
                            type="checkbox"
                            checked={draft.showTrendLine ?? true}
                            onChange={(e) => setDraft({ ...draft, showTrendLine: e.target.checked })}
                            className="h-4 w-4 accent-white"
                          />
                          <span>Trend line</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={draft.trendLineColor || '#787b86'}
                            onChange={(e) => setDraft({ ...draft, trendLineColor: e.target.value })}
                            className="h-7 w-8 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                          />
                          <select
                            value={draft.trendLineStyle || 'dashed'}
                            onChange={(e) => setDraft({ ...draft, trendLineStyle: e.target.value })}
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1 text-slate-200"
                          >
                            <option value="solid">Solid</option>
                            <option value="dashed">Dashed</option>
                            <option value="dotted">Dotted</option>
                          </select>
                        </div>
                      </div>

                      {/* Levels line */}
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-300">Levels line</span>
                        <div className="flex items-center gap-2">
                          <select
                            value={draft.lineStyle || 'solid'}
                            onChange={(e) => setDraft({ ...draft, lineStyle: e.target.value })}
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1 text-slate-200"
                          >
                            <option value="solid">Solid</option>
                            <option value="dashed">Dashed</option>
                            <option value="dotted">Dotted</option>
                          </select>
                          <select
                            value={draft.lineWidth || 2}
                            onChange={(e) => setDraft({ ...draft, lineWidth: Number(e.target.value) })}
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1 text-slate-200"
                          >
                            {[1, 2, 3, 4].map((w) => (
                              <option key={w} value={w}>{w} px</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Extend */}
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-300">Extend</span>
                        <select
                          value={draft.extend || 'none'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraft({
                              ...draft,
                              extend: val,
                              extendRight: val === 'right' || val === 'both',
                            });
                          }}
                          className="rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-200"
                        >
                          <option value="none">Don't extend</option>
                          <option value="left">Extend left</option>
                          <option value="right">Extend right</option>
                          <option value="both">Extend both</option>
                        </select>
                      </div>

                      {/* 24+ Fibonacci levels grid with individual colors */}
                      <div className="border-t border-[#1e2b4e] pt-3">
                        <div className="grid grid-cols-2 gap-2">
                          {FIB_PRESET_LEVELS.map((lvl) => {
                            const active = (draft.fibLevels || []).includes(lvl);
                            const lvlColor =
                              (draft.fibLevelColors && draft.fibLevelColors[lvl]) ||
                              FIB_DEFAULT_COLOR_MAP[lvl] ||
                              draft.color ||
                              '#2962ff';
                            return (
                              <div
                                key={lvl}
                                className="flex items-center justify-between gap-1.5 rounded-lg bg-[#0b1120] px-2 py-1 border border-[#1e2b4e]"
                              >
                                <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={active}
                                    onChange={(e) => {
                                      const cur = draft.fibLevels || [];
                                      const next = e.target.checked
                                        ? [...new Set([...cur, lvl])].sort((a, b) => a - b)
                                        : cur.filter((x) => x !== lvl);
                                      setDraft({ ...draft, fibLevels: next });
                                    }}
                                    className="h-4 w-4 accent-white shrink-0"
                                  />
                                  <span
                                    className={`font-mono text-xs truncate ${
                                      active ? 'font-bold text-slate-100' : 'text-slate-500'
                                    }`}
                                  >
                                    {lvl}
                                  </span>
                                </label>
                                <input
                                  type="color"
                                  value={lvlColor}
                                  onChange={(e) =>
                                    setDraft({
                                      ...draft,
                                      useCustomColor: false,
                                      fibLevelColors: {
                                        ...(draft.fibLevelColors || {}),
                                        [lvl]: e.target.value,
                                      },
                                    })
                                  }
                                  className="h-6 w-6 cursor-pointer rounded border border-slate-700 bg-transparent p-0 shrink-0"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Use one color, Background, Reverse, Prices, Levels, Labels, Text, Font size, Log scale */}
                      <div className="space-y-2.5 border-t border-[#1e2b4e] pt-3">
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(draft.useCustomColor)}
                              onChange={(e) => setDraft({ ...draft, useCustomColor: e.target.checked })}
                              className="h-4 w-4 accent-white"
                            />
                            <span>Use one color</span>
                          </label>
                          <input
                            type="color"
                            value={draft.color || '#2962ff'}
                            onChange={(e) =>
                              setDraft({ ...draft, color: e.target.value, useCustomColor: true })
                            }
                            className="h-7 w-8 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                          />
                        </div>

                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draft.showBackground ?? ((draft.fillOpacity ?? 0.2) > 0)}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  showBackground: e.target.checked,
                                  fillOpacity: e.target.checked ? Math.max(0.12, draft.fillOpacity || 0.2) : 0,
                                })
                              }
                              className="h-4 w-4 accent-white"
                            />
                            <span>Background</span>
                          </label>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={Math.round((draft.fillOpacity ?? 0.2) * 100)}
                            onChange={(e) => {
                              const op = Number(e.target.value) / 100;
                              setDraft({ ...draft, fillOpacity: op, showBackground: op > 0 });
                            }}
                            className="w-36 accent-indigo-500"
                          />
                        </div>

                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.reverse)}
                            onChange={(e) => setDraft({ ...draft, reverse: e.target.checked })}
                            className="h-4 w-4 accent-white"
                          />
                          <span>Reverse</span>
                        </label>

                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.showPrices ?? true}
                            onChange={(e) => setDraft({ ...draft, showPrices: e.target.checked })}
                            className="h-4 w-4 accent-white"
                          />
                          <span>Prices</span>
                        </label>

                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draft.showLevels ?? true}
                              onChange={(e) => setDraft({ ...draft, showLevels: e.target.checked })}
                              className="h-4 w-4 accent-white"
                            />
                            <span>Levels</span>
                          </label>
                          <select
                            value={draft.levelsMode || 'Values'}
                            onChange={(e) => setDraft({ ...draft, levelsMode: e.target.value })}
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1 text-slate-200"
                          >
                            <option value="Values">Values</option>
                            <option value="Percent">Percent</option>
                          </select>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-300">Labels</span>
                          <div className="flex items-center gap-2">
                            <select
                              value={draft.labelsHAlign || 'Right'}
                              onChange={(e) => setDraft({ ...draft, labelsHAlign: e.target.value })}
                              className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1 text-slate-200"
                            >
                              <option value="Left">Left</option>
                              <option value="Center">Center</option>
                              <option value="Right">Right</option>
                            </select>
                            <select
                              value={draft.labelsVAlign || 'Middle'}
                              onChange={(e) => setDraft({ ...draft, labelsVAlign: e.target.value })}
                              className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1 text-slate-200"
                            >
                              <option value="Top">Top</option>
                              <option value="Middle">Middle</option>
                              <option value="Bottom">Bottom</option>
                            </select>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draft.showText ?? true}
                              onChange={(e) => setDraft({ ...draft, showText: e.target.checked })}
                              className="h-4 w-4 accent-white"
                            />
                            <span>Text</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <select
                              value={draft.textHAlign || 'Center'}
                              onChange={(e) => setDraft({ ...draft, textHAlign: e.target.value })}
                              className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1 text-slate-200"
                            >
                              <option value="Left">Left</option>
                              <option value="Center">Center</option>
                              <option value="Right">Right</option>
                            </select>
                            <select
                              value={draft.textVAlign || 'Middle'}
                              onChange={(e) => setDraft({ ...draft, textVAlign: e.target.value })}
                              className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1 text-slate-200"
                            >
                              <option value="Top">Top</option>
                              <option value="Middle">Middle</option>
                              <option value="Bottom">Bottom</option>
                            </select>
                          </div>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-slate-300">Font size</span>
                          <select
                            value={draft.fontSize || 12}
                            onChange={(e) => setDraft({ ...draft, fontSize: Number(e.target.value) })}
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1 text-slate-200"
                          >
                            {[10, 11, 12, 14, 16].map((sz) => (
                              <option key={sz} value={sz}>{sz}</option>
                            ))}
                          </select>
                        </div>

                        <label className="flex items-center gap-2 cursor-pointer text-slate-400">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.fibLogScale)}
                            onChange={(e) => setDraft({ ...draft, fibLogScale: e.target.checked })}
                            className="h-4 w-4 accent-white"
                          />
                          <span>Fib levels based on log scale</span>
                        </label>
                      </div>
                    </>
                  ) : isPosition ? (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-300">Lines</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={draft.color || '#787b86'}
                            onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                            className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                          />
                          <select
                            value={draft.lineWidth ?? 1}
                            onChange={(e) => setDraft({ ...draft, lineWidth: Number(e.target.value) })}
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1 text-slate-200"
                          >
                            {[1, 2, 3, 4].map((w) => (
                              <option key={w} value={w}>{w} px</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-300">Stop color</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={draft.slColor || '#f23645'}
                            onChange={(e) => setDraft({ ...draft, slColor: e.target.value })}
                            className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                          />
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={Math.round((draft.slOpacity ?? 0.2) * 100)}
                            onChange={(e) => setDraft({ ...draft, slOpacity: Number(e.target.value) / 100 })}
                            className="w-28 accent-indigo-500"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-300">Target color</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={draft.tpColor || '#089981'}
                            onChange={(e) => setDraft({ ...draft, tpColor: e.target.value })}
                            className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                          />
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={Math.round((draft.tpOpacity ?? 0.2) * 100)}
                            onChange={(e) => setDraft({ ...draft, tpOpacity: Number(e.target.value) / 100 })}
                            className="w-28 accent-indigo-500"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-300">Text</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={draft.textColor || '#ffffff'}
                            onChange={(e) => setDraft({ ...draft, textColor: e.target.value })}
                            className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                          />
                          <select
                            value={draft.fontSize || 12}
                            onChange={(e) => setDraft({ ...draft, fontSize: Number(e.target.value) })}
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1 text-slate-200"
                          >
                            {[10, 11, 12, 14, 16].map((sz) => (
                              <option key={sz} value={sz}>{sz}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <label className="flex items-center gap-2 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={draft.showPriceLabels ?? true}
                          onChange={(e) => setDraft({ ...draft, showPriceLabels: e.target.checked })}
                          className="h-4 w-4 accent-white"
                        />
                        <span>Price labels</span>
                      </label>

                      <div className="border-t border-[#1e2b4e] pt-3 space-y-2.5">
                        <div className="text-[10px] font-bold uppercase text-slate-400">INFO</div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-slate-300">Stats</span>
                          <select
                            value={draft.statsMode || 'TP price offset, TP P&L, Qty, Ratio'}
                            onChange={(e) => setDraft({ ...draft, statsMode: e.target.value })}
                            className="flex-1 rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1 text-slate-200"
                          >
                            <option value="TP price offset, TP P&L, Qty, Ratio">TP price offset, TP P&L, Qty, Ratio</option>
                            <option value="Entry, R:R & Pips only">Entry, R:R & Pips only</option>
                            <option value="Minimal">Minimal</option>
                          </select>
                        </div>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.compactStats)}
                            onChange={(e) => setDraft({ ...draft, compactStats: e.target.checked })}
                            className="h-4 w-4 accent-white"
                          />
                          <span>Compact stats mode</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.alwaysShowStats)}
                            onChange={(e) => setDraft({ ...draft, alwaysShowStats: e.target.checked })}
                            className="h-4 w-4 accent-white"
                          />
                          <span>Always show stats</span>
                        </label>
                      </div>
                    </>
                  ) : isRectangle ? (
                    <>
                      {/* Extend */}
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-300">Extend</span>
                        <select
                          value={draft.extend || 'none'}
                          onChange={(e) => setDraft({ ...draft, extend: e.target.value })}
                          className="rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-200"
                        >
                          <option value="none">Don't extend</option>
                          <option value="left">Extend left</option>
                          <option value="right">Extend right</option>
                          <option value="both">Extend both</option>
                        </select>
                      </div>

                      {/* Border */}
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-300">Border</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={draft.color || '#673ab7'}
                            onChange={(e) => setDraft({ ...draft, color: e.target.value, useCustomColor: true })}
                            className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                          />
                          <select
                            value={draft.lineWidth ?? 1}
                            onChange={(e) => setDraft({ ...draft, lineWidth: Number(e.target.value) })}
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1 text-slate-200"
                          >
                            {[1, 2, 3, 4].map((w) => (
                              <option key={w} value={w}>{w} px</option>
                            ))}
                          </select>
                          <select
                            value={draft.lineStyle || 'solid'}
                            onChange={(e) => setDraft({ ...draft, lineStyle: e.target.value })}
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1 text-slate-200"
                          >
                            <option value="solid">Line</option>
                            <option value="dashed">Dashed</option>
                            <option value="dotted">Dotted</option>
                          </select>
                        </div>
                      </div>

                      {/* Middle line */}
                      <div className="flex items-center justify-between gap-3">
                        <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.showMiddleLine)}
                            onChange={(e) => setDraft({ ...draft, showMiddleLine: e.target.checked })}
                            className="h-4 w-4 accent-white"
                          />
                          <span>Middle line</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={draft.middleLineColor || '#ce93d8'}
                            onChange={(e) => setDraft({ ...draft, middleLineColor: e.target.value })}
                            className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                          />
                          <select
                            value={draft.middleLineStyle || 'dashed'}
                            onChange={(e) => setDraft({ ...draft, middleLineStyle: e.target.value })}
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1 text-slate-200"
                          >
                            <option value="solid">Line</option>
                            <option value="dashed">Dashed</option>
                            <option value="dotted">Dotted</option>
                          </select>
                        </div>
                      </div>

                      {/* Background */}
                      <div className="flex items-center justify-between gap-3">
                        <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                          <input
                            type="checkbox"
                            checked={draft.showBg ?? true}
                            onChange={(e) => setDraft({ ...draft, showBg: e.target.checked })}
                            className="h-4 w-4 accent-white"
                          />
                          <span>Background</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={draft.fillColor || '#f23645'}
                            onChange={(e) => setDraft({ ...draft, fillColor: e.target.value, showBg: true })}
                            className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                          />
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={Math.round((draft.fillOpacity ?? 0.2) * 100)}
                            onChange={(e) =>
                              setDraft({ ...draft, fillOpacity: Number(e.target.value) / 100, showBg: Number(e.target.value) > 0 })
                            }
                            className="w-28 accent-indigo-500"
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      {/* Line: color + width + style + left/right ends */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-300">Line</span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            type="color"
                            value={draft.color || '#2962ff'}
                            onChange={(e) => setDraft({ ...draft, color: e.target.value, useCustomColor: true })}
                            className="h-7 w-8 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                          />
                          <select
                            value={draft.lineWidth ?? 1}
                            onChange={(e) => setDraft({ ...draft, lineWidth: Number(e.target.value) })}
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-2 py-1 text-slate-200"
                          >
                            {[1, 2, 3, 4].map((w) => (
                              <option key={w} value={w}>{w} px</option>
                            ))}
                          </select>
                          <select
                            value={draft.lineStyle || 'solid'}
                            onChange={(e) => setDraft({ ...draft, lineStyle: e.target.value })}
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-2 py-1 text-slate-200"
                          >
                            <option value="solid">Line</option>
                            <option value="dashed">Dashed</option>
                            <option value="dotted">Dotted</option>
                          </select>
                          <select
                            value={draft.lineEndLeft || 'normal'}
                            onChange={(e) => setDraft({ ...draft, lineEndLeft: e.target.value })}
                            title="Left end"
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-2 py-1 text-slate-200"
                          >
                            <option value="normal">o— Normal</option>
                            <option value="arrow">← Arrow</option>
                          </select>
                          <select
                            value={draft.lineEndRight || 'normal'}
                            onChange={(e) => setDraft({ ...draft, lineEndRight: e.target.value })}
                            title="Right end"
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-2 py-1 text-slate-200"
                          >
                            <option value="normal">—o Normal</option>
                            <option value="arrow">→ Arrow</option>
                          </select>
                        </div>
                      </div>

                      {/* Extend */}
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-300">Extend</span>
                        <select
                          value={draft.extend || 'none'}
                          onChange={(e) => setDraft({ ...draft, extend: e.target.value })}
                          className="rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-200"
                        >
                          <option value="none">Don't extend</option>
                          <option value="left">Extend left</option>
                          <option value="right">Extend right</option>
                          <option value="both">Extend both</option>
                        </select>
                      </div>

                      {/* Middle point & Price labels */}
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(draft.showMiddlePoint)}
                          onChange={(e) => setDraft({ ...draft, showMiddlePoint: e.target.checked })}
                          className="h-4 w-4 accent-white"
                        />
                        <span>Middle point</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(draft.showPriceLabels)}
                          onChange={(e) => setDraft({ ...draft, showPriceLabels: e.target.checked })}
                          className="h-4 w-4 accent-white"
                        />
                        <span>Price labels</span>
                      </label>

                      {/* INFO: Stats, Stats position, Always show stats */}
                      <div className="border-t border-[#1e2b4e] pt-3 space-y-2.5">
                        <div className="text-[10px] font-bold uppercase text-slate-400">INFO</div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-slate-300">Stats</span>
                          <select
                            value={draft.lineStats || 'Hidden'}
                            onChange={(e) => setDraft({ ...draft, lineStats: e.target.value })}
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-200"
                          >
                            <option value="Hidden">Hidden</option>
                            <option value="Price">Price &amp; % change</option>
                            <option value="All">All (Price, % &amp; Angle)</option>
                          </select>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-slate-300">Stats position</span>
                          <select
                            value={draft.lineStatsPos || 'Right'}
                            onChange={(e) => setDraft({ ...draft, lineStatsPos: e.target.value })}
                            className="rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-200"
                          >
                            <option value="Left">Left</option>
                            <option value="Center">Center</option>
                            <option value="Right">Right</option>
                          </select>
                        </div>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.alwaysShowStats)}
                            onChange={(e) => setDraft({ ...draft, alwaysShowStats: e.target.checked })}
                            className="h-4 w-4 accent-white"
                          />
                          <span>Always show stats</span>
                        </label>
                      </div>
                    </>
                  )}
                </div>
              )}

              {settingsTab === 'text' && (isRectangle || isLineTool || isTextTool) && (
                <div className="space-y-3.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={draft.textColor || (isTextTool ? '#f8fafc' : isRectangle ? '#9c27b0' : '#000000')}
                      onChange={(e) => setDraft({ ...draft, textColor: e.target.value, ...(isTextTool ? { color: e.target.value } : {}) })}
                      className="h-8 w-9 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                    />
                    <select
                      value={draft.fontSize || (isRectangle || isTextTool ? 14 : 18)}
                      onChange={(e) => setDraft({ ...draft, fontSize: Number(e.target.value) })}
                      className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1.5 text-slate-200"
                    >
                      {TV_FONT_SIZES.map((sz) => (
                        <option key={sz} value={sz}>{sz}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, textBold: !draft.textBold, ...(isTextTool ? { isBold: !draft.textBold } : {}) })}
                      className={`h-8 w-8 rounded-lg border font-bold transition ${
                        draft.textBold
                          ? 'border-indigo-400 bg-indigo-600/30 text-white'
                          : 'border-slate-700 bg-[#0b1120] text-slate-300 hover:text-white'
                      }`}
                      title="Bold"
                    >
                      B
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, textItalic: !draft.textItalic })}
                      className={`h-8 w-8 rounded-lg border italic font-serif transition ${
                        draft.textItalic
                          ? 'border-indigo-400 bg-indigo-600/30 text-white'
                          : 'border-slate-700 bg-[#0b1120] text-slate-300 hover:text-white'
                      }`}
                      title="Italic"
                    >
                      I
                    </button>
                  </div>

                  <textarea
                    rows={4}
                    placeholder="Add text"
                    value={draft.text || ''}
                    onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                    className="w-full rounded-xl border border-indigo-500/50 bg-[#0b1120] p-3 text-xs text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                  />

                  {isTextTool ? (
                    <div className="space-y-2.5 pt-1">
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.showBg)}
                            onChange={(e) => setDraft({ ...draft, showBg: e.target.checked })}
                            className="h-4 w-4 rounded accent-indigo-500"
                          />
                          <span>Background</span>
                        </label>
                        <input
                          type="color"
                          value={draft.bgColor || draft.fillColor || '#1e293b'}
                          onChange={(e) => setDraft({ ...draft, bgColor: e.target.value, fillColor: e.target.value, showBg: true })}
                          className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                        />
                      </div>

                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.showBorder)}
                            onChange={(e) => setDraft({ ...draft, showBorder: e.target.checked })}
                            className="h-4 w-4 rounded accent-indigo-500"
                          />
                          <span>Border</span>
                        </label>
                        <input
                          type="color"
                          value={draft.borderColor || '#94a3b8'}
                          onChange={(e) => setDraft({ ...draft, borderColor: e.target.value, showBorder: true })}
                          className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                        />
                      </div>

                      <label className="flex items-center gap-2 cursor-pointer text-slate-200 pt-0.5">
                        <input
                          type="checkbox"
                          checked={Boolean(draft.textWrap)}
                          onChange={(e) => setDraft({ ...draft, textWrap: e.target.checked })}
                          className="h-4 w-4 rounded accent-indigo-500"
                        />
                        <span>Text wrap</span>
                      </label>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-300">Text alignment</span>
                      <div className="flex items-center gap-2">
                        <select
                          value={draft.textVAlign || (isLineTool ? 'Middle' : 'Top')}
                          onChange={(e) => setDraft({ ...draft, textVAlign: e.target.value })}
                          className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1.5 text-slate-200"
                        >
                          <option value="Top">Top</option>
                          <option value="Middle">Middle</option>
                          <option value="Bottom">Bottom</option>
                        </select>
                        <select
                          value={draft.textHAlign || (isLineTool ? 'Center' : 'Left')}
                          onChange={(e) => setDraft({ ...draft, textHAlign: e.target.value })}
                          className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1.5 text-slate-200"
                        >
                          <option value="Left">Left</option>
                          <option value="Center">Center</option>
                          <option value="Right">Right</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {settingsTab === 'coordinates' && (
                <div className="space-y-3">
                  {isPosition ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Entry Price
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={draft.price ?? ''}
                          onChange={(e) => setDraft({ ...draft, price: parseFloat(e.target.value) || 0 })}
                          className="w-full rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Take Profit
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={draft.tp ?? ''}
                          onChange={(e) => setDraft({ ...draft, tp: parseFloat(e.target.value) || 0 })}
                          className="w-full rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <span className="w-28 text-slate-300 font-medium">#1 (price, bar)</span>
                        <input
                          type="number"
                          step="any"
                          value={draft.price ?? ''}
                          onChange={(e) => {
                            setCoordsEdited(true);
                            setDraft({ ...draft, price: parseFloat(e.target.value) || 0 });
                          }}
                          className="flex-1 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                        />
                        <input
                          type="number"
                          step="1"
                          value={draft.idx1 ?? draft.barIndex ?? ''}
                          placeholder="bar"
                          onChange={(e) => {
                            setCoordsEdited(true);
                            const v = parseInt(e.target.value, 10) || 0;
                            setDraft({ ...draft, idx1: v, barIndex: v });
                          }}
                          className="w-24 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                        />
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="w-28 text-slate-300 font-medium">#2 (price, bar)</span>
                        <input
                          type="number"
                          step="any"
                          value={draft.price2 ?? ''}
                          onChange={(e) => {
                            setCoordsEdited(true);
                            setDraft({ ...draft, price2: parseFloat(e.target.value) || 0 });
                          }}
                          className="flex-1 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                        />
                        <input
                          type="number"
                          step="1"
                          value={draft.idx2 ?? draft.barIndex2 ?? ''}
                          placeholder="bar"
                          onChange={(e) => {
                            setCoordsEdited(true);
                            const v = parseInt(e.target.value, 10) || 0;
                            setDraft({ ...draft, idx2: v, barIndex2: v });
                          }}
                          className="w-24 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                        />
                      </div>
                    </div>
                  )}
                  {isPosition && (
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                        Stop Loss
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={draft.sl ?? ''}
                        onChange={(e) => setDraft({ ...draft, sl: parseFloat(e.target.value) || 0 })}
                        className="w-full rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white font-mono"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Note / Label
                    </label>
                    <input
                      type="text"
                      value={draft.text || ''}
                      onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                      className="w-full rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white"
                    />
                  </div>
                </div>
              )}

              {settingsTab === 'visibility' && (
                <div className="space-y-2.5">
                  {[
                    { key: 'ticks', label: 'Ticks', hasRange: false },
                    { key: 'seconds', label: 'Seconds', hasRange: true, maxLimit: 59 },
                    { key: 'minutes', label: 'Minutes', hasRange: true, maxLimit: 59 },
                    { key: 'hours', label: 'Hours', hasRange: true, maxLimit: 24 },
                    { key: 'days', label: 'Days', hasRange: true, maxLimit: 366 },
                    { key: 'weeks', label: 'Weeks', hasRange: true, maxLimit: 52 },
                    { key: 'months', label: 'Months', hasRange: true, maxLimit: 12 },
                    { key: 'ranges', label: 'Ranges', hasRange: false },
                  ].map((row) => {
                    const v = draft.visibility?.[row.key] || { enabled: true, min: 1, max: row.maxLimit || 59 };
                    return (
                      <div key={row.key} className="flex items-center justify-between gap-3 py-1">
                        <label className="flex items-center gap-2.5 w-28 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(v.enabled)}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                visibility: {
                                  ...draft.visibility,
                                  [row.key]: { ...v, enabled: e.target.checked },
                                },
                              })
                            }
                            className="h-4 w-4 accent-white"
                          />
                          <span>{row.label}</span>
                        </label>
                        {row.hasRange && (
                          <div className="flex items-center gap-2 flex-1">
                            <input
                              type="number"
                              min="1"
                              max={row.maxLimit}
                              value={v.min}
                              disabled={!v.enabled}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  visibility: {
                                    ...draft.visibility,
                                    [row.key]: { ...v, min: Number(e.target.value) },
                                  },
                                })
                              }
                              className="w-16 rounded-lg border border-slate-700 bg-[#0b1120] px-2 py-1 text-center text-white disabled:opacity-40"
                            />
                            <input
                              type="range"
                              min="1"
                              max={row.maxLimit}
                              value={v.max}
                              disabled={!v.enabled}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  visibility: {
                                    ...draft.visibility,
                                    [row.key]: { ...v, max: Number(e.target.value) },
                                  },
                                })
                              }
                              className="flex-1 accent-indigo-500"
                            />
                            <input
                              type="number"
                              min="1"
                              max={row.maxLimit}
                              value={v.max}
                              disabled={!v.enabled}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  visibility: {
                                    ...draft.visibility,
                                    [row.key]: { ...v, max: Number(e.target.value) },
                                  },
                                })
                              }
                              className="w-16 rounded-lg border border-slate-700 bg-[#0b1120] px-2 py-1 text-center text-white disabled:opacity-40"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-5 py-3.5 border-t border-[#1e2b4e] bg-[#0b1120]">
              <button
                type="button"
                onClick={handleApplyDefaultTemplate}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#141d35] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-[#1c2847]"
              >
                <span>Template</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="rounded-lg border border-slate-700 px-4 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const cleanPatch = { ...draft };
                    if (!coordsEdited) {
                      delete cleanPatch.idx1;
                      delete cleanPatch.idx2;
                      delete cleanPatch.barIndex;
                      delete cleanPatch.barIndex2;
                      delete cleanPatch.time;
                      delete cleanPatch.time2;
                      if (!isPosition) {
                        delete cleanPatch.price;
                        delete cleanPatch.price2;
                        delete cleanPatch.entry;
                        delete cleanPatch.tp;
                        delete cleanPatch.sl;
                      }
                    } else {
                      cleanPatch._coordsEdited = true;
                    }
                    onUpdateDrawing(drawing.id, cleanPatch);
                    toast.success('Paramètres de l’outil appliqués');
                    setShowSettingsModal(false);
                  }}
                  className="rounded-lg bg-white px-5 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-200"
                >
                  Ok
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD ALERT MODAL */}
      {showAlertModal && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3"
          onClick={() => setShowAlertModal(false)}
        >
          <div
            className="flex flex-col w-full max-w-[420px] rounded-xl border border-[#26355c] bg-[#0f1629] text-slate-100 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1e2b4e]">
              <h3 className="text-sm font-bold text-white">
                Create alert on <span className="text-indigo-400">{symbol}, {timeframe}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAlertModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-400 w-24">Condition</span>
                <div className="flex-1 space-y-2">
                  <div className="w-full rounded-lg border border-slate-700/80 bg-[#141d35] px-3 py-1.5 text-slate-200 font-medium">
                    Price
                  </div>
                  <select
                    value={alertCondition}
                    onChange={(e) => setAlertCondition(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white"
                  >
                    {isRectangle ? (
                      <>
                        <option value="Entering rectangle">Entering rectangle</option>
                        <option value="Exiting rectangle">Exiting rectangle</option>
                        <option value="Inside rectangle">Inside rectangle</option>
                        <option value="Outside rectangle">Outside rectangle</option>
                      </>
                    ) : (
                      <>
                        <option value="Crossing">Crossing</option>
                        <option value="Crossing Up">Crossing Up</option>
                        <option value="Crossing Down">Crossing Down</option>
                        <option value="Hits level">Hits entry, stop, or target level</option>
                      </>
                    )}
                  </select>
                  {isFib ? (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-slate-700/80 bg-[#141d35] px-3 py-1.5 text-slate-200 font-medium truncate">
                        Fib retracement
                      </div>
                      <select
                        value={alertLevel}
                        onChange={(e) => {
                          const nextLvl = Number(e.target.value);
                          setAlertLevel(nextLvl);
                          const nextPrice = getFibLevelPrice(nextLvl);
                          setAlertMessage(`${symbol}, ${timeframe} Crossing Fib retracement level ${nextLvl} (${nextPrice.toFixed(5)})`);
                        }}
                        className="rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1.5 text-white font-mono"
                      >
                        {(drawing.fibLevels && drawing.fibLevels.length > 0 ? drawing.fibLevels : [0, 0.5, 0.62, 0.705, 0.79, 1]).map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl} ({getFibLevelPrice(lvl).toFixed(5)})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : isPosition ? (
                    <div className="w-full rounded-lg border border-slate-700/80 bg-[#141d35] px-3 py-1.5 text-slate-200 font-medium">
                      {isLongPos ? 'Long position' : 'Short position'} (Entry {Number(drawing.entry ?? drawing.price ?? 0).toFixed(5)})
                    </div>
                  ) : isRectangle ? (
                    <div className="w-full rounded-lg border border-slate-700/80 bg-[#141d35] px-3 py-1.5 text-slate-200 font-medium">
                      Rectangle ({Number(drawing.price || 0).toFixed(5)} – {Number(drawing.price2 || drawing.price || 0).toFixed(5)})
                    </div>
                  ) : isLineTool ? (
                    <div className="w-full rounded-lg border border-slate-700/80 bg-[#141d35] px-3 py-1.5 text-slate-200 font-medium">
                      {lineToolTitle}
                    </div>
                  ) : (
                    <div className="w-full rounded-lg border border-slate-700/80 bg-[#141d35] px-3 py-1.5 text-slate-200 font-medium capitalize">
                      {drawing.type} ({Number(drawing.price || 0).toFixed(5)})
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-400 w-24">Trigger</span>
                <select
                  value={alertTrigger}
                  onChange={(e) => setAlertTrigger(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white"
                >
                  <option value="Once only">Once only</option>
                  <option value="Every time">Every time</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-400 w-24">Message</span>
                <input
                  type="text"
                  value={alertMessage}
                  onChange={(e) => setAlertMessage(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-white"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-400 w-24">Notifications</span>
                <span className="flex-1 text-slate-200 font-semibold">App, Toasts</span>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#1e2b4e] bg-[#0b1120]">
              <button
                type="button"
                onClick={() => setShowAlertModal(false)}
                className="rounded-lg border border-slate-700 px-4 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetPrice = isFib
                    ? getFibLevelPrice(alertLevel)
                    : isPosition
                    ? (drawing.entry ?? drawing.price ?? 0)
                    : (drawing.price || 0);
                  onCreateAlert?.({
                    id: Date.now(),
                    symbol,
                    price: targetPrice,
                    level: isFib ? alertLevel : undefined,
                    condition: alertCondition,
                    trigger: alertTrigger,
                    message: alertMessage || `${symbol} ${drawing.type}`,
                    createdAt: new Date().toISOString(),
                  });
                  toast.success(
                    `Alerte créée sur ${
                      isFib ? `Fib ${alertLevel}` : isPosition ? (isLongPos ? 'Long position' : 'Short position') : drawing.type
                    } (${Number(targetPrice).toFixed(5)}) !`
                  );
                  setShowAlertModal(false);
                }}
                className="rounded-lg bg-white px-5 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-200"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
