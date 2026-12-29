import api from './api.js';

/**
 * Typed wrappers around the backend endpoints. Components call these instead
 * of touching axios directly, so URLs live in one place.
 */

export const authApi = {
  register: (payload) => api.post('/auth/register', payload),
  login: (payload) => api.post('/auth/login', payload),
  me: () => api.get('/auth/me'),
  verifyEmail: (code) => api.post('/auth/verify-email', { code }),
  resendVerification: () => api.post('/auth/resend-verification'),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (token, password) => api.post('/auth/reset-password', { token, password }),
};

export const scanApi = {
  // Async mode: the server answers 202 right after the upload and runs the AI
  // pipeline in the background; the client then polls analysisApi.get(id).
  scanAsync: (formData, onUploadProgress) =>
    api.post('/scan', formData, {
      params: { async: 1 },
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 90000,
      onUploadProgress,
    }),
  scan: (formData, onUploadProgress) =>
    api.post('/scan', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 150000,
      onUploadProgress,
    }),
};

export const marketApi = {
  // Live snapshot (quote + candles) for a detected pair + timeframe.
  snapshot: (symbol, timeframe, limit = 250) =>
    api.get('/market/snapshot', { params: { symbol, timeframe, limit } }),
};

export const multiTimeframeApi = {
  scan: (formData, onUploadProgress) =>
    api.post('/multi-timeframe-scan', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 150000,
      onUploadProgress,
    }),
  list: (params) => api.get('/multi-timeframe-analyses', { params }),
  get: (id) => api.get(`/multi-timeframe-analyses/${id}`),
  remove: (id) => api.delete(`/multi-timeframe-analyses/${id}`),
  askChat: (id, question) => api.post(`/multi-timeframe-analyses/${id}/chat`, { question }, { timeout: 150000 }),
  getChat: (id) => api.get(`/multi-timeframe-analyses/${id}/chat`),
};

export const opportunityApi = {
  list: (params) => api.get('/opportunities', { params }),
  meta: () => api.get('/opportunities/meta'),
  get: (id) => api.get(`/opportunities/${id}`),
  scan: (payload) => api.post('/opportunities/scan', payload, { timeout: 150000 }),
};

export const mentorApi = {
  conversations: () => api.get('/mentor/conversations'),
  createConversation: (payload) => api.post('/mentor/conversations', payload),
  getConversation: (id) => api.get(`/mentor/conversations/${id}`),
  sendMessage: (id, payload) => api.post(`/mentor/conversations/${id}/message`, payload, { timeout: 150000 }),
  submitExercise: (id, payload) => api.post(`/mentor/conversations/${id}/exercise/submit`, payload, { timeout: 150000 }),
  selectLesson: (id, payload) => api.post(`/mentor/conversations/${id}/lesson/select`, payload),
  deleteConversation: (id) => api.delete(`/mentor/conversations/${id}`),
};

export const tradeValidatorApi = {
  // Screenshot mode: pass FormData. Parameters mode: pass a plain object.
  validate: (data) =>
    api.post(
      '/trade-validator',
      data,
      data instanceof FormData
        ? { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 150000 }
        : { timeout: 150000 }
    ),
  list: (params) => api.get('/trade-validations', { params }),
  get: (id) => api.get(`/trade-validations/${id}`),
  remove: (id) => api.delete(`/trade-validations/${id}`),
};

export const economicNewsApi = {
  list: (params) => api.get('/economic-news', { params }),
  upcoming: (hours) => api.get('/economic-news/upcoming', { params: { hours } }),
  get: (id) => api.get(`/economic-news/${id}`),
};

export const voiceApi = {
  command: (payload) => api.post('/voice/command', payload, { timeout: 150000 }),
  conversations: (params) => api.get('/voice/conversations', { params }),
  getConversation: (id) => api.get(`/voice/conversations/${id}`),
  deleteConversation: (id) => api.delete(`/voice/conversations/${id}`),
};

export const assistantApi = {
  conversations: (params) => api.get('/assistant/conversations', { params }),
  createConversation: (payload) => api.post('/assistant/conversations', payload),
  getConversation: (id) => api.get(`/assistant/conversations/${id}`),
  sendMessage: (id, payload) => api.post(`/assistant/conversations/${id}/message`, payload, { timeout: 150000 }),
  deleteConversation: (id) => api.delete(`/assistant/conversations/${id}`),
};

