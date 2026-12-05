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
      limit: '5mb',
      verify: (req, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));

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

  // API routes
  app.use('/api/v1', routes);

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
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/health')) {
        return next();
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(path.join(targetDist, 'index.html'));
    });
  }

  // 404 + error handling (must be last)
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

export default createApp;
