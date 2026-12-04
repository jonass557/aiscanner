/**
 * Shared HTTP retry utility for AI providers.
 *
 * Retries transient errors (503, 429, 500, 502, 504) with exponential backoff.
 * 3 attempts total (initial + 2 retries), delays 1s → 2s → 4s.
 */

const RETRYABLE_STATUS = [429, 500, 502, 503, 504];
const MAX_RETRIES = 2;
const BASE_DELAY_MS = 800;
const DEFAULT_ATTEMPT_TIMEOUT_MS = 20000;

/**
 * Wraps a fetch call with retry logic and a bounded timeout so no provider stalls indefinitely.
 * @param {Function} fetchFn - async function that receives an optional AbortSignal and returns a Response
 * @param {string} providerName - for logging
 * @returns {Promise<Response>}
 */
export const fetchWithRetry = async (fetchFn, providerName = 'AI provider') => {
  let lastError;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await Promise.race([
        fetchFn(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error(`${providerName} request timed out (${DEFAULT_ATTEMPT_TIMEOUT_MS}ms)`)), DEFAULT_ATTEMPT_TIMEOUT_MS)
        ),
      ]);
      if (res.ok || !RETRYABLE_STATUS.includes(res.status)) {
        return res; // success or non-retryable error → return immediately
      }
      // Retryable status → save error and retry
      lastError = new Error(`${providerName} returned ${res.status}: ${await res.text()}`);
      if (attempt < MAX_RETRIES) {
        const delayMs = BASE_DELAY_MS * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    } catch (err) {
      // Network error or fetch rejection → save and retry
      lastError = err;
      if (attempt < MAX_RETRIES) {
        const delayMs = BASE_DELAY_MS * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  // All retries exhausted → throw the last error
  throw lastError;
};
