import { Navigate } from "react-router";
import { useAuth } from "../hooks/useAuth.jsx";
import { LoadingState } from "./StateViews.jsx";

export function ProtectedRoute({ children, requireRole }) {
    const { user, loading } = useAuth();

    if (loading) return <LoadingState label="Checking session..." />;
    if (!user) return <Navigate to="/auth" replace />;
    if (requireRole) {
        const hasRole = requireRole === "ADMIN"
            ? user.roles?.some((r) => ["ADMIN", "TENANT_ADMIN", "SUPER_ADMIN"].includes(r))
            : user.roles?.includes(requireRole);
        if (!hasRole) {
            return <Navigate to="/" replace />;
        }
    }
    return children;
}
