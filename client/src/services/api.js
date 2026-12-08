import axios from 'axios';

/**
 * Central axios instance.
 * Uses relative `/api/v1` by default so requests go through:
 *  - Vite dev proxy in local development (`localhost:3000` -> `127.0.0.1:5000`)
 *  - Vercel Edge Rewrites in production (`vercel.json` -> `aiscanner-id5q.onrender.com`)
 * Routing through Vercel's same-origin proxy avoids ISP TLS resets
 * (`net::ERR_CONNECTION_RESET`) on direct `*.onrender.com` connections.
 */
const rawBase = (import.meta.env.VITE_API_URL || '').trim();
const cleanBaseUrl = rawBase.replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');

const api = axios.create({
  baseURL: '/api/v1',
  timeout: 120000,
});

const TOKEN_KEY = 'acs_access_token';
const REFRESH_KEY = 'acs_refresh_token';

export const tokenStore = {
  getAccess: () => localStorage.getItem(TOKEN_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
  set: (access, refresh) => {
    if (access) localStorage.setItem(TOKEN_KEY, access);
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
  },
  clear: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

api.interceptors.request.use((config) => {
  const token = tokenStore.getAccess();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  const activeLang = localStorage.getItem('acs_lang') || 'fr';
  config.headers['x-language'] = activeLang;
  return config;
});

let isRefreshing = false;
let pendingQueue = [];

const flushQueue = (error, token = null) => {
  pendingQueue.forEach((p) => (error ? p.reject(error) : p.resolve(token)));
  pendingQueue = [];
};

api.interceptors.response.use(
  async (res) => {
    // If a static host without Vercel rewrites returns index.html for /api/v1/*,
    // transparently retry against VITE_API_URL if configured.
    if (
      typeof res.data === 'string' &&
      res.data.toLowerCase().includes('<!doctype html>') &&
      cleanBaseUrl &&
      !res.config._directRetried
    ) {
      res.config._directRetried = true;
      res.config.baseURL = `${cleanBaseUrl}/api/v1`;
      return api(res.config);
    }
    return res;
  },
  async (error) => {
    const original = error.config || {};
    const status = error.response?.status;

    // Attempt a single token refresh on 401 (but never for the refresh call itself or login).
    if (
      status === 401 &&
      !original._retry &&
      !original.url?.includes('/auth/refresh') &&
      !original.url?.includes('/auth/login')
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          pendingQueue.push({ resolve, reject });
        }).then((token) => {
          original.headers.Authorization = `Bearer ${token}`;
          return api(original);
        });
      }

      original._retry = true;
      isRefreshing = true;
      const refreshToken = tokenStore.getRefresh();

      if (!refreshToken) {
        tokenStore.clear();
        isRefreshing = false;
        return Promise.reject(error);
      }

      try {
        const { data } = await axios.post('/api/v1/auth/refresh', { refreshToken });
        const newToken = data.data.accessToken;
        tokenStore.set(newToken);
        flushQueue(null, newToken);
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      } catch (err) {
        flushQueue(err, null);
        tokenStore.clear();
        window.location.href = '/login';
        return Promise.reject(err);
      } finally {
        isRefreshing = false;
      }
    }

    // Auto-retry up to 2 times on transient network drop or gateway error (502/503/504).
    // Only for idempotent requests: re-sending a POST (scan/upload/order) could
    // duplicate an analysis or a trade, so those are never replayed automatically.
    const method = String(original.method || 'get').toLowerCase();
    const isIdempotent = ['get', 'head', 'options'].includes(method);
    const retryCount = original._netRetryCount || 0;
    if (isIdempotent && retryCount < 2 && (!error.response || [502, 503, 504].includes(status))) {
      original._netRetryCount = retryCount + 1;
      await new Promise((r) => setTimeout(r, retryCount === 0 ? 1200 : 2500));
      return api(original);
    }

    return Promise.reject(error);
  }
);

/** Normalizes an axios error into a human-readable message. */
export const getErrorMessage = (error) => {
  if (error.code === 'ECONNABORTED' || error.message?.toLowerCase().includes('timeout')) {
    return "Délai d'attente dépassé. L'analyse prend un peu plus de temps que prévu : veuillez réessayer.";
  }

  if (
    typeof error.response?.data === 'string' &&
    error.response.data.toLowerCase().includes('<!doctype html>')
  ) {
    return "Le serveur a renvoyé une page HTML au lieu de la réponse API. Rechargez la page puis réessayez.";
  }

  if (error.response?.status === 413) {
    return "L'image envoyée est trop volumineuse pour le serveur. Essayez avec une capture plus légère.";
  }

  if (!error.response && error.message === 'Network Error') {
    const isLocal =
      typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
    if (isLocal) {
      return 'Impossible de joindre le serveur backend local. Vérifiez qu’il est bien démarré sur le port 5000.';
    }
    return "Connexion au serveur momentanément interrompue. Vérifiez votre connexion internet, puis réessayez. Si le problème persiste avec une capture d’écran volumineuse, utilisez une image plus légère.";
  }
  return error.response?.data?.message || error.message || 'Une erreur est survenue. Veuillez réessayer.';
};

export default api;
