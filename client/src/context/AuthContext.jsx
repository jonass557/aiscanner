import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { authApi } from '../services/endpoints.js';
import { tokenStore } from '../services/api.js';

const AuthContext = createContext(null);

/**
 * Global auth state. Loads the current user from the stored token on mount,
 * and exposes login/register/logout plus a setUser for post-mutation updates.
 */
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // Effective runtime flag from the backend: when false, verification gates
  // are hidden everywhere (admin can toggle it on from the dashboard).
  const [requireEmailVerification, setRequireEmailVerification] = useState(false);
  const [freeTrialEnabled, setFreeTrialEnabled] = useState(true);
  const [canScan, setCanScan] = useState(true);
  const [capabilities, setCapabilities] = useState(null);

  const loadUser = useCallback(async () => {
    if (!tokenStore.getAccess()) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await authApi.me();
      setUser(data.data.user);
      setRequireEmailVerification(Boolean(data.data.requireEmailVerification));
      setFreeTrialEnabled(data.data.freeTrialEnabled !== false);
      setCanScan(data.data.canScan !== false);
      if (data.data.capabilities) setCapabilities(data.data.capabilities);
    } catch {
      tokenStore.clear();
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const login = async (credentials) => {
    const { data } = await authApi.login(credentials);
    tokenStore.set(data.data.accessToken, data.data.refreshToken);
    setUser(data.data.user);
    setRequireEmailVerification(Boolean(data.data.requireEmailVerification));
    setFreeTrialEnabled(data.data.freeTrialEnabled !== false);
    setCanScan(data.data.canScan !== false);
    if (data.data.capabilities) setCapabilities(data.data.capabilities);
    return data.data.user;
  };

  const register = async (payload) => {
    const { data } = await authApi.register(payload);
    tokenStore.set(data.data.accessToken, data.data.refreshToken);
    setUser(data.data.user);
    setRequireEmailVerification(Boolean(data.data.requireEmailVerification));
    setFreeTrialEnabled(data.data.freeTrialEnabled !== false);
    setCanScan(data.data.canScan !== false);
    if (data.data.capabilities) setCapabilities(data.data.capabilities);
    return {
      ...data.data.user,
      requireEmailVerification: Boolean(data.data.requireEmailVerification),
    };
  };

  const logout = () => {
    tokenStore.clear();
    setUser(null);
    setCapabilities(null);
  };

  const refreshUser = loadUser;

  const setSession = ({ accessToken, refreshToken, user: nextUser }) => {
    if (accessToken && refreshToken) {
      tokenStore.set(accessToken, refreshToken);
    }
    if (nextUser) {
      setUser(nextUser);
    }
  };

  const derivedFullAccess = (() => {
    if (!user) return false;
    if (capabilities && typeof capabilities.hasFullAccess === 'boolean') {
      return capabilities.hasFullAccess;
    }
    if (user.role === 'admin') return true;
    if (user.partnership?.isActive && user.partnership?.status === 'active' && user.partnership?.lifetimeAccess) {
      return true;
    }
    if (freeTrialEnabled && user.trial?.isActive && user.trial?.endsAt && new Date(user.trial.endsAt) > new Date()) {
      return true;
    }
    if (user.subscription?.plan && user.subscription.plan !== 'free' && user.subscription.status === 'active') {
      if (!user.subscription.endDate || new Date(user.subscription.endDate) > new Date()) return true;
    }
    return false;
  })();

  const value = {
    user,
    setUser,
    setSession,
    loading,
    login,
    register,
    logout,
    refreshUser,
    requireEmailVerification,
    freeTrialEnabled,
    canScan,
    capabilities,
    setCapabilities,
    hasFullAccess: derivedFullAccess,
    isFreePlan: Boolean(user && !derivedFullAccess),
    isAuthenticated: Boolean(user),
    isAdmin: user?.role === 'admin',
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
