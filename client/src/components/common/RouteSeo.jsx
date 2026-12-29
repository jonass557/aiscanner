import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getFeatureBySlug } from '../../utils/featureCatalog.js';

const NOINDEX_PREFIXES = [
  '/dashboard',
  '/admin',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/404',
];

const STATIC_ROUTE_SEO = {
  '/': {
    title: 'AIScanner — Analyse IA de Graphiques, Backtesting ×15 & Orderflow (Forex, Or, Crypto)',
    description:
      'AIScanner (ChartScanner) : analyse IA de graphiques SMC/ICT, Backtesting & Replay ×15, Orderbook (DOM), Liquidity Heatmap, Liquidity Footprint et Volume Profile pour Forex, Or, Crypto & Deriv.',
  },
  '/tools': {
    title: 'Outils Trading IA & Orderflow PRO — Orderbook, Heatmap, Footprint & Volume Profile | AIScanner',
    description:
      'Découvrez tous les outils institutionnels AIScanner : Backtesting ×15, AI Chart Scanner, Chart Vision, Orderbook DOM, Liquidity Heatmap, Liquidity Footprint et Volume Profile.',
  },
  '/plans': {
    title: 'Tarifs & Plan Gratuit AIScanner — Abonnements Trading IA & Backtesting ×15',
    description:
      'Comparez le Plan Gratuit et les forfaits payants AIScanner : scans IA illimités, suite Orderflow PRO (Orderbook, Heatmap, Footprint, Volume Profile) et Backtesting illimité.',
  },
};

function upsertMeta(selector, attrName, attrValue, content) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel, href) {
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

/**
 * Synchronizes document <title>, <meta name="description">, <link rel="canonical">,
 * and <meta name="robots"> dynamically on every SPA route navigation for optimal Google indexing.
 */
export default function RouteSeo() {
  const { pathname } = useLocation();

  useEffect(() => {
    const cleanPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
    const isNoIndex = NOINDEX_PREFIXES.some((prefix) => cleanPath === prefix || cleanPath.startsWith(`${prefix}/`));

    let title = STATIC_ROUTE_SEO['/'].title;
    let description = STATIC_ROUTE_SEO['/'].description;

    if (STATIC_ROUTE_SEO[cleanPath]) {
      title = STATIC_ROUTE_SEO[cleanPath].title;
      description = STATIC_ROUTE_SEO[cleanPath].description;
    } else if (cleanPath.startsWith('/feature/')) {
      const slug = cleanPath.slice('/feature/'.length).split('/')[0];
      const feat = getFeatureBySlug(slug);
      if (feat) {
        title = `${feat.title} — AIScanner Trading IA & Backtesting ×15`;
        description = `${feat.tagline} ${feat.description}`.slice(0, 165);
      }
    } else if (cleanPath.startsWith('/share/chart/')) {
      title = 'Analyse Graphique Partagée — AIScanner Backtesting & Orderflow';
      description = 'Consultez cette analyse graphique interactive sur AIScanner et démarrez gratuitement sur le Plan Gratuit.';
    } else if (cleanPath.startsWith('/dashboard')) {
      title = 'Tableau de Bord — AIScanner';
    } else if (cleanPath.startsWith('/admin')) {
      title = 'Administration — AIScanner';
    }

    document.title = title;
    upsertMeta('meta[name="description"]', 'name', 'description', description);
    upsertMeta(
      'meta[name="robots"]',
      'name',
      'robots',
      isNoIndex
        ? 'noindex, nofollow'
        : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
    );

    if (typeof window !== 'undefined' && window.location?.origin) {
      const canonical = `${window.location.origin}${cleanPath === '/' ? '/' : cleanPath}`;
      upsertLink('canonical', canonical);
    }
  }, [pathname]);

  return null;
}
