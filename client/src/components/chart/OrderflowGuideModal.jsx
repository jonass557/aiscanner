import { useState, useEffect } from 'react';
import {
  X,
  BookOpen,
  Activity,
  Flame,
  Layers,
  BarChart3,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Sparkles,
  Lock,
  Compass,
} from 'lucide-react';

const TOOL_TABS = [
  { id: 'overview', icon: Compass, labelFr: 'Méthode Complète', labelEn: 'Full Method', color: 'cyan' },
  { id: 'orderbook', icon: BookOpen, labelFr: 'Orderbook', labelEn: 'Orderbook', color: 'indigo' },
  { id: 'volume', icon: Activity, labelFr: 'Volume & Delta', labelEn: 'Volume & Delta', color: 'emerald' },
  { id: 'liquidityHeatmap', icon: Flame, labelFr: 'Liquidity Heatmap', labelEn: 'Liquidity Heatmap', color: 'amber' },
  { id: 'liquidityFootprint', icon: Layers, labelFr: 'Liquidity Footprint', labelEn: 'Liquidity Footprint', color: 'sky' },
  { id: 'volumeProfile', icon: BarChart3, labelFr: 'Volume Profile', labelEn: 'Volume Profile', color: 'yellow' },
];

const GUIDE_CONTENT = {
  orderbook: {
    tag: 'DOM · TIME & SALES',
    titleFr: 'Orderbook & Time & Sales (Carnet d’ordres)',
    titleEn: 'Orderbook & Time & Sales (DOM)',
    summaryFr:
      'Affiche en temps réel la profondeur des ordres limites en attente (Acheteurs / Bids en vert, Vendeurs / Asks en rouge) ainsi que le ruban des ordres réellement exécutés à la seconde.',
    summaryEn:
      'Displays real-time resting limit orders (Buyers / Bids in green, Sellers / Asks in red) along with the live Time & Sales tape of executed market orders.',
    howToReadFr: [
      'Échelle des prix (DOM) : au-dessus du prix actuel s’affichent les lots vendeurs (ex. 1.0520 : 500 lots vendeurs, 1.0510 : 300 lots vendeurs) et en dessous les lots acheteurs (ex. 1.0490 : 700 lots acheteurs, 1.0480 : 900 lots acheteurs) avec l’heure exacte de placement.',
      'Barre de déséquilibre en haut : compare instantanément le total des lots Acheteurs (%) vs Vendeurs (%) et repère les plus gros murs BID et ASK.',
      'Ordres en direct (Time & Sales) : indique chaque exécution réelle (ACHAT en vert / VENTE en rouge), le nombre de lots et l’heure précise à la seconde.',
    ],
    howToReadEn: [
      'Top pressure bar: compares Buyers (Bids %) vs Sellers (Asks %). An imbalance > 65% signals strong directional pressure.',
      'Liquidity walls (gold highlighted rows): large institutional limit blocks acting as dynamic support or resistance.',
      'Time & Sales tape (bottom): shows aggressive market executions. Green bursts = aggressive buyers; red bursts = aggressive sellers.',
    ],
    buySignalFr:
      'Le prix arrive sur votre zone de demande (Support / Order Block) + gros mur vert côté Bids + accélération d’achats verts dans le Time & Sales.',
    buySignalEn:
      'Price reaches your Demand Zone / Support + large green Bid wall holding + burst of green aggressive buys on the tape.',
    sellSignalFr:
      'Le prix arrive sur une résistance / Supply Zone + gros mur rouge côté Asks qui bloque la hausse + rafale de ventes rouges dans le Time & Sales.',
    sellSignalEn:
      'Price reaches a Supply Zone / Resistance + large red Ask wall absorbing buyers + burst of red aggressive sells on the tape.',
    trapFr:
      'Attention au « Spoofing » : si un énorme mur disparaît brusquement juste avant que le prix ne le touche, ne vous fiez pas uniquement au carnet — attendez la confirmation du Delta ou du Footprint.',
    trapEn:
      'Watch out for Spoofing: if a huge wall suddenly disappears right before price touches it, do not rely on the book alone — confirm with Delta or Footprint.',
  },
  volume: {
    tag: 'VOL · DELTA',
    titleFr: 'Volume & Delta (Histogramme en bas du graphique)',
    titleEn: 'Volume & Delta (Bottom Histogram)',
    summaryFr:
      'Mesure la force réelle derrière chaque bougie : le volume total échangé et le Delta (différence entre acheteurs agressifs et vendeurs agressifs).',
    summaryEn:
      'Measures the real participation behind each candle: total traded volume and Delta (aggressive buyers minus aggressive sellers).',
    howToReadFr: [
      'Barres vertes hautes : forte participation acheteuse qui valide un mouvement haussier ou une cassure.',
      'Barres rouges hautes : forte pression vendeuse confirmant une impulsion baissière.',
      'Barres faibles sur un mouvement : hausse ou baisse « creuse » (sans conviction institutionnelle), souvent suivie d’un retournement.',
    ],
    howToReadEn: [
      'Tall green bars: strong buying participation validating an uptrend or breakout.',
      'Tall red bars: strong selling pressure confirming a bearish impulse.',
      'Low bars during a move: weak move lacking institutional conviction, often prone to reversal.',
    ],
    buySignalFr:
      'Cassure haussière ou rebond sur support accompagné d’un pic de volume vert (Delta positif marqué) → la hausse est soutenue par de vrais ordres.',
    buySignalEn:
      'Bullish breakout or support bounce accompanied by a green volume spike (strong positive Delta) → move backed by real orders.',
    sellSignalFr:
      'Cassure baissière ou rejet sous résistance avec pic de volume rouge (Delta négatif fort) → les vendeurs contrôlent la bougie.',
    sellSignalEn:
      'Bearish breakdown or resistance rejection with a red volume spike (strong negative Delta) → sellers control the bar.',
    trapFr:
      'Piège classique (Divergence de Delta) : une bougie monte mais son volume/Delta reste faible ou négatif = épuisement acheteur, ne poursuivez pas le prix !',
    trapEn:
      'Classic trap (Delta divergence): price pushes higher while volume/Delta stays weak or negative = buyer exhaustion, avoid chasing!',
  },
  liquidityHeatmap: {
    tag: 'HEATMAP · LIQUIDITÉ',
    titleFr: 'Liquidity Heatmap (Zones de Liquidité)',
    titleEn: 'Liquidity Heatmap (Resting Liquidity Zones)',
    summaryFr:
      'Projette directement sur le graphique des bandes lumineuses là où s’accumulent les gros ordres limites et les poches de Stop Loss (liquidité institutionnelle).',
    summaryEn:
      'Projects glowing bands directly onto the chart where large resting limit orders and Stop Loss clusters (institutional liquidity) sit.',
    howToReadFr: [
      'Dénominations explicites sur le graphique : SL Vendeurs (BSL) en jaune/or au-dessus, Ordres Vendeurs (ASK) en orange/rouge, Ordres Acheteurs (BID) en vert et SL Acheteurs (SSL) en cyan en dessous.',
      'Bandes très lumineuses : indiquent une concentration massive d’ordres affichée à ce niveau — ce sont des aimants susceptibles d’attirer le prix.',
      'Indicateurs ▲ (apparition) et ▼ (retrait) : permettent d’observer en direct l’apparition ou la disparition de liquidité et d’étudier la réaction du prix autour de ces zones.',
    ],
    howToReadEn: [
      'Bright gold / intense heat bands: highest concentration of liquidity. Price is naturally drawn toward these zones like a magnet.',
      'Green bands below price: resting buy liquidity pools (magnetic support / bounce zone).',
      'Red / amber bands above price: resting sell liquidity pools (magnetic resistance / ideal Take Profit target).',
    ],
    buySignalFr:
      'Le prix balaie une bande de liquidité basse (Liquidity Sweep), absorbe les stops vendeurs puis réintègre immédiatement au-dessus → entrée BUY vers la bande chaude supérieure.',
    buySignalEn:
      'Price sweeps a lower liquidity band (Liquidity Sweep), absorbs sell stops, and immediately reclaims above → BUY targeting the upper bright band.',
    sellSignalFr:
      'Le prix vient chasser une bande dorée haute puis rejette violemment (mèche haute) → entrée SELL en visant la poche de liquidité inférieure comme Take Profit.',
    sellSignalEn:
      'Price hunts an upper gold liquidity band and sharply rejects (upper wick) → SELL targeting the lower liquidity pool as Take Profit.',
    trapFr:
      'Ne placez jamais votre Stop Loss pile sur une bande lumineuse de la Heatmap : ce sont précisément les zones que le marché vient chercher avant de partir dans le bon sens. Placez votre SL légèrement au-delà.',
    trapEn:
      'Never place your Stop Loss right on a bright Heatmap band: those are the exact pools price sweeps before reversing. Place your SL safely beyond the band.',
  },
  liquidityFootprint: {
    tag: 'FOOTPRINT · CLUSTERS',
    titleFr: 'Liquidity Footprint (Clusters Bid × Ask par bougie)',
    titleEn: 'Liquidity Footprint (Bid × Ask Candle Clusters)',
    summaryFr:
      'Ouvre littéralement l’intérieur de chaque bougie pour afficher les volumes exécutés à chaque niveau de prix (Ventes Bid à gauche × Achats Ask à droite), le POC et les déséquilibres (Imbalances).',
    summaryEn:
      'Opens the inside of each candle to show executed volume at every price level (Bid sells on the left × Ask buys on the right), the candle POC, and stacked imbalances.',
    howToReadFr: [
      'Format « Bid × Ask » dans chaque case : à gauche les vendeurs agressifs, à droite les acheteurs agressifs.',
      'Cellules vertes encadrées (Buy Imbalance) : les acheteurs écrasent les vendeurs à ce niveau précis (ratio ≥ 3×) — zone de défense haussière.',
      'Cellules rouges encadrées (Sell Imbalance) : les vendeurs dominent nettement ce prix — zone de défense baissière.',
      'Ligne / case la plus chargée (POC de bougie) & Delta en pied de bougie : montre où la bataille institutionnelle s’est jouée et qui l’a gagnée.',
    ],
    howToReadEn: [
      '"Bid × Ask" format per level: left = aggressive sellers, right = aggressive buyers.',
      'Highlighted green cells (Buy Imbalance): buyers overwhelm sellers at that price (≥ 3× ratio) — bullish defense level.',
      'Highlighted red cells (Sell Imbalance): sellers dominate that price — bearish defense level.',
      'Heaviest level (Candle POC) & footer Delta: reveals where the institutional battle took place and who won.',
    ],
    buySignalFr:
      'Sur un bas de mouvement (support), observez une absorption (gros volumes vendeurs à gauche qui n’arrivent plus à faire baisser le prix) suivie de 2+ Buy Imbalances vertes empilées → signal d’entrée BUY haute précision.',
    buySignalEn:
      'At support, spot absorption (heavy left-side selling that fails to push price lower) followed by 2+ stacked green Buy Imbalances → high-precision BUY entry.',
    sellSignalFr:
      'Sur un sommet (résistance), gros volumes acheteurs piégés dans la mèche haute + apparition de Sell Imbalances rouges empilées et Delta négatif → signal d’entrée SELL chirurgical.',
    sellSignalEn:
      'At resistance, heavy trapped buyers inside the upper wick + stacked red Sell Imbalances and negative Delta → surgical SELL entry.',
    trapFr:
      'Zoomez suffisamment sur le graphique (30 à 45 bougies visibles) pour que les chiffres Bid × Ask du Footprint soient parfaitement lisibles sur chaque bougie.',
    trapEn:
      'Zoom in on the chart (30–45 visible bars) so Bid × Ask numbers inside each Footprint candle remain crisp and easy to read.',
  },
  volumeProfile: {
    tag: 'VPVR · VAH · POC · VAL',
    titleFr: 'Volume Profile (Zones d’Équilibre, Acceptation & Rejet)',
    titleEn: 'Volume Profile (Value Area, POC, Acceptance & Rejection)',
    summaryFr:
      'Affiche à droite du graphique le volume total échangé à chaque niveau de prix (et non par temps) pour repérer immédiatement où le marché accepte ou rejette les prix.',
    summaryEn:
      'Plots total traded volume horizontally by price level on the right of the chart so you instantly spot where the market accepts or rejects prices.',
    howToReadFr: [
      'POC (Point of Control — barre jaune dorée) : niveau de prix exact où le plus grand nombre de transactions a été réalisé. C’est le prix d’équilibre majeur qui agit comme aimant et pivot.',
      'VAH (barre rouge) & VAL (barre verte) : bornes haute et basse de la Value Area (70 % de l’activité totale). Elles forment des résistances et supports institutionnels très fiables.',
      'HVN (barres longues = forte activité) : zones d’équilibre où acheteurs et vendeurs acceptent le prix (consolidation / support-résistance fort).',
      'LVN (creux / barres courtes = faible activité) : zones de déséquilibre et de rejet que le prix traverse très rapidement.',
    ],
    howToReadEn: [
      'POC (Point of Control — gold bar): exact price level with the highest traded volume. Major equilibrium pivot and price magnet.',
      'VAH (red bar) & VAL (green bar): upper and lower boundaries of the 70% Value Area — high-probability institutional resistance & support.',
      'HVN (High Volume Nodes — long bars): equilibrium / acceptance zones where price slows down and consolidates.',
      'LVN (Low Volume Nodes — thin gaps): rejection / imbalance zones that price travels through rapidly.',
    ],
    buySignalFr:
      'Le prix descend tester le VAL (vert) ou un HVN inférieur, rejette avec un Delta positif / Absorption Footprint → entrée BUY visant le POC (jaune) puis le VAH (rouge).',
    buySignalEn:
      'Price dips into VAL (green) or a lower HVN and rejects with positive Delta / Footprint absorption → BUY targeting POC (gold) then VAH (red).',
    sellSignalFr:
      'Le prix monte tester le VAH (rouge) sans parvenir à s’y maintenir (rejet sur LVN au-dessus) → entrée SELL visant un retour sur le POC (jaune) puis le VAL (vert).',
    sellSignalEn:
      'Price rallies into VAH (red) and fails to hold above (rejection at upper LVN) → SELL targeting mean reversion to POC (gold) then VAL (green).',
    trapFr:
      'Lorsque le prix casse franchement au-dessus du VAH ou en dessous du VAL avec un fort volume (sortie de zone d’équilibre), ne jouez pas le retournement aveuglément : le marché passe en tendance directionnelle (déséquilibre).',
    trapEn:
      'When price cleanly breaks outside VAH or VAL on heavy volume (leaving balance), do not fade blindly: the market is entering directional imbalance.',
  },
};

