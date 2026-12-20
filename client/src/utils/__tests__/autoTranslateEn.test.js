import { describe, it, expect } from 'vitest';
import { translateFrToEn } from '../autoTranslateEn.js';

describe('autoTranslateEn — 100% English translation for user space', () => {
  it('translates every French label visible in the ChartVision & Backtesting screenshots', () => {
    expect(translateFrToEn('À vie ∞')).toBe('Lifetime ∞');
    expect(translateFrToEn('Liquidité')).toBe('Liquidity');
    expect(translateFrToEn('Ordre Auto')).toBe('Auto Order');
    expect(translateFrToEn('LIQUIDITÉ BSL (Buy-Side Liquidity)')).toBe('BSL LIQUIDITY (Buy-Side Liquidity)');
    expect(translateFrToEn('LIQUIDITÉ SSL (Sell-Side Liquidity)')).toBe('SSL LIQUIDITY (Sell-Side Liquidity)');
    expect(translateFrToEn('Étirer graphique (501px)')).toBe('Resize chart (501px)');
    expect(translateFrToEn('Bougies chargées : 1500')).toBe('Loaded candles: 1500');
    expect(translateFrToEn('Dernière bougie : 20:00:00')).toBe('Last candle: 20:00:00');
    expect(translateFrToEn('Rechercher un indicateur...')).toBe('Search indicator...');
    expect(translateFrToEn('Partager mon analyse')).toBe('Share my analysis');
    expect(translateFrToEn('Outils 12/30')).toBe('Tools 12/30');
    expect(translateFrToEn('Plan Gratuit')).toBe('Free Plan');
    expect(translateFrToEn('Essai Gratuit 3 Jours')).toBe('3-Day Free Trial');
  });

  it('translates full French dates and timestamps cleanly', () => {
    expect(translateFrToEn('mardi 15 décembre 2026 à 07:00:00')).toBe('Tuesday, December 15, 2026 at 07:00:00');
    expect(translateFrToEn('jeudi 10 décembre 2026 à 12:00:00')).toBe('Thursday, December 10, 2026 at 12:00:00');
    expect(translateFrToEn("10/10 sessions aujourd'hui")).toBe('10/10 sessions today');
  });

  it('preserves pure English text, tickers, and numbers untouched', () => {
    expect(translateFrToEn('EURUSD')).toBe('EURUSD');
    expect(translateFrToEn('Supply OB')).toBe('Supply OB');
    expect(translateFrToEn('Demand OB')).toBe('Demand OB');
    expect(translateFrToEn('FVG / IMBALANCE')).toBe('FVG / IMBALANCE');
    expect(translateFrToEn('1.08745')).toBe('1.08745');
    expect(translateFrToEn('Reset chart view')).toBe('Reset chart view');
  });
});
