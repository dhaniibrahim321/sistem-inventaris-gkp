
import { Navigate, Outlet } from 'react-router-dom';
import { clearAuthSession, isStoredTokenActive } from '../services/apiClient';
import { getStoredUser, normalizeRole } from '../services/userService';

export default function ProtectedRoute({ allowedRoles } = {}) {
  if (!isStoredTokenActive()) {
    clearAuthSession();
    return <Navigate to="/" replace />;
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
    const user = getStoredUser();
    const role = normalizeRole(user?.role);
    if (!allowedRoles.includes(role)) {
      return <Navigate to="/dashboard" replace />;
    }
  }

  return <Outlet />;
}
