import { createContext, useContext, useEffect, useState } from 'react';
import {
  installEnglishDomTranslator,
  uninstallEnglishDomTranslator,
} from '../utils/autoTranslateEn.js';

/**
 * Système complet de localisation / internationalisation (Français / Anglais).
 * Permet à l'utilisateur de basculer toute la plateforme en Anglais ou en Français
 * sans aucun mot résiduel dans l'autre langue.
 */

const translations = {
  fr: {
    // Navigation
    overview: 'Vue d\'ensemble',
    aiAssistant: 'Assistant IA',
    aiScanner: 'AI Scanner',
    multiTimeframe: 'Multi-Timeframe',
    chartVision: 'Chart Vision',
    opportunities: 'Robot',
    aiMentor: 'Mentor IA',
    tradeValidator: 'Validateur de Trade',
    positionCalculator: 'Calculateur de Position',
    managedTrading: 'Managed Trading (Automatisation)',
    tradingDelegate: 'AI Trading Delegate (Surveillance)',
    tradingJournal: 'Journal de Trading',
    backtesting: 'Backtesting Replay',
    economicNews: 'Actualités Économiques',
    voiceAssistant: 'Assistant Vocal',
    history: 'Historique',
    subscription: 'Abonnement',
    profile: 'Profil',
    settings: 'Paramètres',
    logout: 'Déconnexion',

    // Global UI
    refresh: 'Rafraîchir',
    scanNow: 'Scanner Maintenant',
    cancel: 'Annuler',
    save: 'Enregistrer',
    delete: 'Supprimer',
    edit: 'Modifier',
    submit: 'Soumettre',
    close: 'Fermer',
    filter: 'Filtrer',
    all: 'Tous',
    loading: 'Chargement…',
    search: 'Rechercher',
    confidence: 'Probabilité',
    entry: 'Entrée',
    stopLoss: 'Stop Loss',
    takeProfit: 'Take Profit',
    rationale: 'Analyse & Rationale',
    confluences: 'Confluences',
    strategy: 'Stratégie',
    riskReward: 'Ratio Risque/Rendement',
    login: 'Connexion',
    startFree: 'Commencer Gratuitement',
    dashboard: 'Tableau de bord',

    // Landing Page
    landingNavTools: 'Outils IA',
    landingNavFeatures: 'Fonctionnalités',
    landingNavHow: 'Comment ça marche',
    landingNavPricing: 'Tarifs',
    landingNavFaq: 'FAQ',
    heroBadge: 'Propulsé par Gemini 3.8 Flash Vision & Copilote Vocal',
    heroTitle1: "L'Intelligence Artificielle au service de vos ",
    heroTitleHighlight: 'Trades les plus Rentables',
    heroDesc: "L'écosystème d'intelligence artificielle de référence pour traders indépendants et prop firms. Détectez automatiquement les configurations institutionnelles à haute probabilité, validez vos entrées SMC/ICT avec des ratios R:R optimisés et tradez avec la rigueur d'un algorithme sans faille.",
    heroCta: 'Commencer Gratuitement',
    heroLiveDemo: 'Découvrir la plateforme',
    statTraders: 'Traders Actifs',
    statAccuracy: 'Précision Modèles',
    statMarkets: 'Marchés Couverts',
    statExecution: 'Temps de Réponse',

    // Journal
    journalTitle: 'Journal de Trading Institutionnel',
    journalSubtitle: 'Enregistrez, analysez et mesurez chaque trade avec discipline et rigueur statistique.',
    newTrade: 'Nouveau Trade',
    totalTrades: 'Total Trades',
    winrate: 'Taux de Victoire',
    netPnl: 'PnL Net',
    openTrades: 'En Cours',
    symbol: 'Actif / Paire',
    direction: 'Direction',
    lotSize: 'Taille (Lots)',
    pnl: 'Gain / Perte ($)',
    status: 'Statut',
    emotions: 'Psychologie / Émotion',
    notes: 'Notes & Analyse',
    lessons: 'Leçons Apprises',
    noTradesYet: 'Aucun trade enregistré pour l\'instant. Cliquez sur Nouveau Trade pour démarrer.',

    // Backtesting Station
    backtestTitle: 'Station de Backtesting & Replay de Marché',
    backtestSubtitle: 'Replay 100% manuel contrôlé par le trader. Découpez le temps (Cut Tool), analysez avec le moteur graphique institutionnel et passez vos ordres réels.',
    play: 'Replay (Lecture)',
    pause: 'Pause',
    stepForward: 'Avancer (+1 Bougie)',
    stepBack: 'Reculer (-1 Bougie)',
    reset: 'Réinitialiser au départ',
    cutBar: 'Outil Découpe (Cut Replay)',
    cutActive: 'Mode Cut Actif : Cliquez sur une bougie',
    speed: 'Vitesse Replay',
    candleStyle: 'Style de Bougies',
    candleType: 'Type de graphique',
    candlesticks: 'Chandeliers Japonais',
    bars: 'Barres OHLC',
    line: 'Ligne',
    area: 'Surface (Area)',
    chartBg: 'Fond du graphique',
    upColor: 'Couleur Haussière',
    downColor: 'Couleur Baissière',
    lotInput: 'Volume (Lots)',
    orderType: 'Type d\'ordre',
    marketBuy: 'BUY Marché',
    marketSell: 'SELL Marché',
    buyLimit: 'BUY LIMIT',
    sellLimit: 'SELL LIMIT',
    buyStop: 'BUY STOP',
    sellStop: 'SELL STOP',
    pendingOrders: 'Ordres Différés',
    openPositions: 'Positions Actives',
    tradeLogs: 'Journal des Trades Exécutés',
    tools: 'Boîte à Outils d\'Analyse',
    trendline: 'Ligne de Tendance',
    horizontalLine: 'Niveau Horizontal',
    rectZone: 'Rectangle (Zone / Order Block)',
    arrows: 'Flèches Directionnelles',
    positionTool: 'Outil Position Long / Short (R:R)',
    indicators: 'Indicateurs',
    sessions: 'Sessions de Marché',
    asianSession: 'Session Asiatique (00:00 - 08:00 UTC)',
    londonSession: 'Session de Londres (07:00 - 15:00 UTC)',
    killzoneOverlap: 'London / NY Killzone',
    chartTab: 'Graphique Plein Écran',
    ordersTab: 'Passer un Ordre',
    positionsTab: 'Positions en Cours',
    historyTab: 'Historique des Trades',
    balance: 'Solde (Balance)',
    equity: 'Équité (Equity)',
    floatingPnl: 'P&L Flottant',
    resetCapital: 'Réinitialiser Solde ($10,000)',
    assetCategory: 'Catégorie d\'Actif',
    pairSymbol: 'Paire / Symbole',
    unlimitedBars: 'Bougies Illimitées (Max)',
    featuresMenu: 'Menu des Fonctionnalités',

    // Chart Vision
    chartVisionTitle: 'Chart Vision — Analyse Stratégique en Temps Réel',
    chartVisionSubtitle: 'Tracés visuels automatiques en direct des zones de Supply/Demand, supports/résistances, liquidités et signaux selon votre stratégie.',
    selectStrategy: 'Sélectionner une Stratégie',
    systemStrategies: 'Stratégies Système',
    adminStrategies: 'Stratégies Administrateur',
    mySavedStrategy: 'Ma Stratégie Enregistrée',
    manageStrategies: 'Gestion des Stratégies',
    addStrategy: 'Ajouter une Stratégie',
    supplyZone: 'Zone de Supply (Offre)',
    demandZone: 'Zone de Demand (Demande)',
    liquidityPools: 'Poches de Liquidité',
    buySideLiquidity: 'Liquidité Acheteuse (BSL)',
    sellSideLiquidity: 'Liquidité Vendeuse (SSL)',
    marketStructure: 'Structure de Marché',
    trendLabel: 'Tendance',
    bullish: 'Haussière',
    bearish: 'Baissière',
    confluencesList: 'Confluences Validées',

    // Opportunities / Robot
    oppTitle: 'Robot de Trading Haute Probabilité',
    oppSubtitle: 'Détection automatisée en temps réel du robot selon vos stratégies personnalisées et les concepts institutionnels SMC/ICT.',
    activeSignalsTab: 'Signaux en Cours (Live)',
    closedSignalsTab: 'Résultats & Rapport de Performance',
    reportTitle: 'Rapport Statistiques des Signaux Clôturés',
    totalSignals: 'Total Signaux',
    tp1Hit: 'TP1 Atteint',
    tp2Hit: 'TP2 (Objectif Plein)',
    slHit: 'Stop Loss',
    pipsWon: 'Total Pips Réalisés',
    signalModalTitle: 'Graphique en Temps Réel & Confluences de Stratégie',
    zonesTitle: 'Zones Institutionnelles & Liquidités Identifiées',

    // Languages
    language: 'Langue',
    french: 'Français',
    english: 'English',
  },

  en: {
    // Navigation
    overview: 'Overview',
    aiAssistant: 'AI Assistant',
    aiScanner: 'AI Scanner',
    multiTimeframe: 'Multi-Timeframe',
    chartVision: 'Chart Vision',
    opportunities: 'Robot',
    aiMentor: 'AI Mentor',
    tradeValidator: 'Trade Validator',
    positionCalculator: 'Position Size Calculator',
    managedTrading: 'AI Managed Trading',
    tradingDelegate: 'AI Trading Delegate',
    tradingJournal: 'Trading Journal',
    backtesting: 'Backtesting Replay',
    economicNews: 'Economic News',
    voiceAssistant: 'Voice Assistant',
    history: 'History',
    subscription: 'Subscription',
    profile: 'Profile',
    settings: 'Settings',
    logout: 'Log Out',

    // Global UI
    refresh: 'Refresh',
    scanNow: 'Scan Now',
    cancel: 'Cancel',
    save: 'Save',
    delete: 'Delete',
    edit: 'Edit',
    submit: 'Submit',
    close: 'Close',
    filter: 'Filter',
    all: 'All',
    loading: 'Loading…',
    search: 'Search',
    confidence: 'Probability',
    entry: 'Entry Price',
    stopLoss: 'Stop Loss',
    takeProfit: 'Take Profit',
    rationale: 'Analysis & Rationale',
    confluences: 'Confluences',
    strategy: 'Strategy',
    riskReward: 'Risk/Reward Ratio',
    login: 'Sign In',
    startFree: 'Start Free',
    dashboard: 'Dashboard',

    // Landing Page
    landingNavTools: 'AI Tools',
    landingNavFeatures: 'Features',
    landingNavHow: 'How It Works',
    landingNavPricing: 'Pricing',
    landingNavFaq: 'FAQ',
    heroBadge: 'Powered by Gemini 3.8 Flash Vision & Voice Copilot',
    heroTitle1: 'Artificial Intelligence Powering Your ',
    heroTitleHighlight: 'Most Profitable Trades',
    heroDesc: 'The premier AI trading ecosystem for retail traders and prop firms. Automatically detect high-probability institutional setups, validate your SMC/ICT entries with precision risk-reward ratios, and trade with algorithmic discipline.',
    heroCta: 'Start Free',
    heroLiveDemo: 'Explore Platform',
    statTraders: 'Active Traders',
    statAccuracy: 'Model Accuracy',
    statMarkets: 'Markets Covered',
    statExecution: 'Response Time',

    // Journal
    journalTitle: 'Institutional Trading Journal',
    journalSubtitle: 'Log, track, and measure every trade with ironclad discipline and statistical rigor.',
    newTrade: 'New Trade',
    totalTrades: 'Total Trades',
    winrate: 'Win Rate',
    netPnl: 'Net PnL',
    openTrades: 'Open Trades',
    symbol: 'Asset / Pair',
    direction: 'Direction',
    lotSize: 'Lot Size',
    pnl: 'Profit / Loss ($)',
    status: 'Status',
    emotions: 'Mindset & Psychology',
    notes: 'Execution Notes',
    lessons: 'Lessons Learned',
    noTradesYet: 'No trades recorded yet. Click New Trade to start logging.',

    // Backtesting Station
    backtestTitle: 'Market Replay & Backtesting Station',
    backtestSubtitle: '100% Trader-controlled replay. Cut time (Cut Tool), analyze with the institutional chart engine, and execute orders in live market conditions.',
    play: 'Play Replay',
    pause: 'Pause',
    stepForward: 'Step Forward (+1 Bar)',
    stepBack: 'Step Back (-1 Bar)',
    reset: 'Restart From Beginning',
    cutBar: 'Chart Cut Tool (Cut Replay)',
    cutActive: 'Cut Mode Active: Click any historical candle',
    speed: 'Replay Speed',
    candleStyle: 'Candle Settings',
    candleType: 'Chart Type',
    candlesticks: 'Candlesticks',
    bars: 'OHLC Bars',
    line: 'Line',
    area: 'Area',
    chartBg: 'Background Color',
    upColor: 'Bullish Color',
    downColor: 'Bearish Color',
    lotInput: 'Lot Volume',
    orderType: 'Order Type',
    marketBuy: 'Market BUY',
    marketSell: 'Market SELL',
    buyLimit: 'BUY LIMIT',
    sellLimit: 'SELL LIMIT',
    buyStop: 'BUY STOP',
    sellStop: 'SELL STOP',
    pendingOrders: 'Pending Orders',
    openPositions: 'Open Positions',
    tradeLogs: 'Executed Trades Log',
    tools: 'Analysis Tools Toolbar',
    trendline: 'Trend Line',
    horizontalLine: 'Horizontal Level',
    rectZone: 'Rectangle (Zone / Order Block)',
    arrows: 'Directional Arrows',
    positionTool: 'Long / Short Position Tool (R:R)',
    indicators: 'Indicators',
    sessions: 'Market Sessions',
    asianSession: 'Asian Session (00:00 - 08:00 UTC)',
    londonSession: 'London Session (07:00 - 15:00 UTC)',
    killzoneOverlap: 'London / NY Killzone',
    chartTab: 'Full Screen Chart',
    ordersTab: 'Place an Order',
    positionsTab: 'Active Positions',
    historyTab: 'Trade History',
    balance: 'Balance',
    equity: 'Equity',
    floatingPnl: 'Floating P&L',
    resetCapital: 'Reset Capital ($10,000)',
    assetCategory: 'Asset Category',
    pairSymbol: 'Pair / Symbol',
    unlimitedBars: 'Unlimited Bars (Max)',
    featuresMenu: 'Features Menu',

    // Chart Vision
    chartVisionTitle: 'Chart Vision — Real-Time Strategic Analysis',
    chartVisionSubtitle: 'Automated real-time visual plotting of Supply/Demand zones, supports/resistances, liquidity, trend, and trade setups based on your chosen strategy.',
    selectStrategy: 'Select a Strategy',
    systemStrategies: 'System Strategies',
    adminStrategies: 'Admin Strategies',
    mySavedStrategy: 'My Saved Strategy',
    manageStrategies: 'Strategy Management',
    addStrategy: 'Add Strategy',
    supplyZone: 'Supply Zone',
    demandZone: 'Demand Zone',
    liquidityPools: 'Liquidity Pools',
    buySideLiquidity: 'Buy-Side Liquidity (BSL)',
    sellSideLiquidity: 'Sell-Side Liquidity (SSL)',
    marketStructure: 'Market Structure',
    trendLabel: 'Trend',
    bullish: 'Bullish',
    bearish: 'Bearish',
    confluencesList: 'Validated Confluences',

    // Opportunities / Robot
    oppTitle: 'High-Probability Trading Robot',
    oppSubtitle: 'Real-time automated detection and signals by the trading robot based on your custom trading strategies and SMC/ICT concepts.',
    activeSignalsTab: 'Live Active Signals',
    closedSignalsTab: 'Results & Performance Report',
    reportTitle: 'Closed Signals Performance Report',
    totalSignals: 'Total Signals',
    tp1Hit: 'TP1 Hit',
    tp2Hit: 'TP2 (Full Target)',
    slHit: 'Stop Loss',
    pipsWon: 'Total Realized Pips',
    signalModalTitle: 'Real-Time Chart & Strategy Confluences',
    zonesTitle: 'Identified Institutional Zones & Liquidity',

    // Languages
    language: 'Language',
    french: 'Français',
    english: 'English',
  },
};

const LanguageContext = createContext(null);

export const LanguageProvider = ({ children }) => {
  const [lang, setLang] = useState(() => {
    return localStorage.getItem('acs_lang') || 'fr';
  });

  useEffect(() => {
    localStorage.setItem('acs_lang', lang);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
    if (lang === 'en') {
      installEnglishDomTranslator();
    } else {
      uninstallEnglishDomTranslator(true);
    }
    return () => {
      if (lang === 'en') {
        uninstallEnglishDomTranslator(false);
      }
    };
  }, [lang]);

  const toggleLanguage = () => {
    setLang((prev) => (prev === 'fr' ? 'en' : 'fr'));
  };

  const t = (key) => {
    return translations[lang]?.[key] || translations.en?.[key] || key;
  };

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: 'fr',
      setLang: () => {},
      toggleLanguage: () => {},
      t: (k) => k,
    };
  }
  return ctx;
};
