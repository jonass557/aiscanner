import { memo, useEffect, useMemo, useState } from 'react';
import { attachChartSyncPrimitive } from '../../utils/drawingTextLayout.jsx';
import { inferBarIntervalSec, timeToLogical, logicalToExactCoordinate } from '../../utils/chartCoords.js';
import {
  computeCandleVolumeSeries,
  computeLiquidityHeatmap,
  computeCandleFootprint,
  computeVolumeProfile,
  formatCompactVol,
} from '../../utils/orderflowEngine.js';

/**
 * Zero-frame-lag Institutional Orderflow SVG Overlay:
 * Renders directly over the Lightweight Charts canvas (pointer-events-none so it
 * NEVER interferes with pan/zoom or any TradingView drawing tools):
 *  1. Liquidity Heatmap (Bookmap-style luminous bands with explicit SL Vendeurs, Ordres Vendeurs, Ordres Acheteurs, SL Acheteurs + live appearance/fading)
 *  2. Liquidity Footprint (Bid x Ask volume clusters, POC gold box, 300% imbalances, Stacked Imbalance rays, Absorption, Unfinished Auction & Bar Statistics footer)
 *  3. Volume Profile (VPVR right-anchored horizontal histogram with VAH red, POC gold, VAL green, HVN/LVN & legend)
 *  4. Volume & Delta Histogram (bottom bar profile + 20-bar Volume MA line)
 */
