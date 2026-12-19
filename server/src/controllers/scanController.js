import { asyncHandler, ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/response.js';
import Analysis from '../models/Analysis.js';
import { uploadImage, deleteImage } from '../services/uploadService.js';
import { run as runPipeline } from '../services/analysis-engine/pipeline.js';
import { isVisionConfigured } from '../services/vision/index.js';
import { logScan } from '../services/logService.js';
import logger from '../config/logger.js';
import config from '../config/index.js';

/**
 * POST /scan
 * The core endpoint. Flow:
 *  1. Verify the user has scan credits (business rule enforced up-front).
 *  2. Upload the image to Cloudinary.
 *  3. Create a pending Analysis record.
 *  4. Run the Computer-Vision pipeline (perception → technical → decision →
 *     explanation + overlay), parse it, and update the record.
 *  5. Decrement the user's scan credit only on success.
 *
 * Credits are consumed only after a successful analysis, so a failed AI call
 * never costs the user a scan.
 */
export const scanChart = asyncHandler(async (req, res) => {
  const user = req.user;

  if (!user.canScan()) {
    throw ApiError.forbidden(
      (typeof user.isFreePlan === 'function' && user.isFreePlan())
        ? 'Vous avez atteint la limite de 10 scans du Plan Gratuit. Passez à un plan payant pour continuer à scanner en illimité.'
        : 'Vous ne disposez plus de crédits de scan. Veuillez renouveler ou mettre à niveau votre abonnement.'
    );
  }

  // Guard: never run a mock analysis in production. A fabricated result (the
  // mock always returns "EURUSD") for a real user's chart is worse than a
  // clear error. Checked before upload so we don't waste a Cloudinary call.
  if (config.isProduction && !isVisionConfigured()) {
    throw ApiError.serviceUnavailable(
      "L'analyse IA n'est pas configurée sur le serveur (aucune clé de vision valide). " +
      "Configurez une clé OpenAI, Claude ou Gemini avant de scanner."
    );
  }

  // 1. Upload image
  const { url, publicId } = await uploadImage(req.file.buffer, user._id.toString());

  // Extract strategy from request body or fall back to user's saved strategy & trading plan
  const reqStrategy = req.body.strategy || '';
  const saveStrategy = req.body.saveStrategy === true || req.body.saveStrategy === 'true';
  const savedStrategyParts = [
    user.preferences?.customStrategyName ? `Nom de la stratégie : ${user.preferences.customStrategyName}` : '',
    user.preferences?.customStrategy || '',
    user.preferences?.customTradingPlan ? `Plan de trading : ${user.preferences.customTradingPlan}` : '',
    `Ratio R:R requis : 1:${user.preferences?.minRiskReward || 3}`,
  ].filter(Boolean);
  const effectiveStrategy = reqStrategy.trim()
    ? `${reqStrategy.trim()}\nRatio R:R requis : 1:${user.preferences?.minRiskReward || 3}`
    : savedStrategyParts.join('\n');

  // If requested, persist strategy to user's profile preferences
  if (saveStrategy && reqStrategy.trim()) {
    user.preferences = user.preferences || {};
    user.preferences.customStrategy = reqStrategy.trim();
    user.preferences.favoriteStrategy = 'custom';
    await user.save();
  }

  // 2. Create pending record
  const analysis = await Analysis.create({
    userId: user._id,
    imageUrl: url,
    imagePublicId: publicId,
    customStrategy: effectiveStrategy,
    status: 'pending',
  });

  // Asynchronous mode (?async=1): reply immediately (202) and run the long AI +
  // market pipeline in the background. The client polls GET /analyses/:id until
  // status is 'completed' or 'failed'. This keeps every HTTP request short so a
  // reverse proxy (cPanel / LiteSpeed / Passenger) can never cut a long-lived
  // connection, which the browser would otherwise report as "Network Error".
  const wantsAsync = ['1', 'true'].includes(String(req.query.async || '').toLowerCase());
  if (wantsAsync) {
    runScanJob({ user, analysis, url, publicId, effectiveStrategy }).catch((err) =>
      logger.error(`Background scan crashed for user ${user._id}: ${err.message}`)
    );
    return sendSuccess(res, {
      statusCode: 202,
      message: 'Scan started.',
      data: { analysis: { _id: analysis._id, status: 'pending' } },
    });
  }

  try {
    // 3. Run the Computer-Vision pipeline (Engine 1→2→3→4 + overlay). This also
    //    connects to the live market feed for the perceived symbol + timeframe.
    const { analysis: result, meta, market } = await runPipeline({
      imageUrl: url,
      customStrategy: effectiveStrategy,
    });

    // 4. Persist result
    Object.assign(analysis, result, meta, { customStrategy: effectiveStrategy, status: 'completed' });
    await analysis.save();

    // 5. Consume a credit (only on success)
    await user.useScan();

    await logScan('scan_completed', {
      message: `Scan completed: ${result.symbol} ${result.decision}`,
      userId: user._id,
      metadata: { analysisId: analysis._id, provider: meta.aiProvider, decision: result.decision },
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Chart analyzed successfully.',
      data: {
        analysis,
        scansRemaining: user.subscription.scansRemaining,
        // Live market snapshot (candles + quote) for the real-time chart. Not
        // persisted on the Analysis (kept lean); the client re-fetches it on
        // demand via GET /market/snapshot. null when the pair was unresolved.
        market: market
          ? {
              symbol: market.symbol,
              market: market.market,
              marketLabel: market.marketLabel,
              timeframe: market.timeframe,
              quote: market.quote,
              candles: market.candles,
              source: market.source,
              isRealData: market.isRealData,
              note: market.note ?? null,
            }
          : null,
      },
    });
  } catch (err) {
    // Mark record failed; keep it for debugging/history but don't charge a credit.
    analysis.status = 'failed';
    analysis.error = err.message;
    await analysis.save();

    // Best-effort cleanup of the uploaded image on failure.
    await deleteImage(publicId);

    logger.error(`Scan failed for user ${user._id}: ${err.message}`);
    await logScan('scan_failed', {
      message: err.message,
      userId: user._id,
      metadata: { analysisId: analysis._id },
      level: 'error',
    });

    throw ApiError.internal('Chart analysis failed. Please try again. You have not been charged a scan.');
  }
});


/**
 * Background worker for async scans. Mirrors the synchronous flow: the credit
 * is consumed only on success and a failed run is recorded on the Analysis so
 * the polling client can show the error without charging the user.
 */
const runScanJob = async ({ user, analysis, url, publicId, effectiveStrategy }) => {
  try {
    const { analysis: result, meta } = await runPipeline({
      imageUrl: url,
      customStrategy: effectiveStrategy,
    });

    Object.assign(analysis, result, meta, { customStrategy: effectiveStrategy, status: 'completed' });
    await analysis.save();
    await user.useScan();

    await logScan('scan_completed', {
      message: `Scan completed: ${result.symbol} ${result.decision}`,
      userId: user._id,
      metadata: { analysisId: analysis._id, provider: meta.aiProvider, decision: result.decision },
    });
  } catch (err) {
    analysis.status = 'failed';
    analysis.error = err.message;
    await analysis.save().catch(() => {});
    await deleteImage(publicId).catch(() => {});

    logger.error(`Scan failed for user ${user._id}: ${err.message}`);
    await logScan('scan_failed', {
      message: err.message,
      userId: user._id,
      metadata: { analysisId: analysis._id },
      level: 'error',
    }).catch(() => {});
  }
};