export default function OrderflowGuideModal({
  open = false,
  initialTab = 'overview',
  onClose,
  orderflowTools = {},
  onToggleOrderflowTool,
  orderflowLocked = false,
  isEn = false,
}) {
  const [activeTab, setActiveTab] = useState(initialTab || 'overview');

  useEffect(() => {
    if (open && initialTab) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const toolDetail = GUIDE_CONTENT[activeTab];

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-2xl border border-[#26355c] bg-[#0b101f] text-slate-100 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#1e2b4e] bg-gradient-to-r from-[#0e162c] via-[#101a35] to-[#0d1426] px-4 sm:px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-white truncate">
                {isEn
                  ? 'Institutional Orderflow & Liquidity Guide'
                  : 'Guide Pratique — Outils Orderflow & Liquidité'}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {isEn
                  ? 'Learn how to read Orderbook, Volume, Heatmap & Footprint to confirm your entries'
                  : 'Apprenez à lire Orderbook, Volume, Heatmap & Footprint pour valider vos décisions'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700/80 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition shrink-0"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#1e2b4e] bg-[#090e1b] px-4 py-2 shrink-0">
          {TOOL_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            const toolActive = t.id !== 'overview' && Boolean(orderflowTools?.[t.id]);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition shrink-0 ${
                  active
                    ? 'border-cyan-400/70 bg-cyan-500/20 text-white shadow'
                    : 'border-[#1e2b4e] bg-[#11192e] text-slate-300 hover:border-cyan-500/40 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                <span>{isEn ? t.labelEn : t.labelFr}</span>
                {toolActive && (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {activeTab === 'overview' ? (
            <>
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-4">
                <h3 className="text-xs sm:text-sm font-black text-cyan-200 uppercase tracking-wider">
                  {isEn
                    ? '4-Step Decision Checklist (Combine all 4 tools like an institution)'
                    : 'Checklist en 4 étapes pour prendre une décision haute probabilité'}
                </h3>
                <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                  {isEn
                    ? 'Price candles tell you WHERE price went. Orderflow tools show you WHY it moved and WHO is trapped or defending a level.'
                    : 'Les bougies montrent OÙ le prix est allé. Les 4 outils Orderflow vous montrent POURQUOI il bouge, où se cachent les gros ordres bancaires et quel camp contrôle réellement le marché.'}
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  {
                    step: '1',
                    toolId: 'liquidityHeatmap',
                    titleFr: 'Repérez l’aimant avec Liquidity Heatmap',
                    titleEn: 'Spot the magnet with Liquidity Heatmap',
                    descFr:
                      'Identifiez les bandes dorées/lumineuses au-dessus et en dessous du prix. Elles indiquent où le marché risque d’aller chasser les stops et où placer votre Take Profit.',
                    descEn:
                      'Locate bright gold bands above and below price. They reveal likely stop-hunt zones and ideal Take Profit magnets.',
                  },
                  {
                    step: '2',
                    toolId: 'orderbook',
                    titleFr: 'Vérifiez la défense avec l’Orderbook (DOM)',
                    titleEn: 'Check live defense with Orderbook (DOM)',
                    descFr:
                      'Quand le prix touche votre zone, regardez si un mur vert (Bids) bloque la baisse ou si un mur rouge (Asks) bloque la hausse, et observez le Time & Sales.',
                    descEn:
                      'When price hits your level, check if a green Bid wall defends support or a red Ask wall caps resistance, confirmed by Time & Sales.',
                  },
                  {
                    step: '3',
                    toolId: 'liquidityFootprint',
                    titleFr: 'Confirmez l’entrée avec Liquidity Footprint',
                    titleEn: 'Trigger entry with Liquidity Footprint',
                    descFr:
                      'Zoomez sur la bougie de réaction : cherchez une absorption suivie de cases vertes (Buy Imbalance) pour acheter ou rouges (Sell Imbalance) pour vendre.',
                    descEn:
                      'Zoom into the reaction candle: look for absorption followed by stacked green Buy Imbalances (long) or red Sell Imbalances (short).',
                  },
                  {
                    step: '4',
                    toolId: 'volume',
                    titleFr: 'Validez l’impulsion avec Volume & Delta',
                    titleEn: 'Confirm momentum with Volume & Delta',
                    descFr:
                      'Une vraie impulsion s’accompagne d’un pic de volume dans le sens de votre trade. Si le volume s’effondre, sécurisez vos gains (Breakeven / TP partiel).',
                    descEn:
                      'A genuine impulse comes with a volume spike in your trade direction. If volume dries up, protect profits (Breakeven / partial TP).',
                  },
                  {
                    step: '5',
                    toolId: 'volumeProfile',
                    titleFr: 'Identifiez équilibre & S/R avec Volume Profile',
                    titleEn: 'Map value & S/R with Volume Profile',
                    descFr:
                      'Utilisez le POC (jaune), le VAH (rouge) et le VAL (vert) pour repérer les zones d’acceptation (HVN) et de rejet rapide (LVN) afin de placer vos entrées et objectifs.',
                    descEn:
                      'Use POC (gold), VAH (red), and VAL (green) to identify high-activity acceptance zones (HVN) and low-activity rejection gaps (LVN).',
                  },
                ].map((card) => (
                  <div
                    key={card.step}
                    className="rounded-xl border border-[#1e2b4e] bg-[#10172b] p-3.5 flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-cyan-500/20 border border-cyan-400/40 text-xs font-black text-cyan-300">
                          {card.step}
                        </span>
                        <h4 className="text-xs font-black text-white">
                          {isEn ? card.titleEn : card.titleFr}
                        </h4>
                      </div>
                      <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                        {isEn ? card.descEn : card.descFr}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[#1e2b4e]/80">
                      <button
                        type="button"
                        onClick={() => setActiveTab(card.toolId)}
                        className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300 underline"
                      >
                        {isEn ? 'Read full guide →' : 'Voir le guide détaillé →'}
                      </button>
                      {onToggleOrderflowTool && (
                        <button
                          type="button"
                          onClick={() => {
                            onToggleOrderflowTool(card.toolId);
                            if (orderflowLocked) onClose?.();
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-black transition ${
                            orderflowLocked
                              ? 'border border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                              : orderflowTools?.[card.toolId]
                              ? 'bg-emerald-500 text-slate-950'
                              : 'border border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                          }`}
                        >
                          {orderflowLocked && <Lock className="h-3 w-3" />}
                          <span>
                            {orderflowLocked
                              ? 'PRO'
                              : orderflowTools?.[card.toolId]
                              ? isEn
                                ? 'Active (ON)'
                                : 'Activé (ON)'
                              : isEn
                              ? 'Enable'
                              : 'Activer'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            toolDetail && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#1e2b4e] bg-[#10172b] p-4">
                  <div className="space-y-1 flex-1 min-w-[220px]">
                    <span className="inline-block rounded bg-cyan-500/15 border border-cyan-500/35 px-2 py-0.5 text-[10px] font-black tracking-wider text-cyan-300">
                      {toolDetail.tag}
                    </span>
                    <h3 className="text-base font-black text-white">
                      {isEn ? toolDetail.titleEn : toolDetail.titleFr}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {isEn ? toolDetail.summaryEn : toolDetail.summaryFr}
                    </p>
                  </div>
                  {onToggleOrderflowTool && (
                    <button
                      type="button"
                      onClick={() => {
                        onToggleOrderflowTool(activeTab);
                        if (orderflowLocked) onClose?.();
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition shrink-0 ${
                        orderflowLocked
                          ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-lg shadow-amber-500/20'
                          : orderflowTools?.[activeTab]
                          ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20'
                          : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                      }`}
                    >
                      {orderflowLocked && <Lock className="h-3.5 w-3.5" />}
                      <span>
                        {orderflowLocked
                          ? isEn
                            ? 'Unlock with Paid Plan'
                            : 'Débloquer (Plan Payant)'
                          : orderflowTools?.[activeTab]
                          ? isEn
                            ? 'Disable Tool'
                            : 'Désactiver sur le graphique'
                          : isEn
                          ? 'Enable on Chart'
                          : 'Activer sur le graphique'}
                      </span>
                    </button>
                  )}
                </div>

                {/* How to read */}
                <div className="rounded-xl border border-[#1e2b4e] bg-[#0e1528] p-4 space-y-2.5">
                  <h4 className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-cyan-400" />
                    {isEn ? 'How to read it on your chart' : 'Comment le lire sur votre graphique'}
                  </h4>
                  <ul className="space-y-2 text-xs text-slate-200 leading-relaxed">
                    {(isEn ? toolDetail.howToReadEn : toolDetail.howToReadFr).map((line, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1 h-1.5 w-1.5 rounded-full bg-cyan-400 shrink-0" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Concrete BUY / SELL decisions */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-black text-emerald-300">
                      <TrendingUp className="h-4 w-4" />
                      <span>{isEn ? 'Decision: BUY Setup' : 'Décision : Signal d’ACHAT (BUY)'}</span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {isEn ? toolDetail.buySignalEn : toolDetail.buySignalFr}
                    </p>
                  </div>
                  <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-black text-rose-300">
                      <TrendingDown className="h-4 w-4" />
                      <span>{isEn ? 'Decision: SELL Setup' : 'Décision : Signal de VENTE (SELL)'}</span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {isEn ? toolDetail.sellSignalEn : toolDetail.sellSignalFr}
                    </p>
                  </div>
                </div>

                {/* Trap / Pro tip */}
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-100 leading-relaxed">
                    <strong className="text-amber-300">
                      {isEn ? 'Pro Warning: ' : 'Conseil Pro / Piège à éviter : '}
                    </strong>
                    {isEn ? toolDetail.trapEn : toolDetail.trapFr}
                  </p>
                </div>
              </>
            )
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#1e2b4e] bg-[#090e1b] px-4 sm:px-5 py-3 shrink-0">
          <span className="text-[11px] text-slate-400">
            {orderflowLocked
              ? isEn
                ? '🔒 Orderflow tools require an active Paid Plan.'
                : '🔒 Les outils Orderflow sont réservés aux abonnés d’un Plan Payant.'
              : isEn
              ? 'Tip: Combine Heatmap + Footprint + Volume on M5/M15/H1 for best precision.'
              : 'Astuce : combinez Heatmap + Footprint + Volume sur M5, M15 ou H1 pour un timing optimal.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-4 py-1.5 text-xs font-bold text-white transition"
          >
            {isEn ? 'Got it' : 'J’ai compris'}
          </button>
        </div>
      </div>
    </div>
  );
}
