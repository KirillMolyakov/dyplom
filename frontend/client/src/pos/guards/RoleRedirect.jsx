// client/src/pos/guards/RoleRedirect.jsx
import { Navigate } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";

/** /pos → для OWNER на welcome, для SELLER на sales */
export default function RoleRedirect() {
    const { user } = useAuth();
    if (!user) return <Navigate to="/pos/login" replace />;
    return <Navigate to={user.role === "OWNER" ? "/pos/welcome" : "/pos/sales"} replace />;
}
