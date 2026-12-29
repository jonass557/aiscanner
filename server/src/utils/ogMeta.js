/**
 * Server-side SEO, Open Graph, Twitter Card, Schema.org BreadcrumbList &
 * Google/Bing Search Console verification injector.
 * Ensures Googlebot and social crawlers (WhatsApp, Telegram, Facebook, X, LinkedIn)
 * receive unique, route-specific metadata directly in the initial HTML <head>.
 */

export const PUBLIC_ROUTE_SEO = {
  '/': {
    title: 'AIScanner — Analyse IA de Graphiques, Backtesting ×15 & Orderflow (Forex, Or, Crypto)',
    description:
      'AIScanner (ChartScanner) : analyse IA de graphiques SMC/ICT, Backtesting & Replay ×15, Orderbook (DOM), Liquidity Heatmap, Liquidity Footprint et Volume Profile pour Forex, Or (XAUUSD), Indices, Crypto & Deriv.',
    image: '/og-backtesting.png',
    breadcrumbName: 'Accueil',
  },
  '/tools': {
    title: 'Outils Trading IA & Orderflow PRO — Orderbook, Heatmap, Footprint & Volume Profile | AIScanner',
    description:
      'Découvrez tous les outils institutionnels AIScanner : Backtesting & Replay ×15, AI Chart Scanner, Chart Vision Live, Orderbook DOM, Liquidity Heatmap, Liquidity Footprint et Volume Profile.',
    image: '/og-backtesting.png',
    breadcrumbName: 'Outils Trading IA',
  },
  '/plans': {
    title: 'Tarifs & Plan Gratuit AIScanner — Abonnements Trading IA, Orderflow & Backtesting ×15',
    description:
      'Démarrez gratuitement avec le Plan Gratuit AIScanner ou passez à un plan payant pour débloquer Orderbook, Liquidity Heatmap, Footprint, Volume Profile et scans IA illimités.',
    image: '/og-backtesting.png',
    breadcrumbName: 'Tarifs & Plans',
  },
};

export const FEATURE_OG_CATALOG = {
  backtesting: {
    title: 'AIScanner — Backtesting & Replay ×15 + Orderbook, Heatmap, Footprint & Volume Profile',
    description:
      'Testez vos stratégies Forex, Or & Crypto en Replay historique jusqu’à ×15 avec Multi-Chart Layout et outils Orderflow PRO (Orderbook, Heatmap, Footprint, Volume Profile). Inscription Plan Gratuit immédiate !',
    image: '/og-backtesting.png',
  },
  scanner: {
    title: 'AIScanner — Scanner IA de Graphiques de Trading (SMC / ICT)',
    description:
      'Importez votre capture de graphique TradingView, MT4 ou MT5 et obtenez instantanément biais institutionnel, Entrée, Stop Loss et Take Profit. Plan Gratuit inclus.',
    image: '/og-backtesting.png',
  },
  'chart-vision': {
    title: 'AIScanner — Chart Vision Live (Order Blocks, FVG & Liquidité)',
    description:
      'Détection en direct des Order Blocks Supply/Demand, Fair Value Gaps et zones de liquidité sur vos paires Forex, Or, Indices et Crypto.',
    image: '/og-backtesting.png',
  },
  'multi-timeframe': {
    title: 'AIScanner — Analyse Multi-Timeframe IA (D1 · H4 · H1 · M15)',
    description:
      'Synchronisez H4, H1 et M15 pour aligner structure institutionnelle et entrées sniper à fort ratio Risque/Rendement.',
    image: '/og-backtesting.png',
  },
  opportunities: {
    title: 'AIScanner — Robot d’Opportunités Haute Probabilité 24/7',
    description:
      'Détection automatique 24/7 des meilleurs setups Forex, Or (XAUUSD), Indices et Crypto notés par l’IA.',
    image: '/og-backtesting.png',
  },
  'managed-trading': {
    title: 'AIScanner — AI Managed Trading (Deriv & MT4/MT5)',
    description:
      'Exécutez et gérez vos signaux institutionnels sur votre compte Deriv, MT4 ou MT5 avec contrôle strict du risque.',
    image: '/og-backtesting.png',
  },
  assistant: {
    title: 'AIScanner — Chat IA Trading Institutionnel en Temps Réel',
    description:
      'Posez toutes vos questions de trading et obtenez des plans complets calibrés sur les prix réels (Entrée, Stop Loss, Take Profit 1:3) 24/7.',
    image: '/og-backtesting.png',
  },
};

export const escapeHtmlAttr = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

