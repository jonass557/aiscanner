import { memo, useState, useRef, useEffect, useCallback } from 'react';
import { isDrawingVisibleOnTimeframe } from './TradingViewDrawingToolbar.jsx';
import { renderAdvancedDrawing, MULTI_POINT_PATTERNS } from './SharedAdvancedDrawings.jsx';
import {
  computeLineTextCutout,
  LineCutoutMask,
  LineTextOverlay,
  computeRectTextPos,
  getStretchCursor,
  attachChartSyncPrimitive,
  simulatePositionExecution,
} from '../../utils/drawingTextLayout.jsx';
import { inferBarIntervalSec, normalizePositionTimes } from '../../utils/chartCoords.js';

/**
 * Isolated memoized SVG overlay for Backtesting drawings:
 * - Zero-frame pan/zoom/Y-axis sync via Lightweight Charts ISeriesPrimitive + flushSync.
 * - Instant t=0.00ms imperative drag activation via `beginDragRef` (0.01ms DOM updates,
 *   large r=16 touch/mouse hit halos, 8-way handles on Long/Short/Rectangle).
 */
const BacktestDrawingsSvg = memo(function BacktestDrawingsSvg({
  drawings,
  setDrawings,
  selectedPair,
  timeframe,
  hideState,
  activeDrawingTool,
  activeDrawingToolRef,
  setActiveDrawingTool,
  selectedDrawingId,
  setSelectedDrawingId,
  editingTextId,
  setEditingTextId,
  setEditingTextDraft,
  cursorMode,
  keepDrawingRef,
  lockVerticalCursor,
  lockedCursorTime,
  currentCandle,
  currentPrice,
  visibleCandles,
  laserPos,
  setLaserPos,
  isBrushing,
  brushPoints,
  chartContainerRef,
  chartInstanceRef,
  mainSeriesRef,
  chartType,
  dragStateRef,
  setDragState,
  commitDragRef,
  beginDragRef,
  lastFinishPlacementTimeRef,
  didDragTextRef,
  magnetModeRef,
  getCoords,
  getPointFromCoords,
  snapBacktestPrice,
  toUnixSec,
  formatPrice,
  getDecimals,
  handleOverlayPointerDown,
  handleOverlayPointerMove,
  handleOverlayPointerUp,
  makeDragProps,
  TEXT_TOOL_TYPES,
}) {
  const [, setViewportTick] = useState(0);
  const isPlacingTool = Boolean(activeDrawingTool && activeDrawingTool !== 'none');
  const svgRef = useRef(null);
  const dragProxyRef = useRef(null);
  const proxyLineRef = useRef(null);
  const proxyRectRef = useRef(null);
  const proxyPosTpRef = useRef(null);
  const proxyPosSlRef = useRef(null);
  const proxyPosEntryRef = useRef(null);
  const proxyHandlesRef = useRef([]);
  const proxyFibRefs = useRef([]);
  const lastDragClientRef = useRef(null);
  const activeCleanupDragRef = useRef(null);

  // Zero-frame-lag sync welded to Lightweight Charts' internal paint pass
  useEffect(() => {
    const chart = chartInstanceRef.current;
    const series = mainSeriesRef.current;
    const container = chartContainerRef.current;
    if (!chart || !container) return undefined;

    return attachChartSyncPrimitive({
      chart,
      series,
      container,
      getSignature: () => {
        const ts = chart.timeScale();
        const lr = ts.getVisibleLogicalRange?.();
        const refP = selectedPair?.base || currentPrice || 1;
        const p1Y = series ? series.priceToCoordinate(refP) : 0;
        const p2Y = series ? series.priceToCoordinate(refP * 1.05) : 0;
        const firstBarT = visibleCandles[0]?.time ?? '';
        const lastBarT = visibleCandles[visibleCandles.length - 1]?.time ?? '';
        return `${lr?.from?.toFixed(4) ?? ''}|${lr?.to?.toFixed(4) ?? ''}|${p1Y?.toFixed(2) ?? ''}|${p2Y?.toFixed(2) ?? ''}|${container.clientWidth}x${container.clientHeight}|${visibleCandles.length}|${timeframe}|${firstBarT}|${lastBarT}`;
      },
      onSync: () => setViewportTick((t) => (t + 1) % 1000000),
    });
  }, [chartInstanceRef, mainSeriesRef, chartContainerRef, visibleCandles, timeframe, selectedPair?.symbol, currentPrice, chartType]);

  const hideProxy = useCallback(() => {
    if (dragProxyRef.current) dragProxyRef.current.style.display = 'none';
    if (svgRef.current) {
      svgRef.current.querySelectorAll('[data-hidden-by-drag="true"]').forEach((el) => {
        el.style.visibility = '';
        el.removeAttribute('data-hidden-by-drag');
      });
    }
  }, []);

  const commitDragCoords = useCallback(
    (clientX, clientY) => {
      const ds = dragStateRef.current;
      if (!ds || !chartContainerRef.current || !mainSeriesRef.current || !chartInstanceRef.current) return;
      const xUse = clientX ?? lastDragClientRef.current?.clientX;
      const yUse = clientY ?? lastDragClientRef.current?.clientY;
      if (xUse == null || yUse == null) return;

      const rect = chartContainerRef.current.getBoundingClientRect();
      const pixelX = xUse - rect.left;
      const pixelY = Math.max(0, Math.min(rect.height, yUse - rect.top));
      const pt = getPointFromCoords(pixelX, pixelY);
      if (!pt || pt.price == null || !Number.isFinite(pt.price)) return;

      const dp = typeof getDecimals === 'function' ? getDecimals(pt.price) : 4;
      const rawPrice = Number(pt.price);
      const currPrice =
        magnetModeRef.current !== 'off'
          ? Number(Number(snapBacktestPrice(rawPrice, pt.time)).toFixed(dp))
          : Number(rawPrice.toFixed(dp + 1));
      const curT = toUnixSec(pt.time);

      setDrawings((prev) =>
        prev.map((d) => {
          if (d.id !== ds.drawingId) return d;
          const init = ds.initialDrawing || d;

          if (d.type === 'long_position' || d.type === 'short_position') {
            const isLong = d.type === 'long_position';
            const rPrice = Number(currPrice.toFixed(dp));
            const h = ds.handle;
            const startSec = toUnixSec(init.time);
            const fallbackEndSec = (() => {
              if (init.time2 != null) return toUnixSec(init.time2);
              const sCoord = getCoords(init.time, init.entry);
              if (!sCoord) return startSec;
              return toUnixSec(getPointFromCoords(sCoord.x + (init.boxW || 220), sCoord.y)?.time) ?? startSec;
            })();

            const setTopPrice = (pVal) => (isLong ? { tp: pVal } : { sl: pVal });
            const setBotPrice = (pVal) => (isLong ? { sl: pVal } : { tp: pVal });

            if (h === 'tp') return { ...d, tp: rPrice };
            if (h === 'sl') return { ...d, sl: rPrice };
            if (h === 'top') return { ...d, ...setTopPrice(rPrice) };
            const barSec = inferBarIntervalSec(visibleCandles, timeframe);
            if (h === 'bottom') return { ...d, ...setBotPrice(rPrice) };
            if (h === 'left') {
              const norm = normalizePositionTimes(curT ?? init.time, fallbackEndSec ?? init.time2, barSec);
              return { ...d, ...norm };
            }
            if (h === 'right' || h === 'width') {
              const sCoord = getCoords(d.time, d.entry);
              const nextW = sCoord ? Math.round(Math.max(40, pixelX - sCoord.x)) : d.boxW;
              const norm = normalizePositionTimes(d.time, curT ?? fallbackEndSec, barSec);
              return { ...d, ...norm, boxW: nextW };
            }
            if (h === 'tl') {
              const norm = normalizePositionTimes(curT ?? init.time, fallbackEndSec ?? init.time2, barSec);
              return { ...d, ...norm, ...setTopPrice(rPrice) };
            }
            if (h === 'tr') {
              const norm = normalizePositionTimes(d.time, curT ?? fallbackEndSec, barSec);
              return { ...d, ...norm, ...setTopPrice(rPrice) };
            }
            if (h === 'bl') {
              const norm = normalizePositionTimes(curT ?? init.time, fallbackEndSec ?? init.time2, barSec);
              return { ...d, ...norm, ...setBotPrice(rPrice) };
            }
            if (h === 'br') {
              const norm = normalizePositionTimes(d.time, curT ?? fallbackEndSec, barSec);
              return { ...d, ...norm, ...setBotPrice(rPrice) };
            }
            if (h === 'entry') {
              return { ...d, entry: rPrice };
            }
            if (h === 'body') {
              const startPrice = mainSeriesRef.current.coordinateToPrice(ds.startY - rect.top);
              const deltaP = currPrice - (startPrice || init.entry);
              const dxPx = xUse - ds.startX;
              const startCoord = getCoords(init.time, init.entry);
              const endCoord = fallbackEndSec != null ? getCoords(fallbackEndSec, init.entry) : null;
              const nextStartT = startCoord
                ? toUnixSec(getPointFromCoords(startCoord.x + dxPx, pixelY)?.time)
                : null;
              const nextEndT = endCoord
                ? toUnixSec(getPointFromCoords(endCoord.x + dxPx, pixelY)?.time)
                : null;
              const startT = toUnixSec(getPointFromCoords(ds.startX - rect.left, ds.startY - rect.top)?.time);
              const deltaT = curT != null && startT != null ? curT - startT : 0;
              return {
                ...d,
                entry: Number((init.entry + deltaP).toFixed(dp)),
                tp: Number((init.tp + deltaP).toFixed(dp)),
                sl: Number((init.sl + deltaP).toFixed(dp)),
                time: nextStartT ?? (startSec != null ? startSec + deltaT : init.time),
                time2: nextEndT ?? (fallbackEndSec != null ? fallbackEndSec + deltaT : init.time2),
              };
            }
          }

          if (d.type === 'horizontal') {
            return { ...d, price: Number(currPrice.toFixed(dp)), label: d.text || `Ligne @ ${formatPrice(currPrice)}` };
          }
          if (d.type === 'vertical') {
            return curT != null ? { ...d, time: curT } : d;
          }
          if (TEXT_TOOL_TYPES.includes(d.type)) {
            if (Math.abs(xUse - ds.startX) > 4 || Math.abs(yUse - ds.startY) > 4) {
              didDragTextRef.current = true;
            }
            return {
              ...d,
              price: Number(currPrice.toFixed(dp)),
              time: curT ?? init.time,
              screenX: Math.round(pixelX),
              screenY: Math.round(pixelY),
            };
          }

          const h = ds.handle;
          if (h && h.startsWith('pt_') && Array.isArray(init.points)) {
            const ptIdx = Number(h.slice(3));
            const nextPts = init.points.map((p, idx) =>
              idx === ptIdx ? { time: curT ?? p.time, price: currPrice } : p
            );
            const firstPt = nextPts[0];
            const lastPt = nextPts[nextPts.length - 1];
            return {
              ...d,
              points: nextPts,
              time: firstPt?.time ?? d.time,
              price: firstPt?.price ?? d.price,
              time2: lastPt?.time ?? d.time2,
              price2: lastPt?.price ?? d.price2,
            };
          }
          if (h === 'p1') return { ...d, price: currPrice, time: curT ?? init.time };
          if (h === 'p2') return { ...d, price2: currPrice, time2: curT ?? init.time2 };
          if (h === 'tr') return { ...d, price: currPrice, time2: curT ?? init.time2 };
          if (h === 'bl') return { ...d, price2: currPrice, time: curT ?? init.time };
          if (h === 'left') {
            const t1 = toUnixSec(init.time);
            const t2 = toUnixSec(init.time2);
            return t1 == null || t2 == null || t1 <= t2
              ? { ...d, time: curT ?? init.time }
              : { ...d, time2: curT ?? init.time2 };
          }
          if (h === 'right') {
            const t1 = toUnixSec(init.time);
            const t2 = toUnixSec(init.time2);
            return t1 == null || t2 == null || t2 >= t1
              ? { ...d, time2: curT ?? init.time2 }
              : { ...d, time: curT ?? init.time };
          }
          if (h === 'top') {
            return Number(init.price) >= Number(init.price2)
              ? { ...d, price: currPrice }
              : { ...d, price2: currPrice };
          }
          if (h === 'bottom') {
            return Number(init.price) <= Number(init.price2)
              ? { ...d, price: currPrice }
              : { ...d, price2: currPrice };
          }
          if (h === 'body') {
            const startPrice = mainSeriesRef.current.coordinateToPrice(ds.startY - rect.top);
            const deltaP = currPrice - (startPrice || init.price);
            const dxPx = xUse - ds.startX;
            const startT = toUnixSec(getPointFromCoords(ds.startX - rect.left, ds.startY - rect.top)?.time);
            const t1 = toUnixSec(init.time);
            const t2 = toUnixSec(init.time2);
            const deltaT = curT != null && startT != null ? curT - startT : 0;

            // Shift each anchor via pixel X delta -> getPointFromCoords so dragging across weekend gaps never stretches/shifts tools
            const shiftTimeByDx = (origTime, origPrice) => {
              const c = getCoords(origTime, origPrice ?? init.price);
              if (c) {
                const mapped = toUnixSec(getPointFromCoords(c.x + dxPx, pixelY)?.time);
                if (mapped != null) return mapped;
              }
              const sec = toUnixSec(origTime);
              return sec != null ? sec + deltaT : origTime;
            };

            const nextT1 = t1 != null ? shiftTimeByDx(t1, init.price) : init.time;
            const nextT2 = t2 != null && Number.isFinite(t2) ? shiftTimeByDx(t2, init.price2 ?? init.price) : init.time2;
            const shiftedPts = Array.isArray(init.points)
              ? init.points.map((pt) => ({
                  time: shiftTimeByDx(pt.time, pt.price),
                  price: Number((Number(pt.price) + deltaP).toFixed(dp)),
                }))
              : undefined;
            return {
              ...d,
              price: Number((init.price + deltaP).toFixed(dp)),
              price2: init.price2 != null ? Number((init.price2 + deltaP).toFixed(dp)) : init.price2,
              time: nextT1,
              time2: nextT2,
              ...(shiftedPts ? { points: shiftedPts } : {}),
            };
          }

          return d;
        })
      );
    },
    [
      dragStateRef,
      chartContainerRef,
      chartInstanceRef,
      mainSeriesRef,
      getPointFromCoords,
      getDecimals,
      magnetModeRef,
      snapBacktestPrice,
      toUnixSec,
      setDrawings,
      getCoords,
      formatPrice,
      TEXT_TOOL_TYPES,
      didDragTextRef,
    ]
  );

  useEffect(() => {
    if (commitDragRef) commitDragRef.current = commitDragCoords;
  

  return () => {
      if (commitDragRef) commitDragRef.current = null;
    };
  }, [commitDragRef, commitDragCoords]);

  // Attach synchronous native pointer listeners IMMEDIATELY at pointerdown (t=0.00ms)
  const beginDragSession = useCallback(
    (ds) => {
      activeCleanupDragRef.current?.();
      activeCleanupDragRef.current = null;
      lastDragClientRef.current = null;

      const container = chartContainerRef.current;
      if (!ds || !container || !dragProxyRef.current) return;

      const init = ds.initialDrawing || {};
      const rect0 = container.getBoundingClientRect();
      const startPx = ds.startX - rect0.left;
      const startPy = ds.startY - rect0.top;

      let base1 = null;
      let base2 = null;
      if (init.type === 'horizontal') {
        const y0 = mainSeriesRef.current?.priceToCoordinate(init.price);
        if (y0 != null) {
          base1 = { x: 0, y: y0 };
          base2 = { x: rect0.width, y: y0 };
        }
      } else if (init.type === 'vertical') {
        const refP = currentPrice || selectedPair?.base || 1;
        const x0 = getCoords(init.time, refP)?.x ?? chartInstanceRef.current?.timeScale().timeToCoordinate(toUnixSec(init.time) || init.time);
        if (x0 != null) {
          base1 = { x: x0, y: 0 };
          base2 = { x: x0, y: rect0.height };
        }
      } else if (init.type === 'long_position' || init.type === 'short_position') {
        const eCoord = getCoords(init.time, init.entry);
        const tpY0 = mainSeriesRef.current?.priceToCoordinate(init.tp);
        const slY0 = mainSeriesRef.current?.priceToCoordinate(init.sl);
        const endCoord = init.time2 != null ? getCoords(init.time2, init.entry) : null;
        const bw = endCoord && eCoord ? Math.max(40, endCoord.x - eCoord.x) : init.boxW || 220;
        if (eCoord && tpY0 != null && slY0 != null) {
          base1 = { x: eCoord.x, y: eCoord.y, tpY: tpY0, slY: slY0, boxW: bw };
        }
      } else if (TEXT_TOOL_TYPES.includes(init.type)) {
        base1 =
          init.anchored && init.screenX != null && init.screenY != null
            ? { x: init.screenX, y: init.screenY }
            : getCoords(init.time, init.price);
      } else {
        base1 = getCoords(init.time, init.price);
        base2 = init.time2 != null && init.price2 != null ? getCoords(init.time2, init.price2) : base1;
      }

      const hideEl = (el) => { if (el) el.style.display = 'none'; };
      const showEl = (el) => { if (el) el.style.display = ''; };

      let staticHidden = false;
      const ensureStaticHidden = () => {
        if (staticHidden || !svgRef.current) return;
        const target = svgRef.current.querySelector(`[data-drawing-id="${ds.drawingId}"]`);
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
        const curRect = container.getBoundingClientRect();
        let px = clientX - curRect.left;
        let py = Math.max(0, Math.min(curRect.height, clientY - curRect.top));

        if (magnetModeRef.current !== 'off') {
          const snapped = getPointFromCoords(px, py);
          if (snapped && snapped.price != null) {
            const dp = typeof getDecimals === 'function' ? getDecimals(snapped.price) : 4;
            const sPrice = Number(Number(snapBacktestPrice(Number(snapped.price), snapped.time)).toFixed(dp));
            const sCoord = getCoords(toUnixSec(snapped.time) ?? snapped.time, sPrice);
            if (sCoord) {
              px = sCoord.x;
              py = sCoord.y;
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

        const col = init.color || '#3b82f6';
        const lw = String(init.lineWidth || 2);

        if (init.type === 'horizontal') {
          showEl(proxyLineRef.current);
          proxyLineRef.current.setAttribute('x1', '0');
          proxyLineRef.current.setAttribute('y1', String(py));
          proxyLineRef.current.setAttribute('x2', String(curRect.width));
          proxyLineRef.current.setAttribute('y2', String(py));
          proxyLineRef.current.setAttribute('stroke', col);
          proxyLineRef.current.setAttribute('stroke-width', lw);
          setHandle(0, 60, py);
          return;
        }

        if (init.type === 'vertical') {
          showEl(proxyLineRef.current);
          proxyLineRef.current.setAttribute('x1', String(px));
          proxyLineRef.current.setAttribute('y1', '0');
          proxyLineRef.current.setAttribute('x2', String(px));
          proxyLineRef.current.setAttribute('y2', String(curRect.height));
          proxyLineRef.current.setAttribute('stroke', col);
          proxyLineRef.current.setAttribute('stroke-width', lw);
          setHandle(0, px, 60);
          return;
        }

        if ((init.type === 'long_position' || init.type === 'short_position') && base1) {
          const isLong = init.type === 'long_position';
          let sx = base1.x;
          let ex = base1.x + base1.boxW;
          let ey = base1.y;
          let topY = isLong ? base1.tpY : base1.slY;
          let botY = isLong ? base1.slY : base1.tpY;
          const h = ds.handle;

          if (h === 'top' || (h === 'tp' && isLong) || (h === 'sl' && !isLong)) topY = py;
          else if (h === 'bottom' || (h === 'sl' && isLong) || (h === 'tp' && !isLong)) botY = py;
          else if (h === 'left') sx = Math.min(ex - 30, px);
          else if (h === 'right' || h === 'width') ex = Math.max(sx + 30, px);
          else if (h === 'tl') { sx = Math.min(ex - 30, px); topY = py; }
          else if (h === 'tr') { ex = Math.max(sx + 30, px); topY = py; }
          else if (h === 'bl') { sx = Math.min(ex - 30, px); botY = py; }
          else if (h === 'br') { ex = Math.max(sx + 30, px); botY = py; }
          else if (h === 'entry') ey = py;
          else if (h === 'body') {
            const dx = px - startPx;
            const dy = py - startPy;
            sx += dx;
            ex += dx;
            ey += dy;
            topY += dy;
            botY += dy;
          }

          const bw = Math.max(30, ex - sx);
          const midX = sx + bw / 2;
          const tpRect = isLong
            ? { y: Math.min(topY, ey), h: Math.max(1, ey - topY) }
            : { y: Math.min(ey, botY), h: Math.max(1, botY - ey) };
          const slRect = isLong
            ? { y: Math.min(ey, botY), h: Math.max(1, botY - ey) }
            : { y: Math.min(topY, ey), h: Math.max(1, ey - topY) };

          showEl(proxyPosTpRef.current);
          proxyPosTpRef.current.setAttribute('x', String(sx));
          proxyPosTpRef.current.setAttribute('y', String(tpRect.y));
          proxyPosTpRef.current.setAttribute('width', String(bw));
          proxyPosTpRef.current.setAttribute('height', String(tpRect.h));

          showEl(proxyPosSlRef.current);
          proxyPosSlRef.current.setAttribute('x', String(sx));
          proxyPosSlRef.current.setAttribute('y', String(slRect.y));
          proxyPosSlRef.current.setAttribute('width', String(bw));
          proxyPosSlRef.current.setAttribute('height', String(slRect.h));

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
          const prevRaw = ptIdx > 0 ? init.points[ptIdx - 1] : null;
          const nextRaw = ptIdx < init.points.length - 1 ? init.points[ptIdx + 1] : null;
          const prevSc = prevRaw ? getCoords(prevRaw.time, prevRaw.price) : null;
          const nextSc = nextRaw ? getCoords(nextRaw.time, nextRaw.price) : null;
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

        if (TEXT_TOOL_TYPES.includes(init.type)) {
          setHandle(0, px, py);
          return;
        }

        if (!base1 || !base2) return;
        let p1 = { ...base1 };
        let p2 = { ...base2 };
        const h = ds.handle;
        if (h === 'p1') p1 = { x: px, y: py };
        else if (h === 'p2') p2 = { x: px, y: py };
        else if (h === 'tr') {
          p1 = { x: base1.x, y: py };
          p2 = { x: px, y: base2.y };
        } else if (h === 'bl') {
          p1 = { x: px, y: base1.y };
          p2 = { x: base2.x, y: py };
        } else if (h === 'left') {
          if (base1.x <= base2.x) p1 = { x: px, y: base1.y };
          else p2 = { x: px, y: base2.y };
        } else if (h === 'right') {
          if (base2.x >= base1.x) p2 = { x: px, y: base2.y };
          else p1 = { x: px, y: base1.y };
        } else if (h === 'top') {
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

        const isBoxLike = ['rectangle', 'rotated_rectangle', 'fibonacci', 'gann_box'].includes(init.type);
        if (isBoxLike) {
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

        if (!isBoxLike || init.type === 'fibonacci') {
          showEl(proxyLineRef.current);
          const x1 = p1.x;
          const y1 = p1.y;
          let x2 = p2.x;
          let y2 = p2.y;
          if (init.type === 'ray') {
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            x2 = dx >= 0 ? 3000 : -1000;
            y2 = dx !== 0 ? p1.y + (dy / dx) * (x2 - p1.x) : p2.y;
          }
          proxyLineRef.current.setAttribute('x1', String(x1));
          proxyLineRef.current.setAttribute('y1', String(y1));
          proxyLineRef.current.setAttribute('x2', String(x2));
          proxyLineRef.current.setAttribute('y2', String(y2));
          proxyLineRef.current.setAttribute('stroke', init.type === 'fibonacci' ? (init.trendLineColor || '#787b86') : col);
          proxyLineRef.current.setAttribute('stroke-width', lw);
        }

        setHandle(0, p1.x, p1.y);
        setHandle(1, p2.x, p2.y);

        if (init.type === 'rectangle') {
          setHandle(2, p2.x, p1.y);
          setHandle(3, p1.x, p2.y);
          setHandle(4, (p1.x + p2.x) / 2, Math.min(p1.y, p2.y));
          setHandle(5, (p1.x + p2.x) / 2, Math.max(p1.y, p2.y));
        }
      };

      const handlePointerMove = (e) => {
        const curDs = dragStateRef.current;
        if (!curDs) return;
        if (!curDs.moved && (Math.abs(e.clientX - curDs.startX) >= 4 || Math.abs(e.clientY - curDs.startY) >= 4)) {
          curDs.moved = true;
        }
        if (TEXT_TOOL_TYPES.includes(curDs.initialDrawing?.type) && curDs.moved) {
          didDragTextRef.current = true;
        }
        lastDragClientRef.current = { clientX: e.clientX, clientY: e.clientY };
        ensureStaticHidden();
        drawImperativeFrame(e.clientX, e.clientY);
      };

      const cleanup = () => {
        hideProxy();
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerUp);
      };

      const handlePointerUp = (e) => {
        const curDs = dragStateRef.current;
        if (curDs?.moved || lastDragClientRef.current) {
          commitDragCoords(e?.clientX, e?.clientY);
        }
        if (curDs?.fromPlacement && !curDs?.moved) {
          // 1st click placed p1 -> stay attached until 2nd click completes stretch
          return;
        }
        cleanup();
        activeCleanupDragRef.current = null;
        lastDragClientRef.current = null;
        dragStateRef.current = null;
        setDragState(null);
        if (curDs?.fromPlacement) {
          lastFinishPlacementTimeRef.current = performance.now();
          if (!keepDrawingRef.current) {
            activeDrawingToolRef.current = 'none';
            setActiveDrawingTool('none');
          }
        }
      };

      window.addEventListener('pointermove', handlePointerMove, { passive: true });
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
      activeCleanupDragRef.current = cleanup;
    },
    [
      chartContainerRef,
      chartInstanceRef,
      mainSeriesRef,
      getCoords,
      getPointFromCoords,
      getDecimals,
      magnetModeRef,
      snapBacktestPrice,
      toUnixSec,
      TEXT_TOOL_TYPES,
      didDragTextRef,
      dragStateRef,
      commitDragCoords,
      hideProxy,
      setDragState,
      lastFinishPlacementTimeRef,
      keepDrawingRef,
      activeDrawingToolRef,
      setActiveDrawingTool,
    ]
  );

  useEffect(() => {
    if (beginDragRef) beginDragRef.current = beginDragSession;
  

  return () => {
      if (beginDragRef) beginDragRef.current = null;
      activeCleanupDragRef.current?.();
      activeCleanupDragRef.current = null;
    };
  }, [beginDragRef, beginDragSession]);



  return (
    <svg
      ref={svgRef}
      data-backtest-drawings="true"
      onPointerDown={handleOverlayPointerDown}
      onPointerMove={handleOverlayPointerMove}
      onPointerLeave={() => { if (laserPos) setLaserPos(null); }}
      onPointerUp={handleOverlayPointerUp}
      className={`absolute inset-0 h-full w-full z-10 touch-none ${
        activeDrawingTool !== 'none' || cursorMode === 'demonstration'
          ? `pointer-events-auto ${cursorMode === 'arrow' ? 'cursor-default' : cursorMode === 'dot' || cursorMode === 'demonstration' ? 'cursor-none' : 'cursor-crosshair'}`
          : 'pointer-events-none'
      }`}
      style={{ overflow: 'hidden', touchAction: 'none' }}
    >
      {!hideState.drawings &&
        drawings
          .filter((d) => (!d.symbol || d.symbol === selectedPair.symbol) && isDrawingVisibleOnTimeframe(d, timeframe))
          .slice()
          .sort((a, b) => {
            // Always paint the currently selected drawing LAST (topmost in SVG z-order)
            // so its resize/stretch handles are NEVER blocked by overlapping Long/Short positions or other tools.
            if (a.id === selectedDrawingId) return 1;
            if (b.id === selectedDrawingId) return -1;
            return 0;
          })
          .map((d) => {
            const isSelected = selectedDrawingId === d.id;

            if (TEXT_TOOL_TYPES.includes(d.type)) {
              if (d.hidden) return null;
              const p =
                d.anchored && d.screenX != null && d.screenY != null
                  ? { x: d.screenX, y: d.screenY }
                  : getCoords(d.time, d.price);
              if (!p) return null;
              if (editingTextId === d.id) return null;
              const fontSize = Number(d.fontSize) || 14;
              const textStr = d.text || 'Text';
              const lines = d.textWrap
                ? textStr.split('\n').flatMap((line) => line.match(/.{1,28}(\s|$)/g) || [line])
                : textStr.split('\n');
              const longest = Math.max(4, ...lines.map((l) => l.length));
              const estimatedWidth = Math.max(54, longest * (fontSize * 0.62) + 18);
              const lineH = Math.round(fontSize * 1.35);
              const estimatedHeight = Math.max(24, lines.length * lineH + 10);
              const showBg = Boolean(d.showBg);
              const showBorder = Boolean(d.showBorder);
              const bgCol = d.bgColor || d.fillColor || '#1e293b';
              const borderCol = d.borderColor || '#94a3b8';
              const tCol = d.textColor || d.color || '#f8fafc';
              const dragHandlers = makeDragProps(d, 'text');

            

  return (
                <g
                  key={d.id}
                  data-drawing-id={d.id}
                  className={isPlacingTool ? 'pointer-events-none' : 'pointer-events-auto cursor-pointer'} pointerEvents={isPlacingTool ? 'none' : undefined}
                  onPointerDown={(e) => {
                    didDragTextRef.current = false;
                    dragHandlers.onPointerDown?.(e);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedDrawingId(d.id);
                    if (!didDragTextRef.current && !d.locked) {
                      setEditingTextId(d.id);
                      setEditingTextDraft(d.text ?? '');
                    }
                  }}
                >
                  <rect
                    x={p.x - 8}
                    y={p.y - fontSize - 4}
                    width={estimatedWidth}
                    height={estimatedHeight}
                    rx={5}
                    fill={showBg ? bgCol : 'transparent'}
                    fillOpacity={showBg ? (d.fillOpacity ?? 0.9) : 0}
                    stroke={isSelected ? '#60a5fa' : showBorder ? borderCol : 'transparent'}
                    strokeWidth={showBorder ? (isSelected ? 2 : 1) : isSelected ? 1.5 : 0}
                    strokeDasharray={isSelected && !showBorder ? '3,3' : 'none'}
                    cursor={d.locked ? 'pointer' : 'move'}
                  />
                  <text
                    x={p.x}
                    y={p.y}
                    fill={tCol}
                    opacity={d.textOpacity ?? 1}
                    fontSize={fontSize}
                    fontWeight={d.textBold || d.isBold ? 'bold' : 'normal'}
                    fontStyle={d.textItalic ? 'italic' : 'normal'}
                    fontFamily="sans-serif"
                    cursor={d.locked ? 'pointer' : 'move'}
                  >
                    {lines.map((ln, idx) => (
                      <tspan key={idx} x={p.x} dy={idx === 0 ? 0 : lineH}>
                        {ln || ' '}
                      </tspan>
                    ))}
                  </text>
                  {isSelected && (
                    <circle
                      cx={p.x - 8}
                      cy={p.y - fontSize / 2}
                      r={5}
                      fill="#60a5fa"
                      stroke="#fff"
                      strokeWidth={1.5}
                      cursor={d.locked ? 'pointer' : 'move'}
                    />
                  )}
                </g>
              );
            }

            if (d.type === 'horizontal') {
              const y = mainSeriesRef.current?.priceToCoordinate(d.price);
              if (y == null) return null;
              const chartW = chartContainerRef.current?.clientWidth || 900;
              const hTextLayout = d.text
                ? computeLineTextCutout({
                    x1: 0,
                    y1: y,
                    x2: chartW,
                    y2: y,
                    text: d.text,
                    textVAlign: d.textVAlign || 'Middle',
                    textHAlign: d.textHAlign || 'Center',
                    fontSize: d.fontSize || 16,
                    maskId: `bt-h-mask-${d.id}`,
                  })
                : null;
              const labelText = d.text ? `${d.text} (${formatPrice(d.price)})` : formatPrice(d.price);
              const badgeW = Math.max(75, labelText.length * 7 + 14);

            

  return (
                <g key={d.id} data-drawing-id={d.id} className={isPlacingTool ? 'pointer-events-none' : 'pointer-events-auto cursor-pointer'} pointerEvents={isPlacingTool ? 'none' : undefined} onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                  <LineCutoutMask layout={hTextLayout} />
                  <line
                    x1={0}
                    y1={y}
                    x2="100%"
                    y2={y}
                    stroke={d.color || '#3b82f6'}
                    strokeWidth={d.lineWidth || 2}
                    strokeDasharray={d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none'}
                    mask={hTextLayout?.hasCutout ? `url(#${hTextLayout.maskId})` : undefined}
                  />
                  <line x1={0} y1={y} x2="100%" y2={y} stroke="transparent" strokeWidth={20} cursor="ns-resize" {...makeDragProps(d, 'horizontal')} />
                  {d.text ? (
                    <LineTextOverlay layout={hTextLayout} color={d.textColor || d.color || '#f1f5f9'} opacity={d.textOpacity ?? 1} bold={d.textBold} italic={d.textItalic} />
                  ) : (
                    <>
                      <rect x={12} y={y - 10} width={badgeW} height={20} rx={4} fill="#0d1322" stroke={d.color || '#3b82f6'} strokeWidth={1} cursor="ns-resize" {...makeDragProps(d, 'horizontal')} />
                      <text x={18} y={y + 4} fill="#f1f5f9" fontSize={10} fontFamily="monospace" fontWeight="bold" cursor="ns-resize" {...makeDragProps(d, 'horizontal')}>
                        {labelText}
                      </text>
                    </>
                  )}
                  {isSelected && (
                    <g>
                      <circle cx={60} cy={y} r={16} fill="transparent" cursor="ns-resize" {...makeDragProps(d, 'horizontal')} />
                      <circle cx={60} cy={y} r={5.5} fill="#60a5fa" stroke="#fff" strokeWidth={1.5} pointerEvents="none" />
                    </g>
                  )}
                </g>
              );
            }

            if (d.type === 'vertical') {
              const x = getCoords(d.time, currentPrice || selectedPair?.base || 1)?.x ?? chartInstanceRef.current?.timeScale().timeToCoordinate(toUnixSec(d.time) || d.time);
              if (x == null) return null;
            

  return (
                <g key={d.id} data-drawing-id={d.id} className={isPlacingTool ? 'pointer-events-none' : 'pointer-events-auto cursor-pointer'} pointerEvents={isPlacingTool ? 'none' : undefined} onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                  <line x1={x} y1={0} x2={x} y2="100%" stroke={d.color || '#3b82f6'} strokeWidth={d.lineWidth || 2} strokeDasharray={d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none'} />
                  <line x1={x} y1={0} x2={x} y2="100%" stroke="transparent" strokeWidth={20} cursor="ew-resize" {...makeDragProps(d, 'vertical')} />
                  {d.text && (
                    <g>
                      <rect x={x + 4} y={30} width={Math.max(60, d.text.length * 7 + 10)} height={18} rx={3} fill="#0d1322" stroke={d.color || '#3b82f6'} strokeWidth={1} />
                      <text x={x + 8} y={42} fill={d.textColor || '#e2e8f0'} opacity={d.textOpacity ?? 1} fontSize={d.fontSize || 11} fontWeight={d.textBold ? 'bold' : 'normal'} fontStyle={d.textItalic ? 'italic' : 'normal'}>
                        {d.text}
                      </text>
                    </g>
                  )}
                  {isSelected && (
                    <g>
                      <circle cx={x} cy={60} r={16} fill="transparent" cursor="ew-resize" {...makeDragProps(d, 'vertical')} />
                      <circle cx={x} cy={60} r={5.5} fill="#60a5fa" stroke="#fff" strokeWidth={1.5} pointerEvents="none" />
                    </g>
                  )}
                </g>
              );
            }

            if (d.type === 'trendline') {
              const p1 = getCoords(d.time, d.price);
              const p2 = getCoords(d.time2, d.price2);
              if (!p1 || !p2) return null;
              const lCol = d.color || '#2962ff';
              const lDash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
              const dx = p2.x - p1.x;
              const dy = p2.y - p1.y;
              const extMode = d.extend || 'none';
              const len = Math.max(10, Math.hypot(dx, dy));
              const x1Eff = (extMode === 'left' || extMode === 'both') ? p1.x - (dx / len) * 1400 : p1.x;
              const y1Eff = (extMode === 'left' || extMode === 'both') ? p1.y - (dy / len) * 1400 : p1.y;
              const x2Eff = (extMode === 'right' || extMode === 'both') ? p2.x + (dx / len) * 1400 : p2.x;
              const y2Eff = (extMode === 'right' || extMode === 'both') ? p2.y + (dy / len) * 1400 : p2.y;
              const midX = (p1.x + p2.x) / 2;
              const midY = (p1.y + p2.y) / 2;
              const diffP = Number(d.price2 ?? d.price) - Number(d.price);
              const pctP = d.price ? ((diffP / d.price) * 100).toFixed(2) : '0.00';
              const showStats = d.lineStats && d.lineStats !== 'Hidden';
              const statsX = d.lineStatsPos === 'Left' ? p1.x : d.lineStatsPos === 'Center' ? midX : p2.x;
              const statsY = d.lineStatsPos === 'Left' ? p1.y : d.lineStatsPos === 'Center' ? midY : p2.y;
              const markerId = `bt-arrow-${d.id}`;
              const textLayout = computeLineTextCutout({
                x1: p1.x,
                y1: p1.y,
                x2: p2.x,
                y2: p2.y,
                text: d.text,
                textVAlign: d.textVAlign || 'Middle',
                textHAlign: d.textHAlign || 'Center',
                fontSize: d.fontSize || 16,
                maskId: `bt-line-mask-${d.id}`,
              });
              const resizeCursor = getStretchCursor(p1, p2);
            

  return (
                <g key={d.id} data-drawing-id={d.id} opacity={d.lineOpacity ?? 1} className={isPlacingTool ? 'pointer-events-none' : 'pointer-events-auto cursor-pointer'} pointerEvents={isPlacingTool ? 'none' : undefined} onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                  <LineCutoutMask layout={textLayout} />
                  {(d.lineEndRight === 'arrow' || d.lineEndLeft === 'arrow') && (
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
                    markerStart={d.lineEndLeft === 'arrow' ? `url(#${markerId})` : undefined}
                    markerEnd={d.lineEndRight === 'arrow' ? `url(#${markerId})` : undefined}
                    mask={textLayout?.hasCutout ? `url(#${textLayout.maskId})` : undefined}
                  />
                  <line x1={x1Eff} y1={y1Eff} x2={x2Eff} y2={y2Eff} stroke="transparent" strokeWidth={22} cursor="move" {...makeDragProps(d, 'body')} />
                  {d.showMiddlePoint && <circle cx={midX} cy={midY} r={3.5} fill={lCol} stroke="#ffffff" strokeWidth={1} />}
                  {d.showPriceLabels && (
                    <>
                      <text x={p1.x + 6} y={p1.y - 6} fill={lCol} fontSize={10} fontFamily="monospace" fontWeight="bold">{formatPrice(d.price)}</text>
                      <text x={p2.x + 6} y={p2.y - 6} fill={lCol} fontSize={10} fontFamily="monospace" fontWeight="bold">{formatPrice(d.price2)}</text>
                    </>
                  )}
                  {showStats && (
                    <text x={statsX + 8} y={statsY + 14} fill={lCol} fontSize={11} fontFamily="monospace" fontWeight="bold">
                      {diffP >= 0 ? '+' : ''}{formatPrice(diffP)} ({pctP}%)
                    </text>
                  )}
                  {d.text && <LineTextOverlay layout={textLayout} color={d.textColor || '#f1f5f9'} opacity={d.textOpacity ?? 1} bold={d.textBold} italic={d.textItalic} />}
                  {isSelected && (
                    <>
                      <circle cx={p1.x} cy={p1.y} r={16} fill="transparent" cursor={resizeCursor} {...makeDragProps(d, 'p1')} />
                      <circle cx={p1.x} cy={p1.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} pointerEvents="none" />
                      <circle cx={p2.x} cy={p2.y} r={16} fill="transparent" cursor={resizeCursor} {...makeDragProps(d, 'p2')} />
                      <circle cx={p2.x} cy={p2.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} pointerEvents="none" />
                    </>
                  )}
                </g>
              );
            }

            if (d.type === 'ray') {
              const p1 = getCoords(d.time, d.price);
              const p2 = getCoords(d.time2, d.price2);
              if (!p1 || !p2) return null;
              const dx = p2.x - p1.x;
              const dy = p2.y - p1.y;
              const extX = dx >= 0 ? 3000 : -1000;
              const extY = dx !== 0 ? p1.y + (dy / dx) * (extX - p1.x) : p2.y;
              const rayLayout = computeLineTextCutout({
                x1: p1.x,
                y1: p1.y,
                x2: p2.x,
                y2: p2.y,
                text: d.text,
                textVAlign: d.textVAlign || 'Middle',
                textHAlign: d.textHAlign || 'Center',
                fontSize: d.fontSize || 16,
                maskId: `bt-ray-mask-${d.id}`,
              });
              const resizeCursor = getStretchCursor(p1, p2);
            

  return (
                <g key={d.id} data-drawing-id={d.id} className={isPlacingTool ? 'pointer-events-none' : 'pointer-events-auto cursor-pointer'} pointerEvents={isPlacingTool ? 'none' : undefined} onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                  <LineCutoutMask layout={rayLayout} />
                  <line x1={p1.x} y1={p1.y} x2={extX} y2={extY} stroke={d.color || '#3b82f6'} strokeWidth={d.lineWidth || 2} strokeDasharray={d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none'} mask={rayLayout?.hasCutout ? `url(#${rayLayout.maskId})` : undefined} />
                  <line x1={p1.x} y1={p1.y} x2={extX} y2={extY} stroke="transparent" strokeWidth={22} cursor="move" {...makeDragProps(d, 'body')} />
                  {d.text && <LineTextOverlay layout={rayLayout} color={d.textColor || '#f1f5f9'} opacity={d.textOpacity ?? 1} bold={d.textBold} italic={d.textItalic} />}
                  {isSelected && (
                    <>
                      <circle cx={p1.x} cy={p1.y} r={16} fill="transparent" cursor={resizeCursor} {...makeDragProps(d, 'p1')} />
                      <circle cx={p1.x} cy={p1.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} pointerEvents="none" />
                      <circle cx={p2.x} cy={p2.y} r={16} fill="transparent" cursor={resizeCursor} {...makeDragProps(d, 'p2')} />
                      <circle cx={p2.x} cy={p2.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} pointerEvents="none" />
                    </>
                  )}
                </g>
              );
            }

            if (d.type === 'rectangle') {
              const p1 = getCoords(d.time, d.price);
              const p2 = getCoords(d.time2, d.price2);
              if (!p1 || !p2) return null;
              const extMode = d.extend || 'none';
              const rx = Math.min(p1.x, p2.x) - (extMode === 'left' || extMode === 'both' ? 300 : 0);
              const rxMax = Math.max(p1.x, p2.x) + (extMode === 'right' || extMode === 'both' ? 300 : 0);
              const ry = Math.min(p1.y, p2.y);
              const rw = Math.max(4, rxMax - rx);
              const rh = Math.max(4, Math.abs(p2.y - p1.y));
              const strokeCol = d.color || '#673ab7';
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
              const leftX = Math.min(p1.x, p2.x);
              const rightX = Math.max(p1.x, p2.x);
              const corners = [
                { cx: p1.x, cy: p1.y, handle: 'p1', cursor: 'nwse-resize' },
                { cx: p2.x, cy: p2.y, handle: 'p2', cursor: 'nwse-resize' },
                { cx: p2.x, cy: p1.y, handle: 'tr', cursor: 'nesw-resize' },
                { cx: p1.x, cy: p2.y, handle: 'bl', cursor: 'nesw-resize' },
                { cx: (p1.x + p2.x) / 2, cy: ry, handle: 'top', cursor: 'ns-resize' },
                { cx: (p1.x + p2.x) / 2, cy: ry + rh, handle: 'bottom', cursor: 'ns-resize' },
                { cx: leftX, cy: ry + rh / 2, handle: 'left', cursor: 'ew-resize' },
                { cx: rightX, cy: ry + rh / 2, handle: 'right', cursor: 'ew-resize' },
              ];
            

  return (
                <g key={d.id} data-drawing-id={d.id} opacity={d.lineOpacity ?? 1} className={isPlacingTool ? 'pointer-events-none' : 'pointer-events-auto cursor-pointer'} pointerEvents={isPlacingTool ? 'none' : undefined} onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                  <rect x={rx} y={ry} width={rw} height={rh} fill={showBg ? bgCol : 'transparent'} fillOpacity={showBg ? (d.fillOpacity ?? 0.2) : 0} stroke={strokeCol} strokeWidth={d.lineWidth ?? 1} strokeDasharray={dash} cursor="move" {...makeDragProps(d, 'body')} />
                  {/* Wide 14px invisible border hit strips for effortless edge grabbing */}
                  <line x1={rx} y1={ry} x2={rx + rw} y2={ry} stroke="transparent" strokeWidth={14} cursor="ns-resize" {...makeDragProps(d, 'top')} />
                  <line x1={rx} y1={ry + rh} x2={rx + rw} y2={ry + rh} stroke="transparent" strokeWidth={14} cursor="ns-resize" {...makeDragProps(d, 'bottom')} />
                  <line x1={leftX} y1={ry} x2={leftX} y2={ry + rh} stroke="transparent" strokeWidth={14} cursor="ew-resize" {...makeDragProps(d, 'left')} />
                  <line x1={rightX} y1={ry} x2={rightX} y2={ry + rh} stroke="transparent" strokeWidth={14} cursor="ew-resize" {...makeDragProps(d, 'right')} />
                  {d.showMiddleLine && (
                    <line x1={rx} y1={ry + rh / 2} x2={rx + rw} y2={ry + rh / 2} stroke={d.middleLineColor || '#ce93d8'} strokeWidth={1.2} strokeDasharray={midDash} cursor="move" {...makeDragProps(d, 'body')} />
                  )}
                  {d.text && (
                    <text x={rectTxt.txtX} y={rectTxt.txtY} textAnchor={rectTxt.txtAnchor} dominantBaseline={rectTxt.dominantBaseline} fill={d.textColor || '#9c27b0'} opacity={d.textOpacity ?? 1} fontSize={d.fontSize || 14} fontWeight={d.textBold ? 'bold' : 'normal'} fontStyle={d.textItalic ? 'italic' : 'normal'} style={{ pointerEvents: 'none' }}>
                      {d.text}
                    </text>
                  )}
                  {isSelected && corners.map((c) => (
                    <g key={c.handle}>
                      <circle cx={c.cx} cy={c.cy} r={16} fill="transparent" cursor={c.cursor} {...makeDragProps(d, c.handle)} />
                      <circle cx={c.cx} cy={c.cy} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} pointerEvents="none" />
                    </g>
                  ))}
                </g>
              );
            }

            if (d.type === 'fibonacci') {
              const p1 = getCoords(d.time, d.price);
              const p2 = getCoords(d.time2, d.price2);
              if (!p1 || !p2) return null;
              const lvls = d.fibLevels || [0, 0.5, 0.62, 0.705, 0.79, 1.0];
              const extMode = d.extend || (d.extendRight ? 'right' : 'none');
              const minX = Math.min(p1.x, p2.x) - (extMode === 'left' || extMode === 'both' ? 260 : 0);
              const maxX = Math.max(Math.max(p1.x, p2.x), Math.min(p1.x, p2.x) + 40) + (extMode === 'right' || extMode === 'both' ? 260 : 0);
              const diff = d.price2 - d.price;
              const topY = Math.min(p1.y, p2.y);
              const botY = Math.max(p1.y, p2.y);

              const getFibColor = (lvl) => {
                if (d.useCustomColor && d.color) return d.color;
                if (d.fibLevelColors && d.fibLevelColors[lvl]) return d.fibLevelColors[lvl];
                if (lvl === 0) return '#f23645';
                if (lvl === 0.236) return '#f77c80';
                if (lvl === 0.382) return '#ffb74d';
                if (lvl === 0.5) return '#4caf50';
                if (lvl === 0.618 || lvl === 0.62) return '#089981';
                if (lvl === 0.705) return '#2962ff';
                if (lvl === 0.786 || lvl === 0.79) return '#00bcd4';
                if (lvl === 1 || lvl === 1.0) return '#787b86';
                return d.color || '#94a3b8';
              };
              const fibDash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
              const trendDash = d.trendLineStyle === 'solid' ? 'none' : d.trendLineStyle === 'dotted' ? '2,4' : '6,6';
              const fibOpacity = d.lineOpacity ?? 1;
              const showBg = d.showBackground ?? ((d.fillOpacity ?? 0.2) > 0);
              const fSize = d.fontSize || 11;
              const labelAnchor = d.labelsHAlign === 'Center' ? 'middle' : d.labelsHAlign === 'Left' ? 'end' : 'start';
              const labelX = d.labelsHAlign === 'Center' ? (minX + maxX) / 2 : d.labelsHAlign === 'Left' ? minX - 8 : maxX + 8;
              const resizeCursor = getStretchCursor(p1, p2);

            

  return (
                <g key={d.id} data-drawing-id={d.id} opacity={fibOpacity} className={isPlacingTool ? 'pointer-events-none' : 'pointer-events-auto cursor-pointer'} pointerEvents={isPlacingTool ? 'none' : undefined} onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                  <rect x={minX} y={topY} width={Math.max(20, maxX - minX)} height={Math.max(20, botY - topY)} fill={showBg ? (d.fillColor || d.color || '#2962ff') : 'transparent'} fillOpacity={showBg ? (d.fillOpacity ?? 0.12) : 0} cursor="move" {...makeDragProps(d, 'body')} />
                  {(d.showTrendLine ?? true) && (
                    <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={d.useCustomColor && d.color ? d.color : (d.trendLineColor || '#787b86')} strokeWidth={1.5} strokeDasharray={trendDash} cursor="move" {...makeDragProps(d, 'body')} />
                  )}
                  {lvls.map((lvl) => {
                    const lvlPrice = d.reverse ? d.price + diff * lvl : d.price2 - diff * lvl;
                    const lvlY = mainSeriesRef.current?.priceToCoordinate(lvlPrice);
                    if (lvlY == null) return null;
                    const col = getFibColor(lvl);
                    const lvlText = d.levelsMode === 'Percent' ? `${(lvl * 100).toFixed(1)}%` : `${lvl}`;
                    const labelStr = (d.showLevels ?? true) && (d.showPrices ?? true) ? `${lvlText} (${formatPrice(lvlPrice)})` : (d.showLevels ?? true) ? lvlText : (d.showPrices ?? true) ? `${formatPrice(lvlPrice)}` : '';
                  

  return (
                      <g key={lvl}>
                        <line x1={minX} y1={lvlY} x2={maxX} y2={lvlY} stroke={col} strokeWidth={d.lineWidth || 1.75} strokeDasharray={fibDash} cursor="move" {...makeDragProps(d, 'body')} />
                        {labelStr && (
                          <text x={labelX} y={lvlY + 4} textAnchor={labelAnchor} fill={col} fontSize={fSize} fontFamily="monospace" fontWeight="bold">
                            {labelStr}
                          </text>
                        )}
                      </g>
                    );
                  })}
                  {d.text && (
                    <g>
                      <rect x={minX + 4} y={topY - 22} width={Math.max(60, d.text.length * 6.5 + 10)} height={18} rx={3} fill="#0d1322" stroke="#2962ff" strokeWidth={1} />
                      <text x={minX + 8} y={topY - 10} fill="#f8fafc" fontSize={10} fontWeight="bold">{d.text}</text>
                    </g>
                  )}
                  {isSelected && (
                    <>
                      <circle cx={p1.x} cy={p1.y} r={16} fill="transparent" cursor={resizeCursor} {...makeDragProps(d, 'p1')} />
                      <circle cx={p1.x} cy={p1.y} r={7} fill="#ffffff" stroke="#2962ff" strokeWidth={2.5} pointerEvents="none" />
                      <circle cx={p2.x} cy={p2.y} r={16} fill="transparent" cursor={resizeCursor} {...makeDragProps(d, 'p2')} />
                      <circle cx={p2.x} cy={p2.y} r={7} fill="#ffffff" stroke="#2962ff" strokeWidth={2.5} pointerEvents="none" />
                    </>
                  )}
                </g>
              );
            }

            if (d.type === 'gann_box') {
              const p1 = getCoords(d.time, d.price);
              const p2 = getCoords(d.time2, d.price2);
              if (!p1 || !p2) return null;
              const x = Math.min(p1.x, p2.x);
              const y = Math.min(p1.y, p2.y);
              const w = Math.max(1, Math.abs(p2.x - p1.x));
              const h = Math.max(1, Math.abs(p2.y - p1.y));
            

  return (
                <g key={d.id} data-drawing-id={d.id} className={isPlacingTool ? 'pointer-events-none' : 'pointer-events-auto cursor-pointer'} pointerEvents={isPlacingTool ? 'none' : undefined} onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                  <rect x={x} y={y} width={w} height={h} fill="#3b82f6" fillOpacity={0.08} stroke={d.color || '#3b82f6'} strokeWidth={d.lineWidth || 1.5} cursor="move" {...makeDragProps(d, 'body')} />
                  <line x1={x} y1={y + h * 0.25} x2={x + w} y2={y + h * 0.25} stroke={d.color || '#3b82f6'} strokeWidth={1} strokeDasharray="2,2" opacity={0.6} />
                  <line x1={x} y1={y + h * 0.5} x2={x + w} y2={y + h * 0.5} stroke={d.color || '#3b82f6'} strokeWidth={1} strokeDasharray="2,2" opacity={0.8} />
                  <line x1={x} y1={y + h * 0.75} x2={x + w} y2={y + h * 0.75} stroke={d.color || '#3b82f6'} strokeWidth={1} strokeDasharray="2,2" opacity={0.6} />
                  <line x1={x + w * 0.25} y1={y} x2={x + w * 0.25} y2={y + h} stroke={d.color || '#3b82f6'} strokeWidth={1} strokeDasharray="2,2" opacity={0.6} />
                  <line x1={x + w * 0.5} y1={y} x2={x + w * 0.5} y2={y + h} stroke={d.color || '#3b82f6'} strokeWidth={1} strokeDasharray="2,2" opacity={0.8} />
                  <line x1={x + w * 0.75} y1={y} x2={x + w * 0.75} y2={y + h} stroke={d.color || '#3b82f6'} strokeWidth={1} strokeDasharray="2,2" opacity={0.6} />
                  <line x1={x} y1={y} x2={x + w} y2={y + h} stroke={d.color || '#3b82f6'} strokeWidth={1} opacity={0.5} />
                  <line x1={x} y1={y + h} x2={x + w} y2={y} stroke={d.color || '#3b82f6'} strokeWidth={1} opacity={0.5} />
                  {isSelected && (
                    <>
                      <circle cx={p1.x} cy={p1.y} r={16} fill="transparent" cursor="nwse-resize" {...makeDragProps(d, 'p1')} />
                      <circle cx={p1.x} cy={p1.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} pointerEvents="none" />
                      <circle cx={p2.x} cy={p2.y} r={16} fill="transparent" cursor="nwse-resize" {...makeDragProps(d, 'p2')} />
                      <circle cx={p2.x} cy={p2.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} pointerEvents="none" />
                    </>
                  )}
                </g>
              );
            }

            if (d.type === 'fib_channel') {
              const p1 = getCoords(d.time, d.price);
              const p2 = getCoords(d.time2, d.price2);
              if (!p1 || !p2) return null;
              const offY = 40;
              const resizeCursor = getStretchCursor(p1, p2);
            

  return (
                <g key={d.id} data-drawing-id={d.id} className={isPlacingTool ? 'pointer-events-none' : 'pointer-events-auto cursor-pointer'} pointerEvents={isPlacingTool ? 'none' : undefined} onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                  <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={d.color || '#3b82f6'} strokeWidth={2} cursor="move" {...makeDragProps(d, 'body')} />
                  <line x1={p1.x} y1={p1.y - offY} x2={p2.x} y2={p2.y - offY} stroke={d.color || '#3b82f6'} strokeWidth={1.5} strokeDasharray="4,4" />
                  <line x1={p1.x} y1={p1.y - offY * 1.618} x2={p2.x} y2={p2.y - offY * 1.618} stroke={d.color || '#3b82f6'} strokeWidth={1} strokeDasharray="3,3" />
                  <polygon points={`${p1.x},${p1.y} ${p2.x},${p2.y} ${p2.x},${p2.y - offY} ${p1.x},${p1.y - offY}`} fill="#3b82f6" fillOpacity={0.08} cursor="move" {...makeDragProps(d, 'body')} />
                  {isSelected && (
                    <>
                      <circle cx={p1.x} cy={p1.y} r={16} fill="transparent" cursor={resizeCursor} {...makeDragProps(d, 'p1')} />
                      <circle cx={p1.x} cy={p1.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} pointerEvents="none" />
                      <circle cx={p2.x} cy={p2.y} r={16} fill="transparent" cursor={resizeCursor} {...makeDragProps(d, 'p2')} />
                      <circle cx={p2.x} cy={p2.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} pointerEvents="none" />
                    </>
                  )}
                </g>
              );
            }

            if (d.type === 'long_position' || d.type === 'short_position') {
              const isLong = d.type === 'long_position';
              const entryCoord = getCoords(d.time, d.entry);
              const tpY = mainSeriesRef.current?.priceToCoordinate(d.tp);
              const slY = mainSeriesRef.current?.priceToCoordinate(d.sl);
              const startX = entryCoord?.x;
              const entryY = entryCoord?.y;
              if (entryY == null || tpY == null || slY == null || startX == null) return null;

              const endCoord = d.time2 != null ? getCoords(d.time2, d.entry) : null;
              const endX = endCoord ? Math.max(startX + 30, endCoord.x) : startX + (d.boxW || 220);
              const boxW = Math.max(30, endX - startX);
              const midX = startX + boxW / 2;

              // Determine exact endTime of box for realistic execution check
              const startSec = toUnixSec(d.time);
              const endSec =
                d.time2 != null
                  ? toUnixSec(d.time2)
                  : toUnixSec(getPointFromCoords(endX, entryY)?.time) ?? startSec;

              const sim = simulatePositionExecution({
                isLong,
                entry: Number(d.entry),
                tp: Number(d.tp),
                sl: Number(d.sl),
                startTime: startSec,
                endTime: endSec,
                candles: visibleCandles,
                currentCandleTime: currentCandle ? toUnixSec(currentCandle.time) : null,
              });

              const entryStartX =
                sim.entered && sim.entryTime != null
                  ? Math.max(startX, Math.min(endX, getCoords(sim.entryTime, d.entry)?.x ?? startX))
                  : startX;
              const trackEndX =
                sim.entered && sim.trackTime != null
                  ? Math.max(entryStartX, Math.min(endX, getCoords(sim.trackTime, sim.trackPrice)?.x ?? entryStartX))
                  : startX;
              const trackEndY =
                sim.entered
                  ? (mainSeriesRef.current?.priceToCoordinate(sim.trackPrice) ?? entryY)
                  : entryY;

              const reachedW = sim.entered ? Math.max(2, trackEndX - entryStartX) : 0;
              const traversedW = sim.entered ? Math.max(0, trackEndX - startX) : 0;
              const inProfitSide = sim.entered && (isLong ? Number(sim.trackPrice) >= Number(d.entry) : Number(sim.trackPrice) <= Number(d.entry));
              const clampedTpTrackY = isLong ? Math.max(tpY, Math.min(entryY, trackEndY)) : Math.min(tpY, Math.max(entryY, trackEndY));
              const clampedSlTrackY = isLong ? Math.min(slY, Math.max(entryY, trackEndY)) : Math.max(slY, Math.min(entryY, trackEndY));
              const topY = isLong ? tpY : slY;
              const botY = isLong ? slY : tpY;
              const targetTopY = isLong ? tpY : entryY;
              const stopTopY = isLong ? entryY : slY;
              const targetH = Math.max(1, isLong ? entryY - tpY : tpY - entryY);
              const stopH = Math.max(1, isLong ? slY - entryY : entryY - slY);
              const rr = (Math.abs(d.tp - d.entry) / Math.max(0.000001, Math.abs(d.entry - d.sl))).toFixed(2);
              const pctDone = traversedW > 0 ? Math.round((traversedW / boxW) * 100) : 0;
              const tpCol = d.tpColor || '#089981';
              const slCol = d.slColor || '#f23645';
              const tpOp = d.tpOpacity ?? 0.2;
              const slOp = d.slOpacity ?? 0.2;
              const baseTpOp = Math.max(0.10, Math.min(0.22, tpOp * 0.85));
              const baseSlOp = Math.max(0.10, Math.min(0.22, slOp * 0.85));
              const reachedTpOp = Math.min(0.75, Math.max(0.42, tpOp + 0.28));
              const reachedSlOp = Math.min(0.75, Math.max(0.42, slOp + 0.28));
              const txtCol = d.textColor || '#ffffff';
              const txtOp = d.textOpacity ?? 1;
              const fSize = d.fontSize || 11;
              const lineCol = d.color || '#ffffff';
              const lineW = d.lineWidth ?? 1.5;
              const qtyVal = Math.round(((d.accountSize ?? 1000) * ((d.riskValue ?? 25) / 100)) / Math.max(0.0001, Math.abs(d.entry - d.sl)));
              const showLabels = d.showPriceLabels ?? true;

              const posHandles = [
                { cx: startX, cy: topY, handle: 'tl', cursor: 'nwse-resize', color: isLong ? '#10b981' : '#ef4444' },
                { cx: midX, cy: topY, handle: 'top', cursor: 'ns-resize', color: isLong ? '#10b981' : '#ef4444' },
                { cx: endX, cy: topY, handle: 'tr', cursor: 'nesw-resize', color: isLong ? '#10b981' : '#ef4444' },
                { cx: startX, cy: entryY, handle: 'left', cursor: 'ew-resize', color: '#3b82f6' },
                { cx: midX, cy: entryY, handle: 'entry', cursor: 'ns-resize', color: '#3b82f6' },
                { cx: endX, cy: entryY, handle: 'right', cursor: 'ew-resize', color: '#3b82f6' },
                { cx: startX, cy: botY, handle: 'bl', cursor: 'nesw-resize', color: isLong ? '#ef4444' : '#10b981' },
                { cx: midX, cy: botY, handle: 'bottom', cursor: 'ns-resize', color: isLong ? '#ef4444' : '#10b981' },
                { cx: endX, cy: botY, handle: 'br', cursor: 'nwse-resize', color: isLong ? '#ef4444' : '#10b981' },
              ];

            

  return (
                <g key={d.id} data-drawing-id={d.id} className={isPlacingTool ? 'pointer-events-none' : 'pointer-events-auto cursor-pointer'} pointerEvents={isPlacingTool ? 'none' : undefined} onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                  <rect x={startX} y={Math.min(tpY, slY)} width={boxW} height={Math.abs(slY - tpY)} fill="transparent" cursor="move" {...makeDragProps(d, 'body')} />
                  {/* Unreached base Target & Stop zones (lighter opacity) */}
                  <rect x={startX} y={targetTopY} width={boxW} height={targetH} fill={tpCol} fillOpacity={baseTpOp} stroke={tpCol} strokeWidth={Math.max(1, lineW)} cursor="move" {...makeDragProps(d, 'body')} />
                  <rect x={startX} y={stopTopY} width={boxW} height={stopH} fill={slCol} fillOpacity={baseSlOp} stroke={slCol} strokeWidth={Math.max(1, lineW)} cursor="move" {...makeDragProps(d, 'body')} />
                  {/* Distinct richer fill ONLY across the exact price zone reached by candles */}
                  {sim.entered && reachedW > 0 && inProfitSide && Math.abs(clampedTpTrackY - entryY) >= 1 && (
                    <rect
                      x={entryStartX}
                      y={Math.min(entryY, clampedTpTrackY)}
                      width={reachedW}
                      height={Math.max(2, Math.abs(clampedTpTrackY - entryY))}
                      fill={tpCol}
                      fillOpacity={reachedTpOp}
                      pointerEvents="none"
                    />
                  )}
                  {sim.entered && reachedW > 0 && !inProfitSide && Math.abs(clampedSlTrackY - entryY) >= 1 && (
                    <rect
                      x={entryStartX}
                      y={Math.min(entryY, clampedSlTrackY)}
                      width={reachedW}
                      height={Math.max(2, Math.abs(clampedSlTrackY - entryY))}
                      fill={slCol}
                      fillOpacity={reachedSlOp}
                      pointerEvents="none"
                    />
                  )}

                  {/* Entry separator */}
                  <line x1={startX} y1={entryY} x2={endX} y2={entryY} stroke={lineCol} strokeWidth={lineW} />

                  {/* Realistic live price tracking line: ONLY visible after candle touches Entry */}
                  {sim.entered && (
                    <>
                      <line x1={entryStartX} y1={entryY} x2={trackEndX} y2={trackEndY} stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="5,4" />
                      <circle cx={trackEndX} cy={trackEndY} r={3.5} fill={sim.hitOutcome === 'tp' ? '#10b981' : sim.hitOutcome === 'sl' ? '#ef4444' : '#94a3b8'} />
                    </>
                  )}

                  {/* Wide 16px edge drag hit lines on ALL 4 sides + Entry */}
                  <line x1={startX} y1={entryY} x2={endX} y2={entryY} stroke="transparent" strokeWidth={16} cursor="ns-resize" {...makeDragProps(d, 'entry')} />
                  <line x1={startX} y1={topY} x2={endX} y2={topY} stroke="transparent" strokeWidth={16} cursor="ns-resize" {...makeDragProps(d, 'top')} />
                  <line x1={startX} y1={botY} x2={endX} y2={botY} stroke="transparent" strokeWidth={16} cursor="ns-resize" {...makeDragProps(d, 'bottom')} />
                  <line x1={startX} y1={topY} x2={startX} y2={botY} stroke="transparent" strokeWidth={16} cursor="ew-resize" {...makeDragProps(d, 'left')} />
                  <line x1={endX} y1={topY} x2={endX} y2={botY} stroke="transparent" strokeWidth={16} cursor="ew-resize" {...makeDragProps(d, 'right')} />

                  {/* Labels */}
                  {showLabels && (
                    <>
                      <text x={startX + 8} y={isLong ? tpY + fSize + 3 : tpY - 6} fill={d.textColor || '#6ee7b7'} opacity={txtOp} fontSize={fSize} fontFamily="monospace" fontWeight="bold" style={{ pointerEvents: 'none' }}>
                        {d.compactStats ? `TP: ${formatPrice(d.tp)}` : `Target: ${formatPrice(d.tp)}`}
                      </text>
                      <text x={startX + 8} y={entryY - 5} fill={txtCol} opacity={txtOp} fontSize={fSize} fontFamily="monospace" fontWeight="bold" style={{ pointerEvents: 'none' }}>
                        {d.compactStats ? `R:R 1:${rr}` : `Entrée: ${formatPrice(d.entry)} · R:R 1:${rr} · Qty: ${qtyVal}${sim.entered && pctDone > 0 ? ` (${pctDone}%)` : ''}`}
                      </text>
                      <text x={startX + 8} y={isLong ? slY - 6 : slY + fSize + 4} fill={d.textColor || '#fca5a5'} opacity={txtOp} fontSize={fSize} fontFamily="monospace" fontWeight="bold" style={{ pointerEvents: 'none' }}>
                        {d.compactStats ? `SL: ${formatPrice(d.sl)}` : `Stop: ${formatPrice(d.sl)}`}
                      </text>
                    </>
                  )}
                  {d.text && (
                    <text x={startX + 8} y={entryY + fSize + 4} fill={txtCol} opacity={txtOp} fontSize={fSize} fontFamily="sans-serif" fontWeight="bold" style={{ pointerEvents: 'none' }}>
                      📝 {d.text}
                    </text>
                  )}

                  {/* 8 Perimeter + Entry handles (visible dot + r=16 hit halo) */}
                  {isSelected && posHandles.map((hd) => (
                    <g key={hd.handle}>
                      <circle cx={hd.cx} cy={hd.cy} r={16} fill="transparent" cursor={hd.cursor} {...makeDragProps(d, hd.handle)} />
                      <circle cx={hd.cx} cy={hd.cy} r={6} fill={hd.color} stroke="#ffffff" strokeWidth={2} pointerEvents="none" />
                    </g>
                  ))}
                </g>
              );
            }

            const p1Adv = getCoords(d.time, d.price);
            const p2Adv = d.time2 != null && d.price2 != null ? getCoords(d.time2, d.price2) : null;
            const resizeCursorAdv = getStretchCursor(p1Adv, p2Adv);
            const needsCoordFn = d.type === 'anchored_vwap' || Boolean(MULTI_POINT_PATTERNS[d.type]);
            const advNode = renderAdvancedDrawing({
              d: needsCoordFn ? { ...d, _coordFn: (t, pr) => getCoords(t, pr) } : d,
              p1: p1Adv,
              p2: p2Adv,
              candles: visibleCandles,
              isSelected,
              onClick: (e) => { e.stopPropagation(); setSelectedDrawingId(d.id); },
              dragHandlers: makeDragProps(d, 'body'),
            });
            if (advNode) {
              const isMultiPts = Boolean(MULTI_POINT_PATTERNS[d.type]) && Array.isArray(d.points) && d.points.length >= 2;
            

  return (
                <g key={d.id} data-drawing-id={d.id}>
                  {advNode}
                  {isSelected && isMultiPts ? (
                    d.points.map((rawPt, ptIdx) => {
                      const sc = getCoords(rawPt.time, rawPt.price);
                      if (!sc) return null;
                    

  return (
                        <g key={ptIdx}>
                          <circle cx={sc.x} cy={sc.y} r={16} fill="transparent" cursor="move" {...makeDragProps(d, `pt_${ptIdx}`)} />
                          <circle cx={sc.x} cy={sc.y} r={5.5} fill="#ffffff" stroke="#2962ff" strokeWidth={2} pointerEvents="none" />
                        </g>
                      );
                    })
                  ) : (
                    <>
                      {isSelected && p1Adv && (
                        <>
                          <circle cx={p1Adv.x} cy={p1Adv.y} r={16} fill="transparent" cursor={resizeCursorAdv} {...makeDragProps(d, 'p1')} />
                          <circle cx={p1Adv.x} cy={p1Adv.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} pointerEvents="none" />
                        </>
                      )}
                      {isSelected && p2Adv && (
                        <>
                          <circle cx={p2Adv.x} cy={p2Adv.y} r={16} fill="transparent" cursor={resizeCursorAdv} {...makeDragProps(d, 'p2')} />
                          <circle cx={p2Adv.x} cy={p2Adv.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} pointerEvents="none" />
                        </>
                      )}
                    </>
                  )}
                </g>
              );
            }

            if (p1Adv && p2Adv) {
              const lCol = d.color || '#3b82f6';
              const lDash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
              const markerId = `bt-gen-arrow-${d.id}`;
              const hasArr = d.type === 'arrow' || d.type === 'arrow_line' || d.type === 'arrow_marker' || d.lineEndRight === 'arrow';
              const genLayout = computeLineTextCutout({
                x1: p1Adv.x,
                y1: p1Adv.y,
                x2: p2Adv.x,
                y2: p2Adv.y,
                text: d.text,
                textVAlign: d.textVAlign || 'Middle',
                textHAlign: d.textHAlign || 'Center',
                fontSize: d.fontSize || 16,
                maskId: `bt-gen-mask-${d.id}`,
              });
            

  return (
                <g key={d.id} data-drawing-id={d.id} className={isPlacingTool ? 'pointer-events-none' : 'pointer-events-auto cursor-pointer'} pointerEvents={isPlacingTool ? 'none' : undefined} onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }} {...makeDragProps(d, 'body')}>
                  <LineCutoutMask layout={genLayout} />
                  {hasArr && (
                    <defs>
                      <marker id={markerId} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto-start-reverse">
                        <path d="M 0 0 L 8 4 L 0 8 z" fill={lCol} />
                      </marker>
                    </defs>
                  )}
                  <line x1={p1Adv.x} y1={p1Adv.y} x2={p2Adv.x} y2={p2Adv.y} stroke={lCol} strokeWidth={d.lineWidth ?? 1.5} strokeDasharray={lDash} markerEnd={hasArr ? `url(#${markerId})` : undefined} mask={genLayout?.hasCutout ? `url(#${genLayout.maskId})` : undefined} />
                  <line x1={p1Adv.x} y1={p1Adv.y} x2={p2Adv.x} y2={p2Adv.y} stroke="transparent" strokeWidth={20} cursor="move" {...makeDragProps(d, 'body')} />
                  {d.text && <LineTextOverlay layout={genLayout} color={d.textColor || '#f1f5f9'} opacity={d.textOpacity ?? 1} bold={d.textBold} italic={d.textItalic} />}
                  {isSelected && (
                    <>
                      <circle cx={p1Adv.x} cy={p1Adv.y} r={16} fill="transparent" cursor={resizeCursorAdv} {...makeDragProps(d, 'p1')} />
                      <circle cx={p1Adv.x} cy={p1Adv.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} pointerEvents="none" />
                      <circle cx={p2Adv.x} cy={p2Adv.y} r={16} fill="transparent" cursor={resizeCursorAdv} {...makeDragProps(d, 'p2')} />
                      <circle cx={p2Adv.x} cy={p2Adv.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} pointerEvents="none" />
                    </>
                  )}
                </g>
              );
            }

            return null;
          })}

      {/* Hardware-synced imperative drag overlay (0.01ms DOM updates, zero React lag) */}
      <g ref={dragProxyRef} style={{ display: 'none', pointerEvents: 'none', transition: 'none' }}>
        <rect ref={proxyRectRef} fillOpacity="0.18" strokeWidth="1.5" style={{ display: 'none' }} />
        <rect ref={proxyPosTpRef} fill="#089981" fillOpacity="0.22" stroke="#089981" strokeWidth="1.5" style={{ display: 'none' }} />
        <rect ref={proxyPosSlRef} fill="#f23645" fillOpacity="0.22" stroke="#f23645" strokeWidth="1.5" style={{ display: 'none' }} />
        <line ref={proxyPosEntryRef} stroke="#ffffff" strokeWidth="1.5" style={{ display: 'none' }} />
        {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
          <line
            key={idx}
            ref={(el) => { proxyFibRefs.current[idx] = el; }}
            stroke="#38bdf8"
            strokeWidth="1.5"
            style={{ display: 'none' }}
          />
        ))}
        <line ref={proxyLineRef} stroke="#3b82f6" strokeWidth="2" style={{ display: 'none' }} />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
          <circle
            key={idx}
            ref={(el) => { proxyHandlesRef.current[idx] = el; }}
            r="6"
            fill="#60a5fa"
            stroke="#ffffff"
            strokeWidth="2"
            style={{ display: 'none' }}
          />
        ))}
      </g>

      {lockVerticalCursor && lockedCursorTime != null && (() => {
        const vc = getCoords(lockedCursorTime, currentPrice || selectedPair.base);
        if (!vc) return null;
      

  return (
          <line x1={vc.x} y1={0} x2={vc.x} y2="100%" stroke="#3b82f6" strokeWidth={1.25} strokeDasharray="4,4" className="pointer-events-none" />
        );
      })()}

      {cursorMode === 'demonstration' && laserPos && (
        <g className="pointer-events-none">
          <circle cx={laserPos.x} cy={laserPos.y} r={10} fill="rgba(239, 68, 68, 0.25)" />
          <circle cx={laserPos.x} cy={laserPos.y} r={4.5} fill="#ef4444" stroke="#ffffff" strokeWidth={1.2} />
        </g>
      )}

      {isBrushing && brushPoints.length > 1 && (
        <path
          d={brushPoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')}
          fill="none"
          stroke={activeDrawingTool === 'highlighter' ? 'rgba(250, 204, 21, 0.45)' : '#38bdf8'}
          strokeWidth={activeDrawingTool === 'highlighter' ? 14 : 2.5}
        />
      )}
    </svg>
  );
});

export default BacktestDrawingsSvg;
