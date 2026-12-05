import { flushSync } from 'react-dom';

/**
 * Shared SVG layout & rendering helpers for text annotations attached to
 * trendlines, rays, extended lines, horizontal lines, and rectangles.
 *
 * Matches TradingView behavior:
 * - Vertical align 'Middle' (default for lines): centers the text directly ON
 *   the line with an SVG <mask> cutout so the line cleanly breaks around it.
 * - Vertical align 'Top' / 'Bottom': positions cleanly above / below the line.
 * - Horizontal align 'Left' / 'Center' / 'Right': places along the left, exact
 *   midpoint, or right portion of the line/box.
 */

export function computeLineTextCutout({
  x1,
  y1,
  x2,
  y2,
  text,
  textVAlign = 'Middle',
  textHAlign = 'Center',
  fontSize = 16,
  maskId = null,
}) {
  if (!text) return null;
  const fSize = Number(fontSize) || 16;
  const lines = String(text).split('\n');
  const maxLen = Math.max(1, ...lines.map((l) => l.length));
  // Approximate rendered width accurately for proportional UI fonts
  const boxW = Math.max(20, maxLen * fSize * 0.62 + 8);
  const lineH = Math.round(fSize * 1.25);
  const boxH = Math.max(fSize + 6, lines.length * lineH + 4);

  const leftPt = x1 <= x2 ? { x: x1, y: y1 } : { x: x2, y: y2 };
  const rightPt = x1 <= x2 ? { x: x2, y: y2 } : { x: x1, y: y1 };

  const t = textHAlign === 'Left' ? 0.14 : textHAlign === 'Right' ? 0.86 : 0.5;
  const lineX = leftPt.x + (rightPt.x - leftPt.x) * t;
  const lineY = leftPt.y + (rightPt.y - leftPt.y) * t;

  const textAnchor =
    textHAlign === 'Left' ? 'start' : textHAlign === 'Right' ? 'end' : 'middle';
  const isMiddle = textVAlign === 'Middle';
  const anchorY = isMiddle
    ? lineY
    : textVAlign === 'Bottom'
    ? lineY + fSize + 6
    : lineY - 10;

  // Mask cutout rectangle centered over text bounding box only when text sits on the line ('Middle')
  let cutX = lineX - boxW / 2;
  if (textAnchor === 'start') cutX = lineX - 4;
  else if (textAnchor === 'end') cutX = lineX - boxW + 4;
  const cutY = lineY - boxH / 2 - 2;

  return {
    lines,
    fSize,
    lineH,
    x: lineX,
    y: anchorY,
    textAnchor,
    dominantBaseline: isMiddle ? 'central' : 'auto',
    hasCutout: Boolean(isMiddle && maskId),
    maskId: isMiddle ? maskId : null,
    cutRect: { x: cutX - 5, y: cutY, width: boxW + 10, height: boxH + 4 },
  };
}

export function LineTextOverlay({
  layout,
  color = '#f1f5f9',
  opacity = 1,
  bold = false,
  italic = false,
}) {
  if (!layout) return null;
  const { lines, fSize, lineH, x, y, textAnchor, dominantBaseline } = layout;
  const startOffset =
    dominantBaseline === 'central' && lines.length > 1
      ? -((lines.length - 1) * lineH) / 2
      : 0;

  return (
    <text
      x={x}
      y={y + startOffset}
      textAnchor={textAnchor}
      dominantBaseline={dominantBaseline}
      fill={color}
      opacity={opacity}
      fontSize={fSize}
      fontWeight={bold ? 'bold' : 'normal'}
      fontStyle={italic ? 'italic' : 'normal'}
      style={{ pointerEvents: 'none', userSelect: 'none' }}
    >
      {lines.map((ln, idx) => (
        <tspan key={idx} x={x} dy={idx === 0 ? 0 : lineH}>
          {ln || ' '}
        </tspan>
      ))}
    </text>
  );
}

