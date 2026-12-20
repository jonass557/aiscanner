import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import SharedChart from '../models/SharedChart.js';
import { asyncHandler, ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/response.js';
import { isCloudinaryConfigured, uploadImage } from '../services/uploadService.js';
import logger from '../config/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SHARES_UPLOAD_DIR = path.resolve(__dirname, '../../public/uploads/shares');

const MAX_SNAPSHOT_BYTES = 4 * 1024 * 1024; // 4 MB

const parseDataUrlImage = (dataUrl) => {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  if (!buffer.length || buffer.length > MAX_SNAPSHOT_BYTES) return null;
  return { buffer, ext, mime };
};

const saveShareImageLocally = (shareId, buffer, ext) => {
  fs.mkdirSync(SHARES_UPLOAD_DIR, { recursive: true });
  const fileName = `${shareId}.${ext}`;
  const filePath = path.join(SHARES_UPLOAD_DIR, fileName);
  fs.writeFileSync(filePath, buffer);
  return `/uploads/shares/${fileName}`;
};

const resolveRequestOrigin = (req) => {
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = (req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
  if (!host) return '';
  return `${proto}://${host}`;
};

/**
 * POST /api/v1/share/chart
 * Saves the user's current chart setup (symbol, timeframe, drawings, replayTime)
 * plus a rendered snapshot image so social link previews display the real chart analysis.
 */
export const createChartShare = asyncHandler(async (req, res) => {
  const {
    symbol,
    symbolLabel,
    timeframe,
    provider,
    chartType,
    drawings,
    replayTime,
    startDate,
    title,
    snapshotDataUrl,
  } = req.body || {};

  const cleanSymbol = String(symbol || '').trim().slice(0, 60);
  if (!cleanSymbol) {
    throw ApiError.badRequest('Le symbole du graphique est requis pour partager votre analyse.');
  }

  const shareId = crypto.randomBytes(6).toString('base64url');
  const cleanTf = String(timeframe || '1h').trim().slice(0, 20);
  const cleanDrawings = Array.isArray(drawings) ? drawings.slice(0, 150) : [];
  const parsedReplayTime = Number.isFinite(Number(replayTime)) && Number(replayTime) > 0 ? Number(replayTime) : null;

  let imageUrl = '/og-backtesting.png';
  const parsedImg = parseDataUrlImage(snapshotDataUrl);
  if (parsedImg) {
    let uploaded = false;
    if (isCloudinaryConfigured()) {
      try {
        const result = await uploadImage(parsedImg.buffer, 'shared-charts');
        if (result?.url && /^https?:\/\//i.test(result.url)) {
          imageUrl = result.url;
          uploaded = true;
        }
      } catch (err) {
        logger.warn(`Cloudinary upload failed for shared chart ${shareId}, falling back to local file: ${err.message}`);
      }
    }
    if (!uploaded) {
      try {
        imageUrl = saveShareImageLocally(shareId, parsedImg.buffer, parsedImg.ext);
      } catch (err) {
        logger.warn(`Local share image write failed for ${shareId}: ${err.message}`);
      }
    }
  }

  const authorFirst = (req.user?.firstName || '').trim();
  const authorLast = (req.user?.lastName || '').trim();
  const authorName = authorFirst
    ? `${authorFirst}${authorLast ? ` ${authorLast[0].toUpperCase()}.` : ''}`
    : 'Trader AIScanner';

  const cleanTitle =
    String(title || '').trim().slice(0, 180) ||
    `Analyse ${cleanSymbol} (${cleanTf.toUpperCase()}) — AIScanner`;

  const doc = await SharedChart.create({
    shareId,
    symbol: cleanSymbol,
    symbolLabel: String(symbolLabel || cleanSymbol).trim().slice(0, 100),
    timeframe: cleanTf,
    provider: String(provider || 'Pepperstone').trim().slice(0, 60),
    chartType: String(chartType || 'candles').trim().slice(0, 30),
    drawings: cleanDrawings,
    replayTime: parsedReplayTime,
    startDate: String(startDate || '').trim().slice(0, 20),
    title: cleanTitle,
    imageUrl,
    authorName,
    referralCode: req.user?.referralCode || '',
    createdBy: req.user?._id,
  });

  const origin = resolveRequestOrigin(req);
  const sharePath = `/share/chart/${doc.shareId}`;
  const shareUrl = origin ? `${origin}${sharePath}` : sharePath;
  const absoluteImageUrl = /^https?:\/\//i.test(doc.imageUrl)
    ? doc.imageUrl
    : origin
      ? `${origin}${doc.imageUrl}`
      : doc.imageUrl;

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Lien de partage de votre analyse créé avec succès !',
    data: {
      shareId: doc.shareId,
      sharePath,
      shareUrl,
      imageUrl: absoluteImageUrl,
      sharedChart: doc,
    },
  });
});

/**
 * GET /api/v1/share/chart/:shareId  (public)
 * Returns the saved chart setup and all drawn analyses for viewers opening the shared link.
 */
export const getChartShare = asyncHandler(async (req, res) => {
  const shareId = String(req.params.shareId || '').trim();
  if (!shareId) {
    throw ApiError.badRequest('Identifiant de partage manquant.');
  }

  const doc = await SharedChart.findOneAndUpdate(
    { shareId },
    { $inc: { views: 1 } },
    { new: true }
  ).lean();

  if (!doc) {
    throw ApiError.notFound('Cette analyse partagée est introuvable ou a expiré.');
  }

  return sendSuccess(res, {
    data: { sharedChart: doc },
  });
});
