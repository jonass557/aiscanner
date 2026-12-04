import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { paymentApi } from '../services/endpoints.js';

const ThemeContext = createContext(null);

const BLANK_FAVICON = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>';

const resolveAsset = (val, fallback = '/aiscanner-logo.jpg') => {
  if (val === 'none') return null;
  if (typeof val === 'string' && val.trim()) return val.trim();
  return fallback;
};

/**
 * Unified Cyber-Trading Dark Theme (locked, no light/dark switcher)
 * + Dynamic Branding (custom Navbar Logo, Chart Logo & Browser Favicon from Admin Settings).
 */
export const ThemeProvider = ({ children }) => {
  const theme = 'dark';
  const [branding, setBranding] = useState({
    logoUrl: '/aiscanner-logo.jpg',
    chartLogoUrl: '/aiscanner-logo.jpg',
    faviconUrl: '/aiscanner-logo.jpg',
  });

  const applyFavicon = (url) => {
    const targetUrl = url === null ? BLANK_FAVICON : url || '/aiscanner-logo.jpg';
    if (typeof document === 'undefined') return;
    const links = document.querySelectorAll("link[rel*='icon']");
    if (links.length > 0) {
      links.forEach((l) => {
        l.removeAttribute('type');
        l.href = targetUrl;
      });
    } else {
      const link = document.createElement('link');
      link.rel = 'icon';
      link.href = targetUrl;
      document.head.appendChild(link);
    }
  };

  const refreshBranding = useCallback(async () => {
    try {
      const { data } = await paymentApi.getConfig();
      const b = data?.data?.branding || {};
      const nextLogo = resolveAsset(b.logoUrl, '/aiscanner-logo.jpg');
      const nextChartLogo = resolveAsset(b.chartLogoUrl, '/aiscanner-logo.jpg');
      const nextFavicon = resolveAsset(b.faviconUrl, '/aiscanner-logo.jpg');
      setBranding({ logoUrl: nextLogo, chartLogoUrl: nextChartLogo, faviconUrl: nextFavicon });
      applyFavicon(nextFavicon);
    } catch {
      applyFavicon('/aiscanner-logo.jpg');
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('dark');
    localStorage.setItem('acs_theme', 'dark');
    refreshBranding();
  }, [refreshBranding]);

  const toggleTheme = () => {};

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, branding, refreshBranding }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
};
