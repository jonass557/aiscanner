import React from 'react';

/**
 * Shared SVG renderer for all advanced TradingView Left Sidebar tools
 * (Channels, Pitchforks, Extended Fib/Gann, XABCD/Harmonics/Elliott/Cycles,
 * Forecasting/Bars/VWAP/Volume Profile, Arrows/Shapes/Brush, Measure, AI Range, Table).
 * Used identically on both LiveChart (ChartDrawingOverlay) and Backtesting.
 */
export const ADVANCED_LINE_TYPES = [
  'trendline',
  'ray',
  'info_line',
  'extended_line',
  'trend_angle',
  'arrow',
  'arrow_line',
  'arrow_marker',
];

export const ADVANCED_1PT_TOOLS = [
  'horizontal',
  'horizontal_ray',
  'vertical',
  'crossline',
  'arrow_up',
  'arrow_down',
  'anchored_vwap',
];

export const MULTI_POINT_PATTERNS = {
  elliott_correction: { labels: ['', '(A)', '(B)', '(C)'], minPoints: 4, maxPoints: 4, isElliott: true },
  elliott_impulse: { labels: ['', '(1)', '(2)', '(3)', '(4)', '(5)'], minPoints: 6, maxPoints: 6, isElliott: true },
  elliott_triangle: { labels: ['', '(A)', '(B)', '(C)', '(D)', '(E)'], minPoints: 6, maxPoints: 6, isElliott: true },
  elliott_double: { labels: ['', '(W)', '(X)', '(Y)'], minPoints: 4, maxPoints: 4, isElliott: true },
  elliott_triple: { labels: ['', '(W)', '(X)', '(Y)', '(XX)', '(Z)'], minPoints: 6, maxPoints: 6, isElliott: true },
  xabcd: { labels: ['X', 'A', 'B', 'C', 'D'], minPoints: 5, maxPoints: 5, isHarmonic: true },
  cypher: { labels: ['X', 'A', 'B', 'C', 'D'], minPoints: 5, maxPoints: 5, isHarmonic: true },
  abcd: { labels: ['A', 'B', 'C', 'D'], minPoints: 4, maxPoints: 4, isHarmonic: true },
  head_shoulders: { labels: ['LS', 'L1', 'HEAD', 'R1', 'RS'], minPoints: 5, maxPoints: 5, isHarmonic: true },
  triangle_pattern: { labels: ['A', 'B', 'C', 'D'], minPoints: 4, maxPoints: 4, isHarmonic: true },
  three_drives: { labels: ['1', 'A', '2', 'B', '3'], minPoints: 5, maxPoints: 5, isHarmonic: true },
};

export function isMultiPointPatternTool(toolType) {
  return Boolean(MULTI_POINT_PATTERNS[toolType]);
}

