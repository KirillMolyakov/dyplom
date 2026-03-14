// client/src/pos/guards/RequireRole.jsx
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";

/** Показывает children только если user.role ∈ allow */
export default function RequireRole({ allow = [], children }) {
    const { user, loading } = useAuth();
    const location = useLocation();

    if (loading) return null; // можно спиннер

    if (!user) {
        return <Navigate to="/pos/login" state={{ from: location }} replace />;
    }
    if (!allow.includes(user.role)) {
        // продавца отправим в «Продажа»
        return <Navigate to="/pos/sales" replace />;
    }
    return children;
}
