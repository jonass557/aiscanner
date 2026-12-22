/**
 * Server-side Open Graph / Twitter Card HTML meta tag injector.
 * Social crawlers (WhatsApp, Telegram, Facebook, X/Twitter, Discord, LinkedIn)
 * do NOT execute client-side JavaScript, so rich chart preview images MUST be
 * injected directly into the served index.html <head>.
 */

export const FEATURE_OG_CATALOG = {
  backtesting: {
    title: 'AIScanner — Backtesting & Replay Graphique Live (×8)',
    description:
      'Testez vos stratégies Forex, Or & Crypto en Replay historique jusqu’à ×8 avec outils SMC/ICT pro, Order Blocks et FVG. Accès Gratuit immédiat !',
    image: '/og-backtesting.png',
  },
  scanner: {
    title: 'AIScanner — Scanner IA de Graphiques de Trading',
    description:
      'Importez votre capture de graphique et obtenez instantanément le biais institutionnel, Entrée, Stop Loss et Take Profit. 10 scans gratuits inclus.',
    image: '/og-backtesting.png',
  },
  'chart-vision': {
    title: 'AIScanner — Chart Vision Live (Order Blocks, FVG & Liquidité)',
    description:
      'Détection en direct des Order Blocks Supply/Demand, Fair Value Gaps et zones de liquidité sur vos paires Forex, Indices et Crypto.',
    image: '/og-backtesting.png',
  },
  'multi-timeframe': {
    title: 'AIScanner — Analyse Multi-Timeframe IA (HTF → LTF)',
    description:
      'Synchronisez H4, H1 et M15 pour aligner structure institutionnelle et entrées sniper.',
    image: '/og-backtesting.png',
  },
  opportunities: {
    title: 'AIScanner — Robot d’Opportunités Haute Probabilité',
    description:
      'Détection automatique 24/7 des meilleurs setups Forex, Or, Indices et Crypto notés par l’IA.',
    image: '/og-backtesting.png',
  },
  'managed-trading': {
    title: 'AIScanner — AI Managed Trading (Deriv & MT4/MT5)',
    description:
      'Exécutez et gérez vos signaux institutionnels sur votre compte Deriv, MT4 ou MT5 avec contrôle du risque.',
    image: '/og-backtesting.png',
  },
  assistant: {
    title: 'AIScanner — Chat IA Trading Institutionnel',
    description:
      'Posez toutes vos questions de trading, plans SMC/ICT et gestion du risque à votre copilote IA 24/7.',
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
 * Replaces or injects <title>, Open Graph, and Twitter Card tags in an HTML string.
 */
export const injectOpenGraphMeta = (html, { title, description, image, url, imageAlt }) => {
  if (typeof html !== 'string' || !html) return html;

  const safeTitle = escapeHtmlAttr(title || 'AIScanner — Analyse & Backtesting Graphique IA');
  const safeDesc = escapeHtmlAttr(
    description ||
      'Plateforme de Backtesting & Replay graphique ×8 et d’analyse IA institutionnelle pour traders Forex, Or & Crypto.'
  );
  const safeImage = escapeHtmlAttr(image || '/og-backtesting.png');
  const safeUrl = escapeHtmlAttr(url || '');
  const safeAlt = escapeHtmlAttr(imageAlt || title || 'AIScanner Trading Chart');

  // Remove existing og: / twitter: / description / canonical tags so crawlers never read stale defaults
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(/<meta\s+[^>]*property=["']og:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+[^>]*name=["']twitter:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+[^>]*name=["']description["'][^>]*>\s*/gi, '')
    .replace(/<link\s+[^>]*rel=["']canonical["'][^>]*>\s*/gi, '');

  const metaBlock = [
    safeUrl ? `    <link rel="canonical" href="${safeUrl}" />` : '',
    `    <meta name="description" content="${safeDesc}" />`,
    `    <meta property="og:site_name" content="AIScanner" />`,
    `    <meta property="og:type" content="website" />`,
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
  ]
    .filter(Boolean)
    .join('\n');

  if (/<\/head>/i.test(out)) {
    return out.replace(/<\/head>/i, `${metaBlock}\n  </head>`);
  }
  return `${metaBlock}\n${out}`;
};
