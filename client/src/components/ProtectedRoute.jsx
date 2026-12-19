import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Spinner from './ui/Spinner.jsx';
import { getFeatureByPath } from '../utils/featureCatalog.js';
import { savePostAuthRedirect } from '../utils/authRedirect.js';

/**
 * Route guard. Redirects unauthenticated users to the shared feature preview
 * interface when they open a direct feature URL, or to /login preserving the
 * intended destination.
 */
export default function ProtectedRoute({ children, adminOnly = false }) {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Spinner />;

  if (!isAuthenticated) {
    const feature = getFeatureByPath(location.pathname);
    if (feature) {
      savePostAuthRedirect(feature.dashboardPath);
      return <Navigate to={`/feature/${feature.slug}${location.search || ''}`} replace />;
    }
    if (location.pathname.startsWith('/dashboard')) {
      savePostAuthRedirect(location.pathname);
    }
    return (
      <Navigate
        to={`/login?redirect=${encodeURIComponent(location.pathname)}`}
        state={{ from: location }}
        replace
      />
    );
  }

  if (adminOnly && !isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
