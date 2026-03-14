import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext.jsx";

export default function ProtectedRoute({ children }) {
    const { user } = useAuth();
    const loc = useLocation();
    if (!user) return <Navigate to="/pos/login" state={{ from: loc }} replace />;
    return children;
}