export const toAbsoluteUrl = (urlOrPath, origin) => {
  if (!urlOrPath) return origin ? `${origin}/og-backtesting.png` : '/og-backtesting.png';
  if (/^https?:\/\//i.test(urlOrPath)) return urlOrPath;
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  const cleanPath = urlOrPath.startsWith('/') ? urlOrPath : `/${urlOrPath}`;
  return cleanOrigin ? `${cleanOrigin}${cleanPath}` : cleanPath;
};

/**
 * Replaces or injects <title>, SEO robots/canonical/hreflang, Google/Bing Search Console
 * verification tags, Open Graph, Twitter Card, and optional BreadcrumbList JSON-LD.
 */
export const injectOpenGraphMeta = (
  html,
  {
    title,
    description,
    image,
    url,
    imageAlt,
    robots = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    googleVerification = '',
    bingVerification = '',
    breadcrumbs = null,
  }
) => {
  if (typeof html !== 'string' || !html) return html;

  const safeTitle = escapeHtmlAttr(title || PUBLIC_ROUTE_SEO['/'].title);
  const safeDesc = escapeHtmlAttr(description || PUBLIC_ROUTE_SEO['/'].description);
  const safeImage = escapeHtmlAttr(image || '/og-backtesting.png');
  const safeUrl = escapeHtmlAttr(url || '');
  const safeAlt = escapeHtmlAttr(imageAlt || title || 'AIScanner Trading Chart');
  const safeRobots = escapeHtmlAttr(robots);
  const extractMetaContentToken = (raw = '') => {
    const str = String(raw || '').trim();
    if (!str) return '';
    const match = str.match(/content\s*=\s*["']([^"']+)["']/i);
    return (match ? match[1] : str).trim();
  };

  const safeGoogleVer = escapeHtmlAttr(extractMetaContentToken(googleVerification));
  const safeBingVer = escapeHtmlAttr(extractMetaContentToken(bingVerification));

  // Remove stale tags before injecting fresh per-route metadata
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(/<meta\s+[^>]*property=["']og:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+[^>]*name=["']twitter:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+[^>]*name=["']description["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+[^>]*name=["']robots["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+[^>]*name=["']googlebot["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+[^>]*name=["']google-site-verification["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+[^>]*name=["']msvalidate\.01["'][^>]*>\s*/gi, '')
    .replace(/<link\s+[^>]*rel=["']canonical["'][^>]*>\s*/gi, '')
    .replace(/<link\s+[^>]*rel=["']alternate["'][^>]*hreflang=[^>]*>\s*/gi, '');

  let breadcrumbScript = '';
  if (Array.isArray(breadcrumbs) && breadcrumbs.length > 0) {
    const ld = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbs.map((b, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: b.name,
        item: b.url,
      })),
    };
    breadcrumbScript = `    <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
  }

  const metaBlock = [
    `    <meta name="robots" content="${safeRobots}" />`,
    `    <meta name="googlebot" content="${safeRobots}" />`,
    safeGoogleVer ? `    <meta name="google-site-verification" content="${safeGoogleVer}" />` : '',
    safeBingVer ? `    <meta name="msvalidate.01" content="${safeBingVer}" />` : '',
    safeUrl ? `    <link rel="canonical" href="${safeUrl}" />` : '',
    safeUrl ? `    <link rel="alternate" hreflang="fr" href="${safeUrl}" />` : '',
    safeUrl ? `    <link rel="alternate" hreflang="en" href="${safeUrl}" />` : '',
    safeUrl ? `    <link rel="alternate" hreflang="x-default" href="${safeUrl}" />` : '',
    `    <meta name="description" content="${safeDesc}" />`,
    `    <meta property="og:site_name" content="AIScanner" />`,
    `    <meta property="og:type" content="website" />`,
    `    <meta property="og:locale" content="fr_FR" />`,
    `    <meta property="og:locale:alternate" content="en_US" />`,
    `    <meta property="og:title" content="${safeTitle}" />`,
    `    <meta property="og:description" content="${safeDesc}" />`,
    `    <meta property="og:image" content="${safeImage}" />`,
    `    <meta property="og:image:secure_url" content="${safeImage}" />`,
    `    <meta property="og:image:width" content="1200" />`,
    `    <meta property="og:image:height" content="630" />`,
    `    <meta property="og:image:alt" content="${safeAlt}" />`,
    safeUrl ? `    <meta property="og:url" content="${safeUrl}" />` : '',
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${safeTitle}" />`,
    `    <meta name="twitter:description" content="${safeDesc}" />`,
    `    <meta name="twitter:image" content="${safeImage}" />`,
    breadcrumbScript,
  ]
    .filter(Boolean)
    .join('\n');

  if (/<\/head>/i.test(out)) {
    return out.replace(/<\/head>/i, `${metaBlock}\n  </head>`);
  }
  return `${metaBlock}\n${out}`;
};
