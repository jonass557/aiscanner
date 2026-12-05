import { BaseProvider } from './BaseProvider.js';
import logger from '../../config/logger.js';

/**
 * Google Gemini multimodal provider — latest generation (3.5 Flash-Lite, 3.6 Flash, 3.8 Flash & Gemini 4).
 *
 * Uses `gemini-3.8-flash` as the default primary model and respects the admin-selected
 * model directly without routing to deprecated 2.x/legacy models.
 * Automatically fails over on 404/429/503/timeout within TOTAL_BUDGET_MS.
 */

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';

export const RECENT_GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
];

const DEPRECATED_GEMINI_RE = /^gemini-(?:1\.|2\.|flash-latest|flash-lite-latest|pro-latest)/i;

export const normalizeGeminiModel = (model) => {
  const clean = String(model || '').trim();
  if (!clean || DEPRECATED_GEMINI_RE.test(clean)) return DEFAULT_GEMINI_MODEL;
  return clean;
};

// Ordered fallback chain of recent supported Google Gemini API models
const FALLBACK_CHAIN = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
];

const ATTEMPT_TIMEOUT_MS = 20000; // 20s per model attempt
const TOTAL_BUDGET_MS = 50000; // 50s total budget per call (under client 90s timeout)
// All transient or model-specific errors should immediately switch model
const SKIP_STATUS = new Set([400, 404, 408, 429, 500, 502, 503, 504]);

const thinkingBudget = () => {
  const v = process.env.GEMINI_THINKING_BUDGET;
  if (v !== undefined && v !== '' && Number.isFinite(Number(v))) return Number(v);
  // Default to 0 so flash models answer in ~1-3s instead of spending 15-30s thinking and hitting timeout.
  return 0;
};

export class GeminiProvider extends BaseProvider {
  constructor(config) {
    super(config);
    this.name = 'gemini';
    this.apiKey = config?.apiKey;
    this.model = normalizeGeminiModel(config?.model);
  }

  isConfigured() {
    return Boolean(this.apiKey);
  }

  async fetchImageAsBase64(imageUrl) {
    const res = await fetch(imageUrl, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`Failed to fetch image: ${res.status}`);
    const contentType = res.headers.get('content-type') || 'image/png';
    const buffer = Buffer.from(await res.arrayBuffer());
    return { data: buffer.toString('base64'), mimeType: contentType };
  }

  /** One HTTP attempt against one model. Returns { ok, status, json|text }. */
  async attempt(model, body, timeoutMs) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) return { ok: true, status: res.status, json: await res.json() };
    return { ok: false, status: res.status, text: await res.text() };
  }

  /**
   * generateContent with a model chain, per-attempt timeout and a global budget.
   */
  async executeGenerate(body) {
    const primary = normalizeGeminiModel(this.model);
    const chain = [...new Set([primary, ...FALLBACK_CHAIN].filter(Boolean))];
    const startedAt = Date.now();
    let lastError = null;

    const baseConfig = body.generationConfig || {};
    const budgetVal = thinkingBudget();
    // Attach thinkingConfig if configured; if a model rejects thinking parameters, retry without it.
    const bodyWithConfig = budgetVal !== null
      ? { ...body, generationConfig: { ...baseConfig, thinkingConfig: { thinkingBudget: budgetVal } } }
      : body;

    for (const model of chain) {
      const remaining = TOTAL_BUDGET_MS - (Date.now() - startedAt);
      if (remaining < 3000) break;
      const timeoutMs = Math.min(ATTEMPT_TIMEOUT_MS, remaining);

      try {
        let r = await this.attempt(model, bodyWithConfig, timeoutMs);

        // If a model rejects thinkingConfig with 400, retry once without it
        if (!r.ok && r.status === 400 && /thinking/i.test(r.text || '')) {
          r = await this.attempt(model, body, Math.min(ATTEMPT_TIMEOUT_MS, TOTAL_BUDGET_MS - (Date.now() - startedAt)));
        }

        if (r.ok) {
          const text = (r.json.candidates?.[0]?.content?.parts || [])
            .filter((p) => !p.thought)
            .map((p) => p.text || '')
            .join('');
          if (text) {
            if (model !== this.model) logger.info(`Gemini: served by fallback model "${model}".`);
            return text;
          }
          lastError = new Error(`Gemini (${model}) returned an empty response`);
          continue;
        }

        lastError = new Error(`Gemini API error (${r.status}) on ${model}: ${String(r.text).slice(0, 200)}`);
        if (SKIP_STATUS.has(r.status)) {
          logger.warn(`Gemini ${model} → ${r.status}; switching model immediately.`);
          continue;
        }
        // If 401 or 403, key is invalid across all models
        throw lastError;
      } catch (err) {
        if (err.message && (err.message.includes('401') || err.message.includes('403') || err.message.includes('API_KEY_INVALID'))) {
          throw err;
        }
        lastError = err;
        logger.warn(`Gemini ${model} failed (${err.name === 'TimeoutError' ? 'timeout' : err.message}); trying next model in chain.`);
      }
    }

    throw lastError || new Error('Gemini: no model answered within the time budget.');
  }

  async analyze({ imageUrl, systemPrompt, userPrompt }) {
    const { data, mimeType } = await this.fetchImageAsBase64(imageUrl);
    return this.executeGenerate({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [
        { role: 'user', parts: [{ text: userPrompt }, { inline_data: { mime_type: mimeType, data } }] },
      ],
      generationConfig: { temperature: 0.2, maxOutputTokens: 4096, responseMimeType: 'application/json' },
    });
  }

  async analyzeMultiple({ images, systemPrompt, userPrompt }) {
    const imageParts = await Promise.all(
      images.map(async (img) => {
        const { data, mimeType } = await this.fetchImageAsBase64(img.url);
        return [
          { text: `\n--- Chart for timeframe: ${img.label} ---` },
          { inline_data: { mime_type: mimeType, data } },
        ];
      })
    );
    return this.executeGenerate({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }, ...imageParts.flat()] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 4096, responseMimeType: 'application/json' },
    });
  }

  async analyzeData({ systemPrompt, userPrompt }) {
    return this.executeGenerate({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 8192,
        responseMimeType: 'application/json',
      },
    });
  }

  async chat({ systemPrompt, messages }) {
    const contents = messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));
    return this.executeGenerate({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { temperature: 0.4, maxOutputTokens: 2048 },
    });
  }
}

export default GeminiProvider;
