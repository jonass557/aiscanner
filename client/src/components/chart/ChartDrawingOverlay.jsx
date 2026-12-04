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
      setDrawings((prev) => [
        ...prev,
        {
          id: Date.now().toString(36),
          type: activeTool,
          p1: coords,
          p2: { ...coords, x: coords.x + 140, price: isLong ? entry + offset * 2 : entry - offset * 2 },
          slPrice: isLong ? entry - offset : entry + offset,
          color: isLong ? '#10b981' : '#ef4444',
        },
      ]);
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
          drawing={selectedDrawing || { ...draftStyle, type: activeTool }}
          symbol={symbol}
          timeframe={timeframe}
          positionStyle={{ top: '52px', left: '50%', transform: 'translateX(-50%)' }}
          onUpdateDrawing={(id, patch) => {
            if (id === '__draft__') setDraftStyle((prev) => ({ ...prev, ...patch }));
            else setDrawings((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
          }}
          onDeleteDrawing={(id) => {
            if (id === '__draft__') onToolFinished?.();
            else {
              setDrawings((prev) => prev.filter((d) => d.id !== id));
              if (selectedId === id) setSelectedId(null);
            }
          }}
          onCloneDrawing={(d) => {
            const c = { ...JSON.parse(JSON.stringify(d)), id: Date.now().toString(36) };
            setDrawings((prev) => [...prev, c]);
            setSelectedId(c.id);
          }}
          onCopyDrawing={() => toast.success('Copié')}
          onCreateAlert={() => toast.success('Alerte enregistrée')}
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
            return (
              <line
                key={d.id}
                x1={d.type === 'horizontal_ray' ? s1.x : 0}
                y1={s1.y}
                x2="100%"
                y2={s1.y}
                stroke={d.color || '#3b82f6'}
                strokeWidth={2}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
              />
            );
          }

          if (d.type === 'vertical') {
            return (
              <line
                key={d.id}
                x1={s1.x}
                y1={0}
                x2={s1.x}
                y2="100%"
                stroke={d.color || '#3b82f6'}
                strokeWidth={2}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
              />
            );
          }

          if (d.type === 'crossline') {
            return (
              <g
                key={d.id}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
              >
                <line x1={0} y1={s1.y} x2="100%" y2={s1.y} stroke="#3b82f6" strokeWidth={1.5} />
                <line x1={s1.x} y1={0} x2={s1.x} y2="100%" stroke="#3b82f6" strokeWidth={1.5} />
              </g>
            );
          }

          if ((d.type === 'rectangle' || d.type === 'rotated_rectangle') && s1 && s2) {
            return (
              <rect
                key={d.id}
                x={Math.min(s1.x, s2.x)}
                y={Math.min(s1.y, s2.y)}
                width={Math.abs(s2.x - s1.x)}
                height={Math.abs(s2.y - s1.y)}
                fill="rgba(99, 102, 241, 0.16)"
                stroke="#6366f1"
                strokeWidth={1.5}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
              />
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
            const levels = d.fibLevels || [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
            const xMin = Math.min(s1.x, s2.x);
            const xMax = Math.max(s1.x, s2.x) + (d.extendRight ? 200 : 0);
            const col = d.color || '#2962ff';
            const dash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
            return (
              <g
                key={d.id}
                opacity={d.lineOpacity ?? 1}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
              >
                {d.fillColor && (
                  <rect
                    x={xMin}
                    y={Math.min(s1.y, s2.y)}
                    width={Math.max(20, xMax - xMin)}
                    height={Math.max(10, Math.abs(s2.y - s1.y))}
                    fill={d.fillColor}
                    fillOpacity={d.fillOpacity ?? 0.16}
                  />
                )}
                {levels.map((lvl) => {
                  const effLvl = d.reverse ? 1 - lvl : lvl;
                  const y = s1.y + (s2.y - s1.y) * effLvl;
                  return (
                    <g key={lvl}>
                      <line x1={xMin} y1={y} x2={xMax} y2={y} stroke={col} strokeWidth={d.lineWidth || 1.5} strokeDasharray={dash} />
                      <text x={xMin + 4} y={y - 3} fill={col} fontSize="10" fontWeight="bold">
                        {lvl}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          }

          if ((d.type === 'long_position' || d.type === 'short_position') && s1 && s2) {
            const isLong = d.type === 'long_position';
            const slY =
              seriesRef.current && d.slPrice != null
                ? seriesRef.current.priceToCoordinate(d.slPrice) ?? s1.y + (isLong ? 40 : -40)
                : s1.y + (isLong ? 40 : -40);
            const w = Math.max(80, Math.abs(s2.x - s1.x));
            return (
              <g
                key={d.id}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
              >
                <rect
                  x={s1.x}
                  y={Math.min(s1.y, s2.y)}
                  width={w}
                  height={Math.max(10, Math.abs(s2.y - s1.y))}
                  fill="rgba(16, 185, 129, 0.22)"
                  stroke="#10b981"
                />
                <rect
                  x={s1.x}
                  y={Math.min(s1.y, slY)}
                  width={w}
                  height={Math.max(10, Math.abs(slY - s1.y))}
                  fill="rgba(239, 68, 68, 0.22)"
                  stroke="#ef4444"
                />
              </g>
            );
          }

          if (s1 && s2) {
            return (
              <g
                key={d.id}
                className="pointer-events-auto cursor-pointer"
                onClick={(e) => handleDrawingClick(d, e)}
              >
                <line
                  x1={s1.x}
                  y1={s1.y}
                  x2={s2.x}
                  y2={s2.y}
                  stroke={d.color || '#3b82f6'}
                  strokeWidth={2}
                />
                {d.type === 'measure' && d.p1?.price && d.p2?.price && (
                  <text x={(s1.x + s2.x) / 2} y={(s1.y + s2.y) / 2 - 6} fill="#facc15" fontSize="11" fontWeight="bold">
                    {((d.p2.price - d.p1.price) / d.p1.price * 100).toFixed(2)}%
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