export function LineCutoutMask({ layout }) {
  if (!layout?.hasCutout || !layout?.maskId) return null;
  const { maskId, cutRect } = layout;
  return (
    <defs>
      <mask
        id={maskId}
        maskUnits="userSpaceOnUse"
        x="-5000"
        y="-5000"
        width="10000"
        height="10000"
      >
        <rect x="-5000" y="-5000" width="10000" height="10000" fill="white" />
        <rect
          x={cutRect.x}
          y={cutRect.y}
          width={cutRect.width}
          height={cutRect.height}
          rx={3}
          fill="black"
        />
      </mask>
    </defs>
  );
}

export function computeRectTextPos({
  rx,
  ry,
  rw,
  rh,
  textVAlign = 'Top',
  textHAlign = 'Left',
  fontSize = 14,
}) {
  const fSize = Number(fontSize) || 14;
  const txtY =
    textVAlign === 'Bottom'
      ? ry + rh - 8
      : textVAlign === 'Middle'
      ? ry + rh / 2
      : ry + fSize + 6;
  const txtX =
    textHAlign === 'Right'
      ? rx + rw - 8
      : textHAlign === 'Center'
      ? rx + rw / 2
      : rx + 8;
  const txtAnchor =
    textHAlign === 'Right' ? 'end' : textHAlign === 'Center' ? 'middle' : 'start';
  const dominantBaseline = textVAlign === 'Middle' ? 'central' : 'auto';
  return { txtX, txtY, txtAnchor, dominantBaseline };
}

/**
 * Dynamic diagonal/axial resize arrow cursor matching handle stretch direction.
 * Never returns crosshair so stretch handles always show double-arrow resize pointers.
 */
export function getStretchCursor(p1, p2) {
  if (!p1 || !p2) return 'nwse-resize';
  const dx = Math.abs((p2.x ?? 0) - (p1.x ?? 0));
  const dy = Math.abs((p2.y ?? 0) - (p1.y ?? 0));
  if (dx > 10 && dy < 6) return 'ew-resize';
  if (dy > 10 && dx < 6) return 'ns-resize';
  const sameSign = ((p2.x ?? 0) - (p1.x ?? 0)) * ((p2.y ?? 0) - (p1.y ?? 0)) >= 0;
  return sameSign ? 'nwse-resize' : 'nesw-resize';
}

/**
 * Attach a zero-frame-lag viewport synchronizer onto a Lightweight Charts v5 series.
 * `updateAllViews` fires inside Lightweight Charts' exact paint tick AFTER timeScale
 * AND rightPriceScale autoScale have resolved. Draining `flushSync` inside a
 * microtask updates the SVG before the browser composites the current frame.
 */
export function attachChartSyncPrimitive({
  chart,
  series,
  container,
  getSignature,
  onSync,
}) {
  if (!chart || !container) return () => {};

  let prevSig = '';
  let microQueued = false;
  let rafFallback = null;
  let destroyed = false;

  const runSync = () => {
    if (destroyed) return;
    const sig = getSignature?.() || '';
    if (sig && sig === prevSig) return;
    prevSig = sig;
    try {
      flushSync(() => {
        onSync();
      });
    } catch {
      onSync();
    }
  };

  const scheduleMicrotaskSync = () => {
    if (destroyed || microQueued) return;
    microQueued = true;
    queueMicrotask(() => {
      microQueued = false;
      runSync();
    });
  };

  const scheduleRafFollowUp = () => {
    scheduleMicrotaskSync();
    if (rafFallback == null && !destroyed) {
      rafFallback = window.requestAnimationFrame(() => {
        rafFallback = null;
        runSync();
      });
    }
  };

  const primitive = {
    updateAllViews: () => {
      scheduleMicrotaskSync();
    },
    paneViews: () => [],
  };

  let attachedSeries = null;
  if (series && typeof series.attachPrimitive === 'function') {
    try {
      series.attachPrimitive(primitive);
      attachedSeries = series;
    } catch {}
  }

  const ts = chart.timeScale();
  ts.subscribeVisibleTimeRangeChange(scheduleMicrotaskSync);
  ts.subscribeVisibleLogicalRangeChange(scheduleMicrotaskSync);

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleRafFollowUp) : null;
  ro?.observe(container);

  const onInteractMove = (e) => {
    if (e.buttons || e.touches) scheduleRafFollowUp();
  };
  container.addEventListener('wheel', scheduleRafFollowUp, { passive: true });
  container.addEventListener('pointermove', onInteractMove, { passive: true });
  container.addEventListener('touchmove', scheduleRafFollowUp, { passive: true });

  // Initial settle
  scheduleRafFollowUp();

  return () => {
    destroyed = true;
    if (rafFallback != null) window.cancelAnimationFrame(rafFallback);
    if (attachedSeries && typeof attachedSeries.detachPrimitive === 'function') {
      try {
        attachedSeries.detachPrimitive(primitive);
      } catch {}
    }
    try {
      ts.unsubscribeVisibleTimeRangeChange(scheduleMicrotaskSync);
      ts.unsubscribeVisibleLogicalRangeChange(scheduleMicrotaskSync);
    } catch {}
    ro?.disconnect();
    container.removeEventListener('wheel', scheduleRafFollowUp);
    container.removeEventListener('pointermove', onInteractMove);
    container.removeEventListener('touchmove', scheduleRafFollowUp);
  };
}