export function renderAdvancedDrawing({
  d,
  p1,
  p2,
  candles = [],
  isSelected = false,
  onClick,
  dragHandlers = {},
}) {
  if (!d || d.hidden) return null;
  const col = d.color || '#3b82f6';
  const fillCol = d.fillColor || col;
  const lw = d.lineWidth ?? 1.5;
  const dash = d.lineStyle === 'dashed' ? '6,6' : d.lineStyle === 'dotted' ? '2,4' : 'none';
  const op = d.lineOpacity ?? 1;

  // 1. Freehand Brushes & Polyline Paths
  if (['brush', 'highlighter', 'path', 'polyline'].includes(d.type) && Array.isArray(d.points) && d.points.length > 1) {
    const pathStr = d.points.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x},${pt.y}`).join(' ');
    return (
      <path
        key={d.id}
        d={pathStr}
        fill="none"
        stroke={d.type === 'highlighter' ? (d.color || 'rgba(250, 204, 21, 0.45)') : col}
        strokeWidth={d.type === 'highlighter' ? 14 : lw}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={op}
        className="pointer-events-auto cursor-pointer"
        onClick={onClick}
      />
    );
  }

  // Fallback poly path for 2-point path/polyline
  if (!p1 || !Number.isFinite(p1.x) || !Number.isFinite(p1.y)) return null;

  // 2. Single-point Arrow Marks Up / Down
  if (d.type === 'arrow_up' || d.type === 'arrow_down') {
    const isUp = d.type === 'arrow_up';
    const fill = d.color || (isUp ? '#10b981' : '#ef4444');
    return (
      <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        {isSelected && <circle cx={p1.x} cy={p1.y} r={14} fill="none" stroke="#60a5fa" strokeDasharray="3,3" />}
        <path
          d={
            isUp
              ? `M${p1.x},${p1.y - 12} L${p1.x + 9},${p1.y + 2} L${p1.x + 3.5},${p1.y + 2} L${p1.x + 3.5},${p1.y + 12} L${p1.x - 3.5},${p1.y + 12} L${p1.x - 3.5},${p1.y + 2} L${p1.x - 9},${p1.y + 2} Z`
              : `M${p1.x},${p1.y + 12} L${p1.x + 9},${p1.y - 2} L${p1.x + 3.5},${p1.y - 2} L${p1.x + 3.5},${p1.y - 12} L${p1.x - 3.5},${p1.y - 12} L${p1.x - 3.5},${p1.y - 2} L${p1.x - 9},${p1.y - 2} Z`
          }
          fill={fill}
          stroke="#0f172a"
          strokeWidth={1}
        />
      </g>
    );
  }

  // 3. Anchored VWAP (computed dynamically from candle anchor time)
  if (d.type === 'anchored_vwap') {
    const anchorTime = d.time ?? d.p1?.time ?? 0;
    const sliced = candles.filter((c) => Number(c.time) >= Number(anchorTime));
    if (sliced.length > 1 && typeof d._coordFn === 'function') {
      let cumPV = 0;
      let cumV = 0;
      const pts = [];
      for (const bar of sliced) {
        const typ = ((bar.high ?? bar.close) + (bar.low ?? bar.close) + bar.close) / 3;
        const vol = Math.max(1, bar.volume ?? 100);
        cumPV += typ * vol;
        cumV += vol;
        const vwap = cumPV / cumV;
        const pt = d._coordFn(bar.time, vwap);
        if (pt) pts.push(`${pt.x},${pt.y}`);
      }
      if (pts.length > 1) {
        return (
          <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={onClick}>
            <polyline points={pts.join(' ')} fill="none" stroke={d.color || '#f59e0b'} strokeWidth={lw || 2} />
            <circle cx={p1.x} cy={p1.y} r={4} fill="#f59e0b" stroke="#fff" strokeWidth={1} />
          </g>
        );
      }
    }
    return (
      <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={onClick}>
        <line x1={p1.x} y1={p1.y} x2={p1.x + 260} y2={p1.y - 18} stroke={d.color || '#f59e0b'} strokeWidth={2} />
        <text x={p1.x + 6} y={p1.y - 8} fill="#f59e0b" fontSize={10} fontWeight="bold">VWAP</text>
      </g>
    );
  }

  // 4. Table annotation tool
  if (d.type === 'table') {
    const rows = (d.text || 'Critère | Statut\nTendance | Validée\nR:R | 1:3')
      .split('\n')
      .slice(0, 6)
      .map((r) => r.split('|').map((c) => c.trim()));
    const rowH = 22;
    const colW = 105;
    const cols = Math.max(2, ...rows.map((r) => r.length));
    const totalW = cols * colW;
    const totalH = rows.length * rowH;
    return (
      <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        <rect
          x={p1.x}
          y={p1.y}
          width={totalW}
          height={totalH}
          rx={4}
          fill="#0f172a"
          fillOpacity={0.92}
          stroke={isSelected ? '#60a5fa' : '#334155'}
          strokeWidth={isSelected ? 1.5 : 1}
        />
        {rows.map((r, rIdx) => (
          <g key={rIdx}>
            {rIdx > 0 && (
              <line x1={p1.x} y1={p1.y + rIdx * rowH} x2={p1.x + totalW} y2={p1.y + rIdx * rowH} stroke="#1e293b" />
            )}
            {r.map((cell, cIdx) => (
              <text
                key={cIdx}
                x={p1.x + cIdx * colW + 8}
                y={p1.y + rIdx * rowH + 15}
                fill={rIdx === 0 ? '#93c5fd' : '#e2e8f0'}
                fontSize={11}
                fontWeight={rIdx === 0 ? 'bold' : 'normal'}
              >
                {cell.slice(0, 14)}
              </text>
            ))}
          </g>
        ))}
      </g>
    );
  }

  // 9a. True Multi-Point Harmonic Patterns & Elliott Waves (step-by-step vertex array)
  const multiCfg = MULTI_POINT_PATTERNS[d.type];
  if (multiCfg && Array.isArray(d.points) && d.points.length >= 1 && typeof d._coordFn === 'function') {
    const pts = d.points
      .map((rawPt, idx) => {
        const sc = rawPt?.time != null && rawPt?.price != null ? d._coordFn(rawPt.time, rawPt.price) : null;
        if (!sc || !Number.isFinite(sc.x) || !Number.isFinite(sc.y)) return null;
        return { x: sc.x, y: sc.y, label: multiCfg.labels[idx] ?? '' };
      })
      .filter(Boolean);

    if (!pts.length) return null;
    const polyPoints = pts.map((pt) => `${pt.x},${pt.y}`).join(' ');
    const strokeCol = d.color || (multiCfg.isElliott ? '#60a5fa' : '#3b82f6');
    const showFills = multiCfg.isHarmonic && !multiCfg.isElliott;

    return (
      <g key={d.id} opacity={op} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        {showFills && pts.length >= 3 && (
          <polygon
            points={pts.slice(0, 3).map((pt) => `${pt.x},${pt.y}`).join(' ')}
            fill={strokeCol}
            fillOpacity={0.14}
          />
        )}
        {showFills && pts.length >= 5 && (
          <polygon
            points={pts.slice(2, 5).map((pt) => `${pt.x},${pt.y}`).join(' ')}
            fill={strokeCol}
            fillOpacity={0.14}
          />
        )}
        {pts.length >= 2 && (
          <>
            <polyline
              points={polyPoints}
              fill="none"
              stroke="transparent"
              strokeWidth={16}
              strokeLinejoin="round"
            />
            <polyline
              points={polyPoints}
              fill="none"
              stroke={strokeCol}
              strokeWidth={lw || 2}
              strokeDasharray={dash}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </>
        )}
        {pts.map((pt, i) => {
          const prev = i > 0 ? pts[i - 1] : null;
          const next = i < pts.length - 1 ? pts[i + 1] : null;
          let isPeak = false;
          if (prev && next) isPeak = pt.y <= (prev.y + next.y) / 2;
          else if (prev) isPeak = pt.y <= prev.y;
          else if (next) isPeak = pt.y <= next.y;
          const labelY = isPeak ? pt.y - 11 : pt.y + 18;
          return (
            <g key={i}>
              {(isSelected || multiCfg.isHarmonic || i > 0 || pts.length === 1) && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={multiCfg.isElliott ? 3 : 3.5}
                  fill={strokeCol}
                  stroke="#ffffff"
                  strokeWidth={1}
                />
              )}
              {pt.label && (
                <text
                  x={pt.x}
                  y={labelY}
                  textAnchor="middle"
                  fill={d.textColor || (multiCfg.isElliott ? '#f8fafc' : '#e2e8f0')}
                  stroke="rgba(15, 23, 42, 0.85)"
                  strokeWidth={3}
                  paintOrder="stroke"
                  fontSize={d.fontSize || 13}
                  fontWeight="bold"
                  style={{ pointerEvents: 'none', userSelect: 'none' }}
                >
                  {pt.label}
                </text>
              )}
            </g>
          );
        })}
      </g>
    );
  }

  if (!p2 || !Number.isFinite(p2.x) || !Number.isFinite(p2.y)) return null;
  const xMin = Math.min(p1.x, p2.x);
  const xMax = Math.max(p1.x, p2.x);
  const yMin = Math.min(p1.y, p2.y);
  const yMax = Math.max(p1.y, p2.y);
  const w = Math.max(8, xMax - xMin);
  const h = Math.max(8, yMax - yMin);
  const p1Price = Number(d.price ?? d.p1?.price ?? 0);
  const p2Price = Number(d.price2 ?? d.p2?.price ?? p1Price);
  const diffP = p2Price - p1Price;
  const pctP = p1Price ? ((diffP / p1Price) * 100).toFixed(2) : '0.00';

  // 5. Measure / Price Range / Date Range / Date & Price Range
  if (['measure', 'ruler', 'price_range', 'date_range', 'date_price_range'].includes(d.type)) {
    const isUp = p2.y <= p1.y;
    const tone = isUp ? '#2962ff' : '#ef4444';
    const dp = Math.abs(p1Price) < 10 ? 5 : Math.abs(p1Price) < 1000 ? 2 : 1;
    const t1 = Number(d.time ?? d.p1?.time ?? 0);
    const t2 = Number(d.time2 ?? d.p2?.time ?? t1);
    const mins = Math.max(1, Math.round(Math.abs(t2 - t1) / 60));
    const durLabel = mins >= 1440 ? `${(mins / 1440).toFixed(1)}d` : mins >= 60 ? `${(mins / 60).toFixed(1)}h` : `${mins}m`;
    const boxLabel =
      d.type === 'date_range'
        ? durLabel
        : `${diffP >= 0 ? '+' : ''}${diffP.toFixed(dp)} (${pctP}%) · ${durLabel}`;
    return (
      <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        <rect x={xMin} y={yMin} width={w} height={h} fill={tone} fillOpacity={0.18} stroke={tone} strokeWidth={1.2} />
        <line x1={xMin} y1={(yMin + yMax) / 2} x2={xMax} y2={(yMin + yMax) / 2} stroke={tone} strokeDasharray="3,3" />
        <line x1={(xMin + xMax) / 2} y1={yMin} x2={(xMin + xMax) / 2} y2={yMax} stroke={tone} strokeDasharray="3,3" />
        <rect
          x={(xMin + xMax) / 2 - Math.max(55, boxLabel.length * 3.5)}
          y={isUp ? yMin - 24 : yMax + 6}
          width={Math.max(110, boxLabel.length * 7)}
          height={20}
          rx={4}
          fill={tone}
        />
        <text
          x={(xMin + xMax) / 2}
          y={isUp ? yMin - 10 : yMax + 20}
          textAnchor="middle"
          fill="#ffffff"
          fontSize={10.5}
          fontFamily="monospace"
          fontWeight="bold"
        >
          {boxLabel}
        </text>
      </g>
    );
  }

  // 6. AI Range
  if (d.type === 'ai_range') {
    const midY = (yMin + yMax) / 2;
    const highP = Math.max(p1Price, p2Price);
    const lowP = Math.min(p1Price, p2Price);
    const eqP = (highP + lowP) / 2;
    const dp = Math.abs(eqP) < 10 ? 5 : 2;
    return (
      <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        <rect x={xMin} y={yMin} width={w} height={h} fill="#6366f1" fillOpacity={0.14} stroke="#818cf8" strokeWidth={1.5} />
        <line x1={xMin} y1={midY} x2={xMax} y2={midY} stroke="#facc15" strokeWidth={1.2} strokeDasharray="5,4" />
        <rect x={xMin + 4} y={yMin - 20} width={155} height={18} rx={4} fill="#312e81" stroke="#818cf8" />
        <text x={xMin + 10} y={yMin - 7} fill="#e0e7ff" fontSize={10} fontWeight="bold">
          AI RANGE EQ: {eqP.toFixed(dp)} ({pctP}%)
        </text>
      </g>
    );
  }

  // 7. Channels & Pitchforks
  if (['parallel_channel', 'regression_trend', 'flat_channel', 'flat_bottom', 'disjoint_channel'].includes(d.type)) {
    const offY = Math.max(24, Math.abs(p2.y - p1.y) * 0.45 + 18);
    const isFlat = d.type === 'flat_channel' || d.type === 'flat_bottom';
    const topY2 = isFlat ? p1.y : p2.y;
    const botY1 = p1.y + offY;
    const botY2 = (d.type === 'disjoint_channel' ? p2.y + offY * 1.4 : topY2 + offY);
    const ptsPoly = `${p1.x},${p1.y} ${p2.x},${topY2} ${p2.x},${botY2} ${p1.x},${botY1}`;
    return (
      <g key={d.id} opacity={op} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        <polygon points={ptsPoly} fill={fillCol} fillOpacity={0.14} />
        <line x1={p1.x} y1={p1.y} x2={p2.x} y2={topY2} stroke={col} strokeWidth={lw} strokeDasharray={dash} />
        <line x1={p1.x} y1={botY1} x2={p2.x} y2={botY2} stroke={col} strokeWidth={lw} strokeDasharray={dash} />
        <line x1={p1.x} y1={(p1.y + botY1) / 2} x2={p2.x} y2={(topY2 + botY2) / 2} stroke={col} strokeWidth={1} strokeDasharray="4,4" />
      </g>
    );
  }

  if (['pitchfork', 'schiff_pitchfork', 'modified_schiff_pitchfork', 'inside_pitchfork'].includes(d.type)) {
    const spread = Math.max(28, Math.abs(p2.y - p1.y) * 0.55);
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const extX = p2.x + dx * 0.6;
    const extY = p2.y + dy * 0.6;
    return (
      <g key={d.id} opacity={op} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        <line x1={p1.x} y1={p1.y} x2={extX} y2={extY} stroke={col} strokeWidth={lw} />
        <line x1={p2.x} y1={p2.y - spread} x2={p2.x} y2={p2.y + spread} stroke={col} strokeWidth={lw} strokeDasharray="3,3" />
        <line x1={p2.x} y1={p2.y - spread} x2={extX} y2={extY - spread} stroke={col} strokeWidth={lw} />
        <line x1={p2.x} y1={p2.y + spread} x2={extX} y2={extY + spread} stroke={col} strokeWidth={lw} />
      </g>
    );
  }

  // 8. Extended Fib & Gann tools
  if (['fib_extension', 'fib_channel', 'fib_fan', 'fib_wedge', 'pitchfan', 'gann_fan'].includes(d.type)) {
    const ratios = d.type === 'fib_extension' ? [0, 0.382, 0.618, 1, 1.618, 2.618] : [0.25, 0.382, 0.5, 0.618, 0.786, 1];
    return (
      <g key={d.id} opacity={op} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={col} strokeWidth={lw} strokeDasharray="4,4" />
        {ratios.map((r) => {
          if (['fib_fan', 'fib_wedge', 'pitchfan', 'gann_fan'].includes(d.type)) {
            const targetY = p1.y + (p2.y - p1.y) * r;
            return <line key={r} x1={p1.x} y1={p1.y} x2={p2.x + 120} y2={p1.y + (targetY - p1.y) * 1.4} stroke={col} strokeWidth={1} strokeOpacity={0.85} />;
          }
          const y = p2.y - (p2.y - p1.y) * r;
          return (
            <g key={r}>
              <line x1={xMin} y1={y} x2={xMax} y2={y} stroke={col} strokeWidth={1.2} />
              <text x={xMax + 5} y={y + 3} fill={col} fontSize={10} fontFamily="monospace">{r}</text>
            </g>
          );
        })}
      </g>
    );
  }

  if (['fib_timezone', 'fib_trend_time', 'cyclic_lines'].includes(d.type)) {
    const seq = d.type === 'cyclic_lines' ? [0, 1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 5, 8, 13];
    const step = Math.max(12, Math.abs(p2.x - p1.x) / (d.type === 'cyclic_lines' ? 1 : 2));
    return (
      <g key={d.id} opacity={op} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        {seq.map((s) => {
          const x = p1.x + s * step;
          return (
            <g key={s}>
              <line x1={x} y1={0} x2={x} y2="100%" stroke={col} strokeWidth={1.2} strokeDasharray={dash} />
              <text x={x + 4} y={28} fill={col} fontSize={10} fontFamily="monospace">{s}</text>
            </g>
          );
        })}
      </g>
    );
  }

  if (['fib_circles', 'fib_spiral', 'fib_arcs', 'time_cycles'].includes(d.type)) {
    const baseR = Math.max(18, Math.hypot(p2.x - p1.x, p2.y - p1.y));
    const mults = [0.382, 0.5, 0.618, 1];
    return (
      <g key={d.id} opacity={op} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        {mults.map((m) => (
          <circle
            key={m}
            cx={p1.x}
            cy={p1.y}
            r={baseR * m}
            fill="none"
            stroke={col}
            strokeWidth={1.2}
            strokeDasharray={d.type === 'fib_arcs' ? '4,4' : dash}
          />
        ))}
      </g>
    );
  }

  if (['gann_box', 'gann_square_fixed', 'gann_square'].includes(d.type)) {
    const divs = [0, 0.25, 0.5, 0.75, 1];
    return (
      <g key={d.id} opacity={op} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        <rect x={xMin} y={yMin} width={w} height={h} fill={fillCol} fillOpacity={0.08} stroke={col} strokeWidth={1.5} />
        {divs.map((dv) => (
          <g key={dv}>
            <line x1={xMin} y1={yMin + h * dv} x2={xMax} y2={yMin + h * dv} stroke={col} strokeWidth={0.8} strokeOpacity={0.65} />
            <line x1={xMin + w * dv} y1={yMin} x2={xMin + w * dv} y2={yMax} stroke={col} strokeWidth={0.8} strokeOpacity={0.65} />
          </g>
        ))}
        <line x1={xMin} y1={yMin} x2={xMax} y2={yMax} stroke="#f59e0b" strokeWidth={1} strokeDasharray="3,3" />
        <line x1={xMin} y1={yMax} x2={xMax} y2={yMin} stroke="#f59e0b" strokeWidth={1} strokeDasharray="3,3" />
      </g>
    );
  }

  // 9. Harmonic Chart Patterns & Elliott Waves & Sine Line
  if (
    [
      'xabcd', 'cypher', 'head_shoulders', 'abcd', 'triangle_pattern', 'three_drives',
      'elliott_impulse', 'elliott_correction', 'elliott_triangle', 'elliott_double', 'elliott_triple',
      'sine_line',
    ].includes(d.type)
  ) {
    if (d.type === 'sine_line') {
      const steps = 40;
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = p1.x + (p2.x - p1.x) * t;
        const y = (p1.y + p2.y) / 2 + Math.sin(t * Math.PI * 4) * ((yMax - yMin) / 2 || 25);
        pts.push(`${x},${y}`);
      }
      return (
        <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
          <polyline points={pts.join(' ')} fill="none" stroke={col} strokeWidth={lw || 2} />
        </g>
      );
    }

    const labelSets = {
      xabcd: ['X', 'A', 'B', 'C', 'D'],
      cypher: ['X', 'A', 'B', 'C', 'D'],
      abcd: ['A', 'B', 'C', 'D'],
      head_shoulders: ['LS', 'L1', 'HEAD', 'R1', 'RS'],
      triangle_pattern: ['A', 'B', 'C', 'D'],
      three_drives: ['1', 'A', '2', 'B', '3'],
      elliott_impulse: ['(0)', '1', '2', '3', '4', '5'],
      elliott_correction: ['(0)', 'A', 'B', 'C'],
      elliott_triangle: ['A', 'B', 'C', 'D', 'E'],
      elliott_double: ['(0)', 'W', 'X', 'Y'],
      elliott_triple: ['(0)', 'W', 'X', 'Y', 'X', 'Z'],
    };
    const lbls = labelSets[d.type] || ['X', 'A', 'B', 'C', 'D'];
    const isBull = p2.y <= p1.y;
    const pts = lbls.map((_, idx) => {
      const t = idx / Math.max(1, lbls.length - 1);
      const x = p1.x + (p2.x - p1.x) * t;
      let yNorm;
      if (d.type === 'head_shoulders') {
        const hs = [0.65, 0.9, 0.1, 0.9, 0.6];
        yNorm = hs[idx] ?? 0.5;
      } else {
        yNorm = idx % 2 === 0 ? (isBull ? 0.9 : 0.1) : (isBull ? 0.15 : 0.85);
        if (idx === lbls.length - 1) yNorm = isBull ? 0.05 : 0.95;
      }
      const y = yMin + yNorm * Math.max(36, h);
      return { x, y, label: lbls[idx] };
    });

    return (
      <g key={d.id} opacity={op} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        {pts.length >= 3 && (
          <polygon
            points={pts.slice(0, 3).map((pt) => `${pt.x},${pt.y}`).join(' ')}
            fill={col}
            fillOpacity={0.14}
          />
        )}
        {pts.length >= 5 && (
          <polygon
            points={pts.slice(2, 5).map((pt) => `${pt.x},${pt.y}`).join(' ')}
            fill={col}
            fillOpacity={0.14}
          />
        )}
        <polyline
          points={pts.map((pt) => `${pt.x},${pt.y}`).join(' ')}
          fill="none"
          stroke={col}
          strokeWidth={lw || 2}
        />
        {pts.map((pt, i) => (
          <g key={i}>
            <circle cx={pt.x} cy={pt.y} r={3.5} fill={col} stroke="#ffffff" strokeWidth={1} />
            <text x={pt.x} y={pt.y - 7} textAnchor="middle" fill="#e2e8f0" fontSize={10.5} fontWeight="bold">
              {pt.label}
            </text>
          </g>
        ))}
      </g>
    );
  }

  // 10. Volume Profile & Bars Pattern & Sector & Shapes (Triangle, Arc, Curve)
  if (['fixed_vp', 'anchored_vp'].includes(d.type)) {
    const barsCount = 14;
    return (
      <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        <rect x={xMin} y={yMin} width={w} height={h} fill="rgba(15, 23, 42, 0.25)" stroke={col} strokeWidth={1} strokeDasharray="3,3" />
        {Array.from({ length: barsCount }).map((_, idx) => {
          const barH = Math.max(3, h / barsCount - 2);
          const y = yMin + (idx * h) / barsCount;
          const weight = Math.sin(((idx + 0.5) / barsCount) * Math.PI);
          const barW = Math.max(12, w * 0.85 * weight);
          const isPoc = idx === Math.floor(barsCount / 2);
          return (
            <rect
              key={idx}
              x={xMin}
              y={y}
              width={barW}
              height={barH}
              fill={isPoc ? '#ef4444' : '#3b82f6'}
              fillOpacity={isPoc ? 0.85 : 0.45}
            />
          );
        })}
      </g>
    );
  }

  if (d.type === 'bars_pattern' || d.type === 'ghost_feed' || d.type === 'position_forecast') {
    const count = 8;
    return (
      <g key={d.id} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        <rect x={xMin} y={yMin} width={w} height={h} fill={col} fillOpacity={0.08} stroke={col} strokeDasharray="4,4" />
        {Array.from({ length: count }).map((_, i) => {
          const cx = xMin + ((i + 0.5) * w) / count;
          const bull = i % 3 !== 1;
          const cy = yMin + h * (0.75 - (i / count) * 0.45);
          return (
            <g key={i} opacity={0.75}>
              <line x1={cx} y1={cy - 10} x2={cx} y2={cy + 10} stroke={bull ? '#10b981' : '#ef4444'} strokeWidth={1.5} />
              <rect x={cx - 3} y={cy - 5} width={6} height={10} fill={bull ? '#10b981' : '#ef4444'} />
            </g>
          );
        })}
      </g>
    );
  }

  if (d.type === 'triangle' || d.type === 'sector') {
    const apexX = (xMin + xMax) / 2;
    return (
      <g key={d.id} opacity={op} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        <polygon
          points={`${apexX},${yMin} ${xMax},${yMax} ${xMin},${yMax}`}
          fill={fillCol}
          fillOpacity={d.fillOpacity ?? 0.16}
          stroke={col}
          strokeWidth={lw}
          strokeDasharray={dash}
        />
      </g>
    );
  }

  if (d.type === 'arc' || d.type === 'curve' || d.type === 'double_curve') {
    const ctrlX = (p1.x + p2.x) / 2;
    const ctrlY = Math.min(p1.y, p2.y) - Math.max(30, h * 0.6);
    const pathD =
      d.type === 'double_curve'
        ? `M${p1.x},${p1.y} C${ctrlX},${p1.y - 45} ${ctrlX},${p2.y + 45} ${p2.x},${p2.y}`
        : `M${p1.x},${p1.y} Q${ctrlX},${ctrlY} ${p2.x},${p2.y}`;
    return (
      <g key={d.id} opacity={op} className="pointer-events-auto cursor-pointer" onClick={onClick} {...dragHandlers}>
        <path d={pathD} fill={d.type === 'arc' ? fillCol : 'none'} fillOpacity={d.type === 'arc' ? 0.12 : 0} stroke={col} strokeWidth={lw || 2} strokeDasharray={dash} />
      </g>
    );
  }

  return null;
}
