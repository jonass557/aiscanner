import tls from 'node:tls';
import net from 'node:net';
import crypto from 'node:crypto';
import { BaseBrokerAdapter } from './BaseBrokerAdapter.js';
import logger from '../../../config/logger.js';
import appConfig from '../../../config/index.js';

const DERIV_API_HOST = 'https://api.derivws.com';
const DERIV_API_V1_BASE = `${DERIV_API_HOST}/trading/v1`;
const DERIV_LEGACY_WS_ENDPOINTS = [
  'wss://ws.derivws.com/websockets/v3',
  'wss://green.derivws.com/websockets/v3',
];

const DERIV_SYMBOL_MAP = {
  'Volatility 75 Index': 'R_75',
  VOLATILITY75: 'R_75',
  V75: 'R_75',
  'Volatility 100 Index': 'R_100',
  VOLATILITY100: 'R_100',
  V100: 'R_100',
  'Volatility 50 Index': 'R_50',
  VOLATILITY50: 'R_50',
  V50: 'R_50',
  'Volatility 25 Index': 'R_25',
  VOLATILITY25: 'R_25',
  V25: 'R_25',
  'Volatility 10 Index': 'R_10',
  VOLATILITY10: 'R_10',
  V10: 'R_10',
  'Boom 1000 Index': 'BOOM1000',
  'Crash 1000 Index': 'CRASH1000',
  'Boom 500 Index': 'BOOM500',
  'Crash 500 Index': 'CRASH500',
  'Boom 300 Index': 'BOOM300',
  'Crash 300 Index': 'CRASH300',
  'Step Index': 'stpRNG',
  EURUSD: 'frxEURUSD',
  GBPUSD: 'frxGBPUSD',
  USDJPY: 'frxUSDJPY',
  EURJPY: 'frxEURJPY',
  GBPJPY: 'frxGBPJPY',
  AUDUSD: 'frxAUDUSD',
  USDCAD: 'frxUSDCAD',
  USDCHF: 'frxUSDCHF',
  NZDUSD: 'frxNZDUSD',
  XAUUSD: 'frxXAUUSD',
  GOLD: 'frxXAUUSD',
  BTCUSD: 'cryBTCUSD',
  BTCUSDT: 'cryBTCUSD',
  ETHUSD: 'cryETHUSD',
  ETHUSDT: 'cryETHUSD',
  LTCUSD: 'cryLTCUSD',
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

      const targetUrl = String(path).startsWith('http') ? path : `${DERIV_API_V1_BASE}${path}`;
      const res = await fetch(targetUrl, {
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
   * Zero-dependency RFC 6455 WebSocket client fallback for Node.js < 22 (e.g. cPanel Node 18/20)
   * where global `WebSocket` is unavailable. Uses native `WebSocket` when present.
   */
  _createWsClient(wsUrl) {
    if (typeof globalThis.WebSocket !== 'undefined') {
      return new globalThis.WebSocket(wsUrl);
    }

    const parsed = new URL(wsUrl);
    const isSecure = parsed.protocol === 'wss:';
    const port = Number(parsed.port || (isSecure ? 443 : 80));
    const host = parsed.hostname;
    const pathAndQuery = `${parsed.pathname || '/'}${parsed.search || ''}`;
    const wsKey = crypto.randomBytes(16).toString('base64');

    const client = {
      readyState: 0, // CONNECTING
      onopen: null,
      onmessage: null,
      onerror: null,
      send: () => {},
      close: () => {},
    };

    const encodeFrame = (opcode, payloadBuf) => {
      const len = payloadBuf.length;
      const mask = crypto.randomBytes(4);
      let header;
      if (len < 126) {
        header = Buffer.alloc(6);
        header[0] = 0x80 | opcode;
        header[1] = 0x80 | len;
        mask.copy(header, 2);
      } else if (len < 65536) {
        header = Buffer.alloc(8);
        header[0] = 0x80 | opcode;
        header[1] = 0x80 | 126;
        header.writeUInt16BE(len, 2);
        mask.copy(header, 4);
      } else {
        header = Buffer.alloc(14);
        header[0] = 0x80 | opcode;
        header[1] = 0x80 | 127;
        header.writeBigUInt64BE(BigInt(len), 2);
        mask.copy(header, 10);
      }
      const masked = Buffer.allocUnsafe(len);
      for (let i = 0; i < len; i++) {
        masked[i] = payloadBuf[i] ^ mask[i & 3];
      }
      return Buffer.concat([header, masked]);
    };

    const socket = isSecure
      ? tls.connect({ host, port, servername: host })
      : net.connect({ host, port });

    let upgraded = false;
    let buffer = Buffer.alloc(0);
    let fragChunks = [];

    client.send = (text) => {
      if (client.readyState !== 1) return;
      const payload = Buffer.from(String(text), 'utf8');
      socket.write(encodeFrame(0x1, payload));
    };

    client.close = () => {
      if (client.readyState >= 2) return;
      client.readyState = 2;
      try {
        if (upgraded && !socket.destroyed) {
          socket.write(encodeFrame(0x8, Buffer.alloc(0)));
        }
      } catch {}
      client.readyState = 3;
      try {
        socket.end();
        const t = setTimeout(() => {
          try {
            if (!socket.destroyed) socket.destroy();
          } catch {}
        }, 150);
        if (typeof t.unref === 'function') t.unref();
      } catch {}
    };

    socket.once('connect', () => {
      const hostHeader = parsed.port ? `${host}:${port}` : host;
      const req = [
        `GET ${pathAndQuery} HTTP/1.1`,
        `Host: ${hostHeader}`,
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Key: ${wsKey}`,
        'Sec-WebSocket-Version: 13',
        'Origin: https://app.deriv.com',
        'User-Agent: AIScanner/1.0',
        '',
        '',
      ].join('\r\n');
      socket.write(req);
    });

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);

      if (!upgraded) {
        const hdrEnd = buffer.indexOf('\r\n\r\n');
        if (hdrEnd === -1) return;
        const head = buffer.subarray(0, hdrEnd).toString('latin1');
        buffer = buffer.subarray(hdrEnd + 4);
        if (!/^HTTP\/1\.[01]\s+101\b/i.test(head)) {
          client.readyState = 3;
          socket.destroy();
          client.onerror?.(new Error(`Handshake WebSocket refusé (${head.split('\r\n')[0]})`));
          return;
        }
        upgraded = true;
        client.readyState = 1;
        client.onopen?.();
      }

      while (buffer.length >= 2) {
        const b0 = buffer[0];
        const b1 = buffer[1];
        const fin = (b0 & 0x80) !== 0;
        const opcode = b0 & 0x0f;
        const isMasked = (b1 & 0x80) !== 0;
        let payloadLen = b1 & 0x7f;
        let offset = 2;

        if (payloadLen === 126) {
          if (buffer.length < 4) return;
          payloadLen = buffer.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (buffer.length < 10) return;
          const bigLen = buffer.readBigUInt64BE(2);
          payloadLen = Number(bigLen);
          offset = 10;
        }

        const maskBytes = isMasked ? 4 : 0;
        if (buffer.length < offset + maskBytes + payloadLen) return;

        let payload = buffer.subarray(offset + maskBytes, offset + maskBytes + payloadLen);
        if (isMasked) {
          const m = buffer.subarray(offset, offset + 4);
          const unmasked = Buffer.allocUnsafe(payloadLen);
          for (let i = 0; i < payloadLen; i++) unmasked[i] = payload[i] ^ m[i & 3];
          payload = unmasked;
        }
        buffer = buffer.subarray(offset + maskBytes + payloadLen);

        if (opcode === 0x8) {
          client.close();
          return;
        }
        if (opcode === 0x9) {
          try {
            socket.write(encodeFrame(0xA, payload));
          } catch {}
          continue;
        }
        if (opcode === 0xA) continue;

        if (opcode === 0x1 || opcode === 0x2 || opcode === 0x0) {
          fragChunks.push(Buffer.from(payload));
          if (fin) {
            const full = Buffer.concat(fragChunks);
            fragChunks = [];
            client.onmessage?.({ data: full.toString('utf8') });
          }
        }
      }
    });

    socket.on('error', (err) => {
      if (client.readyState < 3) {
        client.readyState = 3;
        client.onerror?.(err);
      }
    });

    return client;
  }

  /**
   * Perform a single request/response round-trip over a Deriv WebSocket URL.
   * When expectedMsgType is specified, ignores unrelated initial/system frames.
   */
  async _sendWsRoundTrip(wsUrl, requestPayload, timeoutMs = 12000, expectedMsgType = null) {
    return new Promise((resolve, reject) => {
      const ws = this._createWsClient(wsUrl);
      let timer = null;
      let settled = false;

      const cleanup = () => {
        if (timer) clearTimeout(timer);
        try {
          if (ws.readyState === 1 || ws.readyState === 0) {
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
        try {
          const data = JSON.parse(event.data);
          if (data.error) {
            settled = true;
            cleanup();
            reject(new Error(data.error.message || "Erreur retournée par l'API Deriv"));
            return;
          }
          if (expectedMsgType && data.msg_type && data.msg_type !== expectedMsgType && !data[expectedMsgType]) {
            // Skip unrelated initial/ping frames while waiting for target response
            return;
          }
          settled = true;
          cleanup();
          resolve(data);
        } catch (err) {
          settled = true;
          cleanup();
          reject(new Error(`Réponse Deriv invalide: ${err.message}`));
        }
      };

      ws.onerror = (err) => {
        fail(`Connexion WebSocket Deriv impossible (${err?.message || 'réseau/Cloudflare'}).`);
      };
    });
  }

  _resolveDerivSymbol(symbol) {
    const raw = String(symbol || '').trim();
    if (DERIV_SYMBOL_MAP[raw]) return DERIV_SYMBOL_MAP[raw];
    const clean = raw.replace('/', '').toUpperCase();
    return DERIV_SYMBOL_MAP[clean] || raw;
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
      let str = raw.trim();
      // Support European decimal comma (e.g. "0,27") when no dot is present
      if (str.includes(',') && !str.includes('.')) {
        str = str.replace(',', '.');
      }
      const cleaned = str.replace(/[^0-9.-]+/g, '');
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
        raw.converted_balance,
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

  _extractOtpWsUrl(otpRes, accountType = 'demo') {
    const direct =
      otpRes?.data?.url ||
      otpRes?.data?.websocket_url ||
      otpRes?.data?.ws_url ||
      otpRes?.url ||
      otpRes?.websocket_url ||
      otpRes?.ws_url;
    if (direct) return String(direct);
    const rawOtp = otpRes?.data?.otp || otpRes?.otp;
    if (rawOtp) {
      const segment = String(accountType || '').toLowerCase() === 'real' ? 'real' : 'demo';
      return `${DERIV_API_V1_BASE.replace(/^https:/i, 'wss:')}/options/ws/${segment}?otp=${encodeURIComponent(String(rawOtp))}`;
    }
    return null;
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
      const wsUrl = this._extractOtpWsUrl(otpRes, accType);
      if (wsUrl) {
        canTrade = true;
        try {
          const balRes = await this._sendWsRoundTrip(wsUrl, { balance: 1 }, 6000, 'balance');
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
   * Optional fallback lookup against Deriv Wallet API v1 for Real accounts whose
   * funds remain inside a unified Deriv Wallet (e.g., $0.27 USD fiat wallet).
   */
  async _fetchWalletBalances({ token, appId }) {
    try {
      const payload = await this._sendDerivRest(`${DERIV_API_HOST}/wallet/v1/wallets`, {
        token,
        appId,
        method: 'GET',
        timeoutMs: 6000,
      });
      const wallets = Array.isArray(payload?.wallets)
        ? payload.wallets
        : Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload)
        ? payload
        : [];
      return wallets
        .map((w) => ({
          walletId: String(w.wallet_id || w.id || ''),
          currency: w.currency ? String(w.currency).toUpperCase() : 'USD',
          balance: this._extractNumericBalance(w.balance ?? w.converted_balance ?? w),
          isDefault: Boolean(w.is_default),
          status: String(w.status || 'active').toLowerCase(),
        }))
        .filter((w) => w.balance != null && w.status !== 'disabled');
    } catch {
      return [];
    }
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

    // If any Real Options account still reads 0, check Deriv unified Wallets (e.g. $0.27 in USD Wallet)
    const zeroRealAccounts = resolvedAccounts.filter((a) => a.accountType === 'real' && Number(a.balance || 0) === 0);
    if (zeroRealAccounts.length > 0) {
      const wallets = await this._fetchWalletBalances({ token, appId });
      for (const realAcc of zeroRealAccounts) {
        const cur = String(realAcc.currency || 'USD').toUpperCase();
        const matchingWallet =
          wallets.find((w) => w.currency === cur && Number(w.balance || 0) > 0) ||
          wallets.find((w) => w.isDefault && Number(w.balance || 0) > 0);
        if (matchingWallet && Number(matchingWallet.balance) > 0) {
          realAcc.balance = Number(matchingWallet.balance);
          realAcc.equity = Number(matchingWallet.balance);
        }
      }
    }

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
      canTrade: val.canTrade,
      permissions: val.permissions,
    };
  }

  /**
   * Execute an authenticated request over either PAT OTP WebSocket or Legacy v3 WebSocket.
   */
  async _sendAuthenticatedWsRequest(account, requestPayload, expectedMsgType, timeoutMs = 12000) {
    const token = String(
      typeof account.getToken === 'function' ? account.getToken() : account.token || ''
    ).trim();
    if (!token) {
      throw new Error('Token Deriv manquant');
    }

    const appId = this._resolveAppId(account);

    if (this._isPatToken(token)) {
      if (!appId) {
        throw new Error('Deriv App ID manquant pour communiquer avec Deriv via jeton PAT.');
      }
      const otpRes = await this._sendDerivRest(
        `/options/accounts/${encodeURIComponent(account.accountId)}/otp`,
        { token, appId, method: 'POST', body: {} }
      );
      const wsUrl = this._extractOtpWsUrl(otpRes, account.accountType);
      if (!wsUrl) {
        throw new Error("Deriv n'a pas renvoyé d'URL WebSocket OTP pour ce compte.");
      }
      return this._sendWsRoundTrip(wsUrl, requestPayload, timeoutMs, expectedMsgType);
    }

    // Legacy v3 WebSocket requires authorize -> command on the SAME persistent socket
    const wsAppId = appId || '1089';

    return new Promise((resolve, reject) => {
      const ws = this._createWsClient(`${DERIV_LEGACY_WS_ENDPOINTS[0]}?app_id=${encodeURIComponent(wsAppId)}`);
      let authorized = false;
      let settled = false;
      let timer = null;

      const cleanup = () => {
        if (timer) clearTimeout(timer);
        try {
          if (ws.readyState === 1 || ws.readyState === 0) {
            ws.close();
          }
        } catch {}
      };

      const fail = (msg) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(msg));
      };

      timer = setTimeout(() => {
        fail(`Délai d'attente dépassé (${timeoutMs}ms) sur Deriv WebSocket.`);
      }, timeoutMs);

      ws.onopen = () => {
        ws.send(JSON.stringify({ authorize: token }));
      };

      ws.onmessage = (event) => {
        if (settled) return;
        try {
          const data = JSON.parse(event.data);
          if (data.error) {
            fail(data.error.message || "Erreur retournée par l'API Deriv");
            return;
          }
          if (!authorized && (data.msg_type === 'authorize' || data.authorize)) {
            authorized = true;
            if (expectedMsgType === 'buy' && !data.authorize?.scopes?.includes('trade')) {
              fail("Le token Deriv actif n'a pas la permission d'exécution (trade scope manquant).");
              return;
            }
            ws.send(JSON.stringify(requestPayload));
            return;
          }
          if (expectedMsgType && data.msg_type && data.msg_type !== expectedMsgType && !data[expectedMsgType]) {
            return;
          }
          settled = true;
          cleanup();
          resolve(data);
        } catch (err) {
          fail(`Réponse Deriv invalide: ${err.message}`);
        }
      };

      ws.onerror = (err) => {
        fail(`Connexion WebSocket Deriv impossible (${err?.message || 'réseau/Cloudflare'}).`);
      };
    });
  }

  /**
   * Execute trade order immediately on Deriv (PAT v1 OTP WebSocket or Legacy v3 WebSocket).
   */
  async executeOrder(account, orderRequest) {
    if (!account.isTradeAuthorized) {
      throw new Error(
        'Le compte Deriv connecté ne possède que les droits en LECTURE SEULE. Pour autoriser le passage d\'ordres, veuillez reconnecter un jeton avec la permission "trade".'
      );
    }

    const derivSymbol = this._resolveDerivSymbol(orderRequest.symbol);
    const rawVol = Number(orderRequest.volume || 1);
    const rawRisk = Number(orderRequest.riskAmount || 0);
    // Deriv Multipliers require stake >= 1 USD (Forex lot sizes like 0.01 are converted via riskAmount or min $1)
    let stakeAmount = rawVol >= 1 ? rawVol : Math.max(1, rawRisk > 0 ? rawRisk : rawVol * 100);
    const availBalance = Number(account.balance || 0);
    if (availBalance >= 1 && stakeAmount > availBalance) {
      stakeAmount = Math.max(1, Number((availBalance * 0.9).toFixed(2)));
    }
    stakeAmount = Number(stakeAmount.toFixed(2));

    const multiplier = derivSymbol.startsWith('cry') ? 50 : 100;
    const limitOrder = {};
    if (orderRequest.stopLoss && orderRequest.requestedPrice) {
      const slUsd = Math.max(0.5, Math.min(stakeAmount, Number((stakeAmount * 0.8).toFixed(2))));
      if (slUsd >= 0.1) limitOrder.stop_loss = slUsd;
    }
    if (orderRequest.takeProfit && orderRequest.requestedPrice && orderRequest.stopLoss) {
      const slDist = Math.abs(orderRequest.requestedPrice - orderRequest.stopLoss);
      const tpDist = Math.abs(orderRequest.takeProfit - orderRequest.requestedPrice);
      const rrRatio = slDist > 0 ? Math.max(1, tpDist / slDist) : 2;
      const tpUsd = Number((Math.max(0.5, stakeAmount * Math.min(rrRatio, 10))).toFixed(2));
      if (tpUsd >= 0.1) limitOrder.take_profit = tpUsd;
    }

    try {
      const buyRequest = {
        buy: 1,
        price: stakeAmount,
        parameters: {
          amount: stakeAmount,
          basis: 'stake',
          contract_type: orderRequest.direction === 'BUY' ? 'MULTUP' : 'MULTDOWN',
          currency: account.currency || 'USD',
          symbol: derivSymbol,
          multiplier,
          ...(Object.keys(limitOrder).length > 0 ? { limit_order: limitOrder } : {}),
        },
        passthrough: { idempotencyKey: orderRequest.idempotencyKey },
      };

      const buyRes = await this._sendAuthenticatedWsRequest(account, buyRequest, 'buy');
      const receipt = buyRes?.buy;
      if (!receipt || !receipt.contract_id) {
        throw new Error("Réponse d'achat Deriv incomplète");
      }

      const executionPrice = Number(receipt.entry_spot || receipt.ask_price || orderRequest.requestedPrice);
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
      logger.error(`Deriv execution failed for ${orderRequest.symbol} (${derivSymbol}): ${err.message}`);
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
   * Fetch live profit / current spot of an open Deriv contract (`proposal_open_contract`).
   */
  async getOpenContractSnapshot(account, contractId) {
    const numericId = Number(contractId);
    if (!Number.isFinite(numericId) || numericId <= 0) return null;

    const res = await this._sendAuthenticatedWsRequest(
      account,
      { proposal_open_contract: 1, contract_id: numericId },
      'proposal_open_contract',
      5000
    );
    const poc = res?.proposal_open_contract;
    if (!poc) return null;

    return {
      contractId: String(poc.contract_id || contractId),
      profit: this._extractNumericBalance(poc.profit) ?? 0,
      currentSpot: poc.current_spot != null ? Number(poc.current_spot) : null,
      entrySpot: poc.entry_tick != null ? Number(poc.entry_tick) : (poc.entry_spot != null ? Number(poc.entry_spot) : null),
      isSold: Boolean(poc.is_sold || poc.status === 'sold'),
      status: poc.status || 'open',
      sellPrice: this._extractNumericBalance(poc.sell_price ?? poc.bid_price) ?? null,
    };
  }

  /**
   * Close an open Deriv contract immediately at current market price (`{ sell: contractId, price: 0 }`).
   */
  async closePosition(account, contractId) {
    const numericId = Number(contractId);
    if (!Number.isFinite(numericId) || numericId <= 0) {
      throw new Error('Identifiant de contrat Deriv invalide pour la clôture.');
    }

    const res = await this._sendAuthenticatedWsRequest(
      account,
      { sell: numericId, price: 0 },
      'sell',
      10000
    );
    const sell = res?.sell;
    if (!sell) {
      throw new Error("Deriv n'a pas confirmé la clôture du contrat.");
    }

    const soldFor = this._extractNumericBalance(sell.sold_for);
    const balanceAfter = this._extractNumericBalance(sell.balance_after);
    const profit = this._extractNumericBalance(sell.profit);

    return {
      success: true,
      brokerOrderId: String(sell.transaction_id || numericId),
      soldPrice: soldFor,
      realizedPnL: profit,
      balanceAfter,
      rawResponse: sell,
    };
  }

  supportsBrokerSideSlTp() {
    return true;
  }
}
