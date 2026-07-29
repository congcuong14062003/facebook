import { Navigate, Outlet, useLocation } from "react-router-dom";
import LoadingSkeleton from "../components/common/LoadingSkeleton";
import { useAuth } from "../store/AuthContext";

export default function ProtectedRoute({ roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="mx-auto max-w-lg p-8"><LoadingSkeleton count={2} /></div>;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <Outlet />;
}

