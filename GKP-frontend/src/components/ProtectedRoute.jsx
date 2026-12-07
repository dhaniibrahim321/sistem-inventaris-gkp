
import { Navigate, Outlet } from 'react-router-dom';
import { getStoredUser, normalizeRole } from '../services/userService';

export default function ProtectedRoute({ allowedRoles } = {}) {
  const token = localStorage.getItem('token');

  if (!token) {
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
