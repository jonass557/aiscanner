/**
 * Canonical catalog of all AIScanner platform features — drives Free Plan gating,
 * UpgradeGate messaging, shareable feature URLs (/feature/:slug), and auth redirects.
 */

export const FEATURE_CATALOG = [
  {
    slug: 'backtesting',
    dashboardPath: '/dashboard/backtesting',
    title: 'Backtesting & Replay Historique',
    titleEn: 'Backtesting & Historical Replay',
    badge: 'REPLAY STUDIO ×8',
    tagline: 'Testez vos stratégies bougie par bougie jusqu’à la vitesse ×8 sur des années d’historique.',
    description:
      'Découpez le graphique à la date de votre choix (Cut Tool), tracez vos zones institutionnelles, simulez vos ordres et consultez vos statistiques complètes.',
    highlights: [
      'Replay historique multi-années jusqu’à la vitesse ×8',
      'Outil Cut automatique par date ou au clic',
      'Simulation d’ordres Market, Limit & Stop avec TP/SL',
      'Statistiques standards (Winrate, PnL, Profit Factor)',
    ],
    isFreeIncluded: true,
    freeQuotaNote: 'Plan Gratuit : 10 sessions / jour & 1 stratégie enregistrée',
    gradient: 'from-blue-500 to-cyan-500',
  },
  {
    slug: 'scanner',
    dashboardPath: '/dashboard/scanner',
    title: 'AI Chart Scanner',
    titleEn: 'AI Chart Scanner',
    badge: 'VISION IA MULTIMODALE',
    tagline: 'Analysez n’importe quelle capture graphique TradingView, MT4/MT5 ou Deriv en quelques secondes.',
    description:
      'Importez votre capture d’écran : l’IA identifie automatiquement la structure, les Order Blocks, les FVG, la liquidité et calcule un plan de trade complet (Entrée, SL, TP).',
    highlights: [
      'Détection automatique SMC / ICT & Price Action',
      'Entrée, Stop Loss et Take Profits calibrés',
      'Support de votre stratégie personnalisée',
      'Rapport détaillé et verdict Buy / Sell / Wait',
    ],
    isFreeIncluded: true,
    freeQuotaNote: 'Plan Gratuit : 10 scans inclus (illimité sur les plans payants)',
    gradient: 'from-cyan-500 to-indigo-600',
  },
  {
    slug: 'chart-vision',
    dashboardPath: '/dashboard/chart-vision',
    title: 'Chart Vision Studio',
    titleEn: 'Chart Vision Studio',
    badge: 'GRAPHIQUE LIVE IA',
    tagline: 'Terminal interactif temps réel avec détection automatique des zones Supply/Demand et signaux.',
    description:
      'Visualisez les marchés en direct sur un graphique professionnel avec niveaux d’entrée, Stop Loss, Take Profit et zones institutionnelles tracés automatiquement.',
    highlights: [
      'Flux institutionnel temps réel multi-paires',
      'Traçage automatique Supply/Demand & Liquidité',
      'Signaux Entrée, SL et TP directement sur le graphique',
      'Essai gratuit inclus sur tous les plans payants',
    ],
    isFreeIncluded: false,
    gradient: 'from-emerald-500 to-teal-600',
  },
  {
    slug: 'opportunities',
    dashboardPath: '/dashboard/opportunities',
    title: 'Opportunités IA (Robot Scanner)',
    titleEn: 'AI Opportunities Scanner',
    badge: 'SIGNAUX HAUTE PROBABILITÉ',
    tagline: 'Détection continue des meilleurs setups Forex, Or, Indices et Crypto en temps réel.',
    description:
      'Le moteur balaye automatiquement les marchés majeurs selon les confluences SMC/ICT et vous remonte uniquement les configurations à fort ratio Risque/Rendement.',
    highlights: [
      'Balayage multi-marchés 24/7',
      'Score de confiance et confluences détaillées',
      'Alertes email haute probabilité',
      'Essai gratuit inclus sur tous les plans payants',
    ],
    isFreeIncluded: false,
    gradient: 'from-amber-500 to-orange-600',
  },
  {
    slug: 'assistant',
    dashboardPath: '/dashboard/assistant',
    title: 'AI Trading Assistant',
    titleEn: 'AI Trading Assistant',
    badge: 'CHAT EXPERT IA',
    tagline: 'Discutez en français professionnel avec votre analyste IA connecté aux cotations en direct.',
    description:
      'Posez vos questions sur n’importe quelle paire, structure de marché ou plan de trading et recevez des réponses structurées, précises et adaptées à votre profil.',
    highlights: [
      'Analyses contextualisées sur prix réels en direct',
      'Adapté à votre stratégie et votre tolérance au risque',
      'Historique complet des conversations',
      'Essai gratuit inclus sur tous les plans payants',
    ],
    isFreeIncluded: false,
    gradient: 'from-indigo-500 to-purple-600',
  },
  {
    slug: 'multi-timeframe',
    dashboardPath: '/dashboard/multi-timeframe',
    title: 'Scanner Multi-Timeframe',
    titleEn: 'Multi-Timeframe Confluence',
    badge: 'CONFLUENCE D1 · H4 · H1 · M15',
    tagline: 'Alignez la tendance macro avec vos entrées micro grâce à la confluence multi-unités de temps.',
    description:
      'Téléversez plusieurs unités de temps d’une même paire pour obtenir un score global pondéré et éviter les entrées à contre-tendance.',
    highlights: [
      'Analyse croisée HTF + LTF automatisée',
      'Score global de confluence institutionnelle',
      'Chat IA dédié sur l’analyse multi-timeframe',
      'Essai gratuit inclus sur tous les plans payants',
    ],
    isFreeIncluded: false,
    gradient: 'from-violet-500 to-cyan-600',
  },
  {
    slug: 'journal',
    dashboardPath: '/dashboard/journal',
    title: 'Journal de Trading Intelligent',
    titleEn: 'Smart Trading Journal',
    badge: 'SUIVI & PERFORMANCE',
    tagline: 'Enregistrez chaque trade, analysez vos statistiques avancées et suivez votre courbe d’équité.',
    description:
      'Un journal complet pensé pour les traders disciplinés : suivi psychologique, statistiques par session/paire et identification de vos axes d’amélioration.',
    highlights: [
      'Courbe d’équité et statistiques avancées',
      'Suivi émotionnel et discipline de plan',
      'Filtrage par paire, stratégie et résultat',
      'Essai gratuit inclus sur tous les plans payants',
    ],
    isFreeIncluded: false,
    gradient: 'from-indigo-500 to-blue-600',
  },
  {
    slug: 'mentor',
    dashboardPath: '/dashboard/mentor',
    title: 'AI Trading Mentor',
    titleEn: 'AI Trading Mentor',
    badge: 'COACHING INTERACTIF',
    tagline: 'Progressez avec un programme structuré, des exercices pratiques et un débriefing personnalisé.',
    description:
      'Maîtrisez la structure de marché, la gestion du risque et la psychologie de trading grâce à des leçons interactives corrigées par l’IA.',
    highlights: [
      'Leçons progressives du débutant à l’expert',
      'Exercices pratiques avec correction détaillée',
      'Accompagnement psychologique personnalisé',
      'Essai gratuit inclus sur tous les plans payants',
    ],
    isFreeIncluded: false,
    gradient: 'from-emerald-500 to-cyan-600',
  },
  {
    slug: 'trade-validator',
    dashboardPath: '/dashboard/trade-validator',
    title: 'Validateur de Trade IA',
    titleEn: 'AI Trade Validator',
    badge: 'FILTRE ANTI-FOMO',
    tagline: 'Faites auditer votre setup par l’IA avant d’entrer en position pour éliminer les trades impulsifs.',
    description:
      'Soumettez vos niveaux (Entrée, SL, TP) ou une capture : l’IA vérifie le ratio R:R, la structure et émet un verdict clair Autorisé ou Refusé.',
    highlights: [
      'Checklist institutionnelle pré-trade',
      'Score de viabilité & détection des pièges',
      'Historique des validations',
      'Essai gratuit inclus sur tous les plans payants',
    ],
    isFreeIncluded: false,
    gradient: 'from-rose-500 to-amber-600',
  },
  {
    slug: 'calculator',
    dashboardPath: '/dashboard/calculator',
    title: 'Calculateur de Position & Risque',
    titleEn: 'Position Size Calculator',
    badge: 'GESTION PROP FIRM',
    tagline: 'Calculez le lot exact selon votre capital, votre pourcentage de risque et votre Stop Loss.',
    description:
      'Respectez scrupuleusement les règles de drawdown Prop Firm sur le Forex, l’Or, les Indices et les Cryptos en un instant.',
    highlights: [
      'Calcul précis de la taille de lot',
      'Compatible Forex, XAUUSD, Indices & Crypto',
      'Simulation R:R et risque monétaire exact',
      'Essai gratuit inclus sur tous les plans payants',
    ],
    isFreeIncluded: false,
    gradient: 'from-teal-500 to-emerald-600',
  },
  {
    slug: 'managed-trading',
    dashboardPath: '/dashboard/managed-trading',
    title: 'AI Managed Trading',
    titleEn: 'AI Managed Trading',
    badge: 'EXÉCUTION BROKER',
    tagline: 'Connectez votre compte Deriv ou MT4/MT5 (XM, Exness…) avec gestion du risque automatisée.',
    description:
      'Exécutez les signaux validés avec contrôle en 13 points, suivi PnL en direct, clôture instantanée et Kill Switch de sécurité.',
    highlights: [
      'Connexion Deriv & MetaTrader MT4/MT5',
      'Moteur de validation du risque en 13 points',
      'Suivi live et clôture instantanée des trades',
      'Essai gratuit inclus sur tous les plans payants',
    ],
    isFreeIncluded: false,
    gradient: 'from-purple-500 to-indigo-600',
  },
  {
    slug: 'delegate',
    dashboardPath: '/dashboard/delegate',
    title: 'AI Trading Delegate',
    titleEn: 'AI Trading Delegate',
    badge: 'SENTINELLE 24/7',
    tagline: 'Déléguez la surveillance des marchés à votre sentinelle IA 24h/24 et 7j/7.',
    description:
      'Configurez vos critères stricts de confluence et recevez des alertes ou exécutions contrôlées dès qu’une configuration optimale se présente.',
    highlights: [
      'Surveillance autonome 24/7',
      'Filtre haute probabilité personnalisable',
      'Journal complet des signaux détectés',
      'Essai gratuit inclus sur tous les plans payants',
    ],
    isFreeIncluded: false,
    gradient: 'from-pink-500 to-rose-600',
  },
  {
    slug: 'economic-news',
    dashboardPath: '/dashboard/economic-news',
    title: 'Actualités Économiques IA',
    titleEn: 'AI Economic News',
    badge: 'CALENDRIER MACRO',
    tagline: 'Anticipez la volatilité des annonces majeures (CPI, NFP, FOMC, BCE) en temps réel.',
    description:
      'Consultez les événements macroéconomiques à fort impact et leur influence attendue sur vos paires Forex, l’Or et les Indices.',
    highlights: [
      'Filtre d’impact élevé / moyen / faible',
      'Analyse de l’impact attendu par devise',
      'Alertes avant les annonces clés',
      'Essai gratuit inclus sur tous les plans payants',
    ],
    isFreeIncluded: false,
    gradient: 'from-sky-500 to-blue-600',
  },
  {
    slug: 'voice-assistant',
    dashboardPath: '/dashboard/voice-assistant',
    title: 'Assistant Vocal Mains Libres',
    titleEn: 'Hands-Free Voice Copilot',
    badge: 'COPILOTE VOCAL',
    tagline: 'Interrogez votre analyste IA à la voix pendant que vous observez vos graphiques.',
    description:
      'Posez vos questions oralement en français ou en anglais et obtenez une synthèse vocale immédiate sans quitter vos écrans.',
    highlights: [
      'Dialogue vocal bilingue FR / EN',
      'Réponses rapides sans quitter vos graphiques',
      'Historique transcrit automatiquement',
      'Essai gratuit inclus sur tous les plans payants',
    ],
    isFreeIncluded: false,
    gradient: 'from-emerald-400 to-cyan-500',
  },
  {
    slug: 'history',
    dashboardPath: '/dashboard/history',
    title: 'Historique Avancé des Analyses',
    titleEn: 'Advanced Analysis History',
    badge: 'ARCHIVES & EXPORT',
    tagline: 'Consultez l’ensemble de vos analyses passées, exportez vos rapports PDF et CSV.',
    description:
      'Retrouvez facilement toutes vos analyses AI Scanner avec filtres avancés, statistiques détaillées et exports professionnels.',
    highlights: [
      'Archives complètes et recherche avancée',
      'Export PDF & CSV en un clic',
      'Suivi de la précision de vos setups',
      'Essai gratuit inclus sur tous les plans payants',
    ],
    isFreeIncluded: false,
    gradient: 'from-slate-500 to-indigo-500',
  },
];

