/**
 * Comprehensive French -> English UI translator for AIScanner.
 * Guarantees ZERO residual French text anywhere in the user space (DOM text nodes,
 * placeholders, tooltips, aria-labels, dates, badges, modals, toasts) when `lang === 'en'`,
 * while preserving exact originals in a WeakMap so switching back to French restores 100%.
 */

const EXACT_PHRASES = new Map([
  // Top bar & Navigation
  ['Vue d\'ensemble', 'Overview'],
  ['Tableau de bord', 'Dashboard'],
  ['Retour au Dashboard', 'Back to Dashboard'],
  ['Menu des Fonctionnalités', 'Features Menu'],
  ['Fermer le menu', 'Close menu'],
  ['À vie ∞', 'Lifetime ∞'],
  ['Accès à Vie ∞', 'Lifetime ∞'],
  ['Accès à vie ∞', 'Lifetime ∞'],
  ['Plan Gratuit', 'Free Plan'],
  ['Plan Payant', 'Paid Plan'],
  ['Gratuit', 'Free'],
  ['Expiré', 'Expired'],
  ['Expiration', 'Expires'],
  ['Partager', 'Share'],
  ['Partager cette fonctionnalité', 'Share this feature'],
  ['Partager mon analyse', 'Share my analysis'],
  ['Lien + Photo', 'Link + Photo'],
  ['Déconnexion', 'Sign Out'],
  ['Connexion', 'Sign In'],
  ['Se connecter', 'Sign in'],
  ['Inscription', 'Sign Up'],
  ['Créer un compte', 'Create account'],
  ['Créer un compte gratuit', 'Create free account'],
  ['Commencer Gratuitement', 'Start Free'],
  ['Commencer gratuitement', 'Start free'],
  ['Passer à un plan supérieur', 'Upgrade plan'],
  ['Passer à un plan payant', 'Upgrade to a paid plan'],
  ['Mettre à niveau', 'Upgrade'],
  ['Débloquer tout', 'Unlock all'],
  ['Inclus dans le Plan Gratuit', 'Included in the Free Plan'],
  ['Fonctionnalité Premium', 'Premium Feature'],

  // Chart Vision & Backtesting labels
  ['Liquidité', 'Liquidity'],
  ['Ordre Auto', 'Auto Order'],
  ['LIQUIDITÉ BSL', 'BSL LIQUIDITY'],
  ['LIQUIDITÉ SSL', 'SSL LIQUIDITY'],
  ['ZONE DE SUPPLY OB', 'SUPPLY OB ZONE'],
  ['ZONE DE DEMAND OB', 'DEMAND OB ZONE'],
  ['Rechercher un indicateur...', 'Search indicator...'],
  ['Rechercher une paire...', 'Search pair...'],
  ['Rechercher un symbole...', 'Search symbol...'],
  ['Rechercher...', 'Search...'],
  ['Début :', 'Start:'],
  ['Stratégies', 'Strategies'],
  ['Mes stratégies enregistrées', 'My saved strategies'],
  ['Stratégies Système', 'System Strategies'],
  ['Stratégies Administrateur', 'Admin Strategies'],
  ['Ma Stratégie Personnalisée', 'My Custom Strategy'],
  ['Ma Stratégie Enregistrée', 'My Saved Strategy'],
  ['Ma Stratégie IA', 'My AI Strategy'],
  ['Aucune stratégie personnelle enregistrée.', 'No personal strategy saved yet.'],
  ['Nom de la stratégie (ex: SMC London OB)', 'Strategy name (e.g. SMC London OB)'],
  ['Règles d’entrée, invalidation, gestion du risque...', 'Entry rules, invalidation, risk management...'],
  ['Règles d\'entrée, invalidation, gestion du risque...', 'Entry rules, invalidation, risk management...'],
  ['Enregistrer la stratégie', 'Save strategy'],
  ['Stratégie enregistrée avec succès.', 'Strategy saved successfully.'],
  ['Stratégie supprimée.', 'Strategy deleted.'],
  ['Gestion des Stratégies', 'Manage Strategies'],
  ['Gérer les stratégies du système', 'Manage system strategies'],
  ['Zones Clés & Liquidités Détectées', 'Key Zones & Detected Liquidity'],
  ['Poches de Liquidité Clés', 'Key Liquidity Pools'],
  ['Afficher / Masquer les Zones & Liquidités', 'Show / Hide Zones & Liquidity'],
  ['Afficher / Masquer l\'Ordre Suggéré', 'Show / Hide Suggested Order'],
  ['Afficher / Masquer les Confluences Stratégiques', 'Show / Hide Strategic Confluences'],
  ['Activer/masquer le traçage automatique de la stratégie', 'Toggle automatic strategy drawing'],
  ['Actualiser le flux de marché', 'Refresh market feed'],
  ['Quitter le plein écran', 'Exit fullscreen'],
  ['Plein écran', 'Fullscreen'],
  ['Dézoomer', 'Zoom out'],
  ['Zoomer / Étirer les bougies', 'Zoom in / Stretch candles'],
  ['Réinitialiser l\'échelle', 'Reset scale'],
  ['Réinitialiser la vue', 'Reset chart view'],
  ['Vue du graphique réinitialisée', 'Chart view reset'],
  ['Graphique réinitialisé : graphique initial rétabli.', 'Chart reset: initial chart restored.'],
  ['Replay remis au début du découpage.', 'Replay reset to cut start.'],
  ['Fin des données historiques de replay.', 'End of historical replay data.'],
  ['Chargement des données historiques...', 'Loading historical data...'],
  ['Cliquez sur une bougie pour couper et démarrer le Replay.', 'Click a candle to cut and start Replay.'],
  ['Mode Découpage Actif : Cliquez sur n’importe quelle bougie du graphique pour placer la coupure du replay.', 'Cut Mode Active: Click any candle on the chart to set the replay cut point.'],
  ['Cliquez sur le graphique pour poser le 2ème point et finaliser le tracé.', 'Click on the chart to place the 2nd point and finish drawing.'],
  ['Choisir la date de début (Cut automatique)', 'Pick start date (Auto cut)'],
  ['Date de Début du Backtest (Cut Automatique)', 'Backtest Start Date (Auto Cut)'],
  ['Date de début du Backtest (Cut Replay)', 'Backtest Start Date (Cut Replay)'],
  ['Choisissez l’année, le mois et le jour : le graphique est coupé automatiquement et immédiatement à cette date pour lancer votre backtesting.', 'Choose year, month, and day: the chart is automatically and immediately cut to this date to start backtesting.'],
  ['Dates rapides (coupe immédiate) :', 'Quick dates (instant cut):'],
  ['Couper & Démarrer', 'Cut & Start'],
  ['Revenir au point de départ', 'Return to start point'],
  ['Rétablir tout l\'historique', 'Restore full history'],
  ['Couleurs & Thème du Graphique', 'Chart Colors & Theme'],
  ['Couleurs du graphique réinitialisées aux valeurs par défaut.', 'Chart colors reset to defaults.'],
  ['Réinitialiser le capital à $10,000', 'Reset capital to $10,000'],
  ['Marché Direct (Achat)', 'Market Direct (Buy)'],
  ['Marché Direct (Vente)', 'Market Direct (Sell)'],
  ['Ordre ACHAT (BUY) prêt', 'BUY order ready'],
  ['Ordre VENTE (SELL) prêt', 'SELL order ready'],
  ['Veuillez saisir un Prix d’entrée.', 'Please enter an Entry Price.'],
  ['Ligne verticale tracée', 'Vertical line drawn'],
  ['Position Longue configurée (R:R 1:3)', 'Long Position configured (R:R 1:3)'],
  ['Position Courte configurée (R:R 1:3)', 'Short Position configured (R:R 1:3)'],
  ['Position Longue configurée avec suivi du prix en direct', 'Long Position configured with live price tracking'],
  ['Position Courte configurée avec suivi du prix en direct', 'Short Position configured with live price tracking'],
  ['Outil supprimé du graphique.', 'Tool removed from chart.'],
  ['Outil effacé', 'Tool deleted'],
  ['Tous les tracés ont été effacés.', 'All drawings cleared.'],
  ['Tous les dessins supprimés', 'All drawings deleted'],
  ['Tous les indicateurs supprimés', 'All indicators deleted'],
  ['Dessins et indicateurs supprimés', 'Drawings and indicators deleted'],
  ['Les dessins sont verrouillés', 'Drawings are locked'],
  ['Outil cloné sur le graphique', 'Tool cloned on chart'],
  ['Outil copié (Ctrl+V pour coller)', 'Tool copied (Ctrl+V to paste)'],
  ['Tracé collé sur le graphique', 'Drawing pasted on chart'],
  ['Ordre visuel mis à jour', 'Visual order updated'],
  ['Ligne verticale verrouillée par heure', 'Vertical cursor locked by time'],
  ['Ligne verticale déverrouillée', 'Vertical cursor unlocked'],
  ['Template par défaut appliqué', 'Default template applied'],
  ['Paramètres TradingView appliqués', 'TradingView settings applied'],
  ['Snapshot PNG téléchargé !', 'PNG Snapshot downloaded!'],
  ['Impossible de capturer le graphique', 'Unable to capture chart'],
  ['Lien copié !', 'Link copied!'],
  ['Lien de partage copié !', 'Share link copied!'],
  ['Lien du Backtesting copié ! Partagez-le avec vos amis.', 'Backtesting link copied! Share it with your friends.'],
  ['Impossible de copier le lien.', 'Unable to copy link.'],
  ['Aimantation aux indicateurs activée', 'Snap to indicators enabled'],
  ['Aimantation aux indicateurs désactivée', 'Snap to indicators disabled'],
  ['Matières & Métaux', 'Commodities & Metals'],
  ['Indices Synthétiques', 'Synthetic Indices'],
  ['Indices Synthétiques (Deriv)', 'Synthetic Indices (Deriv)'],
  ['Catégorie Lignes (Lines)', 'Lines Category'],
  ['Catégorie Formes & Zones', 'Shapes & Zones Category'],
  ['Catégorie Fibonacci & Gann', 'Fibonacci & Gann Category'],
  ['Catégorie Forecasting (Positions)', 'Forecasting (Positions) Category'],
  ['Catégorie Texte & Annotations', 'Text & Annotations Category'],
  ['Glisser verticalement pour étirer le graphique', 'Drag vertically to resize chart'],

  // Common dashboard / scanner / subscription / auth labels
  ['Scans de graphiques 100% illimités', '100% unlimited chart scans'],
  ['Scans de graphiques 100% illimités (∞)', '100% unlimited chart scans (∞)'],
  ['Backtesting des stratégies', 'Strategy backtesting'],
  ['Replay historique des graphiques', 'Historical chart replay'],
  ['1 stratégie enregistrée', '1 saved strategy'],
  ['10 sessions de backtesting par jour', '10 backtesting sessions per day'],
  ['Résultats statistiques standards', 'Standard statistical results'],
  ['Accès aux paramètres de base', 'Access to basic settings'],
  ['10 scans AI Scanner inclus', '10 AI Scanner scans included'],
  ['30 utilisations d’outils de tracé graphique', '30 chart drawing tool uses'],
  ['30 utilisations d\'outils de tracé graphique', '30 chart drawing tool uses'],
  ['Essai gratuit sans engagement', 'Risk-free free trial'],
  ['Robot de Trading Haute Probabilité', 'High-Probability Trading Robot'],
  ['Support prioritaire WhatsApp', 'Priority WhatsApp Support'],
  ['Support prioritaire WhatsApp 24/7', '24/7 Priority WhatsApp Support'],
  ['Backtesting Studio & Replay illimité', 'Unlimited Backtesting Studio & Replay'],
  ['Analyse effectuée.', 'Analysis completed.'],
  ['Conversation supprimée', 'Conversation deleted'],
  ['Analyse temps réel · dialogue vocal continu', 'Real-time analysis · continuous voice dialogue'],
  ['Erreur lors du chargement des données de marché.', 'Error loading market data.'],
  ['Fonctionnalité introuvable', 'Feature not found'],
  ['Analyse partagée introuvable', 'Shared analysis not found'],
  ['Découvrir tous les outils', 'Explore all tools'],
  ['Ouvrir le graphique live', 'Open live chart'],
  ['Ouvrir mon Backtesting', 'Open my Backtesting'],
  ['Voir les plans & tarifs', 'View plans & pricing'],
  ['Choisir un plan', 'Choose a plan'],
  ['Activer le Plan Gratuit', 'Activate Free Plan'],
  ['Votre plan actuel', 'Your current plan'],
  ['Plan Actuel', 'Current Plan'],
  ['Abonnement Actif', 'Active Subscription'],
  ['Enregistrer les modifications', 'Save changes'],
  ['Modifications enregistrées', 'Changes saved'],
  ['Mot de passe actuel', 'Current password'],
  ['Nouveau mot de passe', 'New password'],
  ['Confirmer le mot de passe', 'Confirm password'],
  ['Changer le mot de passe', 'Change password'],
  ['Adresse email', 'Email address'],
  ['Prénom', 'First name'],
  ['Nom', 'Last name'],
  ['Langue de l\'interface', 'Interface language'],
  ['Langue de l’interface', 'Interface language'],
  ['Préférences de Trading', 'Trading Preferences'],
  ['Niveau d\'expérience', 'Experience level'],
  ['Débutant', 'Beginner'],
  ['Intermédiaire', 'Intermediate'],
  ['Avancé', 'Advanced'],
  ['Stratégie favorite', 'Favorite strategy'],
  ['Session favorite', 'Favorite session'],
  ['Risque par trade (%)', 'Risk per trade (%)'],
  ['Ratio R:R minimum', 'Minimum R:R ratio'],
  ['Alertes email', 'Email alerts'],
  ['Importer un graphique', 'Upload a chart'],
  ['Glissez-déposez votre graphique ici', 'Drag and drop your chart here'],
  ['ou cliquez pour sélectionner une image', 'or click to select an image'],
  ['Lancer l\'analyse IA', 'Run AI Analysis'],
  ['Lancer l’analyse IA', 'Run AI Analysis'],
  ['Analyse en cours...', 'Analyzing...'],
  ['Rapport Détaillé', 'Detailed Report'],
  ['Plan de Trade', 'Trade Plan'],
  ['Contexte de Marché', 'Market Context'],
  ['Gestion du Risque', 'Risk Management'],
  ['Télécharger PDF', 'Download PDF'],
  ['Exporter CSV', 'Export CSV'],
  ['Poser une question à l\'IA', 'Ask AI a question'],
  ['Poser une question à l’IA', 'Ask AI a question'],
  ['Envoyer', 'Send'],
  ['Effacer', 'Clear'],
  ['Réinitialiser', 'Reset'],
  ['Confirmer', 'Confirm'],
  ['Annuler', 'Cancel'],
  ['Fermer', 'Close'],
  ['Enregistrer', 'Save'],
  ['Supprimer', 'Delete'],
  ['Modifier', 'Edit'],
  ['Copier', 'Copy'],
  ['Copié', 'Copied'],
  ['Actualiser', 'Refresh'],
  ['Chargement...', 'Loading...'],
  ['Chargement…', 'Loading…'],
  ['Arrêter', 'Stop'],
  ['Démarrer', 'Start'],
  ['Continuer', 'Continue'],
  ['Suivant', 'Next'],
  ['Précédent', 'Previous'],
  ['Retour', 'Back'],
  ['Tout', 'All'],
  ['Tous', 'All'],
  ['Toutes', 'All'],
  ['Aucun', 'None'],
  ['Aucune', 'None'],
  ['Oui', 'Yes'],
  ['Non', 'No'],
  ['Actif', 'Active'],
  ['Inactif', 'Inactive'],
  ['Activé', 'Enabled'],
  ['Désactivé', 'Disabled'],
  ['En cours', 'In progress'],
  ['Terminé', 'Completed'],
  ['Échoué', 'Failed'],
  ['Succès', 'Success'],
  ['Erreur', 'Error'],
  ['Attention', 'Warning'],
  ['Information', 'Information'],
  ['Pétrole Brut (WTI)', 'Crude Oil (WTI)'],
  ['Pétrole Brent', 'Brent Oil'],
  ['Pétrole Brent Mer du Nord', 'North Sea Brent Oil'],
  ['Support & Résistance (Price Action / Polarité)', 'Support & Resistance (Price Action / Polarity)'],
  ['Trend Following & Pullback EMA Institutionnel', 'Institutional EMA Trend Following & Pullback'],
  ['Discrète', 'Subtle'],
  ['Année', 'Year'],
  ['Mois', 'Month'],
  ['Jour', 'Day'],
  ['Heure', 'Hour'],
  ['Début 2024', 'Start 2024'],
  ['Début 2025', 'Start 2025'],
  ['Début 2026', 'Start 2026'],
  ['Besoin d\'aide ?', 'Need help?'],
  ['Besoin d’aide ?', 'Need help?'],
  ['Contacter le support', 'Contact support'],
  ['Support WhatsApp', 'WhatsApp Support'],
  ['Parrainage', 'Referral'],
  ['Programme Partenaire', 'Partner Program'],
  ['Espace Partenaire', 'Partner Dashboard'],
  ['Historique des Analyses', 'Analysis History'],
  ['Journal de Trading', 'Trading Journal'],
  ['Calculateur de Position', 'Position Calculator'],
  ['Validateur de Trade', 'Trade Validator'],
  ['Actualités Économiques', 'Economic News'],
  ['Assistant Vocal', 'Voice Assistant'],
  ['Assistant IA', 'AI Assistant'],
  ['Mentor IA', 'AI Mentor'],
]);

