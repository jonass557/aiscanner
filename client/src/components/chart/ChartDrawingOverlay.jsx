import { useState, useRef, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import TradingViewDrawingToolbar, { isDrawingVisibleOnTimeframe } from './TradingViewDrawingToolbar.jsx';
import { renderAdvancedDrawing, ADVANCED_1PT_TOOLS } from './SharedAdvancedDrawings.jsx';
import {
  computeLineTextCutout,
  LineCutoutMask,
  LineTextOverlay,
  computeRectTextPos,
} from '../../utils/drawingTextLayout.jsx';

/**
 * Interactive SVG drawing overlay for LiveChart (supports all TradingView sidebar tools:
 * lines, channels, fib, patterns, long/short positions, brushes, shapes, text/notes, emojis/stickers/icons, measure, eraser).
 */
export default function ChartDrawingOverlay({
  chartRef,
  seriesRef,
  candles = [],
  symbol = 'EURUSD',
  timeframe = '1h',
  activeTool = 'none',
  cursorMode = 'cross',
  pendingSticker = null,
  drawings = [],
  setDrawings,
  hidden = false,
  locked = false,
  keepDrawing = false,
  onToolFinished,
  magnetMode = 'off',
  lockVerticalCursor = false,
  onCopyDrawing,
  externalSelectedId,
  onExternalSelectId,
}) {
  const svgRef = useRef(null);
  const [brushPoints, setBrushPoints] = useState([]);
  const [isBrushing, setIsBrushing] = useState(false);
  const [internalSelectedId, setInternalSelectedId] = useState(null);
  const selectedId = externalSelectedId !== undefined ? externalSelectedId : internalSelectedId;
  const setSelectedId = useCallback((id) => {
    setInternalSelectedId(id);
    onExternalSelectId?.(id);
  }, [onExternalSelectId]);
  const [laserPos, setLaserPos] = useState(null);
  const [editingTextId, setEditingTextId] = useState(null);
  const [editingTextDraft, setEditingTextDraft] = useState('');
  const [dragState, setDragState] = useState(null);
  const dragStateRef = useRef(null);
  const [liveDrag, setLiveDrag] = useState(null);
  const liveDragRef = useRef(null);
  const lastFinishTimeRef = useRef(0);
  const [lockedCursorTime, setLockedCursorTime] = useState(null);
  const [, setRenderTick] = useState(0);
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
  const [draftStyle, setDraftStyle] = useState({
    id: '__draft__',
    type: 'fibonacci',
    color: '#2962ff',
    lineWidth: 2,
    lineStyle: 'solid',
    fillOpacity: 0.2,
    lineOpacity: 1,
    fibLevels: [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1],
  });

  const selectedDrawing = drawings.find((d) => d.id === selectedId) || null;

  const isDrawingActive =
    activeTool !== 'none' || cursorMode === 'eraser' || Boolean(pendingSticker);

  const snapPrice = (rawPrice, timeSec) => {
    if (magnetMode === 'off' || !candles.length) return rawPrice;
    const bar = candles.find((c) => c.time === timeSec);
    if (!bar) return rawPrice;
    const candidates = [bar.open, bar.high, bar.low, bar.close].filter(
      (v) => typeof v === 'number'
    );
    if (!candidates.length) return rawPrice;
    let best = rawPrice;
    let minDiff = Infinity;
    for (const c of candidates) {
      const d = Math.abs(c - rawPrice);
      if (d < minDiff) {
        minDiff = d;
        best = c;
      }
    }
    return best;
  };

  const getChartCoords = useCallback((clientX, clientY) => {
    if (!svgRef.current || !chartRef.current || !seriesRef.current) return null;
    const rect = svgRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = Math.max(0, Math.min(rect.height, clientY - rect.top));
    const ts = chartRef.current.timeScale();
    const priceRaw = seriesRef.current.coordinateToPrice(y);
    let logical = ts.coordinateToLogical(x);
    let timeRaw = null;
    if (logical != null && candles.length > 0) {
      if (magnetMode !== 'off') logical = Math.round(logical);
      const maxIdx = candles.length - 1;
      const tfSec = candles.length >= 2 ? Math.max(60, Math.min(Number(candles[1].time) - Number(candles[0].time), 86400)) : 3600;
      if (logical >= maxIdx) timeRaw = Number(candles[maxIdx].time) + (logical - maxIdx) * tfSec;
      else if (logical <= 0) timeRaw = Number(candles[0].time) + logical * tfSec;
      else {
        const lo = Math.floor(logical);
        const hi = Math.min(maxIdx, lo + 1);
        const tLo = Number(candles[lo].time);
        const tHi = Number(candles[hi]?.time ?? tLo);
        timeRaw = tLo + (logical - lo) * (tHi > tLo ? tHi - tLo : tfSec);
      }
    } else {
      timeRaw = ts.coordinateToTime(x);
    }
    if (priceRaw == null) return { x, y, time: timeRaw, price: null };
    const price = snapPrice(priceRaw, timeRaw);
    return { x, y, time: timeRaw, price };
  }, [candles, magnetMode, chartRef, seriesRef]);

  const toScreen = useCallback((pt) => {
    if (!pt) return null;
    if (chartRef.current && seriesRef.current && pt.time != null && pt.price != null) {
      const ts = chartRef.current.timeScale();
      const y = seriesRef.current.priceToCoordinate(pt.price);
      if (y == null || isNaN(y)) return null;
      const sec = Number(pt.time);
      let x = Number.isInteger(sec) ? ts.timeToCoordinate(sec) : null;
      if (x == null && candles.length > 0 && Number.isFinite(sec)) {
        const maxIdx = candles.length - 1;
        const tfSec = candles.length >= 2 ? Math.max(60, Math.min(Number(candles[1].time) - Number(candles[0].time), 86400)) : 3600;
        const firstT = Number(candles[0].time);
        const lastT = Number(candles[maxIdx].time);
        if (sec >= lastT) x = ts.logicalToCoordinate(maxIdx + (sec - lastT) / tfSec);
        else if (sec <= firstT) x = ts.logicalToCoordinate((sec - firstT) / tfSec);
        else {
          let lo = 0;
          let hi = maxIdx;
          while (lo + 1 < hi) {
            const mid = (lo + hi) >> 1;
            if (Number(candles[mid].time) <= sec) lo = mid;
            else hi = mid;
          }
          const tLo = Number(candles[lo].time);
          const tHi = Number(candles[hi].time);
          x = ts.logicalToCoordinate(lo + (tHi > tLo ? (sec - tLo) / (tHi - tLo) : 0));
        }
      }
      if (x != null && !isNaN(x)) return { x, y };
    }
    return { x: pt.x ?? 0, y: pt.y ?? 0 };
  }, [candles, chartRef, seriesRef]);

  // Sync overlay on chart pan/zoom + clear selection on empty chart click
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const onRange = () => setRenderTick((t) => t + 1);
    const onChartClick = (param) => {
      if (activeTool === 'none' && !dragStateRef.current) {
        setSelectedId(null);
        setEditingTextId(null);
      }
      if (lockVerticalCursor && param?.time) {
        setLockedCursorTime(typeof param.time === 'number' ? param.time : null);
      }
    };
    const ts = chart.timeScale();
    ts.subscribeVisibleTimeRangeChange(onRange);
    ts.subscribeVisibleLogicalRangeChange(onRange);
    chart.subscribeClick(onChartClick);
    return () => {
      try {
        ts.unsubscribeVisibleTimeRangeChange(onRange);
        ts.unsubscribeVisibleLogicalRangeChange(onRange);
        chart.unsubscribeClick(onChartClick);
      } catch {}
    };
  }, [chartRef.current, activeTool, lockVerticalCursor, setSelectedId]);

  const isDragging = Boolean(dragState);

  const commitDragCoords = useCallback((clientX, clientY) => {
    const ds = dragStateRef.current;
    if (!ds || !svgRef.current) return;
    const xUse = clientX ?? liveDragRef.current?.clientX;
    const yUse = clientY ?? liveDragRef.current?.clientY;
    if (xUse == null || yUse == null) return;
    const coords = getChartCoords(xUse, yUse);
    if (!coords || coords.price == null) return;
    setDrawings((prev) =>
      prev.map((d) => {
        if (d.id !== ds.id) return d;
        if (ds.handle === 'p1') {
          return { ...d, p1: coords, time: coords.time, price: coords.price };
        }
        if (ds.handle === 'p2') {
          return { ...d, p2: coords, price2: coords.price };
        }
        if (ds.handle === 'body' && ds.initial) {
          const init = ds.initial;
          const startCoords = getChartCoords(ds.startX, ds.startY);
          if (!startCoords) return d;
          const dP = (coords.price || 0) - (startCoords.price || 0);
          const dT = coords.time != null && startCoords.time != null ? coords.time - startCoords.time : 0;
          const next = { ...d };
          if (init.p1) next.p1 = { ...init.p1, price: (init.p1.price ?? 0) + dP, time: (init.p1.time ?? 0) + dT };
          if (init.p2) next.p2 = { ...init.p2, price: (init.p2.price ?? 0) + dP, time: (init.p2.time ?? 0) + dT };
          if (init.price != null) next.price = init.price + dP;
          if (init.price2 != null) next.price2 = init.price2 + dP;
          if (init.entry != null) next.entry = init.entry + dP;
          if (init.tp != null) next.tp = init.tp + dP;
          if (init.sl != null) { next.sl = init.sl + dP; next.slPrice = init.sl + dP; }
          return next;
        }
        return d;
      })
    );
  }, [getChartCoords, setDrawings]);

  useEffect(() => {
    if (!isDragging) return;

    const onMove = (e) => {
      const ds = dragStateRef.current;
      if (!ds || !svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
      if (!ds.moved && (Math.abs(e.clientX - ds.startX) >= 5 || Math.abs(e.clientY - ds.startY) >= 5)) {
        ds.moved = true;
      }
      let snapPt = null;
      if (magnetMode !== 'off') {
        const snapped = getChartCoords(e.clientX, e.clientY);
        if (snapped && snapped.price != null) snapPt = toScreen(snapped);
      }
      const nextLive = {
        id: ds.id,
        handle: ds.handle,
        px,
        py,
        startPx: ds.startX - rect.left,
        startPy: ds.startY - rect.top,
        clientX: e.clientX,
        clientY: e.clientY,
        snapPt,
      };
      liveDragRef.current = nextLive;
      setLiveDrag(nextLive);
    };

    const onUp = (e) => {
      const ds = dragStateRef.current;
      if (ds?.moved || liveDragRef.current) {
        commitDragCoords(e?.clientX, e?.clientY);
      }
      if (ds?.fromPlacement && !ds?.moved) return;
      liveDragRef.current = null;
      setLiveDrag(null);
      dragStateRef.current = null;
      setDragState(null);
      if (ds?.fromPlacement) {
        lastFinishTimeRef.current = performance.now();
        if (!keepDrawing) onToolFinished?.();
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [isDragging, magnetMode, getChartCoords, toScreen, commitDragCoords, keepDrawing, onToolFinished]);

  const handlePointerDown = (e) => {
    if (e.button === 2) return;
    if (dragStateRef.current?.fromPlacement) {
      commitDragCoords(e.clientX, e.clientY);
      liveDragRef.current = null;
      setLiveDrag(null);
      dragStateRef.current = null;
      setDragState(null);
      lastFinishTimeRef.current = performance.now();
      if (!keepDrawing) onToolFinished?.();
      return;
    }
    if (performance.now() - lastFinishTimeRef.current < 80) return;
    if (locked) {
      toast('Les dessins sont verrouillés', { icon: '🔒' });
      return;
    }
    const coords = getChartCoords(e.clientX, e.clientY);
    if (!coords) return;

    if (activeTool === 'brush' || activeTool === 'highlighter') {
      setIsBrushing(true);
      setBrushPoints([{ x: coords.x, y: coords.y }]);
      return;
    }

    if (pendingSticker) {
      setDrawings((prev) => [
        ...prev,
        {
          id: Date.now().toString(36),
          type: 'sticker',
          text: pendingSticker,
          p1: coords,
          color: '#ffffff',
        },
      ]);
      if (!keepDrawing) onToolFinished?.();
      return;
    }

    if ([...TEXT_TOOL_TYPES, 'image'].includes(activeTool)) {
      if (activeTool === 'image') {
        const label = window.prompt('URL ou libellé image :', 'Image');
        if (label) {
          const newId = Date.now().toString(36);
          setDrawings((prev) => [
            ...prev,
            { id: newId, type: 'text', text: label, p1: coords, color: '#f8fafc', textColor: '#f8fafc', fontSize: 14 },
          ]);
          setSelectedId(newId);
        }
        if (!keepDrawing) onToolFinished?.();
        return;
      }
      const newId = Date.now().toString(36);
      const initialText = activeTool === 'price_label' && coords.price != null ? coords.price.toFixed(4) : '';
      const newTextDrawing = {
        id: newId,
        type: activeTool,
        text: initialText,
        p1: coords,
        screenX: coords.x,
        screenY: coords.y,
        anchored: activeTool === 'anchored_text',
        color: '#f8fafc',
        textColor: '#f8fafc',
        textOpacity: 1,
        fontSize: 14,
        textBold: false,
        textItalic: false,
        showBg: activeTool === 'callout' || activeTool === 'note' || activeTool === 'price_note' || activeTool === 'price_label',
        bgColor: '#1e293b',
        fillColor: '#1e293b',
        showBorder: activeTool === 'callout' || activeTool === 'note',
        borderColor: '#94a3b8',
        textWrap: false,
      };
      setDrawings((prev) => [...prev, newTextDrawing]);
      setSelectedId(newId);
      setEditingTextId(newId);
      setEditingTextDraft(initialText);
      if (!keepDrawing) onToolFinished?.();
      return;
    }

    if (ADVANCED_1PT_TOOLS.includes(activeTool) || activeTool === 'table') {
      const newId = Date.now().toString(36);
      setDrawings((prev) => [
        ...prev,
        {
          id: newId,
          type: activeTool,
          p1: coords,
          time: coords.time,
          price: coords.price,
          color: activeTool === 'anchored_vwap' ? '#f59e0b' : activeTool === 'arrow_up' ? '#10b981' : activeTool === 'arrow_down' ? '#ef4444' : '#3b82f6',
          ...(activeTool === 'table' ? { text: 'Critère | Statut\nTendance | Validée\nR:R | 1:3' } : {}),
        },
      ]);
      setSelectedId(newId);
      if (!keepDrawing) onToolFinished?.();
      return;
    }

    if (activeTool === 'long_position' || activeTool === 'short_position') {
      const entry = coords.price || 1;
      const offset = entry * 0.004;
      const isLong = activeTool === 'long_position';
      const tpVal = isLong ? entry + offset * 3 : entry - offset * 3;
      const slVal = isLong ? entry - offset : entry + offset;
      const newId = Date.now().toString(36);
      setDrawings((prev) => [
        ...prev,
        {
          id: newId,
          type: activeTool,
          entry,
          tp: tpVal,
          sl: slVal,
          slPrice: slVal,
          p1: coords,
          p2: { ...coords, x: coords.x + 140, price: tpVal },
          color: '#787b86',
          lineWidth: 1,
          tpColor: '#089981',
          tpOpacity: 0.2,
          slColor: '#f23645',
          slOpacity: 0.2,
          textColor: '#ffffff',
          textOpacity: 1,
          fontSize: 11,
          showPriceLabels: true,
        },
      ]);
      setSelectedId(newId);
      if (!keepDrawing) onToolFinished?.();
      return;
    }

    if (activeTool === 'zoom') {
      if (chartRef.current) {
        try {
          const range = chartRef.current.timeScale().getVisibleLogicalRange();
          if (range) {
            const span = (range.to - range.from) * 0.3;
            chartRef.current.timeScale().setVisibleLogicalRange({
              from: range.from + span / 2,
              to: range.to - span / 2,
            });
          }
        } catch {}
      }
      if (!keepDrawing) onToolFinished?.();
      return;
    }

    // Two-point tools (live rubber-band stretch on click-drag OR 2-click without duplicates)
    const newId = Date.now().toString(36);
    const newDrawing = {
      id: newId,
      type: activeTool,
      p1: coords,
      p2: coords,
      color: draftStyle.color || (activeTool === 'fibonacci' ? '#2962ff' : '#3b82f6'),
      lineWidth: draftStyle.lineWidth || 2,
      lineStyle: draftStyle.lineStyle || 'solid',
      fillOpacity: draftStyle.fillOpacity ?? 0.2,
      lineOpacity: draftStyle.lineOpacity ?? 1,
      fibLevels: draftStyle.fibLevels || [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1],
    };
    setDrawings((prev) => [...prev, newDrawing]);
    setSelectedId(newId);
    const nextDrag = {
      id: newId,
      handle: 'p2',
      startX: e.clientX,
      startY: e.clientY,
      initial: newDrawing,
      fromPlacement: true,
      moved: false,
    };
    dragStateRef.current = nextDrag;
    setDragState(nextDrag);
  };

  const handlePointerMove = (e) => {
    if (!isBrushing) return;
    const coords = getChartCoords(e.clientX, e.clientY);
    if (coords) {
      setBrushPoints((prev) => [...prev, { x: coords.x, y: coords.y }]);
    }
  };

  const handlePointerUp = () => {
    if (!isBrushing) return;
    setIsBrushing(false);
    if (brushPoints.length > 1) {
      setDrawings((prev) => [
        ...prev,
        {
          id: Date.now().toString(36),
          type: activeTool,
          points: brushPoints,
          color: activeTool === 'highlighter' ? 'rgba(250, 204, 21, 0.45)' : '#38bdf8',
        },
      ]);
    }
    setBrushPoints([]);
    if (!keepDrawing) onToolFinished?.();
  };

  const startHandleDrag = (e, d, handle) => {
    if (e.button === 2) return;
    e.stopPropagation();
    if (e.cancelable) e.preventDefault();
    if (dragStateRef.current?.fromPlacement) {
      commitDragCoords(e.clientX, e.clientY);
      liveDragRef.current = null;
      setLiveDrag(null);
      dragStateRef.current = null;
      setDragState(null);
      lastFinishTimeRef.current = performance.now();
      if (!keepDrawing) onToolFinished?.();
      return;
    }
    if (cursorMode === 'eraser' && !locked && !d.locked) {
      setDrawings((prev) => prev.filter((item) => item.id !== d.id));
      if (selectedId === d.id) setSelectedId(null);
      return;
    }
    setSelectedId(d.id);
    if (locked || d.locked) return;
    const nextDrag = {
      id: d.id,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      initial: JSON.parse(JSON.stringify(d)),
      fromPlacement: false,
      moved: false,
    };
    dragStateRef.current = nextDrag;
    setDragState(nextDrag);
  };

  const handleDrawingClick = (d, e) => {
    e.stopPropagation();
    if (dragStateRef.current?.fromPlacement) {
      commitDragCoords(e.clientX, e.clientY);
      liveDragRef.current = null;
      setLiveDrag(null);
      dragStateRef.current = null;
      setDragState(null);
      lastFinishTimeRef.current = performance.now();
      if (!keepDrawing) onToolFinished?.();
      return;
    }
    if (cursorMode === 'eraser' && !locked && !d.locked) {
      setDrawings((prev) => prev.filter((item) => item.id !== d.id));
      if (selectedId === d.id) setSelectedId(null);
      if (editingTextId === d.id) setEditingTextId(null);
      return;
    }
    setSelectedId(d.id);
    if (TEXT_TOOL_TYPES.includes(d.type) && !locked && !d.locked) {
      setEditingTextId(d.id);
      setEditingTextDraft(d.text ?? '');
    }
  };

  return (
    <>
      {(selectedDrawing || activeTool !== 'none') && (
        <TradingViewDrawingToolbar
          drawing={
            selectedDrawing
              ? {
                  ...selectedDrawing,
                  entry: selectedDrawing.entry ?? selectedDrawing.p1?.price,
                  price: selectedDrawing.price ?? selectedDrawing.entry ?? selectedDrawing.p1?.price,
                  tp: selectedDrawing.tp ?? selectedDrawing.p2?.price,
                  price2: selectedDrawing.price2 ?? selectedDrawing.tp ?? selectedDrawing.p2?.price,
                  sl: selectedDrawing.sl ?? selectedDrawing.slPrice,
                  slPrice: selectedDrawing.slPrice ?? selectedDrawing.sl,
                }
              : { ...draftStyle, type: activeTool }
          }
          symbol={symbol}
          timeframe={timeframe}
          positionStyle={{ top: '52px', left: '50%', transform: 'translateX(-50%)' }}
          onUpdateDrawing={(id, patch) => {
            if (id === '__draft__') {
              setDraftStyle((prev) => ({ ...prev, ...patch }));
            } else {
              setDrawings((prev) =>
                prev.map((d) => {
                  if (d.id !== id) return d;
                  const next = { ...d, ...patch };
                  if (patch.anchored === true && (d.screenX == null || d.screenY == null) && d.p1) {
                    const pt = toScreen(d.p1);
                    if (pt) {
                      next.screenX = pt.x;
                      next.screenY = pt.y;
                    }
                  }
                  const newEntry = patch.entry ?? patch.price;
                  if (newEntry != null) {
                    next.entry = newEntry;
                    next.price = newEntry;
                    if (d.p1) next.p1 = { ...d.p1, price: newEntry };
                  }
                  const newTp = patch.tp ?? patch.price2;
                  if (newTp != null) {
                    next.tp = newTp;
                    next.price2 = newTp;
                    if (d.p2) next.p2 = { ...d.p2, price: newTp };
                  }
                  const newSl = patch.sl ?? patch.slPrice;
                  if (newSl != null) {
                    next.sl = newSl;
                    next.slPrice = newSl;
                  }
                  return next;
                })
              );
            }
          }}
          onDeleteDrawing={(id) => {
            if (id === '__draft__') onToolFinished?.();
            else {
              setDrawings((prev) => prev.filter((d) => d.id !== id));
              if (selectedId === id) setSelectedId(null);
              if (editingTextId === id) setEditingTextId(null);
            }
          }}
          onReorderDrawing={(id, dir) => {
            setDrawings((prev) => {
              const idx = prev.findIndex((item) => item.id === id);
              if (idx < 0) return prev;
              const copy = [...prev];
              const [item] = copy.splice(idx, 1);
              if (dir === 'front') copy.push(item);
              else if (dir === 'back') copy.unshift(item);
              else if (dir === 'forward') copy.splice(Math.min(copy.length, idx + 1), 0, item);
              else if (dir === 'backward') copy.splice(Math.max(0, idx - 1), 0, item);
              return copy;
            });
          }}
          onCloneDrawing={(d) => {
            const c = { ...JSON.parse(JSON.stringify(d)), id: Date.now().toString(36) };
            setDrawings((prev) => [...prev, c]);
            setSelectedId(c.id);
          }}
          onCopyDrawing={(d) => {
            onCopyDrawing?.(d);
            toast.success('Tracé copié (Ctrl+V ou Clic droit → Paste)');
          }}
          onCreateAlert={(al) => toast.success(`Alerte active : ${al?.message || 'Enregistrée'}`)}
          onPlaceLimitOrder={(d) => {
            const isLong = d.type === 'long_position' || d.type === 'long';
            const e = Number(d.entry ?? d.price ?? 0).toFixed(5);
            const tp = Number(d.tp ?? d.price2 ?? 0).toFixed(5);
            const sl = Number(d.sl ?? d.slPrice ?? 0).toFixed(5);
            toast.success(`Ordre Limit ${isLong ? 'BUY' : 'SELL'} ${symbol} @ ${e} (TP: ${tp} | SL: ${sl})`);
          }}
        />
      )}
      <svg
        ref={svgRef}
        onPointerDown={isDrawingActive ? handlePointerDown : undefined}
        onPointerMove={(e) => {
          if (cursorMode === 'demonstration') {
            const rect = svgRef.current?.getBoundingClientRect();
            if (rect) setLaserPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
          } else if (laserPos) {
            setLaserPos(null);
          }
          if (isBrushing) handlePointerMove(e);
        }}
        onPointerLeave={() => { if (laserPos) setLaserPos(null); }}
        onPointerUp={isBrushing ? handlePointerUp : undefined}
        className={`absolute inset-0 z-20 h-full w-full ${
          isDrawingActive || cursorMode === 'demonstration'
            ? `pointer-events-auto ${cursorMode === 'arrow' ? 'cursor-default' : cursorMode === 'dot' || cursorMode === 'demonstration' ? 'cursor-none' : 'cursor-crosshair'}`
            : 'pointer-events-none'
        }`}
      >
        {!hidden &&
          drawings.filter((d) => isDrawingVisibleOnTimeframe(d, timeframe)).map((d) => {
          let s1 = toScreen(d.p1);
          let s2 = toScreen(d.p2);
          if (liveDrag?.id === d.id) {
            const dragPt = magnetMode !== 'off' && liveDrag.snapPt
              ? liveDrag.snapPt
              : { x: liveDrag.px, y: liveDrag.py };
            if (liveDrag.handle === 'p1' && s1) {
              s1 = dragPt;
            } else if (liveDrag.handle === 'p2' && s2) {
              s2 = dragPt;
            } else if (liveDrag.handle === 'body') {
              const dx = dragPt.x - liveDrag.startPx;
              const dy = dragPt.y - liveDrag.startPy;
              if (s1) s1 = { x: s1.x + dx, y: s1.y + dy };
              if (s2) s2 = { x: s2.x + dx, y: s2.y + dy };
            }
          }

          if ((d.type === 'brush' || d.type === 'highlighter') && d.points?.length) {
            const pathStr = d.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
            return (
              <path
                key={d.id}
                d={pathStr}
                fill="none"
                stroke={d.color || '#38bdf8'}
                strokeWidth={d.type === 'highlighter' ? 12 : 2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
              />
            );
          }

          if (d.type === 'sticker') {
            return (
              <text
                key={d.id}
                x={s1.x}
                y={s1.y}
                fontSize="24"
                textAnchor="middle"
                dominantBaseline="central"
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
              >
                {d.text}
              </text>
            );
          }

          if (TEXT_TOOL_TYPES.includes(d.type)) {
            if (d.hidden) return null;
            const anchorPt = d.anchored && d.screenX != null && d.screenY != null ? { x: d.screenX, y: d.screenY } : s1;
            if (!anchorPt) return null;
            if (editingTextId === d.id) return null;
            const tCol = d.textColor || d.color || '#f8fafc';
            const tOp = d.textOpacity ?? 1;
            const fSize = Number(d.fontSize) || 14;
            const rawText = d.text || 'Text';
            const lines = d.textWrap
              ? rawText.split('\n').flatMap((line) => line.match(/.{1,28}(\s|$)/g) || [line])
              : rawText.split('\n');
            const longest = Math.max(4, ...lines.map((l) => l.length));
            const boxW = Math.max(54, longest * (fSize * 0.62) + 18);
            const lineH = Math.round(fSize * 1.35);
            const boxH = Math.max(24, lines.length * lineH + 10);
            const showBg = Boolean(d.showBg);
            const showBorder = Boolean(d.showBorder);
            const bgCol = d.bgColor || d.fillColor || '#1e293b';
            const borderCol = d.borderColor || '#94a3b8';
            return (
              <g
                key={d.id}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
              >
                {(showBg || showBorder || selectedId === d.id) && (
                  <rect
                    x={anchorPt.x - 6}
                    y={anchorPt.y - fSize - 2}
                    width={boxW}
                    height={boxH}
                    rx={6}
                    fill={showBg ? bgCol : 'transparent'}
                    fillOpacity={showBg ? (d.fillOpacity ?? 0.85) : 0}
                    stroke={selectedId === d.id ? '#38bdf8' : showBorder ? borderCol : 'transparent'}
                    strokeWidth={selectedId === d.id ? 1.5 : 1}
                    strokeDasharray={selectedId === d.id && !showBorder ? '3,3' : 'none'}
                  />
                )}
                {!showBg && !showBorder && (
                  <rect
                    x={anchorPt.x - 6}
                    y={anchorPt.y - fSize - 2}
                    width={boxW}
                    height={boxH}
                    fill="transparent"
                  />
                )}
                <text
                  x={anchorPt.x}
                  y={anchorPt.y}
                  fill={tCol}
                  opacity={tOp}
                  fontSize={fSize}
                  fontWeight={d.textBold || d.isBold ? 'bold' : 'normal'}
                  fontStyle={d.textItalic ? 'italic' : 'normal'}
                >
                  {lines.map((ln, idx) => (
                    <tspan key={idx} x={anchorPt.x} dy={idx === 0 ? 0 : lineH}>
                      {ln || ' '}
                    </tspan>
                  ))}
                </text>
              </g>
            );
          }

          if (d.type === 'horizontal' || d.type === 'horizontal_ray') {
            const hCol = d.color || '#2962ff';
            const hDash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
            const xEndApprox = d.type === 'horizontal_ray' ? Math.max(s1.x + 300, 900) : 900;
            const xStartApprox = d.type === 'horizontal_ray' ? s1.x : 0;
            const hLayout = computeLineTextCutout({
              x1: xStartApprox,
              y1: s1.y,
              x2: xEndApprox,
              y2: s1.y,
              text: d.text,
              textVAlign: d.textVAlign || 'Middle',
              textHAlign: d.textHAlign || 'Center',
              fontSize: d.fontSize || 16,
              maskId: `cdo-mask-${d.id}`,
            });
            return (
              <g
                key={d.id}
                opacity={d.lineOpacity ?? 1}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
                onPointerDown={(e) => startHandleDrag(e, d, 'body')}
              >
                <LineCutoutMask layout={hLayout} />
                <line
                  x1={d.type === 'horizontal_ray' ? s1.x : 0}
                  y1={s1.y}
                  x2="100%"
                  y2={s1.y}
                  stroke={hCol}
                  strokeWidth={d.lineWidth ?? 1.5}
                  strokeDasharray={hDash}
                  mask={hLayout?.hasCutout ? `url(#${hLayout.maskId})` : undefined}
                />
                {d.text && (
                  <LineTextOverlay
                    layout={hLayout}
                    color={d.textColor || hCol}
                    opacity={d.textOpacity ?? 1}
                    bold={d.textBold}
                    italic={d.textItalic}
                  />
                )}
              </g>
            );
          }

          if (d.type === 'vertical') {
            const vCol = d.color || '#2962ff';
            const vDash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
            return (
              <g
                key={d.id}
                opacity={d.lineOpacity ?? 1}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
                onPointerDown={(e) => startHandleDrag(e, d, 'body')}
              >
                <line
                  x1={s1.x}
                  y1={0}
                  x2={s1.x}
                  y2="100%"
                  stroke={vCol}
                  strokeWidth={d.lineWidth ?? 1.5}
                  strokeDasharray={vDash}
                />
                {d.text && (
                  <text
                    x={s1.x + 8}
                    y={34}
                    fill={d.textColor || vCol}
                    opacity={d.textOpacity ?? 1}
                    fontSize={d.fontSize || 14}
                    fontWeight={d.textBold ? 'bold' : 'normal'}
                    fontStyle={d.textItalic ? 'italic' : 'normal'}
                  >
                    {d.text}
                  </text>
                )}
              </g>
            );
          }

          if (d.type === 'crossline') {
            const cCol = d.color || '#2962ff';
            const cDash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
            return (
              <g
                key={d.id}
                opacity={d.lineOpacity ?? 1}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
                onPointerDown={(e) => startHandleDrag(e, d, 'body')}
              >
                <line x1={0} y1={s1.y} x2="100%" y2={s1.y} stroke={cCol} strokeWidth={d.lineWidth ?? 1.5} strokeDasharray={cDash} />
                <line x1={s1.x} y1={0} x2={s1.x} y2="100%" stroke={cCol} strokeWidth={d.lineWidth ?? 1.5} strokeDasharray={cDash} />
              </g>
            );
          }

          if ((d.type === 'rectangle' || d.type === 'rotated_rectangle') && s1 && s2) {
            const extMode = d.extend || 'none';
            const rx = Math.min(s1.x, s2.x) - (extMode === 'left' || extMode === 'both' ? 300 : 0);
            const rxMax = Math.max(s1.x, s2.x) + (extMode === 'right' || extMode === 'both' ? 300 : 0);
            const ry = Math.min(s1.y, s2.y);
            const rw = Math.max(4, rxMax - rx);
            const rh = Math.max(4, Math.abs(s2.y - s1.y));
            const borderCol = d.color || '#673ab7';
            const bgCol = d.fillColor || '#f23645';
            const showBg = d.showBg ?? true;
            const dash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
            const midDash = d.middleLineStyle === 'solid' ? 'none' : d.middleLineStyle === 'dotted' ? '2,4' : '6,6';
            const rectTxt = computeRectTextPos({
              rx,
              ry,
              rw,
              rh,
              textVAlign: d.textVAlign || 'Top',
              textHAlign: d.textHAlign || 'Left',
              fontSize: d.fontSize || 14,
            });
            return (
              <g
                key={d.id}
                opacity={d.lineOpacity ?? 1}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
                onPointerDown={(e) => startHandleDrag(e, d, 'body')}
              >
                <rect
                  x={rx}
                  y={ry}
                  width={rw}
                  height={rh}
                  fill={showBg ? bgCol : 'transparent'}
                  fillOpacity={showBg ? (d.fillOpacity ?? 0.2) : 0}
                  stroke={borderCol}
                  strokeWidth={d.lineWidth ?? 1}
                  strokeDasharray={dash}
                  cursor="move"
                  onPointerDown={(e) => startHandleDrag(e, d, 'body')}
                />
                {d.showMiddleLine && (
                  <line
                    x1={rx}
                    y1={ry + rh / 2}
                    x2={rx + rw}
                    y2={ry + rh / 2}
                    stroke={d.middleLineColor || '#ce93d8'}
                    strokeWidth={1.2}
                    strokeDasharray={midDash}
                  />
                )}
                {d.text && (
                  <text
                    x={rectTxt.txtX}
                    y={rectTxt.txtY}
                    textAnchor={rectTxt.txtAnchor}
                    dominantBaseline={rectTxt.dominantBaseline}
                    fill={d.textColor || '#9c27b0'}
                    opacity={d.textOpacity ?? 1}
                    fontSize={d.fontSize || 14}
                    fontWeight={d.textBold ? 'bold' : 'normal'}
                    fontStyle={d.textItalic ? 'italic' : 'normal'}
                    style={{ pointerEvents: 'none' }}
                  >
                    {d.text}
                  </text>
                )}
                {selectedId === d.id && (
                  <>
                    <circle cx={s1.x} cy={s1.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="nwse-resize" onPointerDown={(e) => startHandleDrag(e, d, 'p1')} />
                    <circle cx={s2.x} cy={s2.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="nwse-resize" onPointerDown={(e) => startHandleDrag(e, d, 'p2')} />
                  </>
                )}
              </g>
            );
          }

          if ((d.type === 'circle' || d.type === 'ellipse') && s1 && s2) {
            const rx = Math.abs(s2.x - s1.x);
            const ry = d.type === 'circle' ? rx : Math.abs(s2.y - s1.y);
            return (
              <ellipse
                key={d.id}
                cx={s1.x}
                cy={s1.y}
                rx={Math.max(4, rx)}
                ry={Math.max(4, ry)}
                fill="rgba(59, 130, 246, 0.12)"
                stroke="#3b82f6"
                strokeWidth={1.5}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
              />
            );
          }

          if (d.type === 'fibonacci' && s1 && s2) {
            const levels = d.fibLevels || [0, 0.5, 0.62, 0.705, 0.79, 1];
            const extMode = d.extend || (d.extendRight ? 'right' : 'none');
            const xMin = Math.min(s1.x, s2.x) - (extMode === 'left' || extMode === 'both' ? 280 : 0);
            const xMax = Math.max(s1.x, s2.x) + (extMode === 'right' || extMode === 'both' ? 280 : 0);
            const dash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
            const trendDash = d.trendLineStyle === 'solid' ? 'none' : d.trendLineStyle === 'dotted' ? '2,4' : '6,6';
            const fibDefaultCols = {
              0: '#f23645',
              0.236: '#f77c80',
              0.382: '#ffb74d',
              0.5: '#4caf50',
              0.618: '#089981',
              0.62: '#089981',
              0.705: '#2962ff',
              0.786: '#00bcd4',
              0.79: '#00bcd4',
              1: '#787b86',
            };
            const getFibCol = (lvl) => {
              if (d.useCustomColor && d.color) return d.color;
              if (d.fibLevelColors && d.fibLevelColors[lvl]) return d.fibLevelColors[lvl];
              return fibDefaultCols[lvl] || d.color || '#2962ff';
            };
            const p1Val = Number(d.price ?? d.p1?.price) || 0;
            const p2Val = Number(d.price2 ?? d.p2?.price) || p1Val;
            const fSize = d.fontSize || 11;
            const labelAnchor =
              d.labelsHAlign === 'Center' ? 'middle' : d.labelsHAlign === 'Left' ? 'end' : 'start';
            const labelX =
              d.labelsHAlign === 'Center'
                ? (xMin + xMax) / 2
                : d.labelsHAlign === 'Left'
                ? xMin - 6
                : xMax + 6;
            const showBg = d.showBackground ?? ((d.fillOpacity ?? 0.2) > 0);
            return (
              <g
                key={d.id}
                opacity={d.lineOpacity ?? 1}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
                onPointerDown={(e) => startHandleDrag(e, d, 'body')}
              >
                {showBg && (
                  <rect
                    x={xMin}
                    y={Math.min(s1.y, s2.y)}
                    width={Math.max(20, xMax - xMin)}
                    height={Math.max(10, Math.abs(s2.y - s1.y))}
                    fill={d.fillColor || d.color || '#2962ff'}
                    fillOpacity={d.fillOpacity ?? 0.16}
                  />
                )}
                {(d.showTrendLine ?? true) && (
                  <line
                    x1={s1.x}
                    y1={s1.y}
                    x2={s2.x}
                    y2={s2.y}
                    stroke={d.useCustomColor && d.color ? d.color : (d.trendLineColor || '#787b86')}
                    strokeWidth={1.5}
                    strokeDasharray={trendDash}
                  />
                )}
                {levels.map((lvl) => {
                  const effLvl = d.reverse ? 1 - lvl : lvl;
                  const y = s2.y + (s1.y - s2.y) * effLvl;
                  const lvlPrice = p2Val + (p1Val - p2Val) * effLvl;
                  const col = getFibCol(lvl);
                  const lvlText = d.levelsMode === 'Percent' ? `${(lvl * 100).toFixed(1)}%` : `${lvl}`;
                  const labelStr =
                    (d.showLevels ?? true) && (d.showPrices ?? true)
                      ? `${lvlText} (${lvlPrice.toFixed(5)})`
                      : (d.showLevels ?? true)
                      ? lvlText
                      : (d.showPrices ?? true)
                      ? `${lvlPrice.toFixed(5)}`
                      : '';
                  return (
                    <g key={lvl}>
                      <line x1={xMin} y1={y} x2={xMax} y2={y} stroke={col} strokeWidth={d.lineWidth || 1.5} strokeDasharray={dash} />
                      {labelStr && (
                        <text x={labelX} y={y + 3} textAnchor={labelAnchor} fill={col} fontSize={fSize} fontFamily="monospace" fontWeight="bold">
                          {labelStr}
                        </text>
                      )}
                    </g>
                  );
                })}
                {selectedId === d.id && (
                  <>
                    <circle cx={s1.x} cy={s1.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="crosshair" onPointerDown={(e) => startHandleDrag(e, d, 'p1')} />
                    <circle cx={s2.x} cy={s2.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="crosshair" onPointerDown={(e) => startHandleDrag(e, d, 'p2')} />
                  </>
                )}
              </g>
            );
          }

          if ((d.type === 'long_position' || d.type === 'short_position' || d.type === 'long' || d.type === 'short') && s1 && s2) {
            const isLong = d.type === 'long_position' || d.type === 'long';
            const entryP = d.entry ?? d.p1?.price ?? 0;
            const tpP = d.tp ?? d.p2?.price ?? entryP;
            const slP = d.sl ?? d.slPrice ?? entryP;
            const slY =
              seriesRef.current && slP != null
                ? seriesRef.current.priceToCoordinate(slP) ?? s1.y + (isLong ? 40 : -40)
                : s1.y + (isLong ? 40 : -40);
            const w = Math.max(90, Math.abs(s2.x - s1.x));
            const tpCol = d.tpColor || '#089981';
            const slCol = d.slColor || '#f23645';
            const tpOp = d.tpOpacity ?? 0.2;
            const slOp = d.slOpacity ?? 0.2;
            const txtCol = d.textColor || '#ffffff';
            const fSize = d.fontSize || 11;
            const rr = (Math.abs(tpP - entryP) / Math.max(0.000001, Math.abs(entryP - slP))).toFixed(2);
            const qty = Math.round(((d.accountSize ?? 1000) * ((d.riskValue ?? 25) / 100)) / Math.max(0.0001, Math.abs(entryP - slP)));
            const showLabels = d.showPriceLabels ?? true;
            return (
              <g
                key={d.id}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
              >
                {/* Profit Zone */}
                <rect
                  x={s1.x}
                  y={Math.min(s1.y, s2.y)}
                  width={w}
                  height={Math.max(10, Math.abs(s2.y - s1.y))}
                  fill={tpCol}
                  fillOpacity={tpOp}
                  stroke={tpCol}
                  strokeWidth={d.lineWidth ?? 1}
                />
                {/* Stop Zone */}
                <rect
                  x={s1.x}
                  y={Math.min(s1.y, slY)}
                  width={w}
                  height={Math.max(10, Math.abs(slY - s1.y))}
                  fill={slCol}
                  fillOpacity={slOp}
                  stroke={slCol}
                  strokeWidth={d.lineWidth ?? 1}
                />
                {/* Entry border & diagonal */}
                <line x1={s1.x} y1={s1.y} x2={s1.x + w} y2={s1.y} stroke={d.color || '#787b86'} strokeWidth={d.lineWidth ?? 1.5} />
                <line x1={s1.x} y1={s1.y} x2={s1.x + w} y2={s2.y} stroke="#94a3b8" strokeWidth={1} strokeDasharray="4,4" />
                {showLabels && (
                  <>
                    <text
                      x={s1.x + 6}
                      y={isLong ? s2.y + fSize + 2 : s2.y - 5}
                      fill={txtCol}
                      opacity={d.textOpacity ?? 1}
                      fontSize={fSize}
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      {d.compactStats ? `TP: ${tpP.toFixed(5)}` : `Target: ${tpP.toFixed(5)}`}
                    </text>
                    <text
                      x={s1.x + 6}
                      y={s1.y - 5}
                      fill={txtCol}
                      opacity={d.textOpacity ?? 1}
                      fontSize={fSize}
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      {d.compactStats ? `R:R ${rr}` : `R:R ${rr} · Qty: ${qty}`}
                    </text>
                    <text
                      x={s1.x + 6}
                      y={isLong ? slY - 5 : slY + fSize + 2}
                      fill={txtCol}
                      opacity={d.textOpacity ?? 1}
                      fontSize={fSize}
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      {d.compactStats ? `SL: ${slP.toFixed(5)}` : `Stop: ${slP.toFixed(5)}`}
                    </text>
                  </>
                )}
              </g>
            );
          }

          const advNode = renderAdvancedDrawing({
            d: d.type === 'anchored_vwap'
              ? {
                  ...d,
                  _coordFn: (t, pr) => {
                    if (!chartRef.current || !seriesRef.current) return null;
                    const x = chartRef.current.timeScale().timeToCoordinate(t);
                    const y = seriesRef.current.priceToCoordinate(pr);
                    return x != null && y != null ? { x, y } : null;
                  },
                }
              : d,
            p1: s1,
            p2: s2,
            candles,
            isSelected: selectedId === d.id,
            onClick: (e) => handleDrawingClick(d, e),
            dragHandlers: { onPointerDown: (e) => startHandleDrag(e, d, 'body') },
          });
          if (advNode) {
            return (
              <g key={d.id}>
                {advNode}
                {selectedId === d.id && s1 && (
                  <circle cx={s1.x} cy={s1.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="crosshair" onPointerDown={(e) => startHandleDrag(e, d, 'p1')} />
                )}
                {selectedId === d.id && s2 && (
                  <circle cx={s2.x} cy={s2.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="crosshair" onPointerDown={(e) => startHandleDrag(e, d, 'p2')} />
                )}
              </g>
            );
          }

          if (s1 && s2) {
            const lCol = d.color || '#2962ff';
            const lDash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
            const dx = s2.x - s1.x;
            const dy = s2.y - s1.y;
            const extMode = d.type === 'ray' ? 'right' : d.type === 'extended_line' ? 'both' : (d.extend || 'none');
            const scaleLeft = (extMode === 'left' || extMode === 'both') && dx !== 0 ? 1200 / Math.max(10, Math.hypot(dx, dy)) : 0;
            const scaleRight = (extMode === 'right' || extMode === 'both') && dx !== 0 ? 1200 / Math.max(10, Math.hypot(dx, dy)) : 0;
            const x1Eff = s1.x - dx * scaleLeft;
            const y1Eff = s1.y - dy * scaleLeft;
            const x2Eff = s2.x + dx * scaleRight;
            const y2Eff = s2.y + dy * scaleRight;
            const midX = (s1.x + s2.x) / 2;
            const midY = (s1.y + s2.y) / 2;
            const p1Val = Number(d.price ?? d.p1?.price) || 0;
            const p2Val = Number(d.price2 ?? d.p2?.price) || p1Val;
            const diffP = p2Val - p1Val;
            const pctP = p1Val !== 0 ? ((diffP / p1Val) * 100).toFixed(2) : '0.00';
            const showStats = (d.lineStats && d.lineStats !== 'Hidden') || d.type === 'info_line';
            const statsX = d.lineStatsPos === 'Left' ? s1.x : d.lineStatsPos === 'Center' ? midX : s2.x;
            const statsY = d.lineStatsPos === 'Left' ? s1.y : d.lineStatsPos === 'Center' ? midY : s2.y;
            const markerId = `arrow-${d.id}`;
            const hasRightArrow = d.lineEndRight === 'arrow' || d.type === 'arrow';
            const hasLeftArrow = d.lineEndLeft === 'arrow';
            const lineTextLayout = computeLineTextCutout({
              x1: s1.x,
              y1: s1.y,
              x2: s2.x,
              y2: s2.y,
              text: d.text,
              textVAlign: d.textVAlign || 'Middle',
              textHAlign: d.textHAlign || 'Center',
              fontSize: d.fontSize || 16,
              maskId: `cdo-line-mask-${d.id}`,
            });
            return (
              <g
                key={d.id}
                opacity={d.lineOpacity ?? 1}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
                onPointerDown={(e) => startHandleDrag(e, d, 'body')}
              >
                <LineCutoutMask layout={lineTextLayout} />
                {(hasRightArrow || hasLeftArrow) && (
                  <defs>
                    <marker id={markerId} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto-start-reverse">
                      <path d="M 0 0 L 8 4 L 0 8 z" fill={lCol} />
                    </marker>
                  </defs>
                )}
                <line
                  x1={x1Eff}
                  y1={y1Eff}
                  x2={x2Eff}
                  y2={y2Eff}
                  stroke={lCol}
                  strokeWidth={d.lineWidth ?? 1.5}
                  strokeDasharray={lDash}
                  markerStart={hasLeftArrow ? `url(#${markerId})` : undefined}
                  markerEnd={hasRightArrow ? `url(#${markerId})` : undefined}
                  mask={lineTextLayout?.hasCutout ? `url(#${lineTextLayout.maskId})` : undefined}
                />
                {d.showMiddlePoint && (
                  <circle cx={midX} cy={midY} r={3.5} fill={lCol} stroke="#ffffff" strokeWidth={1} />
                )}
                {d.showPriceLabels && (
                  <>
                    <text x={s1.x + 6} y={s1.y - 6} fill={lCol} fontSize="10" fontFamily="monospace" fontWeight="bold">
                      {p1Val.toFixed(5)}
                    </text>
                    <text x={s2.x + 6} y={s2.y - 6} fill={lCol} fontSize="10" fontFamily="monospace" fontWeight="bold">
                      {p2Val.toFixed(5)}
                    </text>
                  </>
                )}
                {showStats && (
                  <text x={statsX + 8} y={statsY + 14} fill={lCol} fontSize="11" fontFamily="monospace" fontWeight="bold">
                    {diffP >= 0 ? '+' : ''}{diffP.toFixed(5)} ({pctP}%)
                  </text>
                )}
                {d.text && (
                  <LineTextOverlay
                    layout={lineTextLayout}
                    color={d.textColor || '#ffffff'}
                    opacity={d.textOpacity ?? 1}
                    bold={d.textBold}
                    italic={d.textItalic}
                  />
                )}
                {d.type === 'measure' && d.p1?.price && d.p2?.price && (
                  <text x={midX} y={midY - 6} fill="#facc15" fontSize="11" fontWeight="bold">
                    {pctP}%
                  </text>
                )}
                {selectedId === d.id && (
                  <>
                    <circle cx={s1.x} cy={s1.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="crosshair" onPointerDown={(e) => startHandleDrag(e, d, 'p1')} />
                    <circle cx={s2.x} cy={s2.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="crosshair" onPointerDown={(e) => startHandleDrag(e, d, 'p2')} />
                  </>
                )}
              </g>
            );
          }

          return null;
        })}

      {/* Demonstration Laser Pointer */}
      {cursorMode === 'demonstration' && laserPos && (
        <g className="pointer-events-none">
          <circle cx={laserPos.x} cy={laserPos.y} r={10} fill="rgba(239, 68, 68, 0.25)" />
          <circle cx={laserPos.x} cy={laserPos.y} r={4.5} fill="#ef4444" stroke="#ffffff" strokeWidth={1.2} />
        </g>
      )}

      {/* Live brush preview */}
      {isBrushing && brushPoints.length > 1 && (
        <path
          d={brushPoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')}
          fill="none"
          stroke={activeTool === 'highlighter' ? 'rgba(250, 204, 21, 0.45)' : '#38bdf8'}
          strokeWidth={activeTool === 'highlighter' ? 12 : 2.5}
        />
      )}

      {lockVerticalCursor && lockedCursorTime != null && chartRef.current && (() => {
        const vx = chartRef.current.timeScale().timeToCoordinate(lockedCursorTime);
        if (vx == null) return null;
        return (
          <line
            x1={vx}
            y1={0}
            x2={vx}
            y2="100%"
            stroke="#3b82f6"
            strokeWidth={1.25}
            strokeDasharray="4,4"
            className="pointer-events-none"
          />
        );
      })()}
      </svg>

      {/* Inline on-chart text editor at exact placement point */}
      {(() => {
        if (!editingTextId) return null;
        const ed = drawings.find((d) => d.id === editingTextId);
        if (!ed || !TEXT_TOOL_TYPES.includes(ed.type)) return null;
        const pos = ed.anchored && ed.screenX != null && ed.screenY != null ? { x: ed.screenX, y: ed.screenY } : toScreen(ed.p1);
        if (!pos) return null;
        const fSize = Number(ed.fontSize) || 14;
        const commitInlineText = () => {
          const finalTxt = (editingTextDraft || '').trim() ? editingTextDraft : 'Text';
          setDrawings((prev) =>
            prev.map((item) => (item.id === editingTextId ? { ...item, text: finalTxt } : item))
          );
          setEditingTextId(null);
        };
        return (
          <textarea
            autoFocus
            rows={2}
            value={editingTextDraft}
            placeholder="Tapez votre texte..."
            onChange={(e) => {
              const val = e.target.value;
              setEditingTextDraft(val);
              setDrawings((prev) =>
                prev.map((item) => (item.id === editingTextId ? { ...item, text: val } : item))
              );
            }}
            onBlur={commitInlineText}
            onKeyDown={(e) => {
              if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
                e.preventDefault();
                commitInlineText();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute z-40 min-w-[160px] max-w-[340px] rounded-lg border-2 border-blue-500 px-2.5 py-1.5 shadow-2xl focus:outline-none resize"
            style={{
              left: `${Math.max(8, pos.x - 6)}px`,
              top: `${Math.max(8, pos.y - fSize - 4)}px`,
              color: ed.textColor || ed.color || '#f8fafc',
              opacity: ed.textOpacity ?? 1,
              fontSize: `${fSize}px`,
              fontWeight: ed.textBold || ed.isBold ? 'bold' : 'normal',
              fontStyle: ed.textItalic ? 'italic' : 'normal',
              backgroundColor: ed.showBg ? (ed.bgColor || ed.fillColor || '#1e293b') : 'rgba(15, 23, 42, 0.92)',
              whiteSpace: ed.textWrap ? 'pre-wrap' : 'pre',
            }}
          />
        );
      })()}
    </>
  );
}
