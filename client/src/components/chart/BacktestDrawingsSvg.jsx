import { memo, useState, useRef, useEffect, useCallback } from 'react';
import { isDrawingVisibleOnTimeframe } from './TradingViewDrawingToolbar.jsx';
import { renderAdvancedDrawing } from './SharedAdvancedDrawings.jsx';
import {
  computeLineTextCutout,
  LineCutoutMask,
  LineTextOverlay,
  computeRectTextPos,
  getStretchCursor,
} from '../../utils/drawingTextLayout.jsx';

/**
 * Isolated memoized SVG overlay for Backtesting drawings:
 * - Viewport pan/zoom/Y-axis sync lives strictly inside this component (zero parent re-render).
 * - Stretching/dragging mutates an imperative <g ref={dragProxyRef}> synchronously on
 *   pointermove (<0.01ms per move, zero React state lag) so handles stay glued 1:1 to cursor.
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
  dragState,
  setDragState,
  dragStateRef,
  commitDragRef,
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
  const svgRef = useRef(null);
  const dragProxyRef = useRef(null);
  const proxyLineRef = useRef(null);
  const proxyRectRef = useRef(null);
  const proxyPosTpRef = useRef(null);
  const proxyPosSlRef = useRef(null);
  const proxyPosEntryRef = useRef(null);
  const proxyH1Ref = useRef(null);
  const proxyH2Ref = useRef(null);
  const proxyH3Ref = useRef(null);
  const proxyH4Ref = useRef(null);
  const lastDragClientRef = useRef(null);
  const prevViewportSigRef = useRef('');

  // Keep SVG strictly welded to Lightweight Charts canvas across horizontal pan,
  // vertical scroll/axis scaling, pinch-zoom, resize, replay ticks, and timeframe changes.
  useEffect(() => {
    const chart = chartInstanceRef.current;
    const container = chartContainerRef.current;
    if (!chart || !container) return;

    let rafId = null;
    const checkAndSync = () => {
      rafId = null;
      const ts = chart.timeScale();
      const series = mainSeriesRef.current;
      const lr = ts.getVisibleLogicalRange?.();
      const p1Y = series ? series.priceToCoordinate(selectedPair?.base || currentPrice || 1) : 0;
      const p2Y = series ? series.priceToCoordinate((selectedPair?.base || currentPrice || 1) * 1.05) : 0;
      const sig = `${lr?.from?.toFixed(3) ?? ''}|${lr?.to?.toFixed(3) ?? ''}|${p1Y?.toFixed(2) ?? ''}|${p2Y?.toFixed(2) ?? ''}|${container.clientWidth}x${container.clientHeight}`;
      if (sig !== prevViewportSigRef.current) {
        prevViewportSigRef.current = sig;
        setViewportTick((t) => (t + 1) % 1000000);
      }
    };

    const schedulePostPaintSync = () => {
      if (rafId == null) rafId = window.requestAnimationFrame(checkAndSync);
    };

    const ts = chart.timeScale();
    ts.subscribeVisibleTimeRangeChange(schedulePostPaintSync);
    ts.subscribeVisibleLogicalRangeChange(schedulePostPaintSync);

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedulePostPaintSync) : null;
    ro?.observe(container);

    const onInteractMove = (e) => {
      if (e.buttons || e.touches) schedulePostPaintSync();
    };
    container.addEventListener('wheel', schedulePostPaintSync, { passive: true });
    container.addEventListener('pointermove', onInteractMove, { passive: true });
    container.addEventListener('touchmove', schedulePostPaintSync, { passive: true });
    container.addEventListener('pointerup', schedulePostPaintSync, { passive: true });

    // Double-RAF immediately after mount / candle data / timeframe swap
    schedulePostPaintSync();
    const timer = window.setTimeout(schedulePostPaintSync, 40);

    return () => {
      if (rafId != null) window.cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
      try {
        ts.unsubscribeVisibleTimeRangeChange(schedulePostPaintSync);
        ts.unsubscribeVisibleLogicalRangeChange(schedulePostPaintSync);
      } catch {}
      ro?.disconnect();
      container.removeEventListener('wheel', schedulePostPaintSync);
      container.removeEventListener('pointermove', onInteractMove);
      container.removeEventListener('touchmove', schedulePostPaintSync);
      container.removeEventListener('pointerup', schedulePostPaintSync);
    };
  }, [chartInstanceRef, chartContainerRef, mainSeriesRef, visibleCandles, timeframe, selectedPair?.symbol, currentPrice]);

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
          const init = ds.initialDrawing;

          if (d.type === 'long_position' || d.type === 'short_position') {
            if (ds.handle === 'tp') return { ...d, tp: Number(currPrice.toFixed(dp)) };
            if (ds.handle === 'sl') return { ...d, sl: Number(currPrice.toFixed(dp)) };
            if (ds.handle === 'entry') {
              const delta = currPrice - init.entry;
              return {
                ...d,
                entry: Number(currPrice.toFixed(dp)),
                tp: Number((init.tp + delta).toFixed(dp)),
                sl: Number((init.sl + delta).toFixed(dp)),
              };
            }
            if (ds.handle === 'width') {
              const startX = getCoords(d.time, d.entry)?.x;
              if (startX != null) {
                return { ...d, boxW: Math.round(Math.max(60, pixelX - startX)) };
              }
            }
            if (ds.handle === 'body') {
              const startPrice = mainSeriesRef.current.coordinateToPrice(ds.startY - rect.top);
              const deltaP = currPrice - (startPrice || init.entry);
              const startT = toUnixSec(getPointFromCoords(ds.startX - rect.left, ds.startY - rect.top)?.time);
              const deltaT = curT != null && startT != null ? curT - startT : 0;
              return {
                ...d,
                entry: Number((init.entry + deltaP).toFixed(dp)),
                tp: Number((init.tp + deltaP).toFixed(dp)),
                sl: Number((init.sl + deltaP).toFixed(dp)),
                time: init.time != null ? (toUnixSec(init.time) || init.time) + deltaT : init.time,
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

          if (ds.handle === 'p1') return { ...d, price: currPrice, time: curT ?? init.time };
          if (ds.handle === 'p2') return { ...d, price2: currPrice, time2: curT ?? init.time2 };
          if (ds.handle === 'tr') return { ...d, price: currPrice, time2: curT ?? init.time2 };
          if (ds.handle === 'bl') return { ...d, price2: currPrice, time: curT ?? init.time };
          if (ds.handle === 'body') {
            const startPrice = mainSeriesRef.current.coordinateToPrice(ds.startY - rect.top);
            const deltaP = currPrice - (startPrice || init.price);
            const startT = toUnixSec(getPointFromCoords(ds.startX - rect.left, ds.startY - rect.top)?.time);
            const t1 = toUnixSec(init.time);
            const t2 = toUnixSec(init.time2);
            const deltaT = curT != null && startT != null ? curT - startT : 0;
            return {
              ...d,
              price: Number((init.price + deltaP).toFixed(dp)),
              price2: init.price2 != null ? Number((init.price2 + deltaP).toFixed(dp)) : init.price2,
              time: t1 != null ? t1 + deltaT : init.time,
              time2: t2 != null && Number.isFinite(t2) ? t2 + deltaT : init.time2,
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

  const hideProxy = useCallback(() => {
    if (dragProxyRef.current) dragProxyRef.current.style.display = 'none';
    if (svgRef.current) {
      svgRef.current.querySelectorAll('[data-hidden-by-drag="true"]').forEach((el) => {
        el.style.visibility = '';
        el.removeAttribute('data-hidden-by-drag');
      });
    }
  }, []);

  const isDragging = Boolean(dragState);

  // Imperative 0.01ms synchronous SVG DOM update during stretch/drag (ZERO React re-render per pixel)
  useEffect(() => {
    if (!isDragging) {
      hideProxy();
      lastDragClientRef.current = null;
      return;
    }

    const ds = dragStateRef.current;
    const container = chartContainerRef.current;
    if (!ds || !container || !dragProxyRef.current) return;

    const init = ds.initialDrawing || {};
    const rect = container.getBoundingClientRect();
    const startPx = ds.startX - rect.left;
    const startPy = ds.startY - rect.top;

    // Resolve initial pixel anchors ONCE at drag start
    let base1 = null;
    let base2 = null;
    if (init.type === 'horizontal') {
      const y0 = mainSeriesRef.current?.priceToCoordinate(init.price);
      if (y0 != null) {
        base1 = { x: 0, y: y0 };
        base2 = { x: rect.width, y: y0 };
      }
    } else if (init.type === 'vertical') {
      const x0 = chartInstanceRef.current?.timeScale().timeToCoordinate(toUnixSec(init.time) || init.time);
      if (x0 != null) {
        base1 = { x: x0, y: 0 };
        base2 = { x: x0, y: rect.height };
      }
    } else if (init.type === 'long_position' || init.type === 'short_position') {
      const eCoord = getCoords(init.time, init.entry);
      const tpY0 = mainSeriesRef.current?.priceToCoordinate(init.tp);
      const slY0 = mainSeriesRef.current?.priceToCoordinate(init.sl);
      if (eCoord && tpY0 != null && slY0 != null) {
        base1 = { x: eCoord.x, y: eCoord.y, tpY: tpY0, slY: slY0, boxW: init.boxW || 240 };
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

    // Hide static drawing only after first move (or immediately during placement)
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
      hideEl(proxyH1Ref.current);
      hideEl(proxyH2Ref.current);
      hideEl(proxyH3Ref.current);
      hideEl(proxyH4Ref.current);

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
        showEl(proxyH1Ref.current);
        proxyH1Ref.current.setAttribute('cx', '60');
        proxyH1Ref.current.setAttribute('cy', String(py));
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
        showEl(proxyH1Ref.current);
        proxyH1Ref.current.setAttribute('cx', String(px));
        proxyH1Ref.current.setAttribute('cy', '60');
        return;
      }

      if ((init.type === 'long_position' || init.type === 'short_position') && base1) {
        const isLong = init.type === 'long_position';
        let sx = base1.x;
        let ey = base1.y;
        let tpY = base1.tpY;
        let slY = base1.slY;
        let bw = base1.boxW;
        if (ds.handle === 'tp') tpY = py;
        else if (ds.handle === 'sl') slY = py;
        else if (ds.handle === 'entry') {
          const dy = py - ey;
          ey = py;
          tpY += dy;
          slY += dy;
        } else if (ds.handle === 'width') {
          bw = Math.max(60, px - sx);
        } else if (ds.handle === 'body') {
          const dx = px - startPx;
          const dy = py - startPy;
          sx += dx;
          ey += dy;
          tpY += dy;
          slY += dy;
        }
        const tTop = isLong ? tpY : ey;
        const sTop = isLong ? ey : slY;
        showEl(proxyPosTpRef.current);
        proxyPosTpRef.current.setAttribute('x', String(sx));
        proxyPosTpRef.current.setAttribute('y', String(tTop));
        proxyPosTpRef.current.setAttribute('width', String(bw));
        proxyPosTpRef.current.setAttribute('height', String(Math.max(1, isLong ? ey - tpY : tpY - ey)));

        showEl(proxyPosSlRef.current);
        proxyPosSlRef.current.setAttribute('x', String(sx));
        proxyPosSlRef.current.setAttribute('y', String(sTop));
        proxyPosSlRef.current.setAttribute('width', String(bw));
        proxyPosSlRef.current.setAttribute('height', String(Math.max(1, isLong ? slY - ey : ey - slY)));

        showEl(proxyPosEntryRef.current);
        proxyPosEntryRef.current.setAttribute('x1', String(sx));
        proxyPosEntryRef.current.setAttribute('y1', String(ey));
        proxyPosEntryRef.current.setAttribute('x2', String(sx + bw));
        proxyPosEntryRef.current.setAttribute('y2', String(ey));

        showEl(proxyH1Ref.current);
        proxyH1Ref.current.setAttribute('cx', String(sx));
        proxyH1Ref.current.setAttribute('cy', String(ey));
        showEl(proxyH2Ref.current);
        proxyH2Ref.current.setAttribute('cx', String(sx + bw / 2));
        proxyH2Ref.current.setAttribute('cy', String(tpY));
        showEl(proxyH3Ref.current);
        proxyH3Ref.current.setAttribute('cx', String(sx + bw / 2));
        proxyH3Ref.current.setAttribute('cy', String(slY));
        showEl(proxyH4Ref.current);
        proxyH4Ref.current.setAttribute('cx', String(sx + bw));
        proxyH4Ref.current.setAttribute('cy', String(ey));
        return;
      }

      if (TEXT_TOOL_TYPES.includes(init.type)) {
        showEl(proxyH1Ref.current);
        proxyH1Ref.current.setAttribute('cx', String(px));
        proxyH1Ref.current.setAttribute('cy', String(py));
        return;
      }

      if (!base1 || !base2) return;
      let p1 = { ...base1 };
      let p2 = { ...base2 };
      if (ds.handle === 'p1') p1 = { x: px, y: py };
      else if (ds.handle === 'p2') p2 = { x: px, y: py };
      else if (ds.handle === 'tr') {
        p1 = { x: base1.x, y: py };
        p2 = { x: px, y: base2.y };
      } else if (ds.handle === 'bl') {
        p1 = { x: px, y: base1.y };
        p2 = { x: base2.x, y: py };
      } else if (ds.handle === 'body') {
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
      }

      if (!isBoxLike || init.type === 'fibonacci') {
        showEl(proxyLineRef.current);
        let x1 = p1.x;
        let y1 = p1.y;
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

      showEl(proxyH1Ref.current);
      proxyH1Ref.current.setAttribute('cx', String(p1.x));
      proxyH1Ref.current.setAttribute('cy', String(p1.y));
      showEl(proxyH2Ref.current);
      proxyH2Ref.current.setAttribute('cx', String(p2.x));
      proxyH2Ref.current.setAttribute('cy', String(p2.y));

      if (init.type === 'rectangle') {
        showEl(proxyH3Ref.current);
        proxyH3Ref.current.setAttribute('cx', String(p2.x));
        proxyH3Ref.current.setAttribute('cy', String(p1.y));
        showEl(proxyH4Ref.current);
        proxyH4Ref.current.setAttribute('cx', String(p1.x));
        proxyH4Ref.current.setAttribute('cy', String(p2.y));
      }
    };

    const handlePointerMove = (e) => {
      const curDs = dragStateRef.current;
      if (!curDs) return;
      if (!curDs.moved && (Math.abs(e.clientX - curDs.startX) >= 5 || Math.abs(e.clientY - curDs.startY) >= 5)) {
        curDs.moved = true;
      }
      if (TEXT_TOOL_TYPES.includes(curDs.initialDrawing?.type) && curDs.moved) {
        didDragTextRef.current = true;
      }
      lastDragClientRef.current = { clientX: e.clientX, clientY: e.clientY };
      ensureStaticHidden();
      drawImperativeFrame(e.clientX, e.clientY);
    };

    const handlePointerUp = (e) => {
      const curDs = dragStateRef.current;
      if (curDs?.moved || lastDragClientRef.current) {
        commitDragCoords(e?.clientX, e?.clientY);
      }
      if (curDs?.fromPlacement && !curDs?.moved) {
        // 1st click placed p1 -> keep stretching p2 synchronously until 2nd click
        return;
      }
      hideProxy();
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
    return () => {
      hideProxy();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [
    isDragging,
    hideProxy,
    dragStateRef,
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
    commitDragCoords,
    setDragState,
    lastFinishPlacementTimeRef,
    keepDrawingRef,
    activeDrawingToolRef,
    setActiveDrawingTool,
  ]);

  return (
    <svg
      ref={svgRef}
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
                  className="pointer-events-auto cursor-pointer"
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
                      r={4}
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
                <g key={d.id} data-drawing-id={d.id} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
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
                  <line
                    x1={0}
                    y1={y}
                    x2="100%"
                    y2={y}
                    stroke="transparent"
                    strokeWidth={18}
                    cursor="ns-resize"
                    {...makeDragProps(d, 'horizontal')}
                  />
                  {d.text ? (
                    <LineTextOverlay
                      layout={hTextLayout}
                      color={d.textColor || d.color || '#f1f5f9'}
                      opacity={d.textOpacity ?? 1}
                      bold={d.textBold}
                      italic={d.textItalic}
                    />
                  ) : (
                    <>
                      <rect
                        x={12}
                        y={y - 10}
                        width={badgeW}
                        height={20}
                        rx={4}
                        fill="#0d1322"
                        stroke={d.color || '#3b82f6'}
                        strokeWidth={1}
                        cursor="ns-resize"
                        {...makeDragProps(d, 'horizontal')}
                      />
                      <text
                        x={18}
                        y={y + 4}
                        fill="#f1f5f9"
                        fontSize={10}
                        fontFamily="monospace"
                        fontWeight="bold"
                        cursor="ns-resize"
                        {...makeDragProps(d, 'horizontal')}
                      >
                        {labelText}
                      </text>
                    </>
                  )}
                  {isSelected && (
                    <circle
                      cx={60}
                      cy={y}
                      r={5.5}
                      fill="#60a5fa"
                      stroke="#fff"
                      strokeWidth={1.5}
                      cursor="ns-resize"
                      {...makeDragProps(d, 'horizontal')}
                    />
                  )}
                </g>
              );
            }

            if (d.type === 'vertical') {
              const x = chartInstanceRef.current?.timeScale().timeToCoordinate(toUnixSec(d.time) || d.time);
              if (x == null) return null;
              return (
                <g key={d.id} data-drawing-id={d.id} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                  <line
                    x1={x}
                    y1={0}
                    x2={x}
                    y2="100%"
                    stroke={d.color || '#3b82f6'}
                    strokeWidth={d.lineWidth || 2}
                    strokeDasharray={d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none'}
                  />
                  <line
                    x1={x}
                    y1={0}
                    x2={x}
                    y2="100%"
                    stroke="transparent"
                    strokeWidth={18}
                    cursor="ew-resize"
                    {...makeDragProps(d, 'vertical')}
                  />
                  {d.text && (
                    <g>
                      <rect x={x + 4} y={30} width={Math.max(60, d.text.length * 7 + 10)} height={18} rx={3} fill="#0d1322" stroke={d.color || '#3b82f6'} strokeWidth={1} />
                      <text
                        x={x + 8}
                        y={42}
                        fill={d.textColor || '#e2e8f0'}
                        opacity={d.textOpacity ?? 1}
                        fontSize={d.fontSize || 11}
                        fontWeight={d.textBold ? 'bold' : 'normal'}
                        fontStyle={d.textItalic ? 'italic' : 'normal'}
                      >
                        {d.text}
                      </text>
                    </g>
                  )}
                  {isSelected && (
                    <circle
                      cx={x}
                      cy={60}
                      r={5.5}
                      fill="#60a5fa"
                      stroke="#fff"
                      strokeWidth={1.5}
                      cursor="ew-resize"
                      {...makeDragProps(d, 'vertical')}
                    />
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
                <g
                  key={d.id}
                  data-drawing-id={d.id}
                  opacity={d.lineOpacity ?? 1}
                  className="pointer-events-auto cursor-pointer"
                  onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}
                >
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
                  <line
                    x1={x1Eff}
                    y1={y1Eff}
                    x2={x2Eff}
                    y2={y2Eff}
                    stroke="transparent"
                    strokeWidth={20}
                    cursor="move"
                    {...makeDragProps(d, 'body')}
                  />
                  {d.showMiddlePoint && (
                    <circle cx={midX} cy={midY} r={3.5} fill={lCol} stroke="#ffffff" strokeWidth={1} />
                  )}
                  {d.showPriceLabels && (
                    <>
                      <text x={p1.x + 6} y={p1.y - 6} fill={lCol} fontSize={10} fontFamily="monospace" fontWeight="bold">
                        {formatPrice(d.price)}
                      </text>
                      <text x={p2.x + 6} y={p2.y - 6} fill={lCol} fontSize={10} fontFamily="monospace" fontWeight="bold">
                        {formatPrice(d.price2)}
                      </text>
                    </>
                  )}
                  {showStats && (
                    <text x={statsX + 8} y={statsY + 14} fill={lCol} fontSize={11} fontFamily="monospace" fontWeight="bold">
                      {diffP >= 0 ? '+' : ''}{formatPrice(diffP)} ({pctP}%)
                    </text>
                  )}
                  {d.text && (
                    <LineTextOverlay
                      layout={textLayout}
                      color={d.textColor || '#f1f5f9'}
                      opacity={d.textOpacity ?? 1}
                      bold={d.textBold}
                      italic={d.textItalic}
                    />
                  )}
                  {isSelected && (
                    <>
                      <circle cx={p1.x} cy={p1.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} cursor={resizeCursor} {...makeDragProps(d, 'p1')} />
                      <circle cx={p2.x} cy={p2.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} cursor={resizeCursor} {...makeDragProps(d, 'p2')} />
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
                <g key={d.id} data-drawing-id={d.id} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                  <LineCutoutMask layout={rayLayout} />
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={extX}
                    y2={extY}
                    stroke={d.color || '#3b82f6'}
                    strokeWidth={d.lineWidth || 2}
                    strokeDasharray={d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none'}
                    mask={rayLayout?.hasCutout ? `url(#${rayLayout.maskId})` : undefined}
                  />
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={extX}
                    y2={extY}
                    stroke="transparent"
                    strokeWidth={20}
                    cursor="move"
                    {...makeDragProps(d, 'body')}
                  />
                  {d.text && (
                    <LineTextOverlay
                      layout={rayLayout}
                      color={d.textColor || '#f1f5f9'}
                      opacity={d.textOpacity ?? 1}
                      bold={d.textBold}
                      italic={d.textItalic}
                    />
                  )}
                  {isSelected && (
                    <>
                      <circle cx={p1.x} cy={p1.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} cursor={resizeCursor} {...makeDragProps(d, 'p1')} />
                      <circle cx={p2.x} cy={p2.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} cursor={resizeCursor} {...makeDragProps(d, 'p2')} />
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
              return (
                <g
                  key={d.id}
                  data-drawing-id={d.id}
                  opacity={d.lineOpacity ?? 1}
                  className="pointer-events-auto cursor-pointer"
                  onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}
                >
                  <rect
                    x={rx}
                    y={ry}
                    width={rw}
                    height={rh}
                    fill={showBg ? bgCol : 'transparent'}
                    fillOpacity={showBg ? (d.fillOpacity ?? 0.2) : 0}
                    stroke={strokeCol}
                    strokeWidth={d.lineWidth ?? 1}
                    strokeDasharray={dash}
                    cursor="move"
                    {...makeDragProps(d, 'body')}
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
                      cursor="move"
                      {...makeDragProps(d, 'body')}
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
                  {isSelected && (
                    <>
                      <circle cx={p1.x} cy={p1.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="nwse-resize" {...makeDragProps(d, 'p1')} />
                      <circle cx={p2.x} cy={p2.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="nwse-resize" {...makeDragProps(d, 'p2')} />
                      <circle cx={p2.x} cy={p1.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="nesw-resize" {...makeDragProps(d, 'tr')} />
                      <circle cx={p1.x} cy={p2.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor="nesw-resize" {...makeDragProps(d, 'bl')} />
                    </>
                  )}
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
              const labelAnchor =
                d.labelsHAlign === 'Center' ? 'middle' : d.labelsHAlign === 'Left' ? 'end' : 'start';
              const labelX =
                d.labelsHAlign === 'Center'
                  ? (minX + maxX) / 2
                  : d.labelsHAlign === 'Left'
                  ? minX - 8
                  : maxX + 8;
              const resizeCursor = getStretchCursor(p1, p2);

              return (
                <g key={d.id} data-drawing-id={d.id} opacity={fibOpacity} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                  <rect
                    x={minX}
                    y={topY}
                    width={Math.max(20, maxX - minX)}
                    height={Math.max(20, botY - topY)}
                    fill={showBg ? (d.fillColor || d.color || '#2962ff') : 'transparent'}
                    fillOpacity={showBg ? (d.fillOpacity ?? 0.12) : 0}
                    cursor="move"
                    {...makeDragProps(d, 'body')}
                  />
                  {(d.showTrendLine ?? true) && (
                    <line
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke={d.useCustomColor && d.color ? d.color : (d.trendLineColor || '#787b86')}
                      strokeWidth={1.5}
                      strokeDasharray={trendDash}
                      cursor="move"
                      {...makeDragProps(d, 'body')}
                    />
                  )}
                  {lvls.map((lvl) => {
                    const lvlPrice = d.reverse ? d.price + diff * lvl : d.price2 - diff * lvl;
                    const lvlY = mainSeriesRef.current?.priceToCoordinate(lvlPrice);
                    if (lvlY == null) return null;
                    const col = getFibColor(lvl);
                    const lvlText = d.levelsMode === 'Percent' ? `${(lvl * 100).toFixed(1)}%` : `${lvl}`;
                    const labelStr =
                      (d.showLevels ?? true) && (d.showPrices ?? true)
                        ? `${lvlText} (${formatPrice(lvlPrice)})`
                        : (d.showLevels ?? true)
                        ? lvlText
                        : (d.showPrices ?? true)
                        ? `${formatPrice(lvlPrice)}`
                        : '';
                    return (
                      <g key={lvl}>
                        <line
                          x1={minX}
                          y1={lvlY}
                          x2={maxX}
                          y2={lvlY}
                          stroke={col}
                          strokeWidth={d.lineWidth || 1.75}
                          strokeDasharray={fibDash}
                          cursor="move"
                          {...makeDragProps(d, 'body')}
                        />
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
                      <circle cx={p1.x} cy={p1.y} r={7} fill="#ffffff" stroke="#2962ff" strokeWidth={2.5} cursor={resizeCursor} {...makeDragProps(d, 'p1')} />
                      <circle cx={p2.x} cy={p2.y} r={7} fill="#ffffff" stroke="#2962ff" strokeWidth={2.5} cursor={resizeCursor} {...makeDragProps(d, 'p2')} />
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
                <g key={d.id} data-drawing-id={d.id} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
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
                      <circle cx={p1.x} cy={p1.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} cursor="nwse-resize" {...makeDragProps(d, 'p1')} />
                      <circle cx={p2.x} cy={p2.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} cursor="nwse-resize" {...makeDragProps(d, 'p2')} />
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
                <g key={d.id} data-drawing-id={d.id} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                  <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={d.color || '#3b82f6'} strokeWidth={2} cursor="move" {...makeDragProps(d, 'body')} />
                  <line x1={p1.x} y1={p1.y - offY} x2={p2.x} y2={p2.y - offY} stroke={d.color || '#3b82f6'} strokeWidth={1.5} strokeDasharray="4,4" />
                  <line x1={p1.x} y1={p1.y - offY * 1.618} x2={p2.x} y2={p2.y - offY * 1.618} stroke={d.color || '#3b82f6'} strokeWidth={1} strokeDasharray="3,3" />
                  <polygon
                    points={`${p1.x},${p1.y} ${p2.x},${p2.y} ${p2.x},${p2.y - offY} ${p1.x},${p1.y - offY}`}
                    fill="#3b82f6"
                    fillOpacity={0.08}
                    cursor="move"
                    {...makeDragProps(d, 'body')}
                  />
                  {isSelected && (
                    <>
                      <circle cx={p1.x} cy={p1.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} cursor={resizeCursor} {...makeDragProps(d, 'p1')} />
                      <circle cx={p2.x} cy={p2.y} r={6} fill="#60a5fa" stroke="#fff" strokeWidth={2} cursor={resizeCursor} {...makeDragProps(d, 'p2')} />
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
              const boxW = d.boxW || 240;
              const endX = startX + boxW;
              const currentX = currentCandle ? getCoords(currentCandle.time, currentCandle.close)?.x : startX;
              const progX = currentX != null ? Math.max(startX, Math.min(currentX, endX)) : startX;
              const livePrice = currentCandle ? Math.max(Math.min(d.sl, d.tp), Math.min(Math.max(d.sl, d.tp), currentCandle.close)) : d.tp;
              const liveY = currentX != null && currentX > startX ? (mainSeriesRef.current?.priceToCoordinate(livePrice) ?? tpY) : tpY;
              const arrowEndX = currentX != null && currentX > startX ? progX : endX;
              const traversedW = Math.max(0, progX - startX);
              const remainingW = Math.max(0, endX - progX);
              const targetH = Math.max(1, isLong ? entryY - tpY : tpY - entryY);
              const stopH = Math.max(1, isLong ? slY - entryY : entryY - slY);
              const rr = (Math.abs(d.tp - d.entry) / Math.max(0.000001, Math.abs(d.entry - d.sl))).toFixed(2);
              const pctDone = Math.round((traversedW / boxW) * 100);
              const tpCol = d.tpColor || '#089981';
              const slCol = d.slColor || '#f23645';
              const tpOp = d.tpOpacity ?? 0.2;
              const slOp = d.slOpacity ?? 0.2;
              const txtCol = d.textColor || '#ffffff';
              const txtOp = d.textOpacity ?? 1;
              const fSize = d.fontSize || 11;
              const lineCol = d.color || '#ffffff';
              const lineW = d.lineWidth ?? 1.5;
              const qtyVal = Math.round(((d.accountSize ?? 1000) * ((d.riskValue ?? 25) / 100)) / Math.max(0.0001, Math.abs(d.entry - d.sl)));
              const showLabels = d.showPriceLabels ?? true;
              const targetTopY = isLong ? tpY : entryY;
              const stopTopY = isLong ? entryY : slY;

              return (
                <g key={d.id} data-drawing-id={d.id} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }}>
                  <rect x={startX} y={Math.min(tpY, slY)} width={boxW} height={Math.abs(slY - tpY)} fill="transparent" cursor="move" {...makeDragProps(d, 'body')} />
                  {traversedW > 0 && (
                    <rect x={startX} y={targetTopY} width={traversedW} height={targetH} fill={tpCol} fillOpacity={Math.min(0.85, tpOp + 0.35)} stroke={tpCol} strokeWidth={lineW} strokeDasharray="4,4" cursor="move" {...makeDragProps(d, 'body')} />
                  )}
                  {remainingW > 0 && (
                    <rect x={progX} y={targetTopY} width={remainingW} height={targetH} fill={tpCol} fillOpacity={tpOp} stroke={tpCol} strokeWidth={Math.max(1, lineW)} cursor="move" {...makeDragProps(d, 'body')} />
                  )}
                  {traversedW > 0 && (
                    <rect x={startX} y={stopTopY} width={traversedW} height={stopH} fill={slCol} fillOpacity={Math.min(0.85, slOp + 0.35)} stroke={slCol} strokeWidth={lineW} strokeDasharray="4,4" cursor="move" {...makeDragProps(d, 'body')} />
                  )}
                  {remainingW > 0 && (
                    <rect x={progX} y={stopTopY} width={remainingW} height={stopH} fill={slCol} fillOpacity={slOp} stroke={slCol} strokeWidth={Math.max(1, lineW)} cursor="move" {...makeDragProps(d, 'body')} />
                  )}
                  <line x1={startX} y1={entryY} x2={endX} y2={entryY} stroke={lineCol} strokeWidth={lineW} />
                  <line x1={startX} y1={entryY} x2={arrowEndX} y2={liveY} stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="5,4" />
                  <circle cx={arrowEndX} cy={liveY} r={3} fill="#94a3b8" />
                  <line x1={startX} y1={entryY} x2={endX} y2={entryY} stroke="transparent" strokeWidth={14} cursor="ns-resize" {...makeDragProps(d, 'entry')} />
                  <line x1={startX} y1={tpY} x2={endX} y2={tpY} stroke="transparent" strokeWidth={14} cursor="ns-resize" {...makeDragProps(d, 'tp')} />
                  <line x1={startX} y1={slY} x2={endX} y2={slY} stroke="transparent" strokeWidth={14} cursor="ns-resize" {...makeDragProps(d, 'sl')} />
                  <line x1={endX} y1={Math.min(tpY, slY)} x2={endX} y2={Math.max(tpY, slY)} stroke="transparent" strokeWidth={14} cursor="ew-resize" {...makeDragProps(d, 'width')} />
                  {progX > startX && (
                    <line x1={progX} y1={tpY} x2={progX} y2={slY} stroke="#facc15" strokeWidth={1.5} strokeDasharray="3,3" />
                  )}
                  {showLabels && (
                    <>
                      <text x={startX + 6} y={isLong ? tpY + fSize + 3 : tpY - 6} fill={d.textColor || '#6ee7b7'} opacity={txtOp} fontSize={fSize} fontFamily="monospace" fontWeight="bold">
                        {d.compactStats ? `TP: ${formatPrice(d.tp)}` : `Target: ${formatPrice(d.tp)}`}
                      </text>
                      <text x={startX + 6} y={entryY - 4} fill={txtCol} opacity={txtOp} fontSize={fSize} fontFamily="monospace" fontWeight="bold">
                        {d.compactStats ? `R:R 1:${rr}` : `Entrée: ${formatPrice(d.entry)} · R:R 1:${rr} · Qty: ${qtyVal} ${pctDone > 0 ? `(${pctDone}%)` : ''}`}
                      </text>
                      <text x={startX + 6} y={isLong ? slY - 6 : slY + fSize + 3} fill={d.textColor || '#fca5a5'} opacity={txtOp} fontSize={fSize} fontFamily="monospace" fontWeight="bold">
                        {d.compactStats ? `SL: ${formatPrice(d.sl)}` : `Stop: ${formatPrice(d.sl)}`}
                      </text>
                    </>
                  )}
                  {d.text && (
                    <text x={startX + 6} y={entryY + fSize + 3} fill={txtCol} opacity={txtOp} fontSize={fSize} fontFamily="sans-serif" fontWeight="bold">
                      📝 {d.text}
                    </text>
                  )}
                  {isSelected && (
                    <>
                      <circle cx={startX} cy={entryY} r={6} fill="#3b82f6" stroke="#ffffff" strokeWidth={2} cursor="ns-resize" {...makeDragProps(d, 'entry')} />
                      <circle cx={startX + boxW / 2} cy={tpY} r={6} fill="#10b981" stroke="#ffffff" strokeWidth={2} cursor="ns-resize" {...makeDragProps(d, 'tp')} />
                      <circle cx={startX + boxW / 2} cy={slY} r={6} fill="#ef4444" stroke="#ffffff" strokeWidth={2} cursor="ns-resize" {...makeDragProps(d, 'sl')} />
                      <circle cx={endX} cy={entryY} r={7} fill="#ffffff" stroke="#3b82f6" strokeWidth={2.5} cursor="ew-resize" {...makeDragProps(d, 'width')} />
                    </>
                  )}
                </g>
              );
            }

            const p1Adv = getCoords(d.time, d.price);
            const p2Adv = d.time2 != null && d.price2 != null ? getCoords(d.time2, d.price2) : null;
            const resizeCursorAdv = getStretchCursor(p1Adv, p2Adv);
            const advNode = renderAdvancedDrawing({
              d: d.type === 'anchored_vwap'
                ? { ...d, _coordFn: (t, pr) => getCoords(t, pr) }
                : d,
              p1: p1Adv,
              p2: p2Adv,
              candles: visibleCandles,
              isSelected,
              onClick: (e) => { e.stopPropagation(); setSelectedDrawingId(d.id); },
              dragHandlers: makeDragProps(d, 'body'),
            });
            if (advNode) {
              return (
                <g key={d.id} data-drawing-id={d.id}>
                  {advNode}
                  {isSelected && p1Adv && (
                    <circle cx={p1Adv.x} cy={p1Adv.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor={resizeCursorAdv} {...makeDragProps(d, 'p1')} />
                  )}
                  {isSelected && p2Adv && (
                    <circle cx={p2Adv.x} cy={p2Adv.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor={resizeCursorAdv} {...makeDragProps(d, 'p2')} />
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
                <g key={d.id} data-drawing-id={d.id} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedDrawingId(d.id); }} {...makeDragProps(d, 'body')}>
                  <LineCutoutMask layout={genLayout} />
                  {hasArr && (
                    <defs>
                      <marker id={markerId} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto-start-reverse">
                        <path d="M 0 0 L 8 4 L 0 8 z" fill={lCol} />
                      </marker>
                    </defs>
                  )}
                  <line
                    x1={p1Adv.x}
                    y1={p1Adv.y}
                    x2={p2Adv.x}
                    y2={p2Adv.y}
                    stroke={lCol}
                    strokeWidth={d.lineWidth ?? 1.5}
                    strokeDasharray={lDash}
                    markerEnd={hasArr ? `url(#${markerId})` : undefined}
                    mask={genLayout?.hasCutout ? `url(#${genLayout.maskId})` : undefined}
                  />
                  {d.text && (
                    <LineTextOverlay
                      layout={genLayout}
                      color={d.textColor || '#f1f5f9'}
                      opacity={d.textOpacity ?? 1}
                      bold={d.textBold}
                      italic={d.textItalic}
                    />
                  )}
                  {isSelected && (
                    <>
                      <circle cx={p1Adv.x} cy={p1Adv.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor={resizeCursorAdv} {...makeDragProps(d, 'p1')} />
                      <circle cx={p2Adv.x} cy={p2Adv.y} r={6} fill="#ffffff" stroke="#2962ff" strokeWidth={2} cursor={resizeCursorAdv} {...makeDragProps(d, 'p2')} />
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
        <rect ref={proxyPosTpRef} fill="#089981" fillOpacity="0.22" stroke="#089981" strokeWidth="1.5" style={{ display: 'none' }} />
        <rect ref={proxyPosSlRef} fill="#f23645" fillOpacity="0.22" stroke="#f23645" strokeWidth="1.5" style={{ display: 'none' }} />
        <line ref={proxyPosEntryRef} stroke="#ffffff" strokeWidth="1.5" style={{ display: 'none' }} />
        <line ref={proxyLineRef} stroke="#3b82f6" strokeWidth="2" style={{ display: 'none' }} />
        <circle ref={proxyH1Ref} r="6" fill="#60a5fa" stroke="#ffffff" strokeWidth="2" style={{ display: 'none' }} />
        <circle ref={proxyH2Ref} r="6" fill="#60a5fa" stroke="#ffffff" strokeWidth="2" style={{ display: 'none' }} />
        <circle ref={proxyH3Ref} r="6" fill="#ffffff" stroke="#2962ff" strokeWidth="2" style={{ display: 'none' }} />
        <circle ref={proxyH4Ref} r="6" fill="#ffffff" stroke="#2962ff" strokeWidth="2" style={{ display: 'none' }} />
      </g>

      {lockVerticalCursor && lockedCursorTime != null && (() => {
        const vc = getCoords(lockedCursorTime, currentPrice || selectedPair.base);
        if (!vc) return null;
        return (
          <line
            x1={vc.x}
            y1={0}
            x2={vc.x}
            y2="100%"
            stroke="#3b82f6"
            strokeWidth={1.25}
            strokeDasharray="4,4"
            className="pointer-events-none"
          />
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