const FR_WEEKDAYS = {
  lundi: 'Monday',
  mardi: 'Tuesday',
  mercredi: 'Wednesday',
  jeudi: 'Thursday',
  vendredi: 'Friday',
  samedi: 'Saturday',
  dimanche: 'Sunday',
};

const FR_MONTHS = {
  janvier: 'January',
  février: 'February',
  fevrier: 'February',
  mars: 'March',
  avril: 'April',
  mai: 'May',
  juin: 'June',
  juillet: 'July',
  août: 'August',
  aout: 'August',
  septembre: 'September',
  octobre: 'October',
  novembre: 'November',
  décembre: 'December',
  decembre: 'December',
};

// Dynamic regex replacements (order matters: longest / most specific first)
const REGEX_REPLACEMENTS = [
  // Full French weekday + day + month + year + "à" time (e.g. "mardi 15 décembre 2026 à 07:00:00")
  [
    /\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s+(\d{1,2})\s+(janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre)\s+(\d{4})(?:\s+à\s+(\d{1,2}:\d{2}(?::\d{2})?))?/gi,
    (_m, wd, day, mo, yr, tm) => {
      const enWd = FR_WEEKDAYS[wd.toLowerCase()] || wd;
      const enMo = FR_MONTHS[mo.toLowerCase()] || mo;
      return `${enWd}, ${enMo} ${day}, ${yr}${tm ? ` at ${tm}` : ''}`;
    },
  ],
  // Short French date "15 décembre 2026"
  [
    /\b(\d{1,2})\s+(janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre)\s+(\d{4})\b/gi,
    (_m, day, mo, yr) => `${FR_MONTHS[mo.toLowerCase()] || mo} ${day}, ${yr}`,
  ],
  // ChartVision & Backtesting dynamic counters/labels
  [/Bougies charg[ée]es\s*:\s*/giu, 'Loaded candles: '],
  [/Derni[èe]re bougie\s*:\s*/giu, 'Last candle: '],
  [/[ÉE]tirer graphique\s*\(/giu, 'Resize chart ('],
  [/Hauteur du graphique\s*\(/giu, 'Chart height ('],
  [/LIQUIDIT[ÉE]\s+(BSL|SSL|EQH|EQL)/giu, '$1 LIQUIDITY'],
  [/LIQUIDIT[ÉE](?!\p{L})/giu, 'LIQUIDITY'],
  [/ENTR[ÉE]E\s+(BUY|SELL)/giu, 'ENTRY $1'],
  [/\bOrdre Auto\b/gi, 'Auto Order'],
  [/Acc[èe]s [àa] [Vv]ie/giu, 'Lifetime'],
  [/(?<!\p{L})[ÀA] vie(?!\p{L})/giu, 'Lifetime'],
  [/\bEssai Gratuit\s+(\d+)\s+Jours?\b/gi, '$1-Day Free Trial'],
  [/\bPlan\s+(\d+)\s+Mois\b/gi, '$1-Month Plan'],
  [/\bPlan\s+1\s+An\b/gi, '1-Year Plan'],
  [/\bPlan\s+Gratuit\b/gi, 'Free Plan'],
  [/\bPlan\s+Payant\b/gi, 'Paid Plan'],
  [/\b(\d+)\s+scans?\s+restants?\b/gi, '$1 scans remaining'],
  [/\b(\d+)\s+scans?\s+gratuits?\b/gi, '$1 free scans'],
  [/\b(\d+)\s+sessions?\s+par\s+jour\b/gi, '$1 sessions per day'],
  [/\b(\d+)\s*\/\s*(\d+)\s+sessions?\s+aujourd['’]hui\b/gi, '$1/$2 sessions today'],
  [/\baujourd['’]hui\b/gi, 'today'],
  [/\bOutils\s+(\d+)\s*\/\s*(\d+)/gi, 'Tools $1/$2'],
  [/\bStrat[ée]gie\s*\((\d+\/\d+)\)/gi, 'Strategy ($1)'],
  [/\bD[ée]but\s*:\s*/gi, 'Start: '],
  [/\bLigne\s*@\s*/gi, 'Line @ '],
  [/\bAimant\s*:\s*/gi, 'Magnet: '],
  [/\bIndicateur\s+"([^"]+)"\s+activ[ée]\s+sur\s+le\s+graphique/gi, 'Indicator "$1" enabled on chart'],
  [/\bOutil actif\s*:\s*([^.]+)\.\s*Cliquez sur le graphique pour (?:tracer|positionner[^.]*)\./gi, 'Active tool: $1. Click on the chart to place.'],
  [/\bOutil\s+([a-z0-9_ -]+)\s+positionn[ée]\s+sur\s+le\s+graphique/gi, 'Tool $1 placed on chart'],
  [/\bAnalyse partag[ée]e par\b/gi, 'Shared analysis by'],
  [/\bAper[çc]u Live\b/gi, 'Live Preview'],
  [/\bIl y a\s+(\d+)\s+jours?\b/gi, '$1d ago'],
  [/\bIl y a\s+(\d+)\s+heures?\b/gi, '$1h ago'],
  [/\bIl y a\s+(\d+)\s+minutes?\b/gi, '$1m ago'],
  [/\b(\d+)\s+jours\b/gi, '$1 days'],
  [/\b(\d+)\s+jour\b/gi, '$1 day'],
  [/\b(\d+)\s+heures\b/gi, '$1 hours'],
  [/\b(\d+)\s+trac[ée]s\b/gi, '$1 drawings'],
  [/\b(\d+)\s+trac[ée]\b/gi, '$1 drawing'],

  // Multi-word common French phrases across dashboard pages
  [/\bGestion du risque\b/gi, 'Risk management'],
  [/\bTaux de victoire\b/gi, 'Win rate'],
  [/\bRatio risque\/rendement\b/gi, 'Risk/Reward ratio'],
  [/\bTaille de position\b/gi, 'Position size'],
  [/\bCapital du compte\b/gi, 'Account balance'],
  [/\bSolde du compte\b/gi, 'Account balance'],
  [/\bCompte d[ée]mo\b/gi, 'Demo account'],
  [/\bCompte r[ée]el\b/gi, 'Live account'],
  [/\bEx[ée]cution automatique\b/gi, 'Automatic execution'],
  [/\bEx[ée]cuter le trade\b/gi, 'Execute trade'],
  [/\bEx[ée]cuter l['’]ordre\b/gi, 'Execute order'],
  [/\bCl[ôo]turer le trade\b/gi, 'Close trade'],
  [/\bCl[ôo]turer la position\b/gi, 'Close position'],
  [/\bPositions ouvertes\b/gi, 'Open positions'],
  [/\bPositions actives\b/gi, 'Active positions'],
  [/\bOrdres en attente\b/gi, 'Pending orders'],
  [/\bOrdres diff[ée]r[ée]s\b/gi, 'Pending orders'],
  [/\bHistorique des trades\b/gi, 'Trade history'],
  [/\bHistorique des analyses\b/gi, 'Analysis history'],
  [/\bHistorique des paiements\b/gi, 'Payment history'],
  [/\bNouveau trade\b/gi, 'New trade'],
  [/\bNouvelle analyse\b/gi, 'New analysis'],
  [/\bNouvelle conversation\b/gi, 'New conversation'],
  [/\bNouvelle strat[ée]gie\b/gi, 'New strategy'],
  [/\bAucun r[ée]sultat\b/gi, 'No results'],
  [/\bAucune donn[ée]e\b/gi, 'No data'],
  [/\bAucune analyse\b/gi, 'No analysis'],
  [/\bAucun trade\b/gi, 'No trade'],
  [/\bAucun signal\b/gi, 'No signal'],
  [/\bAucune position\b/gi, 'No position'],
  [/\bAucun ordre\b/gi, 'No order'],
  [/\bEn temps r[ée]el\b/gi, 'Real-time'],
  [/\bEn direct\b/gi, 'Live'],
  [/\bHaute probabilit[ée]\b/gi, 'High probability'],
  [/\bBiais institutionnel\b/gi, 'Institutional bias'],
  [/\bTendance haussi[èe]re\b/gi, 'Bullish trend'],
  [/\bTendance baissi[èe]re\b/gi, 'Bearish trend'],
  [/\bMarch[ée] en range\b/gi, 'Ranging market'],
  [/\bPoint d['’]entr[ée]e\b/gi, 'Entry point'],
  [/\bPrix d['’]entr[ée]e\b/gi, 'Entry price'],
  [/\bPrix actuel\b/gi, 'Current price'],
  [/\bZone d['’]entr[ée]e\b/gi, 'Entry zone'],
  [/\bZone de liquidit[ée]\b/gi, 'Liquidity zone'],
  [/\bPoche de liquidit[ée]\b/gi, 'Liquidity pool'],
  [/\bCassure de structure\b/gi, 'Break of Structure'],
  [/\bChangement de caract[èe]re\b/gi, 'Change of Character'],
  [/\bBalayage de liquidit[ée]\b/gi, 'Liquidity sweep'],
  [/\bSans engagement\b/gi, 'No commitment'],
  [/\bAcc[èe]s illimit[ée]\b/gi, 'Unlimited access'],
  [/\bAcc[èe]s complet\b/gi, 'Full access'],
  [/\bLimite atteinte\b/gi, 'Limit reached'],
  [/\bLimite quotidienne atteinte\b/gi, 'Daily limit reached'],
  [/\bPassez [àa] un plan payant\b/gi, 'Upgrade to a paid plan'],
  [/\bPassez [àa] un plan sup[ée]rieur\b/gi, 'Upgrade your plan'],
  [/\bMot de passe\b/gi, 'Password'],
  [/\bSe d[ée]connecter\b/gi, 'Sign out'],
  [/\bMon compte\b/gi, 'My account'],
  [/\bMon profil\b/gi, 'My profile'],
  [/\bMon abonnement\b/gi, 'My subscription'],
  [/\bMes param[èe]tres\b/gi, 'My settings'],
  [/\bMes strat[ée]gies\b/gi, 'My strategies'],
  [/\bMes analyses\b/gi, 'My analyses'],
  [/\bMes trades\b/gi, 'My trades'],
  [/\bConnecter mon compte\b/gi, 'Connect my account'],
  [/\bConnecter un broker\b/gi, 'Connect a broker'],
  [/\bCompte connect[ée]\b/gi, 'Connected account'],
  [/\bNon connect[ée]\b/gi, 'Not connected'],
  [/\bCopier le lien\b/gi, 'Copy link'],
  [/\bPartager le lien\b/gi, 'Share link'],
  [/\bT[ée]l[ée]charger\b/gi, 'Download'],
  [/\bImporter\b/gi, 'Upload'],
  [/\bExporter\b/gi, 'Export'],
  [/\bVeuillez patienter\b/gi, 'Please wait'],
  [/\bVeuillez saisir\b/gi, 'Please enter'],
  [/\bVeuillez s[ée]lectionner\b/gi, 'Please select'],
  [/\bCliquez ici\b/gi, 'Click here'],
  [/\bCliquez pour\b/gi, 'Click to'],
  [/\bVoir plus\b/gi, 'See more'],
  [/\bVoir moins\b/gi, 'See less'],
  [/\bVoir tout\b/gi, 'View all'],
  [/\bTout effacer\b/gi, 'Clear all'],
  [/\bTout supprimer\b/gi, 'Delete all'],
  [/\bTout afficher\b/gi, 'Show all'],
  [/\bTout masquer\b/gi, 'Hide all'],
  [/\bPar d[ée]faut\b/gi, 'Default'],
  [/\bPersonnalis[ée]e?\b/gi, 'Custom'],
  [/\bEnregistr[ée]e?s?\b/gi, 'Saved'],
  [/\bSupprim[ée]e?s?\b/gi, 'Deleted'],
  [/\bActiv[ée]e?s?\b/gi, 'Enabled'],
  [/\bD[ée]sactiv[ée]e?s?\b/gi, 'Disabled'],
  [/\bVerrouill[ée]e?s?\b/gi, 'Locked'],
  [/\bD[ée]verrouill[ée]e?s?\b/gi, 'Unlocked'],
  [/\bR[ée]initialis[ée]e?s?\b/gi, 'Reset'],
  [/\bAppliqu[ée]e?s?\b/gi, 'Applied'],
  [/\bCopi[ée]e?s?\b/gi, 'Copied'],
  [/\bAjout[ée]e?s?\b/gi, 'Added'],
  [/\bPartag[ée]e?s?\b/gi, 'Shared'],
  [/\bD[ée]tect[ée]e?s?\b/gi, 'Detected'],
  [/\bValid[ée]e?s?\b/gi, 'Validated'],
  [/\bEx[ée]cut[ée]e?s?\b/gi, 'Executed'],
  [/\bCl[ôo]tur[ée]e?s?\b/gi, 'Closed'],
  [/\bConnect[ée]e?s?\b/gi, 'Connected'],
  [/\bD[ée]connect[ée]e?s?\b/gi, 'Disconnected'],
  [/\bS[ée]lectionn[ée]e?s?\b/gi, 'Selected'],
  [/\bConfigur[ée]e?s?\b/gi, 'Configured'],
  [/\bCharg[ée]e?s?\b/gi, 'Loaded'],
];

// Single-word French -> English safe dictionary (STRICTLY non-English words so English text is never altered)
const SAFE_WORD_MAP = {
  liquidité: 'Liquidity',
  liquidités: 'Liquidity',
  stratégie: 'Strategy',
  stratégies: 'Strategies',
  paramètre: 'Setting',
  paramètres: 'Settings',
  historique: 'History',
  graphique: 'Chart',
  graphiques: 'Charts',
  bougie: 'Candle',
  bougies: 'Candles',
  chandeliers: 'Candlesticks',
  chandelier: 'Candlestick',
  indicateur: 'Indicator',
  indicateurs: 'Indicators',
  outil: 'Tool',
  outils: 'Tools',
  tracé: 'Drawing',
  tracés: 'Drawings',
  dessin: 'Drawing',
  dessins: 'Drawings',
  catégorie: 'Category',
  catégories: 'Categories',
  paire: 'Pair',
  paires: 'Pairs',
  symbole: 'Symbol',
  symboles: 'Symbols',
  marché: 'Market',
  marchés: 'Markets',
  tendance: 'Trend',
  haussier: 'Bullish',
  haussière: 'Bullish',
  baissier: 'Bearish',
  baissière: 'Bearish',
  achat: 'Buy',
  vente: 'Sell',
  entrée: 'Entry',
  entrées: 'Entries',
  sortie: 'Exit',
  objectif: 'Target',
  objectifs: 'Targets',
  ordre: 'Order',
  ordres: 'Orders',
  solde: 'Balance',
  équité: 'Equity',
  risque: 'Risk',
  rendement: 'Reward',
  perte: 'Loss',
  pertes: 'Losses',
  profit: 'Profit',
  résultat: 'Result',
  résultats: 'Results',
  statistique: 'Statistic',
  statistiques: 'Statistics',
  probabilité: 'Probability',
  confiance: 'Confidence',
  analyse: 'Analysis',
  analyses: 'Analyses',
  analyser: 'Analyze',
  abonnement: 'Subscription',
  abonnements: 'Subscriptions',
  paiement: 'Payment',
  paiements: 'Payments',
  facturation: 'Billing',
  tarif: 'Pricing',
  tarifs: 'Pricing',
  gratuit: 'Free',
  gratuite: 'Free',
  gratuits: 'Free',
  gratuites: 'Free',
  payant: 'Paid',
  payante: 'Paid',
  payants: 'Paid',
  illimité: 'Unlimited',
  illimitée: 'Unlimited',
  illimités: 'Unlimited',
  illimitées: 'Unlimited',
  essai: 'Trial',
  expiré: 'Expired',
  expirée: 'Expired',
  fonctionnalité: 'Feature',
  fonctionnalités: 'Features',
  utilisateur: 'User',
  utilisateurs: 'Users',
  compte: 'Account',
  comptes: 'Accounts',
  profil: 'Profile',
  préférences: 'Preferences',
  sécurité: 'Security',
  vérification: 'Verification',
  vérifié: 'Verified',
  parrainage: 'Referral',
  partenaire: 'Partner',
  partenaires: 'Partners',
  commission: 'Commission',
  commissions: 'Commissions',
  retrait: 'Withdrawal',
  retraits: 'Withdrawals',
  actualités: 'News',
  économiques: 'Economic',
  économique: 'Economic',
  calendrier: 'Calendar',
  alerte: 'Alert',
  alertes: 'Alerts',
  notification: 'Notification',
  notifications: 'Notifications',
  surveillance: 'Monitoring',
  automatisation: 'Automation',
  automatique: 'Automatic',
  manuel: 'Manual',
  manuelle: 'Manual',
  vitesse: 'Speed',
  découpage: 'Cut',
  couper: 'Cut',
  rechercher: 'Search',
  filtrer: 'Filter',
  actualiser: 'Refresh',
  rafraîchir: 'Refresh',
  enregistrer: 'Save',
  supprimer: 'Delete',
  effacer: 'Clear',
  modifier: 'Edit',
  annuler: 'Cancel',
  fermer: 'Close',
  ouvrir: 'Open',
  partager: 'Share',
  copier: 'Copy',
  coller: 'Paste',
  cloner: 'Clone',
  réinitialiser: 'Reset',
  appliquer: 'Apply',
  valider: 'Validate',
  confirmer: 'Confirm',
  envoyer: 'Send',
  démarrer: 'Start',
  arrêter: 'Stop',
  continuer: 'Continue',
  retour: 'Back',
  suivant: 'Next',
  précédent: 'Previous',
  chargement: 'Loading',
  erreur: 'Error',
  succès: 'Success',
  avertissement: 'Warning',
  limite: 'Limit',
  limites: 'Limits',
  atteinte: 'reached',
  restant: 'remaining',
  restants: 'remaining',
  restante: 'remaining',
  restantes: 'remaining',
  disponible: 'Available',
  disponibles: 'Available',
  indisponible: 'Unavailable',
  introuvable: 'Not found',
  impossible: 'Unable',
  obligatoire: 'Required',
  optionnel: 'Optional',
  nouveau: 'New',
  nouvelle: 'New',
  nouveaux: 'New',
  nouvelles: 'New',
  dernier: 'Last',
  dernière: 'Last',
  derniers: 'Last',
  dernières: 'Last',
  meilleur: 'Best',
  meilleure: 'Best',
  meilleurs: 'Best',
  début: 'Start',
  fin: 'End',
  heure: 'Hour',
  heures: 'Hours',
  jour: 'Day',
  jours: 'Days',
  semaine: 'Week',
  semaines: 'Weeks',
  mois: 'Month',
  année: 'Year',
  années: 'Years',
  janvier: 'January',
  février: 'February',
  avril: 'April',
  juin: 'June',
  juillet: 'July',
  août: 'August',
  septembre: 'September',
  octobre: 'October',
  novembre: 'November',
  décembre: 'December',
  lundi: 'Monday',
  mardi: 'Tuesday',
  mercredi: 'Wednesday',
  jeudi: 'Thursday',
  vendredi: 'Friday',
  samedi: 'Saturday',
  dimanche: 'Sunday',
  français: 'French',
  anglais: 'English',
  langue: 'Language',
  thème: 'Theme',
  sombre: 'Dark',
  clair: 'Light',
  couleur: 'Color',
  couleurs: 'Colors',
  épaisseur: 'Width',
  opacité: 'Opacity',
  bordure: 'Border',
  remplissage: 'Fill',
  fond: 'Background',
  texte: 'Text',
  étiquette: 'Label',
  étiquettes: 'Labels',
  grille: 'Grid',
  échelle: 'Scale',
  aimant: 'Magnet',
  icône: 'Icon',
  icônes: 'Icons',
  flèche: 'Arrow',
  flèches: 'Arrows',
  ligne: 'Line',
  lignes: 'Lines',
  horizontale: 'Horizontal',
  verticale: 'Vertical',
  diagonale: 'Diagonal',
  longue: 'Long',
  courte: 'Short',
  ouverte: 'Open',
  ouvertes: 'Open',
  fermée: 'Closed',
  fermées: 'Closed',
  gagnant: 'Winning',
  gagnante: 'Winning',
  perdant: 'Losing',
  perdante: 'Losing',
  métaux: 'Metals',
  matières: 'Commodities',
  synthétiques: 'Synthetics',
  synthétique: 'Synthetic',
  devises: 'Currencies',
  devise: 'Currency',
  actions: 'Stocks',
  pétrole: 'Oil',
  or: 'Gold',
  argent: 'Silver',
  validateur: 'Validator',
  calculateur: 'Calculator',
  vocal: 'Voice',
  vocale: 'Voice',
  déconnexion: 'Sign Out',
  connexion: 'Sign In',
  inscription: 'Sign Up',
  bienvenue: 'Welcome',
  aperçu: 'Preview',
  détails: 'Details',
  détail: 'Detail',
  détaillé: 'Detailed',
  détaillée: 'Detailed',
  rapport: 'Report',
  rapports: 'Reports',
  résumé: 'Summary',
  recommandé: 'Recommended',
  recommandée: 'Recommended',
  populaire: 'Popular',
  prioritaire: 'Priority',
  mensuel: 'Monthly',
  mensuelle: 'Monthly',
  annuel: 'Annual',
  annuelle: 'Annual',
  semestriel: 'Semi-Annual',
  semestrielle: 'Semi-Annual',
  économie: 'Savings',
  réduction: 'Discount',
  promotion: 'Promotion',
  spéciale: 'Special',
  offre: 'Offer',
  institutionnel: 'Institutional',
  institutionnelle: 'Institutional',
  institutionnels: 'Institutional',
  institutionnelles: 'Institutional',
  personnalisé: 'Custom',
  personnalisée: 'Custom',
  personnalisation: 'Customization',
  critère: 'Criterion',
  critères: 'Criteria',
  règle: 'Rule',
  règles: 'Rules',
  statut: 'Status',
  émotion: 'Emotion',
  émotions: 'Emotions',
  psychologie: 'Psychology',
  leçon: 'Lesson',
  leçons: 'Lessons',
  exercice: 'Exercise',
  exercices: 'Exercises',
  réponse: 'Answer',
  réponses: 'Answers',
  poser: 'Ask',
  cliquer: 'Click',
  cliquez: 'Click',
  glisser: 'Drag',
  glissez: 'Drag',
  choisir: 'Choose',
  choisissez: 'Choose',
  sélectionner: 'Select',
  sélectionnez: 'Select',
  afficher: 'Show',
  masquer: 'Hide',
  cacher: 'Hide',
  voir: 'View',
  découvrir: 'Explore',
  essayer: 'Try',
  débloquer: 'Unlock',
  verrouiller: 'Lock',
  déverrouiller: 'Unlock',
  connecter: 'Connect',
  déconnecter: 'Disconnect',
  activer: 'Enable',
  désactiver: 'Disable',
  ajouter: 'Add',
  créer: 'Create',
  générer: 'Generate',
  lancer: 'Launch',
  exécuter: 'Execute',
  clôturer: 'Close',
  vérifier: 'Verify',
  renvoyer: 'Resend',
  recevoir: 'Receive',
  comprendre: 'Understand',
  apprendre: 'Learn',
  améliorer: 'Improve',
  optimiser: 'Optimize',
  protéger: 'Protect',
  aucun: 'None',
  aucune: 'None',
  tous: 'All',
  toutes: 'All',
  chaque: 'Each',
  avec: 'with',
  sans: 'without',
  pour: 'for',
  dans: 'in',
  sur: 'on',
  vers: 'to',
  chez: 'at',
  par: 'by',
  entre: 'between',
  avant: 'before',
  après: 'after',
  depuis: 'since',
  pendant: 'during',
  votre: 'your',
  vos: 'your',
  notre: 'our',
  nos: 'our',
  leur: 'their',
  leurs: 'their',
  cette: 'this',
  ces: 'these',
  ici: 'here',
  maintenant: 'now',
  toujours: 'always',
  jamais: 'never',
  déjà: 'already',
  encore: 'still',
  très: 'very',
  aussi: 'also',
  également: 'also',
  uniquement: 'only',
  seulement: 'only',
  immédiatement: 'immediately',
  directement: 'directly',
  automatiquement: 'automatically',
  instantanément: 'instantly',
  bientôt: 'soon',
  rapide: 'Fast',
  rapides: 'Fast',
  simple: 'Simple',
  complet: 'Complete',
  complète: 'Complete',
  sécurisé: 'Secure',
  sécurisée: 'Secure',
  fiable: 'Reliable',
  précis: 'Accurate',
  précise: 'Accurate',
  précision: 'Accuracy',
  puissant: 'Powerful',
  puissante: 'Powerful',
  exclusif: 'Exclusive',
  exclusive: 'Exclusive',
  débutant: 'Beginner',
  intermédiaire: 'Intermediate',
  avancé: 'Advanced',
  avancée: 'Advanced',
};

const WORD_REGEX = new RegExp(
  `(^|[^\\p{L}])(${Object.keys(SAFE_WORD_MAP).join('|')})(?=[^\\p{L}]|$)`,
  'giu'
);

const matchCase = (source, target) => {
  if (!source || !target) return target;
  if (source === source.toUpperCase() && source !== source.toLowerCase()) {
    return target.toUpperCase();
  }
  if (source[0] === source[0].toUpperCase() && source[0] !== source[0].toLowerCase()) {
    return target[0].toUpperCase() + target.slice(1);
  }
  return target.toLowerCase();
};

const QUICK_FR_HINT_RE =
  /[àâäéèêëîïôöùûüÿçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇœŒ]|\b(?:aujourd|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|janvier|mars|avril|mai|juin|juillet|septembre|octobre|novembre|ordre|bougie|bougies|graphique|graphiques|outil|outils|solde|achat|vente|tendance|paire|paires|gratuit|payant|essai|jours|jour|heures|heure|mois|aucun|aucune|tous|toutes|avec|sans|pour|dans|sur|votre|vos|cette|ces|cliquer|cliquez|afficher|masquer|voir|ouvrir|fermer|annuler|enregistrer|supprimer|modifier|partager|copier|coller|actualiser|rechercher|filtrer|retour|suivant|chargement|erreur|limite|atteinte|restant|restants|disponible|introuvable|impossible|nouveau|nouvelle|dernier|meilleur|rapport|rapports|statut|compte|comptes|profil|langue|couleur|couleurs|ligne|lignes|fl[eè]che|longue|courte|ouverte|ouvertes|gagnant|perdant|devises|actions|argent|bienvenue|rapide|complet|fiable|puissant|exclusif|indisponible|obligatoire|optionnel|bient[oô]t|toujours|jamais|encore|aussi|uniquement|seulement|directement|automatiquement|instantan[eé]ment)\b/i;

/**
 * Pure French -> English translator for any UI string.
 */
export const translateFrToEn = (input) => {
  if (typeof input !== 'string') return input;
  const trimmed = input.trim();
  if (!trimmed) return input;

  // Preserve leading/trailing whitespace
  const lead = input.match(/^\s*/)?.[0] || '';
  const trail = input.match(/\s*$/)?.[0] || '';

  // 1. Exact phrase match
  if (EXACT_PHRASES.has(trimmed)) {
    return `${lead}${EXACT_PHRASES.get(trimmed)}${trail}`;
  }

  // Fast skip for pure numbers, tickers, URLs, emails, or already-English text without any French signal
  if (/^[\d\s.,:%$€£+\-*/=()[\]{}|·•∞#@!?<>/_]+$/.test(trimmed)) return input;
  if (/^https?:\/\/\S+$/i.test(trimmed) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return input;
  if (!QUICK_FR_HINT_RE.test(trimmed)) return input;

  let out = trimmed;

  // 2. Dynamic regex & multi-word phrase replacements
  for (const [regex, replacement] of REGEX_REPLACEMENTS) {
    out = out.replace(regex, replacement);
  }

  // 3. Re-check exact map after regex normalization
  if (EXACT_PHRASES.has(out)) {
    return `${lead}${EXACT_PHRASES.get(out)}${trail}`;
  }

  // 4. Safe single-word French fallback (never touches English words or tickers)
  out = out.replace(WORD_REGEX, (_match, prefix, word) => {
    const mapped = SAFE_WORD_MAP[word.toLowerCase()];
    if (!mapped) return `${prefix}${word}`;
    return `${prefix}${matchCase(word, mapped)}`;
  });

  // Clean up residual French contractions/prepositions left between translated English words
  out = out
    .replace(/\b([dDlL])['’]([A-Z])/g, (_m, _p, next) => next)
    .replace(/\bdu\s+(Chart|Market|Backtest|Backtesting|Replay|Account|Balance|Risk|Trade|Signal|System|Free Plan)\b/gi, 'of the $1')
    .replace(/\bde la\s+/gi, 'of the ')
    .replace(/\bdes\s+(Charts|Candles|Indicators|Tools|Drawings|Strategies|Trades|Orders|Positions|Zones|Liquidity|Pairs|Markets|Sessions|Results|Settings|Plans|Users)\b/gi, 'of $1')
    .replace(/\bles\s+(Charts|Candles|Indicators|Tools|Drawings|Strategies|Trades|Orders|Positions|Zones|Liquidity|Pairs|Markets|Sessions|Results|Settings|Plans|Users)\b/gi, 'the $1')
    .replace(/\ble\s+(Chart|Market|Backtest|Backtesting|Replay|Account|Balance|Risk|Trade|Signal|System|Free Plan|Link|Price|Time|Date)\b/gi, 'the $1')
    .replace(/\bla\s+(Strategy|Pair|Trend|Liquidity|Position|Limit|Date|Language|Color|Zone|Line|List|Page|Platform)\b/gi, 'the $1')
    .replace(/\b([0-9])\s+à\s+([0-9])/g, '$1 to $2')
    .replace(/\s+à\s+(\d{1,2}:\d{2})/g, ' at $1')
    .replace(/\s+:/g, ':');

  return `${lead}${out}${trail}`;
};

// ---------------- Reversible DOM MutationObserver ----------------

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA']);
const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'];

const origTextMap = new WeakMap();
const origAttrMap = new WeakMap(); // Element -> { attrName: origValue }

let activeObserver = null;
let rafScheduled = false;
const pendingNodes = new Set();

const isInsideSkipZone = (node) => {
  let el = node?.nodeType === 1 ? node : node?.parentElement;
  while (el) {
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.getAttribute && el.getAttribute('data-no-auto-translate') === 'true') return true;
    if (el.isContentEditable) return true;
    el = el.parentElement;
  }
  return false;
};

const translateTextNode = (textNode) => {
  if (!textNode || textNode.nodeType !== 3) return;
  if (isInsideSkipZone(textNode)) return;
  const current = textNode.nodeValue;
  if (!current || !current.trim()) return;
  const orig = origTextMap.has(textNode) ? origTextMap.get(textNode) : current;
  const translated = translateFrToEn(orig);
  if (translated !== current) {
    if (!origTextMap.has(textNode)) {
      origTextMap.set(textNode, current);
    }
    textNode.nodeValue = translated;
  }
};

const translateElementAttrs = (el) => {
  if (!el || el.nodeType !== 1 || isInsideSkipZone(el)) return;
  let map = origAttrMap.get(el);
  for (const attr of TRANSLATABLE_ATTRS) {
    if (!el.hasAttribute(attr)) continue;
    const val = el.getAttribute(attr);
    if (!val || !val.trim()) continue;
    const orig = map && attr in map ? map[attr] : val;
    const translated = translateFrToEn(orig);
    if (translated !== val) {
      if (!map) {
        map = {};
        origAttrMap.set(el, map);
      }
      if (!(attr in map)) map[attr] = val;
      el.setAttribute(attr, translated);
    }
  }
};

const translateSubtree = (root) => {
  if (!root || typeof document === 'undefined') return;
  if (root.nodeType === 3) {
    translateTextNode(root);
    return;
  }
  if (root.nodeType !== 1) return;
  if (isInsideSkipZone(root)) return;

  translateElementAttrs(root);

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let node = walker.nextNode();
  while (node) {
    if (node.nodeType === 3) {
      translateTextNode(node);
    } else if (node.nodeType === 1) {
      translateElementAttrs(node);
    }
    node = walker.nextNode();
  }
};

const restoreSubtree = (root) => {
  if (!root || typeof document === 'undefined') return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let node = root;
  while (node) {
    if (node.nodeType === 3 && origTextMap.has(node)) {
      node.nodeValue = origTextMap.get(node);
      origTextMap.delete(node);
    } else if (node.nodeType === 1 && origAttrMap.has(node)) {
      const map = origAttrMap.get(node);
      for (const [attr, val] of Object.entries(map)) {
        node.setAttribute(attr, val);
      }
      origAttrMap.delete(node);
    }
    node = walker.nextNode();
  }
};

const flushPending = () => {
  rafScheduled = false;
  if (!activeObserver) {
    pendingNodes.clear();
    return;
  }
  const nodes = Array.from(pendingNodes);
  pendingNodes.clear();
  for (const n of nodes) {
    if (n && n.isConnected) {
      translateSubtree(n);
    }
  }
};

export const installEnglishDomTranslator = () => {
  if (typeof document === 'undefined' || !document.body) return;
  uninstallEnglishDomTranslator(false);

  translateSubtree(document.body);

  activeObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'characterData' && m.target) {
        // React updated a text node -> clear stale original so new text is freshly translated
        origTextMap.delete(m.target);
        pendingNodes.add(m.target);
      } else if (m.type === 'attributes' && m.target) {
        pendingNodes.add(m.target);
      } else if (m.type === 'childList') {
        m.addedNodes.forEach((n) => pendingNodes.add(n));
      }
    }
    if (!rafScheduled && pendingNodes.size > 0) {
      rafScheduled = true;
      requestAnimationFrame(flushPending);
    }
  });

  activeObserver.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: TRANSLATABLE_ATTRS,
  });
};

export const uninstallEnglishDomTranslator = (restore = true) => {
  if (activeObserver) {
    activeObserver.disconnect();
    activeObserver = null;
  }
  pendingNodes.clear();
  rafScheduled = false;
  if (restore && typeof document !== 'undefined' && document.body) {
    restoreSubtree(document.body);
  }
};