export const paymentApi = {
  checkout: (payload) => api.post('/payments/checkout', payload),
  initiateIkeepay: (payload) => api.post('/payments/ikeepay/initiate', payload),
  verifyIkeepay: (payload) => api.post('/payments/ikeepay/verify', payload),
  initiatePublicIkeepay: (payload) => api.post('/payments/ikeepay/initiate-public', payload),
  verifyPublicIkeepay: (payload) => api.post('/payments/ikeepay/verify-public', payload),
  getConfig: () => api.get('/payments/config'),
  list: (params) => api.get('/payments', { params }),
  get: (id) => api.get(`/payments/${id}`),
};

export const analysisApi = {
  list: (params) => api.get('/analyses', { params }),
  get: (id) => api.get(`/analyses/${id}`),
  remove: (id) => api.delete(`/analyses/${id}`),
  stats: () => api.get('/analyses/stats'),
  feedback: (id, payload) => api.post(`/analyses/${id}/feedback`, payload),
  exportPdf: (id) => api.get(`/analyses/${id}/export/pdf`, { responseType: 'blob' }),
  exportCsv: (params) => api.get('/analyses/export/csv', { params, responseType: 'blob' }),
  askChat: (id, question) => api.post(`/analyses/${id}/chat`, { question }, { timeout: 150000 }),
  getChat: (id) => api.get(`/analyses/${id}/chat`),
};

export const journalApi = {
  list: (params) => api.get('/journal', { params }),
  create: (payload) => api.post('/journal', payload),
  update: (id, payload) => api.patch(`/journal/${id}`, payload),
  remove: (id) => api.delete(`/journal/${id}`),
};

export const userApi = {
  plans: () => api.get('/users/plans'),
  updateProfile: (payload) => api.patch('/users/profile', payload),
  changePassword: (payload) => api.patch('/users/password', payload),
  changeSubscription: (plan) => api.post('/users/subscription', { plan }),
  recordBacktestSession: () => api.post('/users/backtest-session'),
  recordDrawingToolUse: () => api.post('/users/drawing-tool-use'),
  getPreferences: () => api.get('/users/preferences'),
  updatePreferences: (payload) => api.patch('/users/preferences', payload),
};

export const adminApi = {
  stats: () => api.get('/admin/stats'),
  users: (params) => api.get('/admin/users', { params }),
  user: (id) => api.get(`/admin/users/${id}`),
  updateUser: (id, payload) => api.patch(`/admin/users/${id}`, payload),
  verifyUserEmail: (id) => api.post(`/admin/users/${id}/verify-email`),
  sendUserEmail: (id, payload) => api.post(`/admin/users/${id}/send-email`, payload),
  broadcastEmail: (payload) => api.post('/admin/users/broadcast-email', payload, { timeout: 180000 }),
  broadcastHistory: () => api.get('/admin/users/broadcast-history'),
  deleteUser: (id) => api.delete(`/admin/users/${id}`),
  logs: (params) => api.get('/admin/logs', { params }),
  aiConfig: () => api.get('/admin/ai-config'),
  settings: () => api.get('/admin/settings'),
  updateSettings: (settings) => api.put('/admin/settings', { settings }),
  testProvider: (provider, extra = {}) => api.post('/admin/settings/test-provider', { provider, ...extra }),
  plans: () => api.get('/admin/plans'),
  createPlan: (payload) => api.post('/admin/plans', payload),
  updatePlan: (id, payload) => api.patch(`/admin/plans/${id}`, payload),
  togglePlan: (id) => api.post(`/admin/plans/${id}/toggle`),
  analytics: () => api.get('/analytics/admin'),
  deletePlan: (id) => api.delete(`/admin/plans/${id}`),
};

export const strategyApi = {
  list: () => api.get('/strategies'),
  adminList: () => api.get('/strategies/admin'),
  create: (payload) => api.post('/strategies', payload),
  update: (id, payload) => api.put(`/strategies/${id}`, payload),
  remove: (id) => api.delete(`/strategies/${id}`),
};