const OrderflowOverlay = memo(function OrderflowOverlay({
  showVolume = false,
  showHeatmap = false,
  showFootprint = false,
  showVolumeProfile = false,
  isEn = false,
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
  const [heatPulse, setHeatPulse] = useState(0);
  const anyActive = showVolume || showHeatmap || showFootprint || showVolumeProfile;

  // Dynamic live liquidity pulse when Heatmap is enabled (visualize appearing/fading liquidity)
  useEffect(() => {
    if (!showHeatmap) return undefined;
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setHeatPulse((p) => (p + 1) % 10000);
    }, 2400);
    return () => clearInterval(id);
  }, [showHeatmap]);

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
    () => (showHeatmap ? computeLiquidityHeatmap(visibleCandles, currentPrice, 18, heatPulse) : []),
    [showHeatmap, visibleCandles, currentPrice, heatPulse]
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

  // Visible slice for Volume Profile (VPVR)
  const visibleSlice = visibleCandles.slice(startIdx, endIdx + 1);
  const volumeProfile = showVolumeProfile ? computeVolumeProfile(visibleSlice, 26) : null;

  // Reserve bottom space for Footprint Bar Statistics table when Footprint is detailed
  const showBarStatsTable = showFootprint && barSpacingPx >= 18;
  const barStatsH = showBarStatsTable ? 42 : 0;

  // Volume histogram geometry (cleanly above bottom time axis + optional Bar Stats footer)
  const volBottomY = chartH - 32 - barStatsH;
  const volMaxH = Math.min(80, Math.max(36, chartH * 0.13));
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

  // Precompute footprints once per render for visible bars (used by cells, stacked imbalances, absorption & bar stats)
  const footprintItems = [];
  if (showFootprint && showCompactFp) {
    for (let i = fpStartIdx; i <= endIdx; i += 1) {
      const c = visibleCandles[i];
      if (!c) continue;
      const logical = timeToLogical(c.time, visibleCandles, barSec);
      const cx = logicalToExactCoordinate(ts, logical ?? i);
      if (cx == null || cx < -30 || cx > plotW + 20) continue;
      const topY = series.priceToCoordinate(c.high);
      const botY = series.priceToCoordinate(c.low);
      if (topY == null || botY == null) continue;
      const candleH = Math.max(18, Math.abs(botY - topY));
      const numRows = showDetailedFpText
        ? Math.max(4, Math.min(8, Math.round(candleH / 16)))
        : Math.max(3, Math.min(5, Math.round(candleH / 14)));
      const volItem = volumeSeries[i];
      const fp = computeCandleFootprint(c, volItem?.volume || 240, numRows);
      if (fp) {
        footprintItems.push({ c, cx, topY, botY, candleH, fp });
      }
    }
  }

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

  // Track Y positions of Heatmap labels to avoid vertical text overlap
  const placedHeatLabelYs = [];
  const vpHistogramW = Math.min(128, Math.max(70, plotW * 0.16));

  return (
    <svg
      data-orderflow-overlay="true"
      className="pointer-events-none absolute inset-0 h-full w-full z-[6]"
      style={{ overflow: 'hidden' }}
    >
      {/* 1. LIQUIDITY HEATMAP (Bookmap-style bands + explicit SL Vendeurs / Ordres Vendeurs / Ordres Acheteurs / SL Acheteurs) */}
      {showHeatmap &&
        heatmapLevels.map((lvl, idx) => {
          const y = series.priceToCoordinate(lvl.price);
          if (y == null || y < 12 || y > chartH - 40 - barStatsH) return null;
          const bandH = Math.max(6, Math.min(20, 6 + lvl.intensity * 12));
          const isHot = lvl.intensity >= 0.68;

          let fillCol = '#38bdf8';
          let strokeCol = '#38bdf8';
          let textCol = '#e0f2fe';
          if (lvl.orderType === 'stop_loss_sellers') {
            fillCol = isHot ? '#facc15' : '#f59e0b';
            strokeCol = '#facc15';
            textCol = '#fef08a';
          } else if (lvl.orderType === 'sell_orders') {
            fillCol = isHot ? '#f97316' : '#ef4444';
            strokeCol = '#fb923c';
            textCol = '#fed7aa';
          } else if (lvl.orderType === 'stop_loss_buyers') {
            fillCol = isHot ? '#22d3ee' : '#0ea5e9';
            strokeCol = '#22d3ee';
            textCol = '#cffafe';
          } else {
            fillCol = isHot ? '#10b981' : '#34d399';
            strokeCol = '#34d399';
            textCol = '#d1fae5';
          }

          const op = 0.09 + lvl.intensity * 0.28;
          const canPlaceLabel =
            lvl.intensity >= 0.42 && !placedHeatLabelYs.some((py) => Math.abs(py - y) < 18);
          if (canPlaceLabel) placedHeatLabelYs.push(y);

          const trendGlyph = lvl.trend === 'appearing' ? ' ▲' : lvl.trend === 'fading' ? ' ▼' : '';
          const tagText = `${isEn ? lvl.titleEn : lvl.titleFr}${trendGlyph}`;
          const pillW = Math.min(186, Math.max(122, tagText.length * 5.2 + 14));
          const pillRightEdge = showVolumeProfile ? Math.max(12, plotW - vpHistogramW - 8) : Math.max(12, plotW - 6);
          const pillX = Math.max(8, pillRightEdge - pillW);

          return (
            <g key={`heat-${idx}-${lvl.price}`}>
              {/* Outer soft thermal glow */}
              <rect
                x={0}
                y={y - bandH * 0.72}
                width={plotW}
                height={bandH * 1.44}
                fill={fillCol}
                fillOpacity={op * 0.35}
              />
              {/* Core high-concentration liquidity band */}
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
                  stroke={strokeCol}
                  strokeOpacity={0.72}
                  strokeWidth={1.1}
                  strokeDasharray={lvl.isStopPool ? '4,3' : undefined}
                />
              )}
              {canPlaceLabel && (
                <g transform={`translate(${pillX}, ${y - 8})`}>
                  <rect
                    x={0}
                    y={0}
                    width={pillW}
                    height={16}
                    rx={3.5}
                    fill="#080d1a"
                    fillOpacity={0.88}
                    stroke={strokeCol}
                    strokeOpacity={0.8}
                    strokeWidth={0.9}
                  />
                  <text
                    x={pillW / 2}
                    y={11}
                    textAnchor="middle"
                    fill={textCol}
                    fontSize={8.4}
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    {tagText}
                  </text>
                </g>
              )}
            </g>
          );
        })}

      {/* 2. VOLUME PROFILE (VPVR — right-anchored horizontal histogram with VAH red, POC yellow, VAL green) */}
      {showVolumeProfile && volumeProfile && (
        <g>
          {volumeProfile.bins.map((bin, bIdx) => {
            const yTop = series.priceToCoordinate(bin.priceHigh);
            const yBot = series.priceToCoordinate(bin.priceLow);
            if (yTop == null || yBot == null) return null;
            const top = Math.min(yTop, yBot);
            const h = Math.max(2, Math.abs(yBot - yTop) - 1);
            if (top > chartH - 34 - barStatsH || top + h < 6) return null;

            const totalW = Math.max(3, (bin.totalVol / volumeProfile.maxBinVolume) * vpHistogramW);
            const isVah = bIdx === volumeProfile.vahIndex;
            const isVal = bIdx === volumeProfile.valIndex;
            const isPoc = bin.isPoc;

            let barFill = bin.inValueArea ? '#64748b' : '#334155';
            let barOp = bin.inValueArea ? 0.58 : 0.34;
            if (isPoc) {
              barFill = '#eab308';
              barOp = 0.88;
            } else if (isVah) {
              barFill = '#ef4444';
              barOp = 0.82;
            } else if (isVal) {
              barFill = '#22c55e';
              barOp = 0.82;
            } else if (bin.nodeType === 'hvn') {
              barFill = '#94a3b8';
              barOp = 0.65;
            }

            const barX = plotW - totalW - 2;
            const midY = top + h / 2;

            return (
              <g key={`vp-bin-${bIdx}`}>
                <rect
                  x={barX}
                  y={top}
                  width={totalW}
                  height={h}
                  rx={1}
                  fill={barFill}
                  fillOpacity={barOp}
                  stroke={isPoc ? '#fef08a' : isVah ? '#fca5a5' : isVal ? '#86efac' : 'rgba(15,23,42,0.5)'}
                  strokeWidth={isPoc || isVah || isVal ? 0.9 : 0.4}
                />
                {/* POC / VAH / VAL horizontal projection lines across chart */}
                {isPoc && (
                  <>
                    <line
                      x1={0}
                      y1={midY}
                      x2={barX}
                      y2={midY}
                      stroke="#eab308"
                      strokeOpacity={0.75}
                      strokeWidth={1.2}
                      strokeDasharray="5,4"
                    />
                    <text
                      x={barX + totalW / 2}
                      y={midY + 3}
                      textAnchor="middle"
                      fill="#090d16"
                      fontSize={8.5}
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      POC
                    </text>
                  </>
                )}
                {isVah && (
                  <>
                    <line
                      x1={Math.max(0, barX - 90)}
                      y1={midY}
                      x2={barX}
                      y2={midY}
                      stroke="#ef4444"
                      strokeOpacity={0.65}
                      strokeWidth={1}
                      strokeDasharray="3,3"
                    />
                    <text
                      x={barX + totalW / 2}
                      y={midY + 3}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize={8}
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      VAH
                    </text>
                  </>
                )}
                {isVal && (
                  <>
                    <line
                      x1={Math.max(0, barX - 90)}
                      y1={midY}
                      x2={barX}
                      y2={midY}
                      stroke="#22c55e"
                      strokeOpacity={0.65}
                      strokeWidth={1}
                      strokeDasharray="3,3"
                    />
                    <text
                      x={barX + totalW / 2}
                      y={midY + 3}
                      textAnchor="middle"
                      fill="#090d16"
                      fontSize={8}
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      VAL
                    </text>
                  </>
                )}
              </g>
            );
          })}

          {/* Volume Profile Top-Right Summary Box (VAH / POC / VAL — matches Screenshot 4) */}
          <g transform={`translate(${Math.max(10, plotW - 144)}, 44)`}>
            <rect
              x={0}
              y={0}
              width={138}
              height={54}
              rx={5}
              fill="#0a1020"
              fillOpacity={0.9}
              stroke="#26355c"
              strokeWidth={1}
            />
            <rect x={4} y={5} width={130} height={13} rx={2.5} fill="#ef4444" fillOpacity={0.85} />
            <text x={69} y={14.5} textAnchor="middle" fill="#ffffff" fontSize={8.5} fontFamily="monospace" fontWeight="bold">
              VAH : {volumeProfile.vah.toFixed(volumeProfile.dp)}
            </text>
            <rect x={4} y={20.5} width={130} height={13} rx={2.5} fill="#eab308" fillOpacity={0.92} />
            <text x={69} y={30} textAnchor="middle" fill="#090d16" fontSize={8.5} fontFamily="monospace" fontWeight="bold">
              POC : {volumeProfile.poc.toFixed(volumeProfile.dp)}
            </text>
            <rect x={4} y={36} width={130} height={13} rx={2.5} fill="#22c55e" fillOpacity={0.88} />
            <text x={69} y={45.5} textAnchor="middle" fill="#090d16" fontSize={8.5} fontFamily="monospace" fontWeight="bold">
              VAL : {volumeProfile.val.toFixed(volumeProfile.dp)}
            </text>
          </g>
        </g>
      )}

      {/* 3. LIQUIDITY FOOTPRINT (Bid x Ask clusters, POC gold box, 300% imbalances, Stacked Imbalances, Absorption, Unfinished Auction) */}
      {showFootprint && showCompactFp && (
        <g>
          {footprintItems.map(({ c, cx, topY, botY, candleH, fp }, itemIdx) => {
            const boxW = Math.min(68, Math.max(14, barSpacingPx * 0.86));
            const halfW = boxW / 2;
            const rowH = candleH / fp.rows.length;
            const maxRowVol = Math.max(...fp.rows.map((r) => r.total), 1);

            return (
              <g key={`fp-${c.time}`}>
                {/* Stacked Imbalance horizontal projection rays (Screenshot 3) */}
                {fp.stackedImbalances.map((stk, sIdx) => {
                  const syTop = series.priceToCoordinate(stk.priceTop);
                  const syBot = series.priceToCoordinate(stk.priceBot);
                  if (syTop == null || syBot == null) return null;
                  const rayY = Math.min(syTop, syBot);
                  const rayH = Math.max(4, Math.abs(syBot - syTop));
                  const isBuyStk = stk.side === 'buy';
                  return (
                    <g key={`stk-${c.time}-${sIdx}`}>
                      <rect
                        x={cx + halfW}
                        y={rayY}
                        width={Math.max(0, plotW - (cx + halfW))}
                        height={rayH}
                        fill={isBuyStk ? '#10b981' : '#ef4444'}
                        fillOpacity={0.14}
                      />
                      <line
                        x1={cx + halfW}
                        y1={rayY + rayH / 2}
                        x2={plotW}
                        y2={rayY + rayH / 2}
                        stroke={isBuyStk ? '#34d399' : '#f87171'}
                        strokeOpacity={0.45}
                        strokeWidth={0.8}
                      />
                    </g>
                  );
                })}

                {/* Bid x Ask cells */}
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
                  const cellOp = row.imbalance ? 0.65 : 0.18 + intensity * 0.32;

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

                {/* Absorption badge (Acheteurs absorbent la vente ou Vendeurs absorbent l'achat) */}
                {fp.absorption && barSpacingPx >= 20 && (
                  <g
                    transform={`translate(${cx - 32}, ${
                      fp.absorption.side === 'buy'
                        ? Math.max(topY, botY) + 15
                        : Math.min(topY, botY) - 18
                    })`}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={64}
                      height={13}
                      rx={3}
                      fill={fp.absorption.side === 'buy' ? '#064e3b' : '#7f1d1d'}
                      fillOpacity={0.92}
                      stroke={fp.absorption.side === 'buy' ? '#34d399' : '#f87171'}
                      strokeWidth={0.8}
                    />
                    <text
                      x={32}
                      y={9.5}
                      textAnchor="middle"
                      fill={fp.absorption.side === 'buy' ? '#a7f3d0' : '#fecaca'}
                      fontSize={7.5}
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      {fp.absorption.side === 'buy' ? 'ABSORPTION +' : 'ABSORPTION -'}
                    </text>
                  </g>
                )}

                {/* Unfinished Auction marker (dotted yellow highlight at high/low) */}
                {fp.unfinishedAuction && itemIdx >= footprintItems.length - 12 && (
                  <line
                    x1={cx - halfW}
                    y1={fp.unfinishedAuction.side === 'high' ? Math.min(topY, botY) : Math.max(topY, botY)}
                    x2={cx + halfW + 24}
                    y2={fp.unfinishedAuction.side === 'high' ? Math.min(topY, botY) : Math.max(topY, botY)}
                    stroke="#facc15"
                    strokeOpacity={0.75}
                    strokeWidth={1.1}
                    strokeDasharray="2,2"
                  />
                )}

                {/* Candle Net Delta below candle low */}
                {barSpacingPx >= 18 && !showBarStatsTable && (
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

          {/* Bar Statistics Footer Table (Delta / Delta% / Vol — matches Screenshot 3) */}
          {showBarStatsTable && footprintItems.length > 0 && (
            <g transform={`translate(0, ${chartH - 30 - barStatsH})`}>
              <rect
                x={0}
                y={0}
                width={plotW}
                height={barStatsH}
                fill="#070c18"
                fillOpacity={0.92}
                stroke="#1e2b4e"
                strokeWidth={0.8}
              />
              {/* Row labels on left edge */}
              <rect x={0} y={0} width={38} height={barStatsH} fill="#0d1528" fillOpacity={0.95} />
              <text x={4} y={11} fill="#94a3b8" fontSize={7.5} fontFamily="monospace" fontWeight="bold">
                Delta
              </text>
              <text x={4} y={24} fill="#94a3b8" fontSize={7.5} fontFamily="monospace" fontWeight="bold">
                Δ %
              </text>
              <text x={4} y={37} fill="#94a3b8" fontSize={7.5} fontFamily="monospace" fontWeight="bold">
                Vol
              </text>
              {footprintItems.map(({ c, cx, fp }) => {
                if (cx < 44 || cx > plotW - 12) return null;
                const cellW = Math.min(46, Math.max(18, barSpacingPx * 0.9));
                const isPos = fp.netDelta >= 0;
                const deltaOp = Math.min(0.85, 0.25 + (Math.abs(fp.deltaPct) / 100) * 0.75);
                return (
                  <g key={`stat-${c.time}`}>
                    <rect
                      x={cx - cellW / 2}
                      y={1}
                      width={cellW}
                      height={13}
                      fill={isPos ? '#10b981' : '#ef4444'}
                      fillOpacity={deltaOp}
                    />
                    <text
                      x={cx}
                      y={10.5}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize={7.8}
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      {isPos ? '+' : '-'}
                      {formatCompactVol(Math.abs(fp.netDelta))}
                    </text>
                    <text
                      x={cx}
                      y={24}
                      textAnchor="middle"
                      fill={isPos ? '#6ee7b7' : '#fca5a5'}
                      fontSize={7.5}
                      fontFamily="monospace"
                    >
                      {fp.deltaPct >= 0 ? `+${fp.deltaPct}%` : `${fp.deltaPct}%`}
                    </text>
                    <text
                      x={cx}
                      y={37}
                      textAnchor="middle"
                      fill="#cbd5e1"
                      fontSize={7.5}
                      fontFamily="monospace"
                    >
                      {formatCompactVol(fp.totalVolume)}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </g>
      )}

      {/* 4. VOLUME & DELTA HISTOGRAM (bottom bars + amber Volume MA baseline) */}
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

      {/* Compact Active Orderflow HUD legend (top-left below OHLC bar) */}
      <g transform="translate(12, 92)">
        {showVolume && lastVolItem && (
          <text
            x={0}
            y={0}
            fill="#cbd5e1"
            fontSize={10}
            fontFamily="monospace"
            fontWeight="bold"
          >
            Vol {formatCompactVol(lastVolItem.volume)} · Δ{' '}
            {lastVolItem.delta >= 0 ? '+' : ''}
            {formatCompactVol(Math.abs(lastVolItem.delta))}
          </text>
        )}
        {showHeatmap && (
          <text
            x={0}
            y={showVolume ? 14 : 0}
            fill="#fde68a"
            fontSize={9.5}
            fontFamily="monospace"
            fontWeight="bold"
          >
            {isEn
              ? `Heatmap · ${heatmapLevels.length} pools (SL Sellers / Sell / Buy / SL Buyers)`
              : `Heatmap · ${heatmapLevels.length} zones (SL Vendeurs · Ordres · SL Acheteurs)`}
          </text>
        )}
        {showFootprint && (
          <text
            x={0}
            y={(showVolume ? 14 : 0) + (showHeatmap ? 14 : 0)}
            fill="#67e8f9"
            fontSize={9.5}
            fontFamily="monospace"
            fontWeight="bold"
          >
            {showDetailedFpText
              ? 'Footprint · Bid × Ask · 300% Imbalance · Absorption'
              : isEn
              ? 'Footprint · Zoom in to view Bid × Ask clusters'
              : 'Footprint · Zoomez pour lire les clusters Bid × Ask'}
          </text>
        )}
        {showVolumeProfile && volumeProfile && (
          <text
            x={0}
            y={(showVolume ? 14 : 0) + (showHeatmap ? 14 : 0) + (showFootprint ? 14 : 0)}
            fill="#facc15"
            fontSize={9.5}
            fontFamily="monospace"
            fontWeight="bold"
          >
            Volume Profile · POC {volumeProfile.poc.toFixed(volumeProfile.dp)} · VAH {volumeProfile.vah.toFixed(volumeProfile.dp)} · VAL {volumeProfile.val.toFixed(volumeProfile.dp)}
          </text>
        )}
      </g>
    </svg>
  );
});

export default OrderflowOverlay;
