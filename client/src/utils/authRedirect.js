const STORAGE_KEY = 'aiscanner_post_auth_redirect';

/** Only allow safe internal dashboard routes to prevent open-redirect vulnerabilities. */
export const isSafeDashboardPath = (path) => {
  if (typeof path !== 'string') return false;
  const trimmed = path.trim();
  return trimmed.startsWith('/dashboard') && !trimmed.startsWith('//') && !trimmed.includes('://');
};

export const savePostAuthRedirect = (path) => {
  if (!isSafeDashboardPath(path)) return;
  try {
    sessionStorage.setItem(STORAGE_KEY, path.trim());
  } catch {
    // ignore storage errors
  }
};

export const getPostAuthRedirect = (search = '', locationState = null) => {
  try {
    const params = new URLSearchParams(search || '');
    const fromQuery = params.get('redirect');
    if (isSafeDashboardPath(fromQuery)) return fromQuery.trim();
  } catch {
    // ignore URL parsing errors
  }

  const fromState = locationState?.from?.pathname;
  if (isSafeDashboardPath(fromState)) return fromState.trim();

  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    if (isSafeDashboardPath(stored)) return stored.trim();
  } catch {
    // ignore storage errors
  }

  return null;
};

export const clearPostAuthRedirect = () => {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
};