export const managedTradingApi = {
  getConfig: () => api.get('/managed-trading/config'),
  updateConfig: (payload) => api.put('/managed-trading/config', payload),
  activateAutomation: (payload) => api.post('/managed-trading/activate-automation', payload),
  emergencyStop: (reason) => api.post('/managed-trading/emergency-stop', { reason }),
  resetEmergency: () => api.post('/managed-trading/emergency-stop/reset'),
  getBrokerAccounts: (params) => api.get('/managed-trading/broker-accounts', { params }),
  connectBrokerAccount: (payload) => api.post('/managed-trading/broker-accounts', payload),
  selectBrokerAccount: (id) => api.post(`/managed-trading/broker-accounts/${id}/select`),
  deleteBrokerAccount: (id) => api.delete(`/managed-trading/broker-accounts/${id}`),
  executeManualOrder: (payload) => api.post('/managed-trading/orders/execute-manual', payload),
  getOrders: (params) => api.get('/managed-trading/orders', { params }),
  getPositions: () => api.get('/managed-trading/positions'),
  closePosition: (id) => api.post(`/managed-trading/positions/${id}/close`),
  depositPaperBalance: (id, payload) =>
    id
      ? api.post(`/managed-trading/broker-accounts/${id}/deposit-paper`, payload)
      : api.post('/managed-trading/broker-accounts/deposit-paper', payload),
};

export const delegateApi = {
  getConfig: () => api.get('/delegate/config'),
  updateConfig: (payload) => api.put('/delegate/config', payload),
  toggle: () => api.post('/delegate/toggle'),
  passiveMode: (payload) => api.post('/delegate/passive-mode', payload),
  getOpportunities: (params) => api.get('/delegate/opportunities', { params }),
  getOpportunityDetail: (id) => api.get(`/delegate/opportunities/${id}`),
  getNotifications: (params) => api.get('/delegate/notifications', { params }),
  markNotificationRead: (id) => api.patch(`/delegate/notifications/${id}/read`),
  markAllNotificationsRead: () => api.post('/delegate/notifications/read-all'),
  triggerSweep: () => api.post('/delegate/sweep'),
};

export const calculatorApi = {
  calculate: (payload) => api.post('/calculator/position-size', payload),
  specs: (symbol, params) =>
    api.get(`/calculator/specs${symbol ? `/${encodeURIComponent(symbol)}` : ''}`, { params }),
};

/** Triggers a browser download from a blob response. */
export const downloadBlob = (blob, filename) => {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};

export const analyticsApi = {
  track: (payload) => api.post('/analytics/track', payload).catch(() => null),
  heartbeat: (payload) => api.post('/analytics/heartbeat', payload).catch(() => null),
  adminAnalytics: (params) => api.get('/analytics/admin', { params }),
};

export const reviewApi = {
  getPublic: () => api.get('/reviews'),
  getAdmin: () => api.get('/reviews/admin'),
  create: (payload) => api.post('/reviews', payload),
  update: (id, payload) => api.put(`/reviews/${id}`, payload),
  delete: (id) => api.delete(`/reviews/${id}`),
};

export const referralApi = {
  getMy: () => api.get('/referrals/my'),
  requestWithdrawal: (payload) => api.post('/referrals/withdraw', payload),
  getAdminWithdrawals: (status) => api.get(`/referrals/admin/withdrawals${status ? `?status=${status}` : ''}`),
  processWithdrawal: (id, payload) => api.post(`/referrals/admin/withdrawals/${id}/process`, payload),
  updateUserReferral: (userId, payload) => api.put(`/referrals/admin/users/${userId}`, payload),
};


export const partnershipApi = {
  getConfig: () => api.get('/partnership/config'),
  pay: (payload) => api.post('/partnership/pay', payload),
  verifyPayment: (payload) => api.post('/partnership/verify-payment', payload),
  completeRegistration: (payload) => api.post('/partnership/complete-registration', payload),
  myDashboard: () => api.get('/partnership/my-dashboard'),
  withdraw: (payload) => api.post('/partnership/withdraw', payload),
  verifyPayout: (payload) => api.post('/partnership/payout/verify', payload),
  // Admin endpoints
  adminOverview: () => api.get('/partnership/admin/overview'),
  adminUpdateConfig: (payload) => api.put('/partnership/admin/config', payload),
  adminDeleteProgram: () => api.delete('/partnership/admin/config'),
  adminUpdatePartnerStatus: (userId, payload) => api.patch(`/partnership/admin/partners/${userId}/status`, payload),
  adminPromote: (payload) => api.post('/partnership/admin/promote', payload),
  adminReleaseCommissions: () => api.post('/partnership/admin/release-commissions'),
  adminWithdraw: (payload) => api.post('/partnership/admin/withdraw', payload),
  adminVerifyPayout: (payload) => api.post('/partnership/admin/payout/verify', payload),
};

export const shareApi = {
  createChartShare: (payload) => api.post('/share/chart', payload, { timeout: 60000 }),
  getChartShare: (shareId) => api.get(`/share/chart/${encodeURIComponent(shareId)}`),
};
