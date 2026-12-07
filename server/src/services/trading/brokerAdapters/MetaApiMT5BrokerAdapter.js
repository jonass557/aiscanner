import crypto from 'crypto';
import { BaseBrokerAdapter } from './BaseBrokerAdapter.js';
import logger from '../../../config/logger.js';
import appConfig from '../../../config/index.js';
import * as settingsService from '../../settings/settingsService.js';

const METAAPI_PROVISIONING_BASE = 'https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai';
const DEFAULT_METAAPI_REGION = 'new-york';

/**
 * MetaApi Cloud Bridge Adapter for MetaTrader 4 & MetaTrader 5 accounts
 * (XM, Exness, Deriv MT5, IC Markets, FBS, OctaFX, etc.).
 */
export class MetaApiMT5BrokerAdapter extends BaseBrokerAdapter {
  constructor() {
    super('metaapi_mt5');
  }

  _resolveMetaApiToken(account) {
    const rawPerAccount = String(
      typeof account?.getToken === 'function' ? account.getToken() : account?.token || ''
    ).trim();
    if (
      rawPerAccount &&
      rawPerAccount !== 'metaapi-managed' &&
      rawPerAccount !== 'paper-sim' &&
      rawPerAccount.length > 20
    ) {
      return rawPerAccount;
    }
    return String(
      settingsService.getValue('brokers.metaapi.token') ||
        appConfig.brokers?.metaapi?.token ||
        process.env.METAAPI_TOKEN ||
        ''
    ).trim();
  }

  _clientBase(region) {
    const safeRegion = String(region || DEFAULT_METAAPI_REGION).trim() || DEFAULT_METAAPI_REGION;
    return `https://mt-client-api-v1.${safeRegion}.agiliumtrade.ai`;
  }

