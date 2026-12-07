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
   * Extract a finite numeric balance from primitive, string, or nested Deriv payload objects.
   */
  _extractNumericBalance(raw) {
    if (raw == null || raw === '') return null;
    if (typeof raw === 'number') {
      return Number.isFinite(raw) ? raw : null;
    }
    if (typeof raw === 'string') {
      const cleaned = raw.replace(/[^0-9.-]+/g, '');
      if (!cleaned) return null;
      const num = Number(cleaned);
      return Number.isFinite(num) ? num : null;
    }
    if (typeof raw === 'object') {
      const candidates = [
        raw.balance,
        raw.amount,
        raw.available_balance,
        raw.availableBalance,
        raw.available,
        raw.cash_balance,
        raw.cashBalance,
        raw.cash,
        raw.equity,
        raw.total?.amount,
        raw.total?.balance,
      ];
      for (const candidate of candidates) {
        const parsed = this._extractNumericBalance(candidate);
        if (parsed != null) return parsed;
      }
    }
    return null;
  }

  /**
   * Parse WebSocket `{ balance: 1 }` / `{ balance: 1, account: 'all' }` payload safely.
   */
  _parseWsBalancePayload(balRes, preferredAccountId) {
    const accountsMap = {};
    const rawAccounts = balRes?.balance?.accounts;
    if (rawAccounts && typeof rawAccounts === 'object') {
      for (const [accKey, accInfo] of Object.entries(rawAccounts)) {
        const parsed = this._extractNumericBalance(accInfo);
        if (parsed != null) {
          accountsMap[String(accKey)] = {
            balance: parsed,
            currency: accInfo?.currency ? String(accInfo.currency).toUpperCase() : null,
            type: accInfo?.type || (accInfo?.demo_account ? 'demo' : null),
          };
        }
      }
    }

    let balance = null;
    let currency = balRes?.balance?.currency ? String(balRes.balance.currency).toUpperCase() : null;

    if (preferredAccountId && accountsMap[String(preferredAccountId)]) {
      balance = accountsMap[String(preferredAccountId)].balance;
      currency = accountsMap[String(preferredAccountId)].currency || currency;
    }

    if (balance == null) {
      balance = this._extractNumericBalance(balRes?.balance);
    }

    if (balance == null) {
      const acctValues = Object.values(accountsMap);
      if (acctValues.length === 1) {
        balance = acctValues[0].balance;
        currency = acctValues[0].currency || currency;
      }
    }

    return { balance, currency, accountsMap };
  }

  /**
   * Inspect a single Deriv PAT Options account: issue OTP and query live WebSocket balance.
   */
  async _inspectPatAccount(item, { token, appId, preferredId = null }) {
    const accId = String(item.account_id || item.loginid || preferredId || 'DERIV-ACCOUNT');
    const accType =
      String(item.account_type || (item.is_virtual || item.demo_account ? 'demo' : 'real')).toLowerCase() === 'real'
        ? 'real'
        : 'demo';

    let canTrade = false;
    let liveBalance = this._extractNumericBalance(item);
    let liveCurrency = item.currency ? String(item.currency).toUpperCase() : null;
    let accountsMap = {};

    try {
      const otpRes = await this._sendDerivRest(`/options/accounts/${encodeURIComponent(accId)}/otp`, {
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
          const parsedWs = this._parseWsBalancePayload(balRes, accId);
          if (parsedWs.balance != null) liveBalance = parsedWs.balance;
          if (parsedWs.currency) liveCurrency = parsedWs.currency;
          accountsMap = parsedWs.accountsMap || {};
        } catch (balErr) {
          logger.warn(`Deriv WS live balance lookup warning for ${accId}: ${balErr.message}`);
        }
      }
    } catch (otpErr) {
      logger.warn(`Deriv PAT OTP check warning for ${accId}: ${otpErr.message}`);
    }

    const finalBalance = Number.isFinite(liveBalance) ? liveBalance : 0;

    return {
      accountId: accId,
      appId,
      accountType: accType,
      currency: liveCurrency || 'USD',
      balance: finalBalance,
      equity: finalBalance,
      canRead: true,
      canTrade,
      permissions: canTrade ? ['read', 'trade'] : ['read'],
      status: item.status || (item.is_disabled ? 'disabled' : 'active'),
      accountsMap,
    };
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
          "Votre jeton commence par 'pat_' et nécessite un Deriv App ID. Configurez-le dans Paramètres Administrateur > IA & Paiements (ou DERIV_APP_ID sur le serveur).",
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
        ? String(account.accountId)
        : null;
    const desiredType = account.accountType === 'real' ? 'real' : 'demo';

    // Filter out explicitly disabled accounts only when active accounts exist
    const activeList = list.filter((a) => !a.is_disabled && String(a.status || 'active').toLowerCase() !== 'disabled');
    const candidateList = activeList.length > 0 ? activeList : list;

    // Deduplicate by account_id and inspect all discovered Deriv accounts (Demo & Real)
    const uniqueCandidates = [];
    const seenIds = new Set();
    for (const item of candidateList) {
      const id = String(item.account_id || item.loginid || '');
      if (id && seenIds.has(id)) continue;
      if (id) seenIds.add(id);
      uniqueCandidates.push(item);
    }

    // When refreshing a specific saved accountId, inspect only that account; otherwise inspect up to 6 discovered accounts
    const requestedMatch = requestedId
      ? uniqueCandidates.find((item) => String(item.account_id || item.loginid || '') === requestedId)
      : null;
    const toInspect = requestedMatch ? [requestedMatch] : uniqueCandidates.slice(0, 6);
    const inspectedRaw = await Promise.all(
      toInspect.map((item) => this._inspectPatAccount(item, { token, appId, preferredId: requestedId }))
    );

    const resolvedAccounts = inspectedRaw.map(({ accountsMap: _accountsMap, status: _status, ...clean }) => clean);

    // Pick primary account:
    // 1) Exact requested accountId (e.g. during getAccountSnapshot refresh for a saved account)
    // 2) Account matching desiredType (preferring highest balance > 0 if multiple wallets exist)
    // 3) First inspected account
    const matchingByType = resolvedAccounts
      .filter((a) => a.accountType === desiredType)
      .sort((a, b) => Number(b.balance || 0) - Number(a.balance || 0));

    const chosen =
      (requestedId && resolvedAccounts.find((a) => a.accountId === requestedId)) ||
      matchingByType[0] ||
      resolvedAccounts[0];

    return {
      success: true,
      canRead: chosen.canRead,
      canTrade: chosen.canTrade,
      permissions: chosen.permissions,
      accountId: chosen.accountId,
      appId,
      currency: chosen.currency || 'USD',
      balance: chosen.balance,
      equity: chosen.equity,
      accountType: chosen.accountType,
      accounts: resolvedAccounts,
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
      const canRead = scopes.includes('read');
      const canTrade = scopes.includes('trade');
      const authLoginId = String(auth.loginid || account.accountId || '');
      const authBalance = this._extractNumericBalance(auth.balance) ?? 0;

      // Also check legacy account_list & balance.accounts to expose both Demo and Real balances if accessible
      let allBalancesMap = {};
      if (Array.isArray(auth.account_list) && auth.account_list.length > 1) {
        try {
          const balRes = await this._sendWsRoundTrip(
            `${DERIV_LEGACY_WS_ENDPOINTS[0]}?app_id=${encodeURIComponent(appId)}`,
            { balance: 1, account: 'all' },
            5000
          );
          allBalancesMap = this._parseWsBalancePayload(balRes, authLoginId).accountsMap || {};
        } catch {}
      }

      const rawAccountList = Array.isArray(auth.account_list) && auth.account_list.length > 0
        ? auth.account_list.filter((a) => !a.is_disabled)
        : [{ loginid: authLoginId, currency: auth.currency, is_virtual: auth.is_virtual, balance: authBalance }];

      const resolvedAccounts = rawAccountList.map((item) => {
        const id = String(item.loginid || authLoginId);
        const isCurrent = id === authLoginId;
        const mapEntry = allBalancesMap[id];
        const bal = isCurrent
          ? authBalance
          : mapEntry?.balance ?? this._extractNumericBalance(item.balance) ?? 0;
        const cur = String(mapEntry?.currency || item.currency || auth.currency || 'USD').toUpperCase();
        return {
          accountId: id,
          appId,
          accountType: item.is_virtual ? 'demo' : 'real',
          currency: cur,
          balance: bal,
          equity: bal,
          canRead,
          canTrade,
          permissions: scopes,
        };
      });

      return {
        success: true,
        canRead,
        canTrade,
        permissions: scopes,
        accountId: authLoginId,
        appId,
        currency: auth.currency || 'USD',
        balance: authBalance,
        equity: authBalance,
        accountType: auth.is_virtual ? 'demo' : 'real',
        email: auth.email,
        accounts: resolvedAccounts,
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
