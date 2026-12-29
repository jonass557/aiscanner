import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { analyticsApi } from '../../services/endpoints.js';
import { useAuth } from '../../context/AuthContext.jsx';

/**
 * Lightweight silent analytics tracker, live online-presence heartbeat (every 45s),
 * and affiliate referral query capture (?ref=CODE).
 */
export default function PageTracker() {
  const location = useLocation();
  const { user } = useAuth();
  const lastTrackedKey = useRef(null);
  const pathRef = useRef(location.pathname);

  useEffect(() => {
    pathRef.current = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const refCode = params.get('ref') || params.get('referralCode');
    if (refCode && refCode.trim().length >= 3) {
      try {
        localStorage.setItem('ai_scanner_ref', refCode.trim().toUpperCase());
      } catch {
        // ignore storage errors
      }
    }
  }, [location.search]);

  // Track every route visit (re-fires once when user auth finishes hydrating so userId is captured)
  useEffect(() => {
    const currentPath = location.pathname;
    const key = `${user?._id || 'anon'}:${currentPath}`;
    if (lastTrackedKey.current === key) return;
    lastTrackedKey.current = key;

    const timer = setTimeout(() => {
      analyticsApi.track({ path: currentPath }).catch(() => {});
    }, 300);

    return () => clearTimeout(timer);
  }, [location.pathname, user?._id]);

  // Live online presence heartbeat while authenticated & tab visible (every 45s)
  useEffect(() => {
    if (!user?._id) return undefined;

    const ping = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      analyticsApi.heartbeat({ path: pathRef.current }).catch(() => {});
    };

    const intervalId = setInterval(ping, 45000);
    const onVisibility = () => {
      if (!document.hidden) ping();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user?._id]);

  return null;
}
