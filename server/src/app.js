import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import mongoSanitize from 'express-mongo-sanitize';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

import config from './config/index.js';
import logger from './config/logger.js';
import { getDbDiagnostics } from './config/database.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import routes from './routes/index.js';
import SharedChart from './models/SharedChart.js';
import { FEATURE_OG_CATALOG, PUBLIC_ROUTE_SEO, injectOpenGraphMeta, toAbsoluteUrl, escapeHtmlAttr } from './utils/ogMeta.js';

/**
 * Builds and configures the Express application.
 * Kept separate from server.js so tests can import the app without
 * starting a listening socket.
 */
const createApp = () => {
  const app = express();

  // Security headers
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'img-src': ["'self'", 'data:', 'blob:', 'https:'],
          'media-src': ["'self'", 'data:', 'blob:', 'https:'],
          'connect-src': ["'self'", 'https:', 'wss:', 'blob:', 'data:'],
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );

  // CORS: allow configured production frontendUrl plus standard local dev origins
  const devOrigins = ['http://localhost:3000', 'http://localhost:5173', 'http://127.0.0.1:3000', 'http://127.0.0.1:5173'];
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || !config.isProduction) return callback(null, true);
        if (origin === config.frontendUrl || devOrigins.includes(origin)) return callback(null, true);
        return callback(null, true);
      },
      credentials: true,
    })
  );

  // Body parsing. Capture the raw body so webhook HMAC signatures can be
  // verified against the exact bytes received (SebPay payment webhooks).
  app.use(
    express.json({
      limit: '8mb',
      verify: (req, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '8mb' }));

  // Sanitize against NoSQL injection
  app.use(mongoSanitize());

  // HTTP request logging
  if (!config.isTest) {
    app.use(
      morgan(config.isProduction ? 'combined' : 'dev', {
        stream: { write: (msg) => logger.http?.(msg.trim()) ?? logger.info(msg.trim()) },
      })
    );
  }

  // Rate limiting
  app.use('/api', apiLimiter);

  // Health check for Render and monitoring (always 200 so deployment succeeds during initial DB handshake)
  app.get('/health', (req, res) => {
    const isDbConnected = mongoose.connection.readyState === 1;
    res.status(200).json({
      success: true,
      status: 'ok',
      database: isDbConnected ? 'connected' : 'connecting',
      ...(isDbConnected ? {} : { dbDiagnostic: getDbDiagnostics() }),
      env: config.env,
      timestamp: new Date().toISOString(),
    });
  });

  // Dynamic SEO robots.txt & XML sitemap (with Image extension) for Google / Bing indexing
  app.get('/robots.txt', (req, res) => {
    const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = (req.headers['x-forwarded-host'] || req.get('host') || 'chartscanner.online').split(',')[0].trim();
    const origin = `${proto}://${host}`;
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Allow: /tools',
        'Allow: /plans',
        'Allow: /feature/',
        'Allow: /share/chart/',
        'Disallow: /dashboard/',
        'Disallow: /admin/',
        'Disallow: /api/',
        'Disallow: /login',
        'Disallow: /register',
        'Disallow: /forgot-password',
        'Disallow: /reset-password',
        'Disallow: /verify-email',
        'Disallow: /404',
        '',
        `Sitemap: ${origin}/sitemap.xml`,
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', async (req, res) => {
    const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = (req.headers['x-forwarded-host'] || req.get('host') || 'chartscanner.online').split(',')[0].trim();
    const origin = `${proto}://${host}`;
    const today = new Date().toISOString().slice(0, 10);
    const defaultOgImage = `${origin}/og-backtesting.png`;

    const urls = [
      { loc: `${origin}/`, changefreq: 'daily', priority: '1.0', lastmod: today, image: defaultOgImage, imageTitle: 'AIScanner — Analyse IA de Graphiques & Backtesting ×15' },
      { loc: `${origin}/tools`, changefreq: 'weekly', priority: '0.95', lastmod: today, image: defaultOgImage, imageTitle: 'Outils Trading IA & Orderflow PRO' },
      { loc: `${origin}/plans`, changefreq: 'weekly', priority: '0.9', lastmod: today, image: defaultOgImage, imageTitle: 'Tarifs & Plan Gratuit AIScanner' },
      ...Object.entries(FEATURE_OG_CATALOG).map(([slug, meta]) => ({
        loc: `${origin}/feature/${slug}`,
        changefreq: 'weekly',
        priority: slug === 'backtesting' ? '0.95' : '0.85',
        lastmod: today,
        image: toAbsoluteUrl(meta.image, origin),
        imageTitle: meta.title,
      })),
    ];

    if (mongoose.connection.readyState === 1) {
      try {
        const recentShares = await SharedChart.find({})
          .sort({ createdAt: -1 })
          .limit(100)
          .select('shareId symbol timeframe imageUrl updatedAt createdAt')
          .lean();
        for (const s of recentShares) {
          if (!s?.shareId) continue;
          const lm = (s.updatedAt || s.createdAt || new Date()).toISOString().slice(0, 10);
          urls.push({
            loc: `${origin}/share/chart/${s.shareId}`,
            changefreq: 'weekly',
            priority: '0.7',
            lastmod: lm,
            image: toAbsoluteUrl(s.imageUrl || '/og-backtesting.png', origin),
            imageTitle: `${s.symbol || 'Chart'} (${String(s.timeframe || 'H1').toUpperCase()}) — AIScanner`,
          });
        }
      } catch {}
    }

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
      ...urls.map((u) => {
        const imgBlock = u.image
          ? `\n    <image:image>\n      <image:loc>${escapeHtmlAttr(u.image)}</image:loc>\n      <image:title>${escapeHtmlAttr(u.imageTitle || 'AIScanner')}</image:title>\n    </image:image>`
          : '';
        return `  <url>\n    <loc>${escapeHtmlAttr(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>${imgBlock}\n  </url>`;
      }),
      '</urlset>',
    ].join('\n');

    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/xml').send(xml);
  });

  // Prevent search engines from indexing raw API endpoints
  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  // API routes
  app.use('/api/v1', routes);

  // Always serve uploaded share snapshots from server/public/uploads
  const uploadsDir = path.resolve(__dirname, '../public/uploads');
  app.use(
    '/uploads',
    express.static(uploadsDir, {
      maxAge: '30d',
    })
  );

  // Serve frontend static build if present (e.g. on cPanel or single-dyno production)
  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  const localDistPath = path.resolve(__dirname, '../public');
  const targetDist = fs.existsSync(clientDistPath) ? clientDistPath : fs.existsSync(localDistPath) ? localDistPath : null;
  if (targetDist) {
    app.use(
      express.static(targetDist, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js') || filePath.endsWith('pwa-capture.js')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
            if (filePath.endsWith('sw.js')) {
              res.setHeader('Service-Worker-Allowed', '/');
            }
          } else if (filePath.endsWith('site.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`) || filePath.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(png|jpg|jpeg|webp|svg|ico|webmanifest)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=86400');
          }
        },
      })
    );
    app.get('*', async (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/health')) {
        return next();
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');

      const indexPath = path.join(targetDist, 'index.html');
      try {
        const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
        const host = (req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
        const origin = host ? `${proto}://${host}` : String(config.frontendUrl || '').replace(/\/+$/, '');
        const cleanPath = req.path === '/' ? '/' : req.path.replace(/\/+$/, '');
        const canonicalUrl = origin ? `${origin}${cleanPath}` : cleanPath;
        const googleVerification = config.seo?.googleSiteVerification || '';
        const bingVerification = config.seo?.bingSiteVerification || '';

        const isPrivateRoute = /^\/(dashboard|admin|login|register|forgot-password|reset-password|verify-email|404)(\/|$)/i.test(cleanPath);
        if (isPrivateRoute) {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        }

        const featureMatch = cleanPath.match(/^\/feature\/([a-z0-9-]+)$/i);
        const chartShareMatch = cleanPath.match(/^\/share\/chart\/([A-Za-z0-9_-]+)$/);
        const rawHtml = fs.readFileSync(indexPath, 'utf8');

        if (featureMatch) {
          const slug = featureMatch[1].toLowerCase();
          const meta = FEATURE_OG_CATALOG[slug] || {
            title: 'AIScanner — Plateforme IA de Trading, Orderflow & Backtesting ×15',
            description:
              'Explorez le graphique interactif, Backtesting & Replay ×15, Orderbook, Heatmap, Footprint, Volume Profile et l’analyse IA sur AIScanner.',
            image: '/og-backtesting.png',
          };
          const html = injectOpenGraphMeta(rawHtml, {
            title: meta.title,
            description: meta.description,
            image: toAbsoluteUrl(meta.image, origin),
            url: canonicalUrl,
            imageAlt: meta.title,
            googleVerification,
            bingVerification,
            breadcrumbs: origin
              ? [
                  { name: 'Accueil', url: `${origin}/` },
                  { name: 'Outils Trading IA', url: `${origin}/tools` },
                  { name: meta.title, url: canonicalUrl },
                ]
              : null,
          });
          return res.type('html').send(html);
        }

        if (chartShareMatch) {
          const shareId = chartShareMatch[1];
          let sharedDoc = null;
          if (mongoose.connection.readyState === 1) {
            try {
              sharedDoc = await SharedChart.findOne({ shareId }).lean();
            } catch (dbErr) {
              logger.warn(`SharedChart OG lookup failed for ${shareId}: ${dbErr.message}`);
            }
          }
          const drawingsCount = Array.isArray(sharedDoc?.drawings) ? sharedDoc.drawings.length : 0;
          const title = sharedDoc
            ? `${sharedDoc.symbol} (${String(sharedDoc.timeframe || '1h').toUpperCase()}) — Analyse partagée par ${sharedDoc.authorName || 'Trader AIScanner'}`
            : 'AIScanner — Analyse Graphique Partagée';
          const description = sharedDoc
            ? `Consultez l’analyse graphique complète de ${sharedDoc.symbol} (${String(sharedDoc.timeframe || '1h').toUpperCase()}) avec ${drawingsCount} tracé${drawingsCount > 1 ? 's' : ''} interactif${drawingsCount > 1 ? 's' : ''} sur AIScanner.`
            : 'Cliquez pour ouvrir cette analyse graphique interactive et le Backtesting & Replay ×15 sur AIScanner.';
          const image = toAbsoluteUrl(sharedDoc?.imageUrl || '/og-backtesting.png', origin);
          const html = injectOpenGraphMeta(rawHtml, {
            title,
            description,
            image,
            url: canonicalUrl,
            imageAlt: title,
            googleVerification,
            bingVerification,
          });
          return res.type('html').send(html);
        }

        const routeSeo = PUBLIC_ROUTE_SEO[cleanPath] || PUBLIC_ROUTE_SEO['/'];
        const html = injectOpenGraphMeta(rawHtml, {
          title: isPrivateRoute ? 'AIScanner — Espace Utilisateur' : routeSeo.title,
          description: routeSeo.description,
          image: toAbsoluteUrl(routeSeo.image, origin),
          url: canonicalUrl,
          imageAlt: routeSeo.title,
          robots: isPrivateRoute
            ? 'noindex, nofollow'
            : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
          googleVerification,
          bingVerification,
          breadcrumbs:
            !isPrivateRoute && cleanPath !== '/' && origin
              ? [
                  { name: 'Accueil', url: `${origin}/` },
                  { name: routeSeo.breadcrumbName || routeSeo.title, url: canonicalUrl },
                ]
              : null,
        });
        return res.type('html').send(html);
      } catch (ogErr) {
        logger.warn(`OG meta injection skipped: ${ogErr.message}`);
      }

      return res.sendFile(indexPath);
    });
  }

  // 404 + error handling (must be last)
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

export default createApp;
