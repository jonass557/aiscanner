import { DerivBrokerAdapter } from './DerivBrokerAdapter.js';
import { BinanceBrokerAdapter } from './BinanceBrokerAdapter.js';
import { PaperTradingBrokerAdapter } from './PaperTradingBrokerAdapter.js';
import { MetaApiMT5BrokerAdapter } from './MetaApiMT5BrokerAdapter.js';

const deriv = new DerivBrokerAdapter();
const binance = new BinanceBrokerAdapter();
const paper = new PaperTradingBrokerAdapter();
const metaapi = new MetaApiMT5BrokerAdapter();

/**
 * Factory to retrieve the proper broker adapter instance.
 * @param {string} brokerName - 'deriv' | 'binance' | 'paper' | 'metaapi_mt5'
 * @returns {BaseBrokerAdapter}
 */
export const getBrokerAdapter = (brokerName) => {
  const norm = String(brokerName || '').toLowerCase().trim();
  switch (norm) {
    case 'deriv':
      return deriv;
    case 'binance':
      return binance;
    case 'paper':
    case 'simulation':
      return paper;
    case 'metaapi_mt5':
    case 'mt5':
    case 'mt4':
      return metaapi;
    default:
      throw new Error(`Courtier / Broker inconnu ou non supporté : ${brokerName}`);
  }
};
