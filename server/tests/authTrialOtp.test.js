import { jest } from '@jest/globals';

describe('OTP resend deduplication & plan trial day resolution', () => {
  it('suppresses duplicate OTP send within 30s after issuance and sends normally once 30s have passed', async () => {
    jest.resetModules();
    const sendVerificationEmail = jest.fn(async () => ({ id: 'mail-1' }));

    jest.unstable_mockModule('../src/services/emailService.js', () => ({
      sendVerificationEmail,
      sendPasswordResetEmail: jest.fn(async () => ({})),
      sendWelcomeEmail: jest.fn(async () => ({})),
    }));

    const { resendVerification } = await import('../src/controllers/authController.js');

    const now = Date.now();
    const freshUser = {
      _id: 'u1',
      email: 'trader@example.com',
      isVerified: false,
      verificationCode: 'hashed_first_otp',
      verificationCodeExpires: new Date(now + 15 * 60 * 1000 - 2000), // issued 2s ago
      save: jest.fn(async () => {}),
    };

    const res1 = { status: jest.fn(() => res1), json: jest.fn(() => res1) };
    await resendVerification({ user: freshUser }, res1, jest.fn());

    expect(sendVerificationEmail).not.toHaveBeenCalled();
    expect(freshUser.save).not.toHaveBeenCalled();
    expect(freshUser.verificationCode).toBe('hashed_first_otp');

    // Once > 30s have passed, a manual resend issues a fresh OTP once
    const olderUser = {
      _id: 'u2',
      email: 'trader2@example.com',
      isVerified: false,
      verificationCode: 'hashed_old_otp',
      verificationCodeExpires: new Date(now + 15 * 60 * 1000 - 45000), // issued 45s ago
      save: jest.fn(async () => {}),
    };

    const res2 = { status: jest.fn(() => res2), json: jest.fn(() => res2) };
    await resendVerification({ user: olderUser }, res2, jest.fn());

    expect(olderUser.save).toHaveBeenCalledTimes(1);
    expect(olderUser.verificationCode).not.toBe('hashed_old_otp');
    expect(sendVerificationEmail).toHaveBeenCalledTimes(1);
  });

  it('preserves 3-day trial duration on plans and returns it cleanly in getPaymentConfig', async () => {
    jest.resetModules();

    const mockPlans = [
      { id: '1mois', name: '1 Mois', price: 7000, isActive: true, trial: { enabled: true, days: 7 } },
      { id: '2mois', name: '2 Mois', price: 12000, isActive: true, trial: { enabled: true, days: 3 } },
    ];

    jest.unstable_mockModule('../src/models/Plan.js', () => ({
      default: {
        countDocuments: jest.fn(async () => mockPlans.length),
        find: jest.fn(() => ({
          sort: () => ({
            lean: async () => mockPlans,
          }),
        })),
      },
    }));

    const configMod = await import('../src/config/index.js');
    const originalDays = configMod.default.features.freeTrialDays;
    configMod.default.features.freeTrialDays = 3;

    try {
      const { getPublicPlans } = await import('../src/services/planService.js');
      const { getPaymentConfig } = await import('../src/controllers/paymentController.js');

      const publicPlans = await getPublicPlans();
      expect(publicPlans.find((p) => p.id === '1mois')?.trial?.days).toBe(3);
      expect(publicPlans.find((p) => p.id === '2mois')?.trial?.days).toBe(3);

      let resolveJson;
      const jsonPromise = new Promise((r) => { resolveJson = r; });
      const res = {
        status: jest.fn(() => res),
        json: jest.fn((body) => {
          resolveJson(body);
          return res;
        }),
      };
      const next = jest.fn((err) => {
        if (err) throw err;
      });
      getPaymentConfig({}, res, next);
      const jsonBody = await jsonPromise;

      expect(next).not.toHaveBeenCalled();
      const payload = jsonBody.data;
      expect(payload.freeTrialDays).toBe(3);
      expect(payload.plans.find((p) => p.id === '1mois')?.trial?.days).toBe(3);
      expect(payload.plans.find((p) => p.id === '2mois')?.trial?.days).toBe(3);
    } finally {
      configMod.default.features.freeTrialDays = originalDays;
    }
  });
});
