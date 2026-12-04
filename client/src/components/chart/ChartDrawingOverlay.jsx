import { useState, useRef } from 'react';
import toast from 'react-hot-toast';
import TradingViewDrawingToolbar, { isDrawingVisibleOnTimeframe } from './TradingViewDrawingToolbar.jsx';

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
}) {
  const svgRef = useRef(null);
  const [pendingPt, setPendingPt] = useState(null);
  const [brushPoints, setBrushPoints] = useState([]);
  const [isBrushing, setIsBrushing] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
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

  const getChartCoords = (clientX, clientY) => {
    if (!svgRef.current || !chartRef.current || !seriesRef.current) return null;
    const rect = svgRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const priceRaw = seriesRef.current.coordinateToPrice(y);
    const timeRaw = chartRef.current.timeScale().coordinateToTime(x);
    if (priceRaw == null) return { x, y, time: timeRaw, price: null };
    const price = snapPrice(priceRaw, timeRaw);
    return { x, y, time: timeRaw, price };
  };

  const toScreen = (pt) => {
    if (!pt) return null;
    if (chartRef.current && seriesRef.current && pt.time != null && pt.price != null) {
      const x = chartRef.current.timeScale().timeToCoordinate(pt.time);
      const y = seriesRef.current.priceToCoordinate(pt.price);
      if (x != null && y != null) return { x, y };
    }
    return { x: pt.x ?? 0, y: pt.y ?? 0 };
  };

  const handlePointerDown = (e) => {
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

    if (
      [
        'text',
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
        'image',
      ].includes(activeTool)
    ) {
      const label = window.prompt('Texte / Annotation :', activeTool === 'price_label' && coords.price ? coords.price.toFixed(4) : 'Note');
      if (label) {
        setDrawings((prev) => [
          ...prev,
          {
            id: Date.now().toString(36),
            type: 'text',
            text: label,
            p1: coords,
            color: '#facc15',
          },
        ]);
      }
      if (!keepDrawing) onToolFinished?.();
      return;
    }

    if (['horizontal', 'horizontal_ray', 'vertical', 'crossline'].includes(activeTool)) {
      setDrawings((prev) => [
        ...prev,
        {
          id: Date.now().toString(36),
          type: activeTool,
          p1: coords,
          color: '#3b82f6',
        },
      ]);
      if (!keepDrawing) onToolFinished?.();
      return;
    }

    if (activeTool === 'long_position' || activeTool === 'short_position') {
      const entry = coords.price || 1;
      const offset = entry * 0.004;
      const isLong = activeTool === 'long_position';
      const tpVal = isLong ? entry + offset * 2 : entry - offset * 2;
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

    // Two-point tools (trendline, ray, fib, rectangle, circle, measure, patterns, etc.)
    if (!pendingPt) {
      setPendingPt(coords);
    } else {
      const newId = Date.now().toString(36);
      setDrawings((prev) => [
        ...prev,
        {
          id: newId,
          type: activeTool,
          p1: pendingPt,
          p2: coords,
          color: draftStyle.color || (activeTool === 'fibonacci' ? '#2962ff' : '#3b82f6'),
          lineWidth: draftStyle.lineWidth || 2,
          lineStyle: draftStyle.lineStyle || 'solid',
          fillOpacity: draftStyle.fillOpacity ?? 0.2,
          lineOpacity: draftStyle.lineOpacity ?? 1,
          fibLevels: draftStyle.fibLevels || [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1],
        },
      ]);
      setSelectedId(newId);
      setPendingPt(null);
      if (!keepDrawing) onToolFinished?.();
    }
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

  const handleDrawingClick = (d, e) => {
    e.stopPropagation();
    if (cursorMode === 'eraser' && !locked && !d.locked) {
      setDrawings((prev) => prev.filter((item) => item.id !== d.id));
      if (selectedId === d.id) setSelectedId(null);
      return;
    }
    setSelectedId(d.id);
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
          onCopyDrawing={() => toast.success('Copié')}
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
        onPointerMove={isBrushing ? handlePointerMove : undefined}
        onPointerUp={isBrushing ? handlePointerUp : undefined}
        className={`absolute inset-0 z-20 h-full w-full ${
          isDrawingActive ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
        }`}
      >
        {!hidden &&
          drawings.filter((d) => isDrawingVisibleOnTimeframe(d, timeframe)).map((d) => {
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

          if (d.type === 'text') {
            return (
              <g
                key={d.id}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
              >
                <rect
                  x={s1.x - 4}
                  y={s1.y - 16}
                  width={Math.max(48, (d.text?.length || 4) * 7.5 + 12)}
                  height={22}
                  rx={4}
                  fill="rgba(15, 23, 42, 0.85)"
                  stroke="#facc15"
                  strokeWidth={1}
                />
                <text x={s1.x + 2} y={s1.y - 1} fill="#facc15" fontSize="11" fontWeight="bold">
                  {d.text}
                </text>
              </g>
            );
          }

          if (d.type === 'horizontal' || d.type === 'horizontal_ray') {
            const hCol = d.color || '#2962ff';
            const hDash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
            return (
              <g
                key={d.id}
                opacity={d.lineOpacity ?? 1}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
              >
                <line
                  x1={d.type === 'horizontal_ray' ? s1.x : 0}
                  y1={s1.y}
                  x2="100%"
                  y2={s1.y}
                  stroke={hCol}
                  strokeWidth={d.lineWidth ?? 1.5}
                  strokeDasharray={hDash}
                />
                {d.text && (
                  <text
                    x={d.type === 'horizontal_ray' ? s1.x + 8 : 16}
                    y={d.textVAlign === 'Bottom' ? s1.y + (d.fontSize || 14) + 2 : s1.y - 6}
                    fill={d.textColor || hCol}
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

          if (d.type === 'vertical') {
            const vCol = d.color || '#2962ff';
            const vDash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
            return (
              <g
                key={d.id}
                opacity={d.lineOpacity ?? 1}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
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
            const txtY =
              d.textVAlign === 'Bottom'
                ? ry + rh - 8
                : d.textVAlign === 'Middle'
                ? ry + rh / 2 + (d.fontSize || 14) / 3
                : ry + (d.fontSize || 14) + 6;
            const txtX =
              d.textHAlign === 'Right'
                ? rx + rw - 8
                : d.textHAlign === 'Center'
                ? rx + rw / 2
                : rx + 8;
            const txtAnchor =
              d.textHAlign === 'Right' ? 'end' : d.textHAlign === 'Center' ? 'middle' : 'start';
            return (
              <g
                key={d.id}
                opacity={d.lineOpacity ?? 1}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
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
                    x={txtX}
                    y={txtY}
                    textAnchor={txtAnchor}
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
            return (
              <g
                key={d.id}
                opacity={d.lineOpacity ?? 1}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
              >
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
                  <text
                    x={d.textHAlign === 'Left' ? s1.x + 8 : d.textHAlign === 'Right' ? s2.x - 8 : midX}
                    y={d.textVAlign === 'Bottom' ? midY + (d.fontSize || 16) + 4 : d.textVAlign === 'Top' ? midY - 10 : midY - 6}
                    textAnchor={d.textHAlign === 'Left' ? 'start' : d.textHAlign === 'Right' ? 'end' : 'middle'}
                    fill={d.textColor || '#ffffff'}
                    opacity={d.textOpacity ?? 1}
                    fontSize={d.fontSize || 16}
                    fontWeight={d.textBold ? 'bold' : 'normal'}
                    fontStyle={d.textItalic ? 'italic' : 'normal'}
                    style={{ pointerEvents: 'none' }}
                  >
                    {d.text}
                  </text>
                )}
                {d.type === 'measure' && d.p1?.price && d.p2?.price && (
                  <text x={midX} y={midY - 6} fill="#facc15" fontSize="11" fontWeight="bold">
                    {pctP}%
                  </text>
                )}
              </g>
            );
          }

          return null;
        })}

      {/* Live brush preview */}
      {isBrushing && brushPoints.length > 1 && (
        <path
          d={brushPoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')}
          fill="none"
          stroke={activeTool === 'highlighter' ? 'rgba(250, 204, 21, 0.45)' : '#38bdf8'}
          strokeWidth={activeTool === 'highlighter' ? 12 : 2.5}
        />
      )}
      </svg>
    </>
  );
}
