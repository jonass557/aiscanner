import { BaseBrokerAdapter } from './BaseBrokerAdapter.js';
import logger from '../../../config/logger.js';
import appConfig from '../../../config/index.js';

const DERIV_API_V1_BASE = 'https://api.derivws.com/trading/v1';
const DERIV_LEGACY_WS_ENDPOINTS = [
  'wss://ws.derivws.com/websockets/v3',
  'wss://green.derivws.com/websockets/v3',
];

const DERIV_SYMBOL_MAP = {
  'Volatility 75 Index': 'R_75',
  'Volatility 100 Index': 'R_100',
  'Volatility 50 Index': 'R_50',
  'Volatility 25 Index': 'R_25',
  'Volatility 10 Index': 'R_10',
  'Boom 1000 Index': 'BOOM1000',
  'Crash 1000 Index': 'CRASH1000',
  'Boom 500 Index': 'BOOM500',
  'Crash 500 Index': 'CRASH500',
  'Boom 300 Index': 'BOOM300',
  'Crash 300 Index': 'CRASH300',
  'Step Index': 'STP_1',
};

/**
 * Official Deriv API Adapter.
 *
 * Supports:
 * - Modern Deriv Personal Access Tokens (`pat_...`) via Deriv Trading API v1 REST + OTP WebSockets
 *   (`https://api.derivws.com/trading/v1/options/accounts` + `POST .../otp`)
 * - Legacy Deriv API tokens via `wss://ws.derivws.com/websockets/v3`
 * - Automatic detection of Demo vs Real accounts, balance, currency, and scopes
 */
export class DerivBrokerAdapter extends BaseBrokerAdapter {
  constructor() {
    super('deriv');
  }

  _isPatToken(token) {
    return String(token || '').trim().startsWith('pat_');
  }

  _resolveAppId(account) {
    return String(
      account?.appId ||
      appConfig.brokers?.deriv?.appId ||
      process.env.DERIV_APP_ID ||
      '35abxETTpVErJ5gtPy1IL'
    ).trim();
  }

