import { useState, useRef, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import TradingViewDrawingToolbar, { isDrawingVisibleOnTimeframe } from './TradingViewDrawingToolbar.jsx';
import { renderAdvancedDrawing, ADVANCED_1PT_TOOLS, MULTI_POINT_PATTERNS } from './SharedAdvancedDrawings.jsx';
import {
  computeLineTextCutout,
  LineCutoutMask,
  LineTextOverlay,
  computeRectTextPos,
  getStretchCursor,
  attachChartSyncPrimitive,
  simulatePositionExecution,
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
  const dragProxyRef = useRef(null);
  const proxyLineRef = useRef(null);
  const proxyRectRef = useRef(null);
  const proxyPosTpRef = useRef(null);
  const proxyPosSlRef = useRef(null);
  const proxyPosEntryRef = useRef(null);
  const proxyHandlesRef = useRef([]);
  const proxyFibRefs = useRef([]);
  const activeCleanupDragRef = useRef(null);
  const lastDragClientRef = useRef(null);
  const lastFinishTimeRef = useRef(0);
  const multiPointRef = useRef(null);
  const multiPointCleanupRef = useRef(null);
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
        const rawSpan = tHi > tLo ? tHi - tLo : tfSec;
        const effSpan = rawSpan > tfSec * 2 ? tfSec : rawSpan;
        timeRaw = tLo + (logical - lo) * effSpan;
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
      let x = null;
      if (candles.length > 0 && Number.isFinite(sec)) {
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
          const rawSpan = tHi > tLo ? tHi - tLo : tfSec;
          const effSpan = rawSpan > tfSec * 2 ? tfSec : rawSpan;
          const frac = Math.max(0, Math.min(1, (sec - tLo) / effSpan));
          x = ts.logicalToCoordinate(lo + frac);
        }
      } else if (Number.isInteger(sec)) {
        x = ts.timeToCoordinate(sec);
      }
      if (x != null && !isNaN(x)) return { x, y };
    }
    return { x: pt.x ?? 0, y: pt.y ?? 0 };
  }, [candles, chartRef, seriesRef]);

  // Zero-frame-lag viewport sync welded to Lightweight Charts' internal paint tick
  useEffect(() => {
    let cleanup = null;
    let pollId = null;

    const attach = () => {
      const chart = chartRef.current;
      const series = seriesRef.current;
      const host = svgRef.current?.parentElement;
      if (!chart || !host) return false;

      const onChartClick = (param) => {
        if (activeTool === 'none' && !dragStateRef.current) {
          setSelectedId(null);
          setEditingTextId(null);
        }
        if (lockVerticalCursor && param?.time) {
          setLockedCursorTime(typeof param.time === 'number' ? param.time : null);
        }
      };

      chart.subscribeClick(onChartClick);
      const detachSync = attachChartSyncPrimitive({
        chart,
        series,
        container: host,
        getSignature: () => {
          const ts = chart.timeScale();
          const lr = ts.getVisibleLogicalRange?.();
          const refP = candles[candles.length - 1]?.close || 1;
          const p1Y = series ? series.priceToCoordinate(refP) : 0;
          const p2Y = series ? series.priceToCoordinate(refP * 1.05) : 0;
          return `${lr?.from?.toFixed(4) ?? ''}|${lr?.to?.toFixed(4) ?? ''}|${p1Y?.toFixed(2) ?? ''}|${p2Y?.toFixed(2) ?? ''}|${host.clientWidth}x${host.clientHeight}|${candles.length}`;
        },
        onSync: () => setRenderTick((t) => (t + 1) % 1000000),
      });

      cleanup = () => {
        detachSync();
        try {
          chart.unsubscribeClick(onChartClick);
        } catch {}
      };
      return true;
    };

    if (!attach()) {
      pollId = window.setInterval(() => {
        if (attach()) {
          window.clearInterval(pollId);
          pollId = null;
        }
      }, 50);
    }

    return () => {
      if (pollId != null) window.clearInterval(pollId);
      cleanup?.();
    };
  }, [chartRef, seriesRef, candles, timeframe, activeTool, lockVerticalCursor, setSelectedId]);

  const hideProxy = useCallback(() => {
    if (dragProxyRef.current) dragProxyRef.current.style.display = 'none';
    if (svgRef.current) {
      svgRef.current.querySelectorAll('[data-hidden-by-drag="true"]').forEach((el) => {
        el.style.visibility = '';
        el.removeAttribute('data-hidden-by-drag');
      });
    }
  }, []);

  const commitDragCoords = useCallback((clientX, clientY) => {
    const ds = dragStateRef.current;
    if (!ds || !svgRef.current) return;
    const xUse = clientX ?? lastDragClientRef.current?.clientX;
    const yUse = clientY ?? lastDragClientRef.current?.clientY;
    if (xUse == null || yUse == null) return;
    const coords = getChartCoords(xUse, yUse);
    if (!coords || coords.price == null) return;

    setDrawings((prev) =>
      prev.map((d) => {
        if (d.id !== ds.id) return d;
        const init = ds.initial || d;
        const h = ds.handle;

        if (d.type === 'long_position' || d.type === 'short_position' || d.type === 'long' || d.type === 'short') {
          const isLong = d.type === 'long_position' || d.type === 'long';
          const pVal = coords.price;
          const setTopPrice = (v) => (isLong ? { tp: v, p2: { ...(d.p2 || coords), price: v } } : { sl: v, slPrice: v });
          const setBotPrice = (v) => (isLong ? { sl: v, slPrice: v } : { tp: v, p2: { ...(d.p2 || coords), price: v } });
          if (h === 'top' || (h === 'tp' && isLong) || (h === 'sl' && !isLong)) return { ...d, ...setTopPrice(pVal) };
          if (h === 'bottom' || (h === 'sl' && isLong) || (h === 'tp' && !isLong)) return { ...d, ...setBotPrice(pVal) };
          if (h === 'left') return { ...d, p1: { ...(d.p1 || coords), time: coords.time, x: coords.x }, time: coords.time };
          if (h === 'right') return { ...d, p2: { ...(d.p2 || coords), time: coords.time, x: coords.x } };
          if (h === 'tl') return { ...d, p1: { ...(d.p1 || coords), time: coords.time, x: coords.x }, time: coords.time, ...setTopPrice(pVal) };
          if (h === 'tr') return { ...d, p2: { ...(d.p2 || coords), time: coords.time, x: coords.x }, ...setTopPrice(pVal) };
          if (h === 'bl') return { ...d, p1: { ...(d.p1 || coords), time: coords.time, x: coords.x }, time: coords.time, ...setBotPrice(pVal) };
          if (h === 'br') return { ...d, p2: { ...(d.p2 || coords), time: coords.time, x: coords.x }, ...setBotPrice(pVal) };
          if (h === 'entry') return { ...d, entry: pVal, price: pVal, p1: { ...(d.p1 || coords), price: pVal } };
        }

        if (h && h.startsWith('pt_') && Array.isArray(init.points)) {
          const ptIdx = Number(h.slice(3));
          const nextPts = init.points.map((p, idx) =>
            idx === ptIdx ? { time: coords.time ?? p.time, price: coords.price } : p
          );
          const firstPt = nextPts[0];
          const lastPt = nextPts[nextPts.length - 1];
          return {
            ...d,
            points: nextPts,
            p1: firstPt ? { ...firstPt } : d.p1,
            p2: lastPt ? { ...lastPt } : d.p2,
            time: firstPt?.time ?? d.time,
            price: firstPt?.price ?? d.price,
            price2: lastPt?.price ?? d.price2,
          };
        }
        if (h === 'p1') return { ...d, p1: coords, time: coords.time, price: coords.price };
        if (h === 'p2') return { ...d, p2: coords, price2: coords.price };
        if (h === 'tr' && d.p1 && d.p2) {
          return { ...d, p1: { ...d.p1, price: coords.price }, p2: { ...d.p2, time: coords.time, x: coords.x }, price: coords.price };
        }
        if (h === 'bl' && d.p1 && d.p2) {
          return { ...d, p1: { ...d.p1, time: coords.time, x: coords.x }, p2: { ...d.p2, price: coords.price }, price2: coords.price };
        }
        if (h === 'left' && d.p1 && d.p2) {
          const t1 = Number(init.p1?.time ?? 0);
          const t2 = Number(init.p2?.time ?? 0);
          return t1 <= t2
            ? { ...d, p1: { ...d.p1, time: coords.time, x: coords.x }, time: coords.time }
            : { ...d, p2: { ...d.p2, time: coords.time, x: coords.x } };
        }
        if (h === 'right' && d.p1 && d.p2) {
          const t1 = Number(init.p1?.time ?? 0);
          const t2 = Number(init.p2?.time ?? 0);
          return t2 >= t1
            ? { ...d, p2: { ...d.p2, time: coords.time, x: coords.x } }
            : { ...d, p1: { ...d.p1, time: coords.time, x: coords.x }, time: coords.time };
        }
        if (h === 'top' && d.p1 && d.p2) {
          return Number(init.p1?.price) >= Number(init.p2?.price)
            ? { ...d, p1: { ...d.p1, price: coords.price }, price: coords.price }
            : { ...d, p2: { ...d.p2, price: coords.price }, price2: coords.price };
        }
        if (h === 'bottom' && d.p1 && d.p2) {
          return Number(init.p1?.price) <= Number(init.p2?.price)
            ? { ...d, p1: { ...d.p1, price: coords.price }, price: coords.price }
            : { ...d, p2: { ...d.p2, price: coords.price }, price2: coords.price };
        }
        if (h === 'body' && init) {
          const startCoords = getChartCoords(ds.startX, ds.startY);
          if (!startCoords) return d;
          const dP = (coords.price || 0) - (startCoords.price || 0);
          const dT = coords.time != null && startCoords.time != null ? coords.time - startCoords.time : 0;
          const next = { ...d };
          if (init.p1) next.p1 = { ...init.p1, price: (init.p1.price ?? 0) + dP, time: (init.p1.time ?? 0) + dT };
          if (init.p2) next.p2 = { ...init.p2, price: (init.p2.price ?? 0) + dP, time: (init.p2.time ?? 0) + dT };
          if (Array.isArray(init.points)) {
            next.points = init.points.map((pt) => ({
              time: (pt.time ?? 0) + dT,
              price: (pt.price ?? 0) + dP,
            }));
          }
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

  const beginDragSession = useCallback((ds) => {
    activeCleanupDragRef.current?.();
    activeCleanupDragRef.current = null;
    lastDragClientRef.current = null;

    const svg = svgRef.current;
    if (!ds || !svg || !dragProxyRef.current) return;

    const init = ds.initial || {};
    const rect0 = svg.getBoundingClientRect();
    const startPx = ds.startX - rect0.left;
    const startPy = ds.startY - rect0.top;
    const base1 = init.p1 ? toScreen(init.p1) : null;
    const base2 = init.p2 ? toScreen(init.p2) : base1;

    const isPos = ['long_position', 'short_position', 'long', 'short'].includes(init.type);
    let posBase = null;
    if (isPos && base1) {
      const tpP = init.tp ?? init.p2?.price ?? base1.y;
      const slP = init.sl ?? init.slPrice ?? base1.y;
      const tpY0 = seriesRef.current?.priceToCoordinate(tpP) ?? base2?.y ?? base1.y - 40;
      const slY0 = seriesRef.current?.priceToCoordinate(slP) ?? base1.y + 40;
      const bw = base2 && Math.abs(base2.x - base1.x) > 30 ? Math.abs(base2.x - base1.x) : 140;
      posBase = { sx: base1.x, ex: base1.x + bw, ey: base1.y, tpY: tpY0, slY: slY0 };
    }

    const hideEl = (el) => { if (el) el.style.display = 'none'; };
    const showEl = (el) => { if (el) el.style.display = ''; };

    let staticHidden = false;
    const ensureStaticHidden = () => {
      if (staticHidden || !svgRef.current) return;
      const target = svgRef.current.querySelector(`[data-drawing-id="${ds.id}"]`);
      if (target) {
        target.style.visibility = 'hidden';
        target.setAttribute('data-hidden-by-drag', 'true');
      }
      staticHidden = true;
    };
    if (ds.fromPlacement) ensureStaticHidden();

    const setHandle = (idx, x, y) => {
      const el = proxyHandlesRef.current[idx];
      if (!el) return;
      el.style.display = '';
      el.setAttribute('cx', String(x));
      el.setAttribute('cy', String(y));
    };

    const drawImperativeFrame = (clientX, clientY) => {
      const curRect = svg.getBoundingClientRect();
      let px = clientX - curRect.left;
      let py = Math.max(0, Math.min(curRect.height, clientY - curRect.top));

      if (magnetMode !== 'off') {
        const snapped = getChartCoords(clientX, clientY);
        if (snapped && snapped.price != null) {
          const sp = toScreen(snapped);
          if (sp) {
            px = sp.x;
            py = sp.y;
          }
        }
      }

      dragProxyRef.current.style.display = '';
      hideEl(proxyLineRef.current);
      hideEl(proxyRectRef.current);
      hideEl(proxyPosTpRef.current);
      hideEl(proxyPosSlRef.current);
      hideEl(proxyPosEntryRef.current);
      proxyHandlesRef.current.forEach(hideEl);
      proxyFibRefs.current.forEach(hideEl);

      if (isPos && posBase) {
        const isLong = init.type === 'long_position' || init.type === 'long';
        let { sx, ex, ey } = posBase;
        let topY = isLong ? posBase.tpY : posBase.slY;
        let botY = isLong ? posBase.slY : posBase.tpY;
        const h = ds.handle;
        if (h === 'top' || (h === 'tp' && isLong) || (h === 'sl' && !isLong)) topY = py;
        else if (h === 'bottom' || (h === 'sl' && isLong) || (h === 'tp' && !isLong)) botY = py;
        else if (h === 'left') sx = Math.min(ex - 30, px);
        else if (h === 'right') ex = Math.max(sx + 30, px);
        else if (h === 'tl') { sx = Math.min(ex - 30, px); topY = py; }
        else if (h === 'tr') { ex = Math.max(sx + 30, px); topY = py; }
        else if (h === 'bl') { sx = Math.min(ex - 30, px); botY = py; }
        else if (h === 'br') { ex = Math.max(sx + 30, px); botY = py; }
        else if (h === 'entry') ey = py;
        else if (h === 'body') {
          const dx = px - startPx;
          const dy = py - startPy;
          sx += dx; ex += dx; ey += dy; topY += dy; botY += dy;
        }
        const bw = Math.max(30, ex - sx);
        const midX = sx + bw / 2;
        const tpR = isLong ? { y: Math.min(topY, ey), h: Math.max(1, ey - topY) } : { y: Math.min(ey, botY), h: Math.max(1, botY - ey) };
        const slR = isLong ? { y: Math.min(ey, botY), h: Math.max(1, botY - ey) } : { y: Math.min(topY, ey), h: Math.max(1, ey - topY) };

        showEl(proxyPosTpRef.current);
        proxyPosTpRef.current.setAttribute('x', String(sx));
        proxyPosTpRef.current.setAttribute('y', String(tpR.y));
        proxyPosTpRef.current.setAttribute('width', String(bw));
        proxyPosTpRef.current.setAttribute('height', String(tpR.h));
        showEl(proxyPosSlRef.current);
        proxyPosSlRef.current.setAttribute('x', String(sx));
        proxyPosSlRef.current.setAttribute('y', String(slR.y));
        proxyPosSlRef.current.setAttribute('width', String(bw));
        proxyPosSlRef.current.setAttribute('height', String(slR.h));
        showEl(proxyPosEntryRef.current);
        proxyPosEntryRef.current.setAttribute('x1', String(sx));
        proxyPosEntryRef.current.setAttribute('y1', String(ey));
        proxyPosEntryRef.current.setAttribute('x2', String(ex));
        proxyPosEntryRef.current.setAttribute('y2', String(ey));

        setHandle(0, sx, topY);
        setHandle(1, midX, topY);
        setHandle(2, ex, topY);
        setHandle(3, sx, ey);
        setHandle(4, ex, ey);
        setHandle(5, sx, botY);
        setHandle(6, midX, botY);
        setHandle(7, ex, botY);
        return;
      }

      if (ds.handle?.startsWith('pt_') && Array.isArray(init.points)) {
        const ptIdx = Number(ds.handle.slice(3));
        const col = init.color || '#3b82f6';
        const lw = String(init.lineWidth || 2);
        const prevSc = ptIdx > 0 ? toScreen(init.points[ptIdx - 1]) : null;
        const nextSc = ptIdx < init.points.length - 1 ? toScreen(init.points[ptIdx + 1]) : null;
        if (prevSc && proxyLineRef.current) {
          showEl(proxyLineRef.current);
          proxyLineRef.current.setAttribute('x1', String(prevSc.x));
          proxyLineRef.current.setAttribute('y1', String(prevSc.y));
          proxyLineRef.current.setAttribute('x2', String(px));
          proxyLineRef.current.setAttribute('y2', String(py));
          proxyLineRef.current.setAttribute('stroke', col);
          proxyLineRef.current.setAttribute('stroke-width', lw);
        }
        if (nextSc && proxyFibRefs.current[0]) {
          const nxtEl = proxyFibRefs.current[0];
          showEl(nxtEl);
          nxtEl.setAttribute('x1', String(px));
          nxtEl.setAttribute('y1', String(py));
          nxtEl.setAttribute('x2', String(nextSc.x));
          nxtEl.setAttribute('y2', String(nextSc.y));
          nxtEl.setAttribute('stroke', col);
          nxtEl.setAttribute('stroke-width', lw);
        }
        setHandle(0, px, py);
        return;
      }

      if (!base1 || !base2) return;
      let p1 = { ...base1 };
      let p2 = { ...base2 };
      const h = ds.handle;
      if (h === 'p1') p1 = { x: px, y: py };
      else if (h === 'p2') p2 = { x: px, y: py };
      else if (h === 'tr') { p1 = { x: base1.x, y: py }; p2 = { x: px, y: base2.y }; }
      else if (h === 'bl') { p1 = { x: px, y: base1.y }; p2 = { x: base2.x, y: py }; }
      else if (h === 'left') p1 = { x: px, y: base1.y };
      else if (h === 'right') p2 = { x: px, y: base2.y };
      else if (h === 'top') {
        if (base1.y <= base2.y) p1 = { x: base1.x, y: py };
        else p2 = { x: base2.x, y: py };
      } else if (h === 'bottom') {
        if (base1.y >= base2.y) p1 = { x: base1.x, y: py };
        else p2 = { x: base2.x, y: py };
      } else if (h === 'body') {
        const dx = px - startPx;
        const dy = py - startPy;
        p1 = { x: base1.x + dx, y: base1.y + dy };
        p2 = { x: base2.x + dx, y: base2.y + dy };
      }

      const col = init.color || '#3b82f6';
      const lw = String(init.lineWidth || 2);
      const isBox = ['rectangle', 'rotated_rectangle', 'fibonacci'].includes(init.type);
      if (isBox) {
        const rx = Math.min(p1.x, p2.x);
        const ry = Math.min(p1.y, p2.y);
        const rw = Math.max(2, Math.abs(p2.x - p1.x));
        const rh = Math.max(2, Math.abs(p2.y - p1.y));
        showEl(proxyRectRef.current);
        proxyRectRef.current.setAttribute('x', String(rx));
        proxyRectRef.current.setAttribute('y', String(ry));
        proxyRectRef.current.setAttribute('width', String(rw));
        proxyRectRef.current.setAttribute('height', String(rh));
        proxyRectRef.current.setAttribute('stroke', col);
        proxyRectRef.current.setAttribute('fill', init.fillColor || col);

        if (init.type === 'fibonacci') {
          const lvls = init.fibLevels || [0, 0.5, 0.618, 0.786, 1];
          lvls.slice(0, 7).forEach((lvl, idx) => {
            const lineEl = proxyFibRefs.current[idx];
            if (!lineEl) return;
            const yLvl = init.reverse ? p1.y + (p2.y - p1.y) * lvl : p2.y + (p1.y - p2.y) * lvl;
            showEl(lineEl);
            lineEl.setAttribute('x1', String(rx));
            lineEl.setAttribute('y1', String(yLvl));
            lineEl.setAttribute('x2', String(rx + rw));
            lineEl.setAttribute('y2', String(yLvl));
          });
        }
      }

      if (!isBox || init.type === 'fibonacci') {
        showEl(proxyLineRef.current);
        proxyLineRef.current.setAttribute('x1', String(p1.x));
        proxyLineRef.current.setAttribute('y1', String(p1.y));
        proxyLineRef.current.setAttribute('x2', String(p2.x));
        proxyLineRef.current.setAttribute('y2', String(p2.y));
        proxyLineRef.current.setAttribute('stroke', init.type === 'fibonacci' ? (init.trendLineColor || '#787b86') : col);
        proxyLineRef.current.setAttribute('stroke-width', lw);
      }

      setHandle(0, p1.x, p1.y);
      setHandle(1, p2.x, p2.y);

      if (init.type === 'rectangle' || init.type === 'rotated_rectangle') {
        setHandle(2, p2.x, p1.y);
        setHandle(3, p1.x, p2.y);
        setHandle(4, (p1.x + p2.x) / 2, Math.min(p1.y, p2.y));
        setHandle(5, (p1.x + p2.x) / 2, Math.max(p1.y, p2.y));
      }
    };

    const onMove = (e) => {
      const curDs = dragStateRef.current;
      if (!curDs || !svgRef.current) return;
      if (!curDs.moved && (Math.abs(e.clientX - curDs.startX) >= 4 || Math.abs(e.clientY - curDs.startY) >= 4)) {
        curDs.moved = true;
      }
      lastDragClientRef.current = { clientX: e.clientX, clientY: e.clientY };
      ensureStaticHidden();
      drawImperativeFrame(e.clientX, e.clientY);
    };

    const cleanup = () => {
      hideProxy();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    const onUp = (e) => {
      const curDs = dragStateRef.current;
      if (curDs?.moved || lastDragClientRef.current) {
        commitDragCoords(e?.clientX, e?.clientY);
      }
      if (curDs?.fromPlacement && !curDs?.moved) return;
      cleanup();
      activeCleanupDragRef.current = null;
      lastDragClientRef.current = null;
      dragStateRef.current = null;
      setDragState(null);
      if (curDs?.fromPlacement) {
        lastFinishTimeRef.current = performance.now();
        if (!keepDrawing) onToolFinished?.();
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    activeCleanupDragRef.current = cleanup;
  }, [hideProxy, magnetMode, getChartCoords, toScreen, seriesRef, commitDragCoords, keepDrawing, onToolFinished]);

  const finishMultiPointPlacement = useCallback((cancelIfShort = false) => {
    const mp = multiPointRef.current;
    multiPointCleanupRef.current?.();
    multiPointCleanupRef.current = null;
    if (!mp) return;
    multiPointRef.current = null;
    setDrawings((prev) => {
      if (cancelIfShort && mp.lockedCount < 2) {
        return prev.filter((item) => item.id !== mp.drawingId);
      }
      return prev.map((item) => {
        if (item.id !== mp.drawingId || !Array.isArray(item.points)) return item;
        const trimmed = item.points.slice(0, Math.min(mp.maxPoints, mp.lockedCount));
        const lastPt = trimmed[trimmed.length - 1] || trimmed[0];
        return {
          ...item,
          points: trimmed,
          p2: lastPt ? { ...lastPt } : item.p2,
          price2: lastPt?.price ?? item.price2,
        };
      });
    });
    lastFinishTimeRef.current = performance.now();
    if (!keepDrawing) onToolFinished?.();
  }, [setDrawings, keepDrawing, onToolFinished]);

  useEffect(() => {
    if (activeTool === 'none' && multiPointRef.current) {
      finishMultiPointPlacement(true);
    }
  }, [activeTool, finishMultiPointPlacement]);

  useEffect(() => {
    return () => {
      activeCleanupDragRef.current?.();
      activeCleanupDragRef.current = null;
      multiPointCleanupRef.current?.();
      multiPointCleanupRef.current = null;
    };
  }, []);

  const handlePointerDown = (e) => {
    if (e.button === 2) {
      if (multiPointRef.current) finishMultiPointPlacement(true);
      return;
    }
    if (dragStateRef.current?.fromPlacement) {
      commitDragCoords(e.clientX, e.clientY);
      hideProxy();
      lastDragClientRef.current = null;
      dragStateRef.current = null;
      setDragState(null);
      lastFinishTimeRef.current = performance.now();
      if (!keepDrawing) onToolFinished?.();
      return;
    }
    if (!multiPointRef.current && performance.now() - lastFinishTimeRef.current < 80) return;
    if (locked) {
      toast('Les dessins sont verrouillés', { icon: '🔒' });
      return;
    }
    const coords = getChartCoords(e.clientX, e.clientY);
    if (!coords) return;

    // Continue active step-by-step Elliott / Harmonic multi-point placement
    if (multiPointRef.current) {
      const mp = multiPointRef.current;
      const nextPt = { time: coords.time, price: coords.price };
      const nextLocked = mp.lockedCount + 1;
      const reachedEnd = nextLocked >= mp.maxPoints;
      setDrawings((prev) =>
        prev.map((item) => {
          if (item.id !== mp.drawingId) return item;
          const pts = Array.isArray(item.points) ? [...item.points] : [{ time: item.time, price: item.price }];
          pts[mp.lockedCount] = nextPt;
          if (!reachedEnd) pts[nextLocked] = nextPt;
          return {
            ...item,
            points: reachedEnd ? pts.slice(0, mp.maxPoints) : pts,
            p2: nextPt,
            price2: nextPt.price,
          };
        })
      );
      mp.lockedCount = nextLocked;
      if (reachedEnd) finishMultiPointPlacement(false);
      return;
    }

    // Start new step-by-step multi-point Elliott / Harmonic placement
    const multiCfg = MULTI_POINT_PATTERNS[activeTool];
    if (multiCfg) {
      const newId = Date.now().toString(36);
      const pt0 = { time: coords.time, price: coords.price };
      const newDrawing = {
        id: newId,
        type: activeTool,
        p1: coords,
        p2: coords,
        time: coords.time,
        price: coords.price,
        price2: coords.price,
        points: [pt0, pt0],
        color: draftStyle.color || (multiCfg.isElliott ? '#60a5fa' : '#3b82f6'),
        lineWidth: draftStyle.lineWidth || 2,
        lineStyle: draftStyle.lineStyle || 'solid',
        fillOpacity: multiCfg.isElliott ? 0 : (draftStyle.fillOpacity ?? 0.16),
      };
      setDrawings((prev) => [...prev, newDrawing]);
      setSelectedId(newId);
      multiPointRef.current = { drawingId: newId, lockedCount: 1, maxPoints: multiCfg.maxPoints, type: activeTool };

      let rafPending = null;
      const onMove = (ev) => {
        if (!multiPointRef.current) return;
        const cx = ev.clientX;
        const cy = ev.clientY;
        if (rafPending) cancelAnimationFrame(rafPending);
        rafPending = requestAnimationFrame(() => {
          rafPending = null;
          const curMp = multiPointRef.current;
          if (!curMp) return;
          const mCoords = getChartCoords(cx, cy);
          if (!mCoords || mCoords.price == null || mCoords.time == null) return;
          const previewPt = { time: mCoords.time, price: mCoords.price };
          setDrawings((prev) =>
            prev.map((item) => {
              if (item.id !== curMp.drawingId) return item;
              const pts = Array.isArray(item.points) ? [...item.points] : [pt0];
              pts[curMp.lockedCount] = previewPt;
              return { ...item, points: pts, p2: mCoords, price2: mCoords.price };
            })
          );
        });
      };
      const onKey = (ev) => {
        if (ev.key === 'Escape') finishMultiPointPlacement(true);
        else if (ev.key === 'Enter') finishMultiPointPlacement(false);
      };
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('keydown', onKey);
      multiPointCleanupRef.current = () => {
        if (rafPending) cancelAnimationFrame(rafPending);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('keydown', onKey);
      };
      return;
    }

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
      const isLong = activeTool === 'long_position';
      const tfSec = candles.length >= 2 ? Math.max(60, Math.min(Number(candles[1].time) - Number(candles[0].time), 86400)) : 3600;
      let slDelta = entry * 0.002;
      if (seriesRef.current && svgRef.current) {
        const rect = svgRef.current.getBoundingClientRect();
        const topP = seriesRef.current.coordinateToPrice(0);
        const botP = seriesRef.current.coordinateToPrice(rect.height);
        if (topP != null && botP != null && Math.abs(topP - botP) > 0) {
          const visSpan = Math.abs(topP - botP);
          const roomDir = isLong ? Math.abs(topP - entry) : Math.abs(entry - botP);
          const targetTpDist = Math.min(visSpan * 0.3, Math.max(visSpan * 0.12, roomDir * 0.72));
          slDelta = targetTpDist / 3;
        }
      }
      const tpVal = isLong ? entry + slDelta * 3 : entry - slDelta * 3;
      const slVal = isLong ? entry - slDelta : entry + slDelta;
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
          p2: { ...coords, time: (coords.time || 0) + tfSec * 18, x: coords.x + 140, price: tpVal },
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
    beginDragSession(nextDrag);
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
    if (multiPointRef.current) {
      handlePointerDown(e);
      return;
    }
    if (dragStateRef.current?.fromPlacement) {
      commitDragCoords(e.clientX, e.clientY);
      hideProxy();
      lastDragClientRef.current = null;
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
    beginDragSession(nextDrag);
  };

  const handleDrawingClick = (d, e) => {
    e.stopPropagation();
    if (dragStateRef.current?.fromPlacement) {
      commitDragCoords(e.clientX, e.clientY);
      hideProxy();
      lastDragClientRef.current = null;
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
          drawings
            .filter((d) => isDrawingVisibleOnTimeframe(d, timeframe))
            .slice()
            .sort((a, b) => {
              if (a.id === selectedId) return 1;
              if (b.id === selectedId) return -1;
              return 0;
            })
            .map((d) => {
          const s1 = toScreen(d.p1);
          const s2 = toScreen(d.p2);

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
                data-drawing-id={d.id}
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
                  stroke="transparent"
                  strokeWidth={16}
                  cursor="ns-resize"
                />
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
                data-drawing-id={d.id}
                opacity={d.lineOpacity ?? 1}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
                onPointerDown={(e) => startHandleDrag(e, d, 'body')}
              >
                <line x1={s1.x} y1={0} x2={s1.x} y2="100%" stroke="transparent" strokeWidth={16} cursor="ew-resize" />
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
                data-drawing-id={d.id}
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
                data-drawing-id={d.id}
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
                {/* Large invisible edge hit strips (14px) so grabbing any border to stretch is effortless */}
                <line x1={rx} y1={ry} x2={rx} y2={ry + rh} stroke="transparent" strokeWidth={14} cursor="ew-resize" onPointerDown={(e) => startHandleDrag(e, d, 'left')} />
                <line x1={rx + rw} y1={ry} x2={rx + rw} y2={ry + rh} stroke="transparent" strokeWidth={14} cursor="ew-resize" onPointerDown={(e) => startHandleDrag(e, d, 'right')} />
                <line x1={rx} y1={ry} x2={rx + rw} y2={ry} stroke="transparent" strokeWidth={14} cursor="ns-resize" onPointerDown={(e) => startHandleDrag(e, d, 'top')} />
                <line x1={rx} y1={ry + rh} x2={rx + rw} y2={ry + rh} stroke="transparent" strokeWidth={14} cursor="ns-resize" onPointerDown={(e) => startHandleDrag(e, d, 'bottom')} />
                {selectedId === d.id && (
                  <>
                    <g cursor="nwse-resize" onPointerDown={(e) => startHandleDrag(e, d, 'p1')}>
                      <circle cx={s1.x} cy={s1.y} r={16} fill="transparent" />
                      <circle cx={s1.x} cy={s1.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                    </g>
                    <g cursor="nwse-resize" onPointerDown={(e) => startHandleDrag(e, d, 'p2')}>
                      <circle cx={s2.x} cy={s2.y} r={16} fill="transparent" />
                      <circle cx={s2.x} cy={s2.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                    </g>
                    <g cursor="nesw-resize" onPointerDown={(e) => startHandleDrag(e, d, 'tr')}>
                      <circle cx={s2.x} cy={s1.y} r={16} fill="transparent" />
                      <circle cx={s2.x} cy={s1.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                    </g>
                    <g cursor="nesw-resize" onPointerDown={(e) => startHandleDrag(e, d, 'bl')}>
                      <circle cx={s1.x} cy={s2.y} r={16} fill="transparent" />
                      <circle cx={s1.x} cy={s2.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                    </g>
                    <g cursor="ns-resize" onPointerDown={(e) => startHandleDrag(e, d, 'top')}>
                      <circle cx={(s1.x + s2.x) / 2} cy={ry} r={16} fill="transparent" />
                      <circle cx={(s1.x + s2.x) / 2} cy={ry} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                    </g>
                    <g cursor="ns-resize" onPointerDown={(e) => startHandleDrag(e, d, 'bottom')}>
                      <circle cx={(s1.x + s2.x) / 2} cy={ry + rh} r={16} fill="transparent" />
                      <circle cx={(s1.x + s2.x) / 2} cy={ry + rh} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                    </g>
                    <g cursor="ew-resize" onPointerDown={(e) => startHandleDrag(e, d, 'left')}>
                      <circle cx={Math.min(s1.x, s2.x)} cy={ry + rh / 2} r={16} fill="transparent" />
                      <circle cx={Math.min(s1.x, s2.x)} cy={ry + rh / 2} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                    </g>
                    <g cursor="ew-resize" onPointerDown={(e) => startHandleDrag(e, d, 'right')}>
                      <circle cx={Math.max(s1.x, s2.x)} cy={ry + rh / 2} r={16} fill="transparent" />
                      <circle cx={Math.max(s1.x, s2.x)} cy={ry + rh / 2} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                    </g>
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
                data-drawing-id={d.id}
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
                    <g cursor={getStretchCursor(s1, s2)} onPointerDown={(e) => startHandleDrag(e, d, 'p1')}>
                      <circle cx={s1.x} cy={s1.y} r={16} fill="transparent" />
                      <circle cx={s1.x} cy={s1.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                    </g>
                    <g cursor={getStretchCursor(s1, s2)} onPointerDown={(e) => startHandleDrag(e, d, 'p2')}>
                      <circle cx={s2.x} cy={s2.y} r={16} fill="transparent" />
                      <circle cx={s2.x} cy={s2.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                    </g>
                  </>
                )}
              </g>
            );
          }

          if ((d.type === 'long_position' || d.type === 'short_position' || d.type === 'long' || d.type === 'short') && s1) {
            const isLong = d.type === 'long_position' || d.type === 'long';
            const entryP = Number(d.entry ?? d.p1?.price ?? 0);
            const tpP = Number(d.tp ?? d.p2?.price ?? entryP);
            const slP = Number(d.sl ?? d.slPrice ?? entryP);
            const ts = chartRef.current?.timeScale();
            const sr = seriesRef.current;
            const tpY = (sr && Number.isFinite(tpP) ? sr.priceToCoordinate(tpP) : null) ?? (s2 ? s2.y : s1.y + (isLong ? -60 : 60));
            const slY = (sr && Number.isFinite(slP) ? sr.priceToCoordinate(slP) : null) ?? (s1.y + (isLong ? 40 : -40));
            const rawRightX = s2 && Math.abs(s2.x - s1.x) > 30 ? Math.max(s1.x + 56, s2.x) : (s1.x + (d.boxW || 160));
            const w = Math.max(56, rawRightX - s1.x);
            const endX = s1.x + w;
            const topY = Math.min(tpY, slY);
            const botY = Math.max(tpY, slY);
            const midY = (topY + botY) / 2;
            const midX = s1.x + w / 2;
            const tpCol = d.tpColor || '#089981';
            const slCol = d.slColor || '#f23645';
            const tpOp = d.tpOpacity ?? 0.22;
            const slOp = d.slOpacity ?? 0.22;
            const txtCol = d.textColor || '#ffffff';
            const fSize = d.fontSize || 11;
            const rr = (Math.abs(tpP - entryP) / Math.max(0.000001, Math.abs(entryP - slP))).toFixed(2);
            const qty = Math.round(((d.accountSize ?? 1000) * ((d.riskValue ?? 25) / 100)) / Math.max(0.0001, Math.abs(entryP - slP)));
            const showLabels = d.showPriceLabels ?? true;
            const isSel = selectedId === d.id;

            // Realistic trade simulation: ONLY activates diagonal/exit tracking once price touches entry!
            const startTime = Number(d.p1?.time ?? 0);
            let endTime = Number(d.p2?.time ?? 0);
            if (!endTime && ts) {
              const tEnd = ts.coordinateToTime(endX);
              if (tEnd != null) endTime = Number(tEnd);
            }
            const curBarTime = candles.length ? Number(candles[candles.length - 1].time) : Infinity;
            const sim = simulatePositionExecution({
              isLong,
              entry: entryP,
              tp: tpP,
              sl: slP,
              startTime,
              endTime,
              candles,
              currentCandleTime: curBarTime,
            });
            const entryPtX = sim.entryTime && ts ? Math.max(s1.x, Math.min(endX, ts.timeToCoordinate(sim.entryTime) ?? s1.x)) : s1.x;
            const trackPtX = sim.entered && sim.trackTime && ts ? Math.max(entryPtX, Math.min(endX, ts.timeToCoordinate(sim.trackTime) ?? endX)) : null;
            const trackPtY = sim.entered && sim.trackPrice != null && sr ? sr.priceToCoordinate(sim.trackPrice) : null;
            const hitTp = sim.hitOutcome === 'tp';
            const hitSl = sim.hitOutcome === 'sl';
            const baseTpOp = Math.max(0.10, Math.min(0.22, tpOp * 0.85));
            const baseSlOp = Math.max(0.10, Math.min(0.22, slOp * 0.85));
            const reachedTpOp = Math.min(0.75, Math.max(0.42, tpOp + 0.28));
            const reachedSlOp = Math.min(0.75, Math.max(0.42, slOp + 0.28));
            const inProfitSide = sim.entered && (isLong ? Number(sim.trackPrice) >= entryP : Number(sim.trackPrice) <= entryP);
            const clampedTpTrackY = trackPtY != null ? (isLong ? Math.max(tpY, Math.min(s1.y, trackPtY)) : Math.min(tpY, Math.max(s1.y, trackPtY))) : s1.y;
            const clampedSlTrackY = trackPtY != null ? (isLong ? Math.min(slY, Math.max(s1.y, trackPtY)) : Math.max(slY, Math.min(s1.y, trackPtY))) : s1.y;
            const reachedW = sim.entered && trackPtX != null ? Math.max(2, trackPtX - entryPtX) : 0;

            return (
              <g
                key={d.id}
                data-drawing-id={d.id}
                className="pointer-events-auto cursor-move"
                onClick={(e) => handleDrawingClick(d, e)}
                onPointerDown={(e) => startHandleDrag(e, d, 'body')}
              >
                {/* Base unreached Profit & Stop Zones (lighter opacity) */}
                <rect
                  x={s1.x}
                  y={Math.min(s1.y, tpY)}
                  width={w}
                  height={Math.max(4, Math.abs(tpY - s1.y))}
                  fill={tpCol}
                  fillOpacity={baseTpOp}
                  stroke={tpCol}
                  strokeWidth={d.lineWidth ?? 1}
                />
                <rect
                  x={s1.x}
                  y={Math.min(s1.y, slY)}
                  width={w}
                  height={Math.max(4, Math.abs(slY - s1.y))}
                  fill={slCol}
                  fillOpacity={baseSlOp}
                  stroke={slCol}
                  strokeWidth={d.lineWidth ?? 1}
                />
                {/* Richer highlight ONLY across exact price region reached by candles */}
                {sim.entered && reachedW > 0 && inProfitSide && Math.abs(clampedTpTrackY - s1.y) >= 1 && (
                  <rect
                    x={entryPtX}
                    y={Math.min(s1.y, clampedTpTrackY)}
                    width={reachedW}
                    height={Math.max(2, Math.abs(clampedTpTrackY - s1.y))}
                    fill={tpCol}
                    fillOpacity={reachedTpOp}
                    pointerEvents="none"
                  />
                )}
                {sim.entered && reachedW > 0 && !inProfitSide && Math.abs(clampedSlTrackY - s1.y) >= 1 && (
                  <rect
                    x={entryPtX}
                    y={Math.min(s1.y, clampedSlTrackY)}
                    width={reachedW}
                    height={Math.max(2, Math.abs(clampedSlTrackY - s1.y))}
                    fill={slCol}
                    fillOpacity={reachedSlOp}
                    pointerEvents="none"
                  />
                )}
                {/* Entry border & realistic execution trace (only drawn AFTER price actually touches entry!) */}
                <line x1={s1.x} y1={s1.y} x2={endX} y2={s1.y} stroke={d.color || '#787b86'} strokeWidth={d.lineWidth ?? 1.5} />
                {sim.entered && trackPtX != null && trackPtY != null && (
                  <>
                    <line
                      x1={entryPtX}
                      y1={s1.y}
                      x2={trackPtX}
                      y2={trackPtY}
                      stroke={hitTp ? '#089981' : hitSl ? '#f23645' : '#94a3b8'}
                      strokeWidth={1.5}
                      strokeDasharray="4,4"
                    />
                    <circle
                      cx={trackPtX}
                      cy={trackPtY}
                      r={3.5}
                      fill={hitTp ? '#089981' : hitSl ? '#f23645' : '#94a3b8'}
                    />
                  </>
                )}
                {showLabels && (
                  <>
                    <text
                      x={s1.x + 6}
                      y={isLong ? tpY + fSize + 3 : tpY - 5}
                      fill={txtCol}
                      opacity={d.textOpacity ?? 1}
                      fontSize={fSize}
                      fontFamily="monospace"
                      fontWeight="bold"
                      style={{ pointerEvents: 'none' }}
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
                      style={{ pointerEvents: 'none' }}
                    >
                      {d.compactStats ? `R:R ${rr}` : `R:R ${rr} · Qty: ${qty}`}
                    </text>
                    <text
                      x={s1.x + 6}
                      y={isLong ? slY - 5 : slY + fSize + 3}
                      fill={txtCol}
                      opacity={d.textOpacity ?? 1}
                      fontSize={fSize}
                      fontFamily="monospace"
                      fontWeight="bold"
                      style={{ pointerEvents: 'none' }}
                    >
                      {d.compactStats ? `SL: ${slP.toFixed(5)}` : `Stop: ${slP.toFixed(5)}`}
                    </text>
                  </>
                )}
                {/* Edge hit strips (16px) so ALL 4 sides + entry bar can be stretched easily even before selecting */}
                <line x1={s1.x} y1={topY} x2={endX} y2={topY} stroke="transparent" strokeWidth={16} cursor="ns-resize" onPointerDown={(e) => startHandleDrag(e, d, 'top')} />
                <line x1={s1.x} y1={botY} x2={endX} y2={botY} stroke="transparent" strokeWidth={16} cursor="ns-resize" onPointerDown={(e) => startHandleDrag(e, d, 'bottom')} />
                <line x1={s1.x} y1={s1.y} x2={endX} y2={s1.y} stroke="transparent" strokeWidth={14} cursor="ns-resize" onPointerDown={(e) => startHandleDrag(e, d, 'entry')} />
                <line x1={s1.x} y1={topY} x2={s1.x} y2={botY} stroke="transparent" strokeWidth={16} cursor="ew-resize" onPointerDown={(e) => startHandleDrag(e, d, 'left')} />
                <line x1={endX} y1={topY} x2={endX} y2={botY} stroke="transparent" strokeWidth={16} cursor="ew-resize" onPointerDown={(e) => startHandleDrag(e, d, 'right')} />
                {/* 8 Perimeter stretch handles (corners + edge midpoints) + Entry handle when selected */}
                {isSel && (
                  <>
                    {[
                      { key: 'tl', x: s1.x, y: topY, cur: 'nwse-resize', col: isLong ? tpCol : slCol },
                      { key: 'top', x: midX, y: topY, cur: 'ns-resize', col: isLong ? tpCol : slCol },
                      { key: 'tr', x: endX, y: topY, cur: 'nesw-resize', col: isLong ? tpCol : slCol },
                      { key: 'left', x: s1.x, y: midY, cur: 'ew-resize', col: '#3b82f6' },
                      { key: 'right', x: endX, y: midY, cur: 'ew-resize', col: '#3b82f6' },
                      { key: 'bl', x: s1.x, y: botY, cur: 'nesw-resize', col: isLong ? slCol : tpCol },
                      { key: 'bottom', x: midX, y: botY, cur: 'ns-resize', col: isLong ? slCol : tpCol },
                      { key: 'br', x: endX, y: botY, cur: 'nwse-resize', col: isLong ? slCol : tpCol },
                      { key: 'entry', x: s1.x, y: s1.y, cur: 'ns-resize', col: '#2962ff' },
                    ].map((pt) => (
                      <g key={pt.key} cursor={pt.cur} onPointerDown={(e) => startHandleDrag(e, d, pt.key)}>
                        <circle cx={pt.x} cy={pt.y} r={16} fill="transparent" />
                        <circle cx={pt.x} cy={pt.y} r={6} fill="#ffffff" stroke={pt.col} strokeWidth={2.2} style={{ pointerEvents: 'none' }} />
                      </g>
                    ))}
                  </>
                )}
              </g>
            );
          }

          const needsCoordFn = d.type === 'anchored_vwap' || Boolean(MULTI_POINT_PATTERNS[d.type]);
          const advNode = renderAdvancedDrawing({
            d: needsCoordFn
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
            const isMultiPts = Boolean(MULTI_POINT_PATTERNS[d.type]) && Array.isArray(d.points) && d.points.length >= 2;
            return (
              <g key={d.id} data-drawing-id={d.id}>
                {advNode}
                {selectedId === d.id && isMultiPts ? (
                  d.points.map((rawPt, ptIdx) => {
                    const sc = toScreen(rawPt);
                    if (!sc) return null;
                    return (
                      <g key={ptIdx} cursor="move" onPointerDown={(e) => startHandleDrag(e, d, `pt_${ptIdx}`)}>
                        <circle cx={sc.x} cy={sc.y} r={16} fill="transparent" />
                        <circle cx={sc.x} cy={sc.y} r={5.5} fill="#ffffff" stroke="#2962ff" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                      </g>
                    );
                  })
                ) : (
                  <>
                    {selectedId === d.id && s1 && (
                      <g cursor={getStretchCursor(s1, s2)} onPointerDown={(e) => startHandleDrag(e, d, 'p1')}>
                        <circle cx={s1.x} cy={s1.y} r={16} fill="transparent" />
                        <circle cx={s1.x} cy={s1.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                      </g>
                    )}
                    {selectedId === d.id && s2 && (
                      <g cursor={getStretchCursor(s1, s2)} onPointerDown={(e) => startHandleDrag(e, d, 'p2')}>
                        <circle cx={s2.x} cy={s2.y} r={16} fill="transparent" />
                        <circle cx={s2.x} cy={s2.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                      </g>
                    )}
                  </>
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
                data-drawing-id={d.id}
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
                  stroke="transparent"
                  strokeWidth={16}
                  cursor="move"
                />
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
                    <g cursor={getStretchCursor(s1, s2)} onPointerDown={(e) => startHandleDrag(e, d, 'p1')}>
                      <circle cx={s1.x} cy={s1.y} r={16} fill="transparent" />
                      <circle cx={s1.x} cy={s1.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                    </g>
                    <g cursor={getStretchCursor(s1, s2)} onPointerDown={(e) => startHandleDrag(e, d, 'p2')}>
                      <circle cx={s2.x} cy={s2.y} r={16} fill="transparent" />
                      <circle cx={s2.x} cy={s2.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} style={{ pointerEvents: 'none' }} />
                    </g>
                  </>
                )}
              </g>
            );
          }

          return null;
        })}

      {/* Hardware-synced imperative drag overlay (0.01ms DOM updates, zero React re-render per move) */}
      <g ref={dragProxyRef} style={{ display: 'none', pointerEvents: 'none', transition: 'none' }}>
        <rect ref={proxyRectRef} fillOpacity="0.18" strokeWidth="1.5" style={{ display: 'none' }} />
        <rect ref={proxyPosTpRef} fill="#089981" fillOpacity="0.24" stroke="#089981" strokeWidth="1" style={{ display: 'none' }} />
        <rect ref={proxyPosSlRef} fill="#f23645" fillOpacity="0.24" stroke="#f23645" strokeWidth="1" style={{ display: 'none' }} />
        <line ref={proxyPosEntryRef} stroke="#787b86" strokeWidth="1.5" style={{ display: 'none' }} />
        <line ref={proxyLineRef} stroke="#3b82f6" strokeWidth="2" style={{ display: 'none' }} />
        {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
          <line
            key={`fib-${idx}`}
            ref={(el) => { proxyFibRefs.current[idx] = el; }}
            strokeWidth="1.3"
            strokeDasharray="4,4"
            style={{ display: 'none' }}
          />
        ))}
        {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
          <circle
            key={`h-${idx}`}
            ref={(el) => { proxyHandlesRef.current[idx] = el; }}
            r="6"
            fill="#ffffff"
            stroke="#2962ff"
            strokeWidth="2"
            style={{ display: 'none' }}
          />
        ))}
      </g>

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