export const FREE_ALLOWED_ROUTES = new Set([
  '/dashboard',
  '/dashboard/backtesting',
  '/dashboard/scanner',
  '/dashboard/settings',
  '/dashboard/profile',
  '/dashboard/subscription',
]);

export const isPathAllowedOnFreePlan = (pathname = '') => {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (FREE_ALLOWED_ROUTES.has(clean)) return true;
  if (clean.startsWith('/dashboard/backtesting/')) return true;
  if (clean.startsWith('/dashboard/scanner/')) return true;
  if (clean.startsWith('/dashboard/settings/')) return true;
  if (clean.startsWith('/dashboard/profile/')) return true;
  if (clean.startsWith('/dashboard/subscription/')) return true;
  return false;
};

export const getFeatureBySlug = (slug) =>
  FEATURE_CATALOG.find((f) => f.slug === String(slug || '').toLowerCase()) || null;

export const getFeatureByPath = (pathname = '') => {
  const clean = pathname.replace(/\/+$/, '');
  return FEATURE_CATALOG.find((f) => clean === f.dashboardPath || clean.startsWith(`${f.dashboardPath}/`)) || null;
};

export const buildFeatureShareUrl = (slug, referralCode = '') => {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://chartscanner.online';
  const refPart = referralCode ? `?ref=${encodeURIComponent(referralCode)}` : '';
  return `${origin}/feature/${encodeURIComponent(slug)}${refPart}`;
};

export const shareFeatureLink = async ({ slug, title, referralCode = '' }) => {
  const url = buildFeatureShareUrl(slug, referralCode);
  const shareText = `Découvre ${title || 'cette fonctionnalité'} sur AIScanner : ${url}`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: `${title || 'AIScanner'} — AIScanner`,
        text: shareText,
        url,
      });
      return { url, method: 'native' };
    } catch (err) {
      if (err?.name === 'AbortError') return { url, method: 'cancelled' };
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(url);
    return { url, method: 'clipboard' };
  }

  return { url, method: 'manual' };
};
