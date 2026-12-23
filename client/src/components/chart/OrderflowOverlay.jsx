import { memo, useEffect, useMemo, useState } from 'react';
import { attachChartSyncPrimitive } from '../../utils/drawingTextLayout.jsx';
import { inferBarIntervalSec, timeToLogical } from '../../utils/chartCoords.js';
import {
  computeCandleVolumeSeries,
  computeLiquidityHeatmap,
  computeCandleFootprint,
  formatCompactVol,
} from '../../utils/orderflowEngine.js';

/**
 * Zero-frame-lag Institutional Orderflow SVG Overlay:
 * Renders directly over the Lightweight Charts canvas (pointer-events-none so it
 * NEVER interferes with pan/zoom or any TradingView drawing tools):
 *  - Liquidity Heatmap (BSL / SSL resting liquidity walls)
 *  - Liquidity Footprint (Bid x Ask volume clusters, POC gold box, 300% imbalances, Net Delta)
 *  - Volume & Delta Histogram (bottom bar profile + Volume MA line)
 */
const OrderflowOverlay = memo(function OrderflowOverlay({
  showVolume = false,
  showHeatmap = false,
  showFootprint = false,
  visibleCandles = [],
  currentPrice = 0,
  timeframe = 'H1',
  symbol = 'EURUSD',
  chartContainerRef,
  chartInstanceRef,
  mainSeriesRef,
  renderTick = 0,
}) {
  const [, setSyncTick] = useState(0);
  const anyActive = showVolume || showHeatmap || showFootprint;

  // Bind directly to Lightweight Charts' internal paint tick for 0-lag pan/zoom sync
  useEffect(() => {
    if (!anyActive) return undefined;
    const chart = chartInstanceRef?.current;
    const series = mainSeriesRef?.current;
    const container = chartContainerRef?.current;
    if (!chart || !container) return undefined;

    return attachChartSyncPrimitive({
      chart,
      series,
      container,
      getSignature: () => {
        const ts = chart.timeScale();
        const lr = ts.getVisibleLogicalRange?.();
        const refP = currentPrice || visibleCandles[visibleCandles.length - 1]?.close || 1;
        const p1Y = series ? series.priceToCoordinate(refP) : 0;
        const p2Y = series ? series.priceToCoordinate(refP * 1.02) : 0;
        return `${lr?.from?.toFixed(3) ?? ''}|${lr?.to?.toFixed(3) ?? ''}|${p1Y?.toFixed(1) ?? ''}|${p2Y?.toFixed(1) ?? ''}|${container.clientWidth}x${container.clientHeight}|${visibleCandles.length}|${timeframe}|${renderTick}`;
      },
      onSync: () => setSyncTick((t) => (t + 1) % 1000000),
    });
  }, [anyActive, chartInstanceRef, mainSeriesRef, chartContainerRef, visibleCandles, currentPrice, timeframe, renderTick]);

  const volumeSeries = useMemo(
    () => (showVolume || showFootprint ? computeCandleVolumeSeries(visibleCandles) : []),
    [showVolume, showFootprint, visibleCandles]
  );

  const heatmapLevels = useMemo(
    () => (showHeatmap ? computeLiquidityHeatmap(visibleCandles, currentPrice, 18) : []),
    [showHeatmap, visibleCandles, currentPrice]
  );

  if (!anyActive || !visibleCandles.length || !chartInstanceRef?.current || !mainSeriesRef?.current || !chartContainerRef?.current) {
    return null;
  }

  const chart = chartInstanceRef.current;
  const series = mainSeriesRef.current;
  const container = chartContainerRef.current;
  const chartW = container.clientWidth || 800;
  const chartH = container.clientHeight || 500;
  const priceAxisPad = 68;
  const plotW = Math.max(120, chartW - priceAxisPad);
  const ts = chart.timeScale();
  const lr = ts.getVisibleLogicalRange?.();
  if (!lr || !Number.isFinite(lr.from) || !Number.isFinite(lr.to)) return null;

  const startIdx = Math.max(0, Math.floor(lr.from) - 1);
  const endIdx = Math.min(visibleCandles.length - 1, Math.ceil(lr.to) + 1);
  const visibleCount = Math.max(1, endIdx - startIdx + 1);
  const barSec = inferBarIntervalSec(visibleCandles, timeframe);

  // Estimate pixel bar width from two adjacent bars
  const xSampleA = ts.logicalToCoordinate(Math.max(0, startIdx));
  const xSampleB = ts.logicalToCoordinate(Math.max(0, startIdx) + 1);
  const barSpacingPx =
    xSampleA != null && xSampleB != null && Math.abs(xSampleB - xSampleA) > 1
      ? Math.abs(xSampleB - xSampleA)
      : plotW / Math.max(10, visibleCount);

  // Volume histogram geometry (bottom 15% of chart, cleanly above bottom time axis)
  const volBottomY = chartH - 32;
  const volMaxH = Math.min(84, Math.max(38, chartH * 0.14));
  let maxVisVol = 1;
  if (showVolume && volumeSeries.length) {
    for (let i = startIdx; i <= endIdx; i += 1) {
      const v = volumeSeries[i]?.volume || 0;
      if (v > maxVisVol) maxVisVol = v;
    }
  }

  // Latest candle volume stats for top-left Vol badge
  const lastVolItem = volumeSeries[volumeSeries.length - 1] || null;

  // Footprint only draws full Bid|Ask cells on up to 42 most recent visible bars so 60fps stays silky smooth
  const fpStartIdx = Math.max(startIdx, endIdx - 41);
  const showDetailedFpText = barSpacingPx >= 28;
  const showCompactFp = barSpacingPx >= 11;

  // Build Volume MA polyline points
  let maPoints = '';
  if (showVolume && volumeSeries.length) {
    const pts = [];
    for (let i = startIdx; i <= endIdx; i += 1) {
      const item = volumeSeries[i];
      if (!item) continue;
      const x = ts.logicalToCoordinate(i);
      if (x == null || x < -20 || x > plotW + 10) continue;
      const y = volBottomY - (item.ma / maxVisVol) * volMaxH;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    maPoints = pts.join(' ');
  }

  return (
    <svg
      data-orderflow-overlay="true"
      className="pointer-events-none absolute inset-0 h-full w-full z-[6]"
      style={{ overflow: 'hidden' }}
    >
      {/* 1. LIQUIDITY HEATMAP (luminous horizontal resting-order liquidity walls) */}
      {showHeatmap &&
        heatmapLevels.map((lvl, idx) => {
          const y = series.priceToCoordinate(lvl.price);
          if (y == null || y < 8 || y > chartH - 36) return null;
          const bandH = Math.max(5, Math.min(18, 5 + lvl.intensity * 11));
          const isHot = lvl.intensity >= 0.72;
          const isAsk = lvl.side === 'ask';
          const fillCol = isHot
            ? isAsk
              ? '#f59e0b'
              : '#06b6d4'
            : isAsk
            ? '#f97316'
            : '#38bdf8';
          const op = 0.08 + lvl.intensity * 0.28;
          return (
            <g key={`heat-${idx}-${lvl.price}`}>
              <rect
                x={0}
                y={y - bandH / 2}
                width={plotW}
                height={bandH}
                fill={fillCol}
                fillOpacity={op}
              />
              {isHot && (
                <line
                  x1={0}
                  y1={y}
                  x2={plotW}
                  y2={y}
                  stroke={fillCol}
                  strokeOpacity={0.55}
                  strokeWidth={1}
                  strokeDasharray="4,4"
                />
              )}
              {lvl.intensity >= 0.45 && (
                <g transform={`translate(${Math.max(6, plotW - 76)}, ${y - 7})`}>
                  <rect
                    x={0}
                    y={0}
                    width={72}
                    height={14}
                    rx={3}
                    fill="#0b1120"
                    fillOpacity={0.82}
                    stroke={fillCol}
                    strokeOpacity={0.65}
                    strokeWidth={0.8}
                  />
                  <text
                    x={36}
                    y={10}
                    textAnchor="middle"
                    fill={isHot ? '#fde68a' : '#e2e8f0'}
                    fontSize={8.5}
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    {lvl.label}
                  </text>
                </g>
              )}
            </g>
          );
        })}

      {/* 2. LIQUIDITY FOOTPRINT (Bid x Ask clusters, POC gold box, imbalances & Net Delta) */}
      {showFootprint && showCompactFp && (
        <g>
          {Array.from({ length: Math.max(0, endIdx - fpStartIdx + 1) }, (_, offset) => {
            const i = fpStartIdx + offset;
            const c = visibleCandles[i];
            if (!c) return null;
            const logical = timeToLogical(c.time, visibleCandles, barSec);
            const cx = ts.logicalToCoordinate(logical ?? i);
            if (cx == null || cx < -30 || cx > plotW + 20) return null;

            const topY = series.priceToCoordinate(c.high);
            const botY = series.priceToCoordinate(c.low);
            if (topY == null || botY == null) return null;

            const candleH = Math.max(18, Math.abs(botY - topY));
            const numRows = showDetailedFpText
              ? Math.max(4, Math.min(8, Math.round(candleH / 16)))
              : Math.max(3, Math.min(5, Math.round(candleH / 14)));
            const volItem = volumeSeries[i];
            const fp = computeCandleFootprint(c, volItem?.volume || 240, numRows);
            if (!fp) return null;

            const boxW = Math.min(68, Math.max(14, barSpacingPx * 0.86));
            const halfW = boxW / 2;
            const rowH = candleH / fp.rows.length;
            const maxRowVol = Math.max(...fp.rows.map((r) => r.total), 1);

            return (
              <g key={`fp-${c.time}`}>
                {fp.rows.map((row, rIdx) => {
                  const ry = Math.min(topY, botY) + rIdx * rowH;
                  const intensity = Math.min(1, row.total / maxRowVol);
                  const isBuyDom = row.ask >= row.bid;
                  const cellBg =
                    row.imbalance === 'buy'
                      ? '#10b981'
                      : row.imbalance === 'sell'
                      ? '#ef4444'
                      : isBuyDom
                      ? '#059669'
                      : '#dc2626';
                  const cellOp = row.imbalance ? 0.62 : 0.18 + intensity * 0.32;

                  return (
                    <g key={`r-${rIdx}`}>
                      <rect
                        x={cx - halfW}
                        y={ry + 0.5}
                        width={boxW}
                        height={Math.max(2, rowH - 1)}
                        rx={1.5}
                        fill={cellBg}
                        fillOpacity={cellOp}
                        stroke={row.isPoc ? '#facc15' : 'rgba(15,23,42,0.45)'}
                        strokeWidth={row.isPoc ? 1.4 : 0.6}
                      />
                      {showDetailedFpText && rowH >= 11 && (
                        <text
                          x={cx}
                          y={ry + rowH / 2 + 3}
                          textAnchor="middle"
                          fill={row.isPoc ? '#fef08a' : '#f8fafc'}
                          fontSize={Math.min(9.5, Math.max(7.5, boxW * 0.145))}
                          fontFamily="monospace"
                          fontWeight={row.isPoc || row.imbalance ? 'bold' : 'normal'}
                        >
                          {formatCompactVol(row.bid)} × {formatCompactVol(row.ask)}
                        </text>
                      )}
                    </g>
                  );
                })}
                {/* Candle Net Delta below candle low (matches TradingView Volume Footprint) */}
                {barSpacingPx >= 18 && (
                  <text
                    x={cx}
                    y={Math.max(topY, botY) + 12}
                    textAnchor="middle"
                    fill={fp.netDelta >= 0 ? '#34d399' : '#f87171'}
                    fontSize={8.5}
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    Δ {fp.netDelta >= 0 ? '+' : ''}
                    {formatCompactVol(Math.abs(fp.netDelta))}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      )}

      {/* 3. VOLUME & DELTA HISTOGRAM (bottom bars + amber Volume MA baseline) */}
      {showVolume && volumeSeries.length > 0 && (
        <g>
          {Array.from({ length: visibleCount }, (_, offset) => {
            const i = startIdx + offset;
            const item = volumeSeries[i];
            if (!item) return null;
            const cx = ts.logicalToCoordinate(i);
            if (cx == null || cx < -10 || cx > plotW + 5) return null;
            const bw = Math.max(2, Math.min(24, barSpacingPx * 0.72));
            const bh = Math.max(2, (item.volume / maxVisVol) * volMaxH);
            const deltaRatio = Math.min(1, Math.abs(item.delta) / Math.max(1, item.volume));
            const dh = Math.max(1.5, bh * deltaRatio);
            const barColor = item.isBull ? '#10b981' : '#ef4444';

            return (
              <g key={`vol-${item.time}`}>
                <rect
                  x={cx - bw / 2}
                  y={volBottomY - bh}
                  width={bw}
                  height={bh}
                  fill={barColor}
                  fillOpacity={0.34}
                />
                <rect
                  x={cx - bw / 2}
                  y={volBottomY - dh}
                  width={bw}
                  height={dh}
                  fill={barColor}
                  fillOpacity={0.78}
                />
              </g>
            );
          })}
          {maPoints && (
            <polyline
              points={maPoints}
              fill="none"
              stroke="#f59e0b"
              strokeWidth={1.3}
              strokeOpacity={0.85}
            />
          )}
        </g>
      )}

      {/* Compact Top-Left Active Orderflow HUD Badges (never overlaps OHLC status line) */}
      {(showVolume || showFootprint || showHeatmap) && (
        <g transform="translate(12, 92)">
          {showVolume && lastVolItem && (
            <g>
              <rect
                x={0}
                y={0}
                width={158}
                height={18}
                rx={4}
                fill="#0b1120"
                fillOpacity={0.82}
                stroke="#1e2b4e"
                strokeWidth={0.8}
              />
              <text x={7} y={12} fill="#94a3b8" fontSize={9.5} fontFamily="monospace" fontWeight="bold">
                Vol{' '}
                <tspan fill={lastVolItem.isBull ? '#34d399' : '#f87171'}>
                  {formatCompactVol(lastVolItem.volume)}
                </tspan>
                {' · Δ '}
                <tspan fill={lastVolItem.delta >= 0 ? '#34d399' : '#f87171'}>
                  {lastVolItem.delta >= 0 ? '+' : '-'}
                  {formatCompactVol(Math.abs(lastVolItem.delta))}
                </tspan>
              </text>
            </g>
          )}
          {showFootprint && !showCompactFp && (
            <g transform={`translate(0, ${showVolume ? 22 : 0})`}>
              <rect
                x={0}
                y={0}
                width={218}
                height={18}
                rx={4}
                fill="#0b1120"
                fillOpacity={0.88}
                stroke="#f59e0b"
                strokeOpacity={0.5}
                strokeWidth={0.8}
              />
              <text x={7} y={12} fill="#fde68a" fontSize={9} fontFamily="sans-serif" fontWeight="bold">
                Footprint ({symbol}) · Zoomez pour Bid × Ask
              </text>
            </g>
          )}
        </g>
      )}
    </svg>
  );
});

export default OrderflowOverlay;
