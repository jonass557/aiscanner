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
import { FEATURE_OG_CATALOG, injectOpenGraphMeta, toAbsoluteUrl } from './utils/ogMeta.js';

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

  // Dynamic SEO robots.txt & sitemap.xml for Google / Bing indexing
  app.get('/robots.txt', (req, res) => {
    const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = (req.headers['x-forwarded-host'] || req.get('host') || 'chartscanner.online').split(',')[0].trim();
    const origin = `${proto}://${host}`;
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

    const urls = [
      { loc: `${origin}/`, changefreq: 'daily', priority: '1.0', lastmod: today },
      { loc: `${origin}/tools`, changefreq: 'weekly', priority: '0.9', lastmod: today },
      { loc: `${origin}/plans`, changefreq: 'weekly', priority: '0.9', lastmod: today },
      { loc: `${origin}/register`, changefreq: 'monthly', priority: '0.7', lastmod: today },
      { loc: `${origin}/login`, changefreq: 'monthly', priority: '0.6', lastmod: today },
      ...Object.keys(FEATURE_OG_CATALOG).map((slug) => ({
        loc: `${origin}/feature/${slug}`,
        changefreq: 'weekly',
        priority: slug === 'backtesting' ? '0.95' : '0.85',
        lastmod: today,
      })),
    ];

    if (mongoose.connection.readyState === 1) {
      try {
        const recentShares = await SharedChart.find({})
          .sort({ createdAt: -1 })
          .limit(100)
          .select('shareId updatedAt createdAt')
          .lean();
        for (const s of recentShares) {
          if (!s?.shareId) continue;
          const lm = (s.updatedAt || s.createdAt || new Date()).toISOString().slice(0, 10);
          urls.push({
            loc: `${origin}/share/chart/${s.shareId}`,
            changefreq: 'weekly',
            priority: '0.7',
            lastmod: lm,
          });
        }
      } catch {}
    }

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(
        (u) =>
          `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      ),
      '</urlset>',
    ].join('\n');

    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/xml').send(xml);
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
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`) || filePath.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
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
        const pageUrl = origin ? `${origin}${req.originalUrl}` : req.originalUrl;

        const featureMatch = req.path.match(/^\/feature\/([a-z0-9-]+)\/?$/i);
        const chartShareMatch = req.path.match(/^\/share\/chart\/([A-Za-z0-9_-]+)\/?$/);

        if (featureMatch) {
          const slug = featureMatch[1].toLowerCase();
          const meta = FEATURE_OG_CATALOG[slug] || {
            title: 'AIScanner — Plateforme IA de Trading & Backtesting',
            description:
              'Explorez le graphique interactif, Backtesting & Replay ×8 et l’analyse IA institutionnelle sur AIScanner.',
            image: '/og-backtesting.png',
          };
          const rawHtml = fs.readFileSync(indexPath, 'utf8');
          const html = injectOpenGraphMeta(rawHtml, {
            title: meta.title,
            description: meta.description,
            image: toAbsoluteUrl(meta.image, origin),
            url: pageUrl,
            imageAlt: meta.title,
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
          const rawHtml = fs.readFileSync(indexPath, 'utf8');
          const drawingsCount = Array.isArray(sharedDoc?.drawings) ? sharedDoc.drawings.length : 0;
          const title = sharedDoc
            ? `${sharedDoc.symbol} (${String(sharedDoc.timeframe || '1h').toUpperCase()}) — Analyse partagée par ${sharedDoc.authorName || 'Trader AIScanner'}`
            : 'AIScanner — Analyse Graphique Partagée';
          const description = sharedDoc
            ? `Consultez l’analyse graphique complète de ${sharedDoc.symbol} (${String(sharedDoc.timeframe || '1h').toUpperCase()}) avec ${drawingsCount} tracé${drawingsCount > 1 ? 's' : ''} interactif${drawingsCount > 1 ? 's' : ''} sur AIScanner.`
            : 'Cliquez pour ouvrir cette analyse graphique interactive et le Backtesting & Replay ×8 sur AIScanner.';
          const image = toAbsoluteUrl(sharedDoc?.imageUrl || '/og-backtesting.png', origin);
          const html = injectOpenGraphMeta(rawHtml, {
            title,
            description,
            image,
            url: pageUrl,
            imageAlt: title,
          });
          return res.type('html').send(html);
        }

        // Root / landing fallback also gets absolute og:image URL so WhatsApp/Telegram always renders the chart preview
        if (req.path === '/' || req.path === '/tools' || req.path === '/plans') {
          const rawHtml = fs.readFileSync(indexPath, 'utf8');
          const html = injectOpenGraphMeta(rawHtml, {
            title: 'AIScanner — Backtesting & Replay ×8 + Analyse IA de Graphiques',
            description:
              'Graphiques institutionnels, Order Blocks, FVG, Replay historique ×8 et AI Chart Scanner pour traders Forex, Or & Crypto.',
            image: toAbsoluteUrl('/og-backtesting.png', origin),
            url: pageUrl,
            imageAlt: 'AIScanner Trading Chart & Backtesting Replay',
          });
          return res.type('html').send(html);
        }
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