  async _apiFetch(baseUrl, path, { token, method = 'GET', body = null, extraHeaders = {}, timeoutMs = 15000 } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = {
        Accept: 'application/json',
        'auth-token': token,
        ...extraHeaders,
      };
      if (body != null) headers['Content-Type'] = 'application/json';

      const res = await fetch(`${baseUrl}${path}`, {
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
          json?.message ||
          json?.error?.message ||
          (typeof rawText === 'string' && rawText.trim() ? rawText.trim().slice(0, 220) : '') ||
          `HTTP ${res.status}`;
        const err = new Error(msg);
        err.statusCode = res.status;
        err.payload = json;
        throw err;
      }

      return { status: res.status, data: json };
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error(`Délai d'attente dépassé (${timeoutMs}ms) lors de la communication avec MetaApi.`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  _sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async _waitForAccountConnected(metaApiId, token, initialAccount = {}) {
    let current = initialAccount;
    for (let attempt = 0; attempt < 5; attempt++) {
      if (current?.state === 'DEPLOYED' && current?.connectionStatus === 'CONNECTED') {
        return current;
      }
      await this._sleep(1500);
      try {
        const { data } = await this._apiFetch(
          METAAPI_PROVISIONING_BASE,
          `/users/current/accounts/${encodeURIComponent(metaApiId)}`,
          { token, timeoutMs: 8000 }
        );
        if (data) current = data;
      } catch {
        break;
      }
    }
    return current;
  }

  async _fetchAccountInfo(metaApiId, region, token) {
    const { data } = await this._apiFetch(
      this._clientBase(region),
      `/users/current/accounts/${encodeURIComponent(metaApiId)}/account-information`,
      { token, timeoutMs: 10000 }
    );
    return data;
  }

  /**
   * Provision (or reuse) a MetaTrader 4/5 account on MetaApi and verify live connection & trading rights.
   */
  async validatePermissions(account) {
    const token = this._resolveMetaApiToken(account);
    if (!token) {
      return {
        success: false,
        canRead: false,
        canTrade: false,
        permissions: [],
        error:
          "Le bridge MetaApi MT4/MT5 n'est pas encore configuré par l'administrateur. Ajoutez le token MetaApi dans Paramètres Administrateur > IA & Paiements.",
      };
    }

    const login = String(account.accountId || '').trim();
    const server = String(account.brokerServer || account.server || '').trim();
    const password = String(
      typeof account.getSecret === 'function' ? account.getSecret() : account.secret || account.password || ''
    ).trim();
    const platform = String(account.brokerPlatform || account.platform || 'mt5').toLowerCase() === 'mt4' ? 'mt4' : 'mt5';

    if (!login || ['DEFAULT', 'ACCOUNT-1'].includes(login)) {
      return {
        success: false,
        canRead: false,
        canTrade: false,
        permissions: [],
        error: 'Le Login MT4 / MT5 (numéro de compte courtier) est obligatoire.',
      };
    }
    if (!server) {
      return {
        success: false,
        canRead: false,
        canTrade: false,
        permissions: [],
        error: 'Le nom exact du serveur courtier (ex: XMGlobal-MT5, Exness-MT5Real) est obligatoire.',
      };
    }

    try {
      let metaAccount = null;

      // 1) Reuse existing MetaApi account ID if stored
      if (account.metaApiAccountId) {
        try {
          const res = await this._apiFetch(
            METAAPI_PROVISIONING_BASE,
            `/users/current/accounts/${encodeURIComponent(account.metaApiAccountId)}`,
            { token }
          );
          metaAccount = res.data;
        } catch (err) {
          if (err.statusCode !== 404) throw err;
        }
      }

      // 2) Or look up an already-provisioned MetaApi account matching login + server
      if (!metaAccount) {
        const listRes = await this._apiFetch(METAAPI_PROVISIONING_BASE, '/users/current/accounts', { token });
        const list = Array.isArray(listRes.data) ? listRes.data : [];
        metaAccount =
          list.find(
            (a) =>
              String(a.login || '').trim() === login &&
              String(a.server || '').trim().toLowerCase() === server.toLowerCase()
          ) || null;
      }

      // 3) Create MetaApi cloud account if not yet provisioned
      if (!metaAccount) {
        if (!password) {
          return {
            success: false,
            canRead: false,
            canTrade: false,
            permissions: [],
            error: 'Le mot de passe de trading MT4 / MT5 est requis pour connecter ce compte.',
          };
        }
        const txId = crypto.randomBytes(16).toString('hex');
        const createRes = await this._apiFetch(METAAPI_PROVISIONING_BASE, '/users/current/accounts', {
          token,
          method: 'POST',
          extraHeaders: { 'transaction-id': txId },
          body: {
            login,
            password,
            name: String(account.accountName || `${server} (${login})`).slice(0, 64),
            server,
            platform,
            magic: 1002026,
            type: 'cloud-g2',
          },
        });
        const createdId = createRes.data?.id || createRes.data?._id;
        if (!createdId) {
          throw new Error('MetaApi n’a pas renvoyé d’identifiant de compte.');
        }
        const detailsRes = await this._apiFetch(
          METAAPI_PROVISIONING_BASE,
          `/users/current/accounts/${encodeURIComponent(createdId)}`,
          { token }
        );
        metaAccount = detailsRes.data || { _id: createdId, state: createRes.data?.state || 'CREATED' };
      }

      const metaApiId = String(metaAccount._id || metaAccount.id);

      // 4) Deploy cloud terminal if not deployed
      if (metaAccount.state !== 'DEPLOYED') {
        await this._apiFetch(
          METAAPI_PROVISIONING_BASE,
          `/users/current/accounts/${encodeURIComponent(metaApiId)}/deploy`,
          { token, method: 'POST', body: {} }
        );
      }

      // 5) Wait briefly for broker handshake and fetch live account-information
      metaAccount = await this._waitForAccountConnected(metaApiId, token, metaAccount);
      const region = String(metaAccount.region || account.metaApiRegion || DEFAULT_METAAPI_REGION);

      if (metaAccount.state === 'DEPLOY_FAILED') {
        return {
          success: false,
          canRead: false,
          canTrade: false,
          permissions: [],
          error: `Échec de déploiement MT4/MT5 sur le serveur "${server}". Vérifiez vos identifiants courtier.`,
        };
      }

      let accInfo = null;
      try {
        accInfo = await this._fetchAccountInfo(metaApiId, region, token);
      } catch (infoErr) {
        if (metaAccount.connectionStatus !== 'CONNECTED') {
          logger.warn(`MetaApi account ${metaApiId} still synchronizing (${metaAccount.connectionStatus}): ${infoErr.message}`);
        } else {
          throw infoErr;
        }
      }

      const numericBalance = accInfo?.balance != null ? Number(accInfo.balance) : 0;
      const numericEquity = accInfo?.equity != null ? Number(accInfo.equity) : numericBalance;
      const tradeAllowed = accInfo ? accInfo.tradeAllowed !== false : true;
      const detectedType =
        accInfo?.type === 'ACCOUNT_TRADE_MODE_REAL'
          ? 'real'
          : accInfo?.type === 'ACCOUNT_TRADE_MODE_DEMO'
          ? 'demo'
          : account.accountType === 'real'
          ? 'real'
          : 'demo';

      return {
        success: true,
        canRead: true,
        canTrade: tradeAllowed,
        permissions: tradeAllowed ? ['read', 'trade'] : ['read'],
        accountId: login,
        metaApiAccountId: metaApiId,
        metaApiRegion: region,
        brokerPlatform: platform,
        brokerServer: server,
        currency: String(accInfo?.currency || account.currency || 'USD').toUpperCase(),
        balance: Number.isFinite(numericBalance) ? numericBalance : 0,
        equity: Number.isFinite(numericEquity) ? numericEquity : 0,
        accountType: detectedType,
      };
    } catch (err) {
      logger.warn(`MetaApi validation failed for ${login}@${server}: ${err.message}`);
      const msg =
        err.statusCode === 401 || err.statusCode === 403
          ? 'Token MetaApi administrateur invalide ou expiré. Contactez l’administrateur.'
          : err.message;
      return {
        success: false,
        canRead: false,
        canTrade: false,
        permissions: [],
        error: msg,
      };
    }
  }

  /**
   * Fetch live balance & equity from MetaApi Client API.
   */
  async getAccountSnapshot(account) {
    const token = this._resolveMetaApiToken(account);
    if (!token || !account.metaApiAccountId) {
      const val = await this.validatePermissions(account);
      if (!val.success) throw new Error(val.error || 'Impossible de récupérer le solde MT4/MT5');
      return {
        balance: val.balance,
        equity: val.equity,
        currency: val.currency,
        accountType: val.accountType,
        canTrade: val.canTrade,
        permissions: val.permissions,
      };
    }

    const region = account.metaApiRegion || DEFAULT_METAAPI_REGION;
    const accInfo = await this._fetchAccountInfo(account.metaApiAccountId, region, token);
    const tradeAllowed = accInfo.tradeAllowed !== false;
    const balance = Number(accInfo.balance ?? 0);
    const equity = Number(accInfo.equity ?? balance);

    return {
      balance: Number.isFinite(balance) ? balance : 0,
      equity: Number.isFinite(equity) ? equity : 0,
      currency: String(accInfo.currency || account.currency || 'USD').toUpperCase(),
      accountType:
        accInfo.type === 'ACCOUNT_TRADE_MODE_REAL'
          ? 'real'
          : accInfo.type === 'ACCOUNT_TRADE_MODE_DEMO'
          ? 'demo'
          : account.accountType || 'demo',
      canTrade: tradeAllowed,
      permissions: tradeAllowed ? ['read', 'trade'] : ['read'],
    };
  }

  /**
   * Inspect an open MT4/MT5 position directly from MetaApi Client API.
   */
  async getOpenContractSnapshot(account, positionId) {
    const token = this._resolveMetaApiToken(account);
    if (!token || !account.metaApiAccountId || !positionId) return null;

    const region = account.metaApiRegion || DEFAULT_METAAPI_REGION;
    const { data } = await this._apiFetch(
      this._clientBase(region),
      `/users/current/accounts/${encodeURIComponent(account.metaApiAccountId)}/positions`,
      { token, timeoutMs: 8000 }
    );
    const list = Array.isArray(data) ? data : [];
    const pos = list.find(
      (p) => String(p.id || '') === String(positionId) || String(p.positionId || '') === String(positionId)
    );
    if (!pos) {
      return {
        contractId: String(positionId),
        profit: null,
        currentSpot: null,
        isSold: true,
        status: 'closed',
      };
    }

    return {
      contractId: String(pos.id || positionId),
      profit: Number(pos.profit ?? pos.unrealizedProfit ?? 0),
      currentSpot: pos.currentPrice != null ? Number(pos.currentPrice) : null,
      entrySpot: pos.openPrice != null ? Number(pos.openPrice) : null,
      isSold: false,
      status: 'open',
    };
  }

  /**
   * Execute instant market trade on MetaTrader 4 / 5 via MetaApi.
   */
  async executeOrder(account, orderRequest) {
    const token = this._resolveMetaApiToken(account);
    if (!token || !account.metaApiAccountId) {
      throw new Error('Compte MT4/MT5 non provisionné sur MetaApi. Reconnectez votre compte.');
    }
    if (!account.isTradeAuthorized) {
      throw new Error(
        'Ce compte MT4/MT5 est en LECTURE SEULE (mot de passe investisseur ou trading désactivé chez le courtier).'
      );
    }

    const region = account.metaApiRegion || DEFAULT_METAAPI_REGION;
    const symbol = String(orderRequest.symbol || '').replace('/', '').trim();
    const volume = Number(Math.max(0.01, Number(orderRequest.volume || 0.01)).toFixed(2));

    const tradePayload = {
      actionType: orderRequest.direction === 'BUY' ? 'ORDER_TYPE_BUY' : 'ORDER_TYPE_SELL',
      symbol,
      volume,
      ...(orderRequest.stopLoss ? { stopLoss: Number(orderRequest.stopLoss) } : {}),
      ...(orderRequest.takeProfit ? { takeProfit: Number(orderRequest.takeProfit) } : {}),
      comment: 'AIScanner',
    };

    try {
      const { data } = await this._apiFetch(
        this._clientBase(region),
        `/users/current/accounts/${encodeURIComponent(account.metaApiAccountId)}/trade`,
        { token, method: 'POST', body: tradePayload, timeoutMs: 15000 }
      );

      if (data?.numericCode != null && data.numericCode !== 10009 && data.stringCode !== 'TRADE_RETCODE_DONE') {
        throw new Error(data.message || data.stringCode || `Erreur MT4/MT5 code ${data.numericCode}`);
      }

      const executionPrice = Number(data?.openPrice || data?.price || orderRequest.requestedPrice);
      const slippage = Number((executionPrice - orderRequest.requestedPrice).toFixed(5));
      const orderId = String(data?.orderId || data?.positionId || `MT-${Date.now()}`);
      const positionId = String(data?.positionId || data?.orderId || orderId);

      return {
        success: true,
        brokerOrderId: orderId,
        brokerPositionId: positionId,
        executionPrice,
        status: 'FILLED',
        slippage,
        fees: 0,
        rawResponse: data,
      };
    } catch (err) {
      logger.error(`MetaApi order execution failed for ${symbol}: ${err.message}`);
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

  /**
   * Immediately close an open MT4/MT5 position at market price before SL/TP.
   */
  async closePosition(account, positionId) {
    const token = this._resolveMetaApiToken(account);
    if (!token || !account.metaApiAccountId) {
      throw new Error('Compte MT4/MT5 non provisionné sur MetaApi.');
    }

    const region = account.metaApiRegion || DEFAULT_METAAPI_REGION;
    const { data } = await this._apiFetch(
      this._clientBase(region),
      `/users/current/accounts/${encodeURIComponent(account.metaApiAccountId)}/trade`,
      {
        token,
        method: 'POST',
        body: {
          actionType: 'POSITION_CLOSE_ID',
          positionId: String(positionId),
        },
        timeoutMs: 15000,
      }
    );

    if (data?.numericCode != null && data.numericCode !== 10009 && data.stringCode !== 'TRADE_RETCODE_DONE') {
      throw new Error(data.message || data.stringCode || 'Échec de clôture MT4/MT5');
    }

    let balanceAfter = null;
    try {
      const info = await this._fetchAccountInfo(account.metaApiAccountId, region, token);
      if (info?.balance != null && Number.isFinite(Number(info.balance))) {
        balanceAfter = Number(info.balance);
      }
    } catch {}

    return {
      success: true,
      brokerOrderId: String(data?.orderId || positionId),
      soldPrice: data?.closePrice != null ? Number(data.closePrice) : null,
      realizedPnL: data?.profit != null ? Number(data.profit) : null,
      balanceAfter,
      rawResponse: data,
    };
  }

  supportsBrokerSideSlTp() {
    return true;
  }
}
