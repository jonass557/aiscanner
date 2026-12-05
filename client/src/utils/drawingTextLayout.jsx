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
