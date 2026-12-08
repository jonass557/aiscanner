import { describe, it, expect, beforeEach } from '@jest/globals';
import { validateOrderPreFlight } from '../src/services/trading/orderValidationEngine.js';
import { PaperTradingBrokerAdapter } from '../src/services/trading/brokerAdapters/PaperTradingBrokerAdapter.js';
import { DerivBrokerAdapter } from '../src/services/trading/brokerAdapters/DerivBrokerAdapter.js';
import { getBrokerAdapter } from '../src/services/trading/brokerAdapters/BrokerAdapterFactory.js';

describe('AI Managed Trading - Risk & Execution Engine', () => {
  let mockUser;
  let mockAccount;
  let mockConfig;
  let mockOpportunity;
  let mockQuote;

  beforeEach(() => {
    mockUser = {
      _id: '507f1f77bcf86cd799439011',
      name: 'Trader Pro',
    };

    mockAccount = {
      _id: '507f1f77bcf86cd799439022',
      broker: 'paper',
      accountId: 'PAPER-123456',
      accountType: 'paper',
      currency: 'USD',
      balance: 10000,
      equity: 10000,
      connectionStatus: 'connected',
      isTradeAuthorized: true,
      permissions: ['read', 'trade'],
    };

    mockConfig = {
      operatingMode: 'automated',
      isEmergencyStopped: false,
      emergencyStopReason: '',
      maxRiskPerTradePercent: 1.0, // 1%
      maxRiskPerTradeAmount: 100, // $100
      maxDailyLossPercent: 3.0,
      maxDailyLossAmount: 300,
      maxDrawdownPercent: 6.0,
      maxOpenPositions: 2,
      maxOrdersPerDay: 5,
      maxAllowedSlippagePercent: 0.20,
      allowedMarkets: ['forex', 'crypto', 'indices', 'commodities', 'synthetic'],
      allowedSymbols: [],
      explicitAuthorization: {
        confirmed: true,
        confirmedAt: new Date(),
        acknowledgedRisks: true,
      },
      dailyMetrics: {
        date: new Date().toISOString().slice(0, 10),
        realizedLossToday: 0,
        realizedProfitToday: 0,
        ordersExecutedToday: 0,
        peakEquity: 10000,
      },
      isWithinTradingHours: () => true,
      ensureDailyMetricsReset: () => {},
    };

    mockOpportunity = {
      _id: '507f1f77bcf86cd799439033',
      symbol: 'EURUSD',
      market: 'forex',
      direction: 'BUY',
      entry: 1.0850,
      stopLoss: 1.0800, // 50 pips
      takeProfit1: 1.1000, // 150 pips -> 1:3 RR
      status: 'active',
      confidenceScore: 85,
    };

    mockQuote = {
      symbol: 'EURUSD',
      price: 1.0850,
      timestamp: Date.now(),
    };
  });

  describe('13-Point Pre-Order Validation Engine', () => {
    it('passes all 13 checks when trade and risk are completely compliant', async () => {
      const res = await validateOrderPreFlight({
        user: mockUser,
        config: mockConfig,
        account: mockAccount,
        opportunity: mockOpportunity,
        liveQuote: mockQuote,
        executionMode: 'automated',
        idempotencyKey: 'test-key-compliant-1',
      });

      expect(res.pass).toBe(true);
      expect(res.checklist.userAuth).toBe(true);
      expect(res.checklist.modeActive).toBe(true);
      expect(res.checklist.connectionValid).toBe(true);
      expect(res.checklist.freshData).toBe(true);
      expect(res.checklist.notExpired).toBe(true);
      expect(res.checklist.symbolAllowed).toBe(true);
      expect(res.checklist.riskWithinLimit).toBe(true);
      expect(res.checklist.sizeCorrect).toBe(true);
      expect(res.checklist.slTpValid).toBe(true);
      expect(res.checklist.dailyLimitsOk).toBe(true);
      expect(res.checklist.slippageOk).toBe(true);
      expect(res.checklist.brokerConstraintsOk).toBe(true);
      expect(res.sizing.executableVolume).toBeGreaterThan(0);
    });

    it('rejects order immediately if Emergency Kill Switch is active', async () => {
      mockConfig.isEmergencyStopped = true;
      mockConfig.emergencyStopReason = 'Arrêt manuel de secours';

      const res = await validateOrderPreFlight({
        user: mockUser,
        config: mockConfig,
        account: mockAccount,
        opportunity: mockOpportunity,
        liveQuote: mockQuote,
        executionMode: 'automated',
        idempotencyKey: 'test-key-emergency',
      });

      expect(res.pass).toBe(false);
      expect(res.checklist.modeActive).toBe(false);
      expect(res.rejectionReason).toContain('Arrêt d\'urgence');
    });

    it('rejects order if automated mode is inactive in config', async () => {
      mockConfig.operatingMode = 'analysis_only';

      const res = await validateOrderPreFlight({
        user: mockUser,
        config: mockConfig,
        account: mockAccount,
        opportunity: mockOpportunity,
        liveQuote: mockQuote,
        executionMode: 'automated',
        idempotencyKey: 'test-key-mode-off',
      });

      expect(res.pass).toBe(false);
      expect(res.checklist.modeActive).toBe(false);
      expect(res.rejectionReason).toContain('désactivé');
    });

    it('rejects trade if broker token has only read-only permissions', async () => {
      const readOnlyAccount = {
        ...mockAccount,
        accountType: 'real',
        broker: 'deriv',
        isTradeAuthorized: false,
        permissions: ['read'],
      };

      const res = await validateOrderPreFlight({
        user: mockUser,
        config: mockConfig,
        account: readOnlyAccount,
        opportunity: mockOpportunity,
        liveQuote: mockQuote,
        executionMode: 'automated',
        idempotencyKey: 'test-key-readonly',
      });

      expect(res.pass).toBe(false);
      expect(res.checklist.connectionValid).toBe(false);
      expect(res.rejectionReason).toContain('permission "trade" manquante');
    });

    it('rejects order if market price has drifted beyond maximum allowed slippage', async () => {
      // Signal entry was 1.0850, current live price is 1.0900 (0.46% drift > 0.20% max allowed)
      const driftedQuote = {
        symbol: 'EURUSD',
        price: 1.0900,
        timestamp: Date.now(),
      };

      const res = await validateOrderPreFlight({
        user: mockUser,
        config: mockConfig,
        account: mockAccount,
        opportunity: mockOpportunity,
        liveQuote: driftedQuote,
        executionMode: 'automated',
        idempotencyKey: 'test-key-drift',
      });

      expect(res.pass).toBe(false);
      expect(res.checklist.slippageOk).toBe(false);
      expect(res.rejectionReason).toContain('trop dérivé du prix du signal');
    });

    it('rejects order if market data quote is stale (> 5 minutes)', async () => {
      const staleQuote = {
        symbol: 'EURUSD',
        price: 1.0850,
        timestamp: Date.now() - 6 * 60 * 1000, // 6 mins ago
      };

      const res = await validateOrderPreFlight({
        user: mockUser,
        config: mockConfig,
        account: mockAccount,
        opportunity: mockOpportunity,
        liveQuote: staleQuote,
        executionMode: 'automated',
        idempotencyKey: 'test-key-stale',
      });

      expect(res.pass).toBe(false);
      expect(res.checklist.freshData).toBe(false);
      expect(res.rejectionReason).toContain('périmées');
    });

    it('rejects order if daily loss limit would be breached', async () => {
      // Daily loss limit is $300. Realized loss is already $280.
      mockConfig.dailyMetrics.realizedLossToday = 280;
      // Trade risk on $10,000 at 1% is $100 -> 280 + 100 = 380 > 300!
      const res = await validateOrderPreFlight({
        user: mockUser,
        config: mockConfig,
        account: mockAccount,
        opportunity: mockOpportunity,
        liveQuote: mockQuote,
        executionMode: 'automated',
        idempotencyKey: 'test-key-daily-loss',
      });

      expect(res.pass).toBe(false);
      expect(res.checklist.dailyLimitsOk).toBe(false);
      expect(res.rejectionReason).toContain('Limite de perte quotidienne');
    });

    it('rejects order if broker minimum lot produces a risk higher than accepted (RISQUE TROP ÉLEVÉ)', async () => {
      // Boom 1000 min lot is 0.20. Account equity is only $50. Target risk 1% = $0.50.
      const boomOpportunity = {
        symbol: 'Boom 1000 Index',
        market: 'synthetic',
        direction: 'BUY',
        entry: 12500,
        stopLoss: 12400, // 100 points
        status: 'active',
      };
      const smallAccount = {
        ...mockAccount,
        equity: 50,
        balance: 50,
      };

      const res = await validateOrderPreFlight({
        user: mockUser,
        config: mockConfig,
        account: smallAccount,
        opportunity: boomOpportunity,
        liveQuote: { symbol: 'Boom 1000 Index', price: 12500, timestamp: Date.now() },
        executionMode: 'automated',
        idempotencyKey: 'test-key-boom-overflow',
      });

      expect(res.pass).toBe(false);
      expect(res.checklist.sizeCorrect).toBe(false);
      expect(res.rejectionReason).toContain('RISQUE TROP ÉLEVÉ POUR LE VOLUME MINIMAL');
    });
  });

  describe('Broker Adapters & Simulation Engine', () => {
    it('executes simulation order cleanly via PaperTradingBrokerAdapter', async () => {
      const adapter = new PaperTradingBrokerAdapter();
      const res = await adapter.executeOrder(mockAccount, {
        symbol: 'EURUSD',
        direction: 'BUY',
        volume: 0.2,
        requestedPrice: 1.0850,
        stopLoss: 1.0800,
        takeProfit: 1.1000,
        idempotencyKey: 'sim-key-1',
      });

      expect(res.success).toBe(true);
      expect(res.status).toBe('FILLED');
      expect(res.brokerOrderId).toContain('SIM-');
      expect(res.executionPrice).toBeGreaterThan(0);
      expect(res.rawResponse.isPaperTrading).toBe(true);
    });

    it('verifies that MetaTrader MT4/MT5 adapter explains missing MetaApi admin token cleanly', async () => {
      const adapter = getBrokerAdapter('metaapi_mt5');
      const val = await adapter.validatePermissions({
        accountId: '12345678',
        brokerServer: 'XMGlobal-MT5',
        getToken: () => 'metaapi-managed',
        getSecret: () => 'Pass123!',
      });
      expect(val.success).toBe(false);
      expect(val.canTrade).toBe(false);
      expect(val.error).toContain('MetaApi');
    });

    it('refuses trade execution on Deriv adapter when token lacks trade permission', async () => {
      const adapter = new DerivBrokerAdapter();
      const readOnlyDerivAccount = {
        accountId: 'CR999999',
        isTradeAuthorized: false,
        getToken: () => 'read-only-token',
      };

      await expect(
        adapter.executeOrder(readOnlyDerivAccount, {
          symbol: 'Volatility 75 Index',
          direction: 'BUY',
          volume: 0.001,
          requestedPrice: 325000,
          idempotencyKey: 'deriv-key-fail',
        })
      ).rejects.toThrow('LECTURE SEULE');
    });

    it('uses configured global Deriv App ID when user leaves App ID blank, and respects overrides', async () => {
      const adapter = new DerivBrokerAdapter();
      const seenHeaders = [];
      const origFetch = globalThis.fetch;
      globalThis.fetch = async (url, opts) => {
        seenHeaders.push(opts?.headers?.['Deriv-App-ID']);
        if (String(url).endsWith('/options/accounts')) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                data: [{ account_id: 'OPT-DEMO-1', account_type: 'demo', currency: 'USD', balance: '5000.00' }],
              }),
          };
        }
        if (String(url).endsWith('/otp')) {
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ websocket_url: 'wss://api.derivws.com/trading/v1/options/ws/demo?otp=ok' }),
          };
        }
        return { ok: false, status: 404, text: async () => 'not found' };
      };

      try {
        const res = await adapter.validatePermissions({
          accountId: 'ACCOUNT-1',
          appId: '',
          token: 'pat_example123456',
          accountType: 'demo',
        });
        expect(res.success).toBe(true);
        expect(res.appId).toBe('35abxETTpVErJ5gtPy1IL');
        expect(seenHeaders[0]).toBe('35abxETTpVErJ5gtPy1IL');

        const overrideRes = await adapter.validatePermissions({
          accountId: 'ACCOUNT-1',
          appId: 'customApp77',
          token: 'pat_example123456',
          accountType: 'demo',
        });
        expect(overrideRes.appId).toBe('customApp77');
      } finally {
        globalThis.fetch = origFetch;
      }
    });

    it('fetches live real-time Deriv balance via OTP WebSocket { balance: 1 } when REST /options/accounts omits balance', async () => {
      const adapter = new DerivBrokerAdapter();
      const origFetch = globalThis.fetch;
      const origWs = globalThis.WebSocket;
      globalThis.fetch = async (url) => {
        if (String(url).endsWith('/options/accounts')) {
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ data: [{ account_id: 'OPT-REAL-99', account_type: 'real', currency: 'USD' }] }),
          };
        }
        if (String(url).endsWith('/otp')) {
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ websocket_url: 'wss://api.derivws.com/trading/v1/options/ws/real?otp=live123' }),
          };
        }
        return { ok: false, status: 404, text: async () => 'not found' };
      };
      globalThis.WebSocket = class MockWs {
        constructor() {
          this.readyState = 1;
          setTimeout(() => this.onopen?.(), 0);
        }
        send() {
          setTimeout(() => {
            this.onmessage?.({
              data: JSON.stringify({ msg_type: 'balance', balance: { balance: 428.75, currency: 'USD' } }),
            });
          }, 0);
        }
        close() {}
      };
      globalThis.WebSocket.OPEN = 1;
      globalThis.WebSocket.CONNECTING = 0;

      try {
        const res = await adapter.validatePermissions({
          accountId: 'ACCOUNT-1',
          token: 'pat_real123456',
          accountType: 'real',
        });
        expect(res.success).toBe(true);
        expect(res.accountType).toBe('real');
        expect(res.balance).toBe(428.75);
        expect(res.equity).toBe(428.75);
        expect(res.currency).toBe('USD');
      } finally {
        globalThis.fetch = origFetch;
        globalThis.WebSocket = origWs;
      }
    });

    it('authenticates pat_ token cleanly via Deriv v1 REST /options/accounts and /otp', async () => {
      const adapter = new DerivBrokerAdapter();
      const origFetch = globalThis.fetch;
      globalThis.fetch = async (url) => {
        if (String(url).endsWith('/options/accounts')) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                data: [
                  { account_id: 'OPT-DEMO-777', account_type: 'demo', currency: 'USD', balance: '10000.00' },
                ],
              }),
          };
        }
        if (String(url).endsWith('/otp')) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                websocket_url: 'wss://api.derivws.com/trading/v1/options/ws/demo?otp=test123',
              }),
          };
        }
        return { ok: false, status: 404, text: async () => 'not found' };
      };

      try {
        const res = await adapter.validatePermissions({
          accountId: 'ACCOUNT-1',
          appId: '99999',
          token: 'pat_example123456',
          accountType: 'demo',
        });
        expect(res.success).toBe(true);
        expect(res.canRead).toBe(true);
        expect(res.canTrade).toBe(true);
        expect(res.accountId).toBe('OPT-DEMO-777');
        expect(res.accountType).toBe('demo');
        expect(res.balance).toBe(10000);
        expect(res.currency).toBe('USD');
      } finally {
        globalThis.fetch = origFetch;
      }
    });

    it('discovers BOTH Demo ($10,000) and Real ($0.27) accounts from one PAT token and preserves fractional balances', async () => {
      const adapter = new DerivBrokerAdapter();
      const origFetch = globalThis.fetch;
      const origWs = globalThis.WebSocket;
      globalThis.fetch = async (url) => {
        const s = String(url);
        if (s.endsWith('/options/accounts')) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                data: [
                  { account_id: 'OPT-DEMO-10', account_type: 'demo', currency: 'USD', balance: { amount: '10000.00' } },
                  { account_id: 'OPT-REAL-20', account_type: 'real', currency: 'USD', balance: 0 },
                ],
              }),
          };
        }
        if (s.includes('/OPT-DEMO-10/otp')) {
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ websocket_url: 'wss://api.derivws.com/trading/v1/options/ws/demo?otp=d10' }),
          };
        }
        if (s.includes('/OPT-REAL-20/otp')) {
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ websocket_url: 'wss://api.derivws.com/trading/v1/options/ws/real?otp=r20' }),
          };
        }
        return { ok: false, status: 404, text: async () => 'not found' };
      };
      globalThis.WebSocket = class MockMultiWs {
        constructor(wsUrl) {
          this.wsUrl = wsUrl;
          this.readyState = 1;
          setTimeout(() => this.onopen?.(), 0);
        }
        send() {
          const isReal = this.wsUrl.includes('/ws/real');
          setTimeout(() => {
            this.onmessage?.({
              data: JSON.stringify(
                isReal
                  ? {
                      msg_type: 'balance',
                      balance: {
                        accounts: { 'OPT-REAL-20': { balance: '0.27', currency: 'USD' } },
                        total: { amount: '0.27', currency: 'USD' },
                      },
                    }
                  : { msg_type: 'balance', balance: { balance: 10000, currency: 'USD' } }
              ),
            });
          }, 0);
        }
        close() {}
      };
      globalThis.WebSocket.OPEN = 1;
      globalThis.WebSocket.CONNECTING = 0;

      try {
        const res = await adapter.validatePermissions({
          accountId: 'ACCOUNT-1',
          token: 'pat_dual_test_123',
          accountType: 'real',
        });
        expect(res.success).toBe(true);
        expect(res.accountId).toBe('OPT-REAL-20');
        expect(res.balance).toBe(0.27);
        expect(Array.isArray(res.accounts)).toBe(true);
        expect(res.accounts).toHaveLength(2);
        const demoAcc = res.accounts.find((a) => a.accountType === 'demo');
        const realAcc = res.accounts.find((a) => a.accountType === 'real');
        expect(demoAcc?.balance).toBe(10000);
        expect(realAcc?.balance).toBe(0.27);
      } finally {
        globalThis.fetch = origFetch;
        globalThis.WebSocket = origWs;
      }
    });

    it('falls back to Deriv Wallet API v1 for Real $0.27 balance and skips unrelated WS frames', async () => {
      const adapter = new DerivBrokerAdapter();
      const origFetch = globalThis.fetch;
      const origWs = globalThis.WebSocket;
      globalThis.fetch = async (url) => {
        const s = String(url);
        if (s.endsWith('/options/accounts')) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                data: [
                  { account_id: 'OPT-DEMO-1', account_type: 'demo', currency: 'USD', balance: 10000 },
                  { account_id: 'OPT-REAL-1', account_type: 'real', currency: 'USD', balance: 0 },
                ],
              }),
          };
        }
        if (s.endsWith('/otp')) {
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ websocket_url: 'wss://api.derivws.com/trading/v1/options/ws/real?otp=w1' }),
          };
        }
        if (s.includes('/wallet/v1/wallets')) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                wallets: [{ wallet_id: 'CRW99', currency: 'USD', balance: '0,27', is_default: 1, status: 'active' }],
              }),
          };
        }
        return { ok: false, status: 404, text: async () => 'not found' };
      };
      globalThis.WebSocket = class MockFrameWs {
        constructor() {
          this.readyState = 1;
          setTimeout(() => this.onopen?.(), 0);
        }
        send() {
          // Emit unrelated welcome frame first, then actual balance frame
          setTimeout(() => {
            this.onmessage?.({ data: JSON.stringify({ msg_type: 'website_status', website_status: { site_status: 'up' } }) });
            this.onmessage?.({ data: JSON.stringify({ msg_type: 'balance', balance: { balance: 0, currency: 'USD' } }) });
          }, 0);
        }
        close() {}
      };
      globalThis.WebSocket.OPEN = 1;
      globalThis.WebSocket.CONNECTING = 0;

      try {
        const res = await adapter.validatePermissions({
          accountId: 'ACCOUNT-1',
          token: 'pat_wallet_fallback_1',
          accountType: 'real',
        });
        expect(res.success).toBe(true);
        const realAcc = res.accounts.find((a) => a.accountType === 'real');
        expect(realAcc?.balance).toBe(0.27);
        expect(res.balance).toBe(0.27);
      } finally {
        globalThis.fetch = origFetch;
        globalThis.WebSocket = origWs;
      }
    });

    it('executes Deriv Multiplier order and closes open contract immediately via sell at market', async () => {
      const adapter = new DerivBrokerAdapter();
      const origFetch = globalThis.fetch;
      const origWs = globalThis.WebSocket;
      const sentPayloads = [];

      globalThis.fetch = async (url) => {
        if (String(url).endsWith('/otp')) {
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ websocket_url: 'wss://api.derivws.com/trading/v1/options/ws/demo?otp=exec1' }),
          };
        }
        return { ok: false, status: 404, text: async () => 'not found' };
      };
      globalThis.WebSocket = class MockExecWs {
        constructor() {
          this.readyState = 1;
          setTimeout(() => this.onopen?.(), 0);
        }
        send(raw) {
          const payload = JSON.parse(raw);
          sentPayloads.push(payload);
          setTimeout(() => {
            if (payload.buy) {
              this.onmessage?.({
                data: JSON.stringify({
                  msg_type: 'buy',
                  buy: { contract_id: 987654321, transaction_id: 112233, entry_spot: 1.085, ask_price: 10 },
                }),
              });
            } else if (payload.sell) {
              this.onmessage?.({
                data: JSON.stringify({
                  msg_type: 'sell',
                  sell: { transaction_id: 445566, sold_for: 20, profit: 10, balance_after: 10010 },
                }),
              });
            }
          }, 0);
        }
        close() {}
      };
      globalThis.WebSocket.OPEN = 1;
      globalThis.WebSocket.CONNECTING = 0;

      const demoAccount = {
        accountId: 'OPT-DEMO-1',
        currency: 'USD',
        balance: 10000,
        isTradeAuthorized: true,
        getToken: () => 'pat_exec_demo_123',
      };

      try {
        const execRes = await adapter.executeOrder(demoAccount, {
          symbol: 'EURUSD',
          direction: 'BUY',
          volume: 0.05,
          riskAmount: 10,
          requestedPrice: 1.085,
          stopLoss: 1.08,
          takeProfit: 1.095,
          idempotencyKey: 'key-123',
        });
        expect(execRes.success).toBe(true);
        expect(execRes.brokerPositionId).toBe('987654321');
        expect(sentPayloads[0].parameters.symbol).toBe('frxEURUSD');
        expect(sentPayloads[0].parameters.multiplier).toBe(100);
        expect(sentPayloads[0].parameters.amount).toBe(10);

        const closeRes = await adapter.closePosition(demoAccount, '987654321');
        expect(closeRes.success).toBe(true);
        expect(closeRes.realizedPnL).toBe(10);
        expect(closeRes.balanceAfter).toBe(10010);
        expect(sentPayloads[1]).toEqual({ sell: 987654321, price: 0 });
      } finally {
        globalThis.fetch = origFetch;
        globalThis.WebSocket = origWs;
      }
    });

    it('extracts Deriv OTP ws URL from { data: { url, otp } } and OTP-only payloads so Trade authorization is granted', async () => {
      const adapter = new DerivBrokerAdapter();
      const origFetch = globalThis.fetch;
      const origWs = globalThis.WebSocket;
      const connectedUrls = [];

      globalThis.fetch = async (url) => {
        const s = String(url);
        if (s.endsWith('/options/accounts')) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                data: [
                  { account_id: 'OPT-DEMO-A', account_type: 'demo', currency: 'USD', balance: 10000 },
                  { account_id: 'OPT-REAL-B', account_type: 'real', currency: 'USD', balance: 0 },
                ],
              }),
          };
        }
        if (s.includes('/OPT-DEMO-A/otp')) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                data: { otp: 'demoOtp1', url: 'wss://api.derivws.com/trading/v1/options/ws/demo?otp=demoOtp1' },
              }),
          };
        }
        if (s.includes('/OPT-REAL-B/otp')) {
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ data: { otp: 'realOtpOnly' } }),
          };
        }
        return { ok: false, status: 404, text: async () => 'not found' };
      };
      globalThis.WebSocket = class MockOtpWs {
        constructor(wsUrl) {
          connectedUrls.push(wsUrl);
          this.wsUrl = wsUrl;
          this.readyState = 1;
          setTimeout(() => this.onopen?.(), 0);
        }
        send() {
          const isReal = this.wsUrl.includes('/ws/real');
          setTimeout(() => {
            this.onmessage?.({
              data: JSON.stringify({
                msg_type: 'balance',
                balance: { balance: isReal ? 0.27 : 10000, currency: 'USD' },
              }),
            });
          }, 0);
        }
        close() {}
      };
      globalThis.WebSocket.OPEN = 1;
      globalThis.WebSocket.CONNECTING = 0;

      try {
        const res = await adapter.validatePermissions({
          accountId: 'ACCOUNT-1',
          token: 'pat_otp_data_url_1442',
          accountType: 'demo',
        });
        expect(res.success).toBe(true);
        expect(res.canTrade).toBe(true);
        expect(res.permissions).toContain('trade');
        const realAcc = res.accounts.find((a) => a.accountType === 'real');
        expect(realAcc?.canTrade).toBe(true);
        expect(realAcc?.balance).toBe(0.27);
        expect(connectedUrls).toContain('wss://api.derivws.com/trading/v1/options/ws/demo?otp=demoOtp1');
        expect(connectedUrls).toContain('wss://api.derivws.com/trading/v1/options/ws/real?otp=realOtpOnly');
      } finally {
        globalThis.fetch = origFetch;
        globalThis.WebSocket = origWs;
      }
    });

    it('provisions XM/Exness MT5 account via MetaApi, reads balance, executes ORDER_TYPE_BUY & closes via POSITION_CLOSE_ID', async () => {
      const adapter = getBrokerAdapter('metaapi_mt5');
      const origFetch = globalThis.fetch;
      const calls = [];

      globalThis.fetch = async (url, opts) => {
        const s = String(url);
        calls.push({ url: s, method: opts?.method || 'GET', body: opts?.body ? JSON.parse(opts.body) : null });

        if (s.endsWith('/users/current/accounts') && (opts?.method || 'GET') === 'GET') {
          return { ok: true, status: 200, text: async () => JSON.stringify([]) };
        }
        if (s.endsWith('/users/current/accounts') && opts?.method === 'POST') {
          return {
            ok: true,
            status: 201,
            text: async () => JSON.stringify({ id: 'meta-uuid-xm-1', state: 'DEPLOYED' }),
          };
        }
        if (s.endsWith('/users/current/accounts/meta-uuid-xm-1') && (opts?.method || 'GET') === 'GET') {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                _id: 'meta-uuid-xm-1',
                state: 'DEPLOYED',
                connectionStatus: 'CONNECTED',
                region: 'london',
              }),
          };
        }
        if (s.includes('mt-client-api-v1.london.agiliumtrade.ai') && s.endsWith('/account-information')) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                balance: 2500.75,
                equity: 2512.5,
                currency: 'USD',
                tradeAllowed: true,
                type: 'ACCOUNT_TRADE_MODE_DEMO',
              }),
          };
        }
        if (s.includes('mt-client-api-v1.london.agiliumtrade.ai') && s.endsWith('/trade')) {
          const b = JSON.parse(opts.body);
          if (b.actionType === 'ORDER_TYPE_BUY') {
            return {
              ok: true,
              status: 200,
              text: async () =>
                JSON.stringify({
                  numericCode: 10009,
                  stringCode: 'TRADE_RETCODE_DONE',
                  orderId: '778899',
                  positionId: '778899',
                  openPrice: 1.0852,
                }),
            };
          }
          if (b.actionType === 'POSITION_CLOSE_ID') {
            return {
              ok: true,
              status: 200,
              text: async () =>
                JSON.stringify({
                  numericCode: 10009,
                  stringCode: 'TRADE_RETCODE_DONE',
                  orderId: '778900',
                  closePrice: 1.0865,
                  profit: 13.0,
                }),
            };
          }
        }
        if (s.includes('mt-client-api-v1.london.agiliumtrade.ai') && s.endsWith('/positions')) {
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify([{ id: '778899', currentPrice: 1.086, profit: 8.0 }]),
          };
        }
        return { ok: false, status: 404, text: async () => 'not found' };
      };

      try {
        const val = await adapter.validatePermissions({
          accountId: '90887766',
          accountName: 'Mon Compte XM MT5',
          brokerPlatform: 'mt5',
          brokerServer: 'XMGlobal-MT5',
          getToken: () => 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.testMetaApiTokenValue',
          getSecret: () => 'TradingPass!23',
        });
        expect(val.success).toBe(true);
        expect(val.canTrade).toBe(true);
        expect(val.metaApiAccountId).toBe('meta-uuid-xm-1');
        expect(val.metaApiRegion).toBe('london');
        expect(val.balance).toBe(2500.75);
        expect(val.accountType).toBe('demo');

        const mtAccount = {
          accountId: '90887766',
          brokerPlatform: 'mt5',
          brokerServer: 'XMGlobal-MT5',
          metaApiAccountId: 'meta-uuid-xm-1',
          metaApiRegion: 'london',
          isTradeAuthorized: true,
          getToken: () => 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.testMetaApiTokenValue',
        };

        const execRes = await adapter.executeOrder(mtAccount, {
          symbol: 'EUR/USD',
          direction: 'BUY',
          volume: 0.1,
          requestedPrice: 1.085,
          stopLoss: 1.08,
          takeProfit: 1.095,
        });
        expect(execRes.success).toBe(true);
        expect(execRes.brokerPositionId).toBe('778899');
        expect(execRes.executionPrice).toBe(1.0852);

        const poc = await adapter.getOpenContractSnapshot(mtAccount, '778899');
        expect(poc?.profit).toBe(8.0);
        expect(poc?.currentSpot).toBe(1.086);

        const closeRes = await adapter.closePosition(mtAccount, '778899');
        expect(closeRes.success).toBe(true);
        expect(closeRes.realizedPnL).toBe(13.0);
        expect(closeRes.balanceAfter).toBe(2500.75);
      } finally {
        globalThis.fetch = origFetch;
      }
    });

    it('falls back cleanly to built-in RFC 6455 WebSocket client when globalThis.WebSocket is undefined (Node < 22)', async () => {
      const http = await import('node:http');
      const cryptoMod = await import('node:crypto');
      const adapter = new DerivBrokerAdapter();
      const origWs = globalThis.WebSocket;
      globalThis.WebSocket = undefined;

      const activeSockets = new Set();
      const server = http.createServer();
      server.on('upgrade', (req, socket) => {
        activeSockets.add(socket);
        socket.on('close', () => activeSockets.delete(socket));
        socket.on('error', () => {});
        const key = req.headers['sec-websocket-key'];
        const accept = cryptoMod
          .createHash('sha1')
          .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
          .digest('base64');
        socket.write(
          [
            'HTTP/1.1 101 Switching Protocols',
            'Upgrade: websocket',
            'Connection: Upgrade',
            `Sec-WebSocket-Accept: ${accept}`,
            '',
            '',
          ].join('\r\n')
        );
        socket.on('data', (buf) => {
          if (buf.length < 6) return;
          const reply = Buffer.from(
            JSON.stringify({ msg_type: 'buy', buy: { contract_id: 555777, entry_spot: 1.0875 } }),
            'utf8'
          );
          const hdr = Buffer.alloc(2);
          hdr[0] = 0x81;
          hdr[1] = reply.length;
          socket.write(Buffer.concat([hdr, reply]));
        });
      });

      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();

      try {
        const res = await adapter._sendWsRoundTrip(
          `ws://127.0.0.1:${port}/ws`,
          { buy: 1, price: 10 },
          4000,
          'buy'
        );
        expect(res?.msg_type).toBe('buy');
        expect(res?.buy?.contract_id).toBe(555777);
      } finally {
        globalThis.WebSocket = origWs;
        for (const s of activeSockets) {
          try {
            s.destroy();
          } catch {}
        }
        if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
        server.close();
      }
    });
  });
});