  /**
   * Perform an authenticated HTTPS REST request against Deriv Trading API v1.
   */
  async _sendDerivRest(path, { token, appId, method = 'GET', body = null, timeoutMs = 12000 } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers = {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      };
      if (appId) headers['Deriv-App-ID'] = appId;
      if (body != null) headers['Content-Type'] = 'application/json';

      const res = await fetch(`${DERIV_API_V1_BASE}${path}`, {
        method,
        headers,
        body: body != null ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      const rawText = await res.text();
      let json = null;
      try {
        json = rawText ? JSON.parse(rawText) : null;
      } catch {
        json = null;
      }

      if (!res.ok) {
        const msg =
          json?.error?.message ||
          json?.message ||
          (typeof rawText === 'string' && rawText.trim() ? rawText.trim().slice(0, 220) : '') ||
          `HTTP ${res.status}`;
        const err = new Error(msg);
        err.statusCode = res.status;
        err.rawText = rawText;
        throw err;
      }

      return json;
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error(`Délai d'attente dépassé (${timeoutMs}ms) lors de la connexion à l'API Deriv.`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Perform a single request/response round-trip over a Deriv WebSocket URL.
   */
  async _sendWsRoundTrip(wsUrl, requestPayload, timeoutMs = 12000) {
    if (typeof WebSocket === 'undefined') {
      throw new Error('WebSocket natif indisponible dans cette version de Node.js (utilisez Node 22+ ou un jeton PAT).');
    }

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      let timer = null;
      let settled = false;

      const cleanup = () => {
        if (timer) clearTimeout(timer);
        try {
          if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
            ws.close();
          }
        } catch {}
      };

      const fail = (message) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(message));
      };

      timer = setTimeout(() => {
        fail(`Délai d'attente dépassé (timeout ${timeoutMs}ms) lors de la communication WebSocket avec Deriv.`);
      }, timeoutMs);

      ws.onopen = () => {
        try {
          ws.send(JSON.stringify(requestPayload));
        } catch (err) {
          fail(`Échec d'envoi de la requête Deriv: ${err.message}`);
        }
      };

      ws.onmessage = (event) => {
        if (settled) return;
        settled = true;
        cleanup();
        try {
          const data = JSON.parse(event.data);
          if (data.error) {
            reject(new Error(data.error.message || "Erreur retournée par l'API Deriv"));
          } else {
            resolve(data);
          }
        } catch (err) {
          reject(new Error(`Réponse Deriv invalide: ${err.message}`));
        }
      };

      ws.onerror = (err) => {
        fail(`Connexion WebSocket Deriv impossible (${err?.message || 'réseau/Cloudflare'}).`);
      };
    });
  }

  /**
   * Validate a modern Personal Access Token (`pat_...`) against Deriv Trading API v1.
   */
  async _validatePatToken(account, token) {
    const appId = this._resolveAppId(account);
    if (!appId) {
      return {
        success: false,
        canRead: false,
        canTrade: false,
        permissions: [],
        error:
          "Votre jeton commence par 'pat_' et nécessite un Deriv App ID. Rendez-vous sur developers.deriv.com, créez une application de type PAT, copiez son App ID et collez-le dans le champ 'Deriv App ID' (ou configurez DERIV_APP_ID sur le serveur).",
      };
    }

    let accountsPayload;
    try {
      accountsPayload = await this._sendDerivRest('/options/accounts', {
        token,
        appId,
        method: 'GET',
      });
    } catch (err) {
      const lower = String(err.message || '').toLowerCase();
      if (err.statusCode === 401 && lower.includes('invalid application')) {
        return {
          success: false,
          canRead: false,
          canTrade: false,
          permissions: [],
          error:
            `Deriv App ID "${appId}" invalide ou incompatible avec ce jeton PAT. Vérifiez sur developers.deriv.com que votre application est bien de type PAT (et non Legacy/OAuth).`,
        };
      }
      if (err.statusCode === 401) {
        return {
          success: false,
          canRead: false,
          canTrade: false,
          permissions: [],
          error: `Jeton PAT Deriv refusé (401) : ${err.message}. Vérifiez le jeton et la sélection Démo/Réel.`,
        };
      }
      if (err.statusCode === 403) {
        return {
          success: false,
          canRead: true,
          canTrade: false,
          permissions: ['read'],
          error:
            "Le jeton PAT Deriv ne possède pas la permission 'trade'. Cochez 'Read' et 'Trade' lors de la création du jeton sur Deriv.",
        };
      }
      throw err;
    }

    const list = Array.isArray(accountsPayload?.data)
      ? accountsPayload.data
      : Array.isArray(accountsPayload?.accounts)
      ? accountsPayload.accounts
      : Array.isArray(accountsPayload)
      ? accountsPayload
      : [];

    if (!list.length) {
      return {
        success: false,
        canRead: false,
        canTrade: false,
        permissions: [],
        error:
          "Aucun compte Options / Deriv Trader actif trouvé pour ce jeton. Assurez-vous d'avoir basculé sur Démo ou Réel sur Deriv avant de créer le jeton.",
      };
    }

    const requestedId =
      account.accountId && !['DEFAULT', 'ACCOUNT-1'].includes(account.accountId)
        ? account.accountId
        : null;
    const desiredType = account.accountType === 'real' ? 'real' : 'demo';

    const chosen =
      (requestedId && list.find((a) => String(a.account_id || a.loginid) === requestedId)) ||
      list.find((a) => String(a.account_type || (a.is_virtual ? 'demo' : 'real')).toLowerCase() === desiredType) ||
      list[0];

    const resolvedAccountId = String(chosen.account_id || chosen.loginid || requestedId || 'DERIV-ACCOUNT');
    const resolvedType =
      String(chosen.account_type || (chosen.is_virtual ? 'demo' : 'real')).toLowerCase() === 'real'
        ? 'real'
        : 'demo';

    // Verify OTP issuance confirms live Trade/WebSocket authority AND fetch real-time balance
    let canTrade = false;
    let liveBalance = chosen.balance != null ? Number(chosen.balance) : null;
    let liveCurrency = chosen.currency ? String(chosen.currency).toUpperCase() : null;
    try {
      const otpRes = await this._sendDerivRest(`/options/accounts/${encodeURIComponent(resolvedAccountId)}/otp`, {
        token,
        appId,
        method: 'POST',
        body: {},
      });
      const wsUrl = otpRes?.websocket_url || otpRes?.data?.websocket_url;
      if (wsUrl) {
        canTrade = true;
        try {
          const balRes = await this._sendWsRoundTrip(wsUrl, { balance: 1 }, 6000);
          if (balRes?.balance && balRes.balance.balance != null) {
            const parsedBal = Number(balRes.balance.balance);
            if (Number.isFinite(parsedBal)) liveBalance = parsedBal;
            if (balRes.balance.currency) liveCurrency = String(balRes.balance.currency).toUpperCase();
          }
        } catch (balErr) {
          logger.warn(`Deriv WS live balance lookup warning for ${resolvedAccountId}: ${balErr.message}`);
        }
      }
    } catch (otpErr) {
      logger.warn(`Deriv PAT OTP check warning for ${resolvedAccountId}: ${otpErr.message}`);
    }

    const finalBalance = Number.isFinite(liveBalance) ? liveBalance : 0;

    return {
      success: true,
      canRead: true,
      canTrade,
      permissions: canTrade ? ['read', 'trade'] : ['read'],
      accountId: resolvedAccountId,
      appId,
      currency: liveCurrency || 'USD',
      balance: finalBalance,
      equity: finalBalance,
      accountType: resolvedType,
    };
  }

  /**
   * Authorize token (PAT v1 or Legacy v3) and verify real permission scopes.
   */
  async validatePermissions(account) {
    const token = String(
      typeof account.getToken === 'function' ? account.getToken() : account.token || ''
    ).trim();
    if (!token) {
      return {
        success: false,
        canRead: false,
        canTrade: false,
        permissions: [],
        error: 'Jeton API Deriv manquant ou vide.',
      };
    }

    try {
      if (this._isPatToken(token)) {
        return await this._validatePatToken(account, token);
      }

      const appId = this._resolveAppId(account) || '1089';
      let response = null;
      let lastErr = null;
      for (const baseWs of DERIV_LEGACY_WS_ENDPOINTS) {
        try {
          response = await this._sendWsRoundTrip(`${baseWs}?app_id=${encodeURIComponent(appId)}`, {
            authorize: token,
          });
          if (response?.authorize) break;
        } catch (err) {
          lastErr = err;
        }
      }

      const auth = response?.authorize;
      if (!auth) {
        throw lastErr || new Error("Échec d'autorisation Deriv : réponse vide.");
      }

      const scopes = Array.isArray(auth.scopes) ? auth.scopes : ['read'];
      return {
        success: true,
        canRead: scopes.includes('read'),
        canTrade: scopes.includes('trade'),
        permissions: scopes,
        accountId: auth.loginid || account.accountId,
        appId,
        currency: auth.currency || 'USD',
        balance: Number(auth.balance || 0),
        equity: Number(auth.balance || 0),
        accountType: auth.is_virtual ? 'demo' : 'real',
        email: auth.email,
      };
    } catch (err) {
      logger.warn(`Deriv validation failed for account ${account.accountId}: ${err.message}`);
      return {
        success: false,
        canRead: false,
        canTrade: false,
        permissions: [],
        error: err.message,
      };
    }
  }

  /**
   * Fetch live account balance.
   */
  async getAccountSnapshot(account) {
    const val = await this.validatePermissions(account);
    if (!val.success) {
      throw new Error(val.error || 'Impossible de récupérer le solde Deriv');
    }
    return {
      balance: val.balance,
      equity: val.equity,
      currency: val.currency,
      accountType: val.accountType,
    };
  }

  /**
   * Execute trade order on Deriv (PAT v1 OTP WebSocket or Legacy v3 WebSocket).
   */
  async executeOrder(account, orderRequest) {
    const token = String(
      typeof account.getToken === 'function' ? account.getToken() : account.token || ''
    ).trim();
    if (!token) {
      throw new Error('Token Deriv manquant');
    }

    if (!account.isTradeAuthorized) {
      throw new Error(
        'Le compte Deriv connecté ne possède que les droits en LECTURE SEULE. Pour autoriser le passage d\'ordres, veuillez reconnecter un jeton avec la permission "trade".'
      );
    }

    const derivSymbol = DERIV_SYMBOL_MAP[orderRequest.symbol] || orderRequest.symbol;

    try {
      const buyRequest = {
        buy: 1,
        price: orderRequest.volume,
        parameters: {
          amount: orderRequest.volume,
          basis: 'stake',
          contract_type: orderRequest.direction === 'BUY' ? 'MULTUP' : 'MULTDOWN',
          currency: account.currency || 'USD',
          symbol: derivSymbol,
          ...(orderRequest.stopLoss || orderRequest.takeProfit
            ? {
                limit_order: {
                  ...(orderRequest.stopLoss
                    ? { stop_loss: Math.abs(orderRequest.requestedPrice - orderRequest.stopLoss) }
                    : {}),
                  ...(orderRequest.takeProfit
                    ? { take_profit: Math.abs(orderRequest.takeProfit - orderRequest.requestedPrice) }
                    : {}),
                },
              }
            : {}),
        },
        passthrough: { idempotencyKey: orderRequest.idempotencyKey },
      };

      let buyRes = null;
      const appId = this._resolveAppId(account);

      if (this._isPatToken(token)) {
        if (!appId) {
          throw new Error('Deriv App ID manquant pour exécuter un ordre via jeton PAT.');
        }
        const otpRes = await this._sendDerivRest(
          `/options/accounts/${encodeURIComponent(account.accountId)}/otp`,
          { token, appId, method: 'POST', body: {} }
        );
        const wsUrl = otpRes?.websocket_url || otpRes?.data?.websocket_url;
        if (!wsUrl) {
          throw new Error("Deriv n'a pas renvoyé d'URL WebSocket OTP pour ce compte.");
        }
        buyRes = await this._sendWsRoundTrip(wsUrl, buyRequest);
      } else {
        const wsAppId = appId || '1089';
        const authRes = await this._sendWsRoundTrip(
          `${DERIV_LEGACY_WS_ENDPOINTS[0]}?app_id=${encodeURIComponent(wsAppId)}`,
          { authorize: token }
        );
        if (!authRes?.authorize?.scopes?.includes('trade')) {
          throw new Error("Le token Deriv actif n'a pas la permission d'exécution (trade scope manquant).");
        }
        buyRes = await this._sendWsRoundTrip(
          `${DERIV_LEGACY_WS_ENDPOINTS[0]}?app_id=${encodeURIComponent(wsAppId)}`,
          buyRequest
        );
      }

      const receipt = buyRes?.buy;
      if (!receipt || !receipt.contract_id) {
        throw new Error("Réponse d'achat Deriv incomplète");
      }

      const executionPrice = Number(receipt.ask_price || orderRequest.requestedPrice);
      const slippage = Number((executionPrice - orderRequest.requestedPrice).toFixed(4));

      return {
        success: true,
        brokerOrderId: String(receipt.transaction_id || receipt.contract_id),
        brokerPositionId: String(receipt.contract_id),
        executionPrice,
        status: 'FILLED',
        slippage,
        fees: 0,
        rawResponse: receipt,
      };
    } catch (err) {
      logger.error(`Deriv execution failed for ${orderRequest.symbol}: ${err.message}`);
      return {
        success: false,
        brokerOrderId: null,
        executionPrice: null,
        status: 'REJECTED',
        slippage: 0,
        fees: 0,
        error: err.message,
      };
    }
  }

  supportsBrokerSideSlTp() {
    return true;
  }
}