/**
 * Simulate realistic execution for a Long/Short position tool.
 * Only draws the live dashed tracking line & traversed P&L fill AFTER a candle
 * within [startTime, min(endTime, currentCandleTime)] genuinely crosses `entry`.
 */
export function simulatePositionExecution({
  isLong,
  entry,
  tp,
  sl,
  startTime,
  endTime,
  candles = [],
  currentCandleTime = null,
}) {
  if (!candles?.length || entry == null || tp == null || sl == null || startTime == null) {
    return { entered: false, hitOutcome: 'pending', trackTime: null, trackPrice: entry };
  }

  const maxActiveTime = currentCandleTime != null ? Math.min(endTime ?? currentCandleTime, currentCandleTime) : endTime;
  if (maxActiveTime != null && maxActiveTime < startTime) {
    return { entered: false, hitOutcome: 'pending', trackTime: null, trackPrice: entry };
  }

  let entryTime = null;
  let lastSeenTime = null;
  let lastSeenPrice = entry;

  for (let i = 0; i < candles.length; i += 1) {
    const c = candles[i];
    if (!c || c.time == null) continue;
    const t = Number(c.time);
    if (t < startTime) continue;
    if (maxActiveTime != null && t > maxActiveTime) break;

    if (entryTime == null) {
      // Price must actually touch/cross entry level (or open gaps past it relative to previous close)
      const prevClose = i > 0 ? Number(candles[i - 1]?.close) : null;
      const touchedBar = c.low <= entry && c.high >= entry;
      const gappedAcross =
        prevClose != null &&
        ((prevClose < entry && c.open >= entry) || (prevClose > entry && c.open <= entry));
      if (touchedBar || gappedAcross) {
        entryTime = t;
      } else {
        continue;
      }
    }

    lastSeenTime = t;

    // Evaluate SL/TP checks from entry candle onward
    if (isLong) {
      if (c.low <= sl) {
        return { entered: true, entryTime, hitOutcome: 'sl', trackTime: t, trackPrice: sl };
      }
      if (c.high >= tp) {
        return { entered: true, entryTime, hitOutcome: 'tp', trackTime: t, trackPrice: tp };
      }
    } else {
      if (c.high >= sl) {
        return { entered: true, entryTime, hitOutcome: 'sl', trackTime: t, trackPrice: sl };
      }
      if (c.low <= tp) {
        return { entered: true, entryTime, hitOutcome: 'tp', trackTime: t, trackPrice: tp };
      }
    }

    lastSeenPrice = Math.max(Math.min(sl, tp), Math.min(Math.max(sl, tp), Number(c.close)));
  }

  if (entryTime == null) {
    return { entered: false, hitOutcome: 'pending', trackTime: null, trackPrice: entry };
  }

  return {
    entered: true,
    entryTime,
    hitOutcome: 'open',
    trackTime: lastSeenTime ?? entryTime,
    trackPrice: lastSeenPrice,
  };
}

