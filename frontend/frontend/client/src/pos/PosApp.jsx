import { Routes, Route, Navigate } from "react-router-dom";
import ProtectedRoute from "./ProtectedRoute.jsx";
import RequireRole from "./guards/RequireRole.jsx";
import RoleRedirect from "./guards/RoleRedirect.jsx";

import Layout from "./Layout.jsx";
import Login from "./Login.jsx";

import Users from "./pages/Users.jsx";
import Loyalty from "./pages/Loyalty.jsx";
import Suppliers from "./pages/Suppliers.jsx";
import Brands from "./pages/Brands.jsx";
import Flavors from "./pages/Flavors.jsx";
import Products from "./pages/Products.jsx";
import Sales from "./pages/Sales.jsx";
import Shifts from "./pages/Shifts.jsx";
import Receipts from "./pages/Receipts.jsx";
import Receiving from "./pages/Receiving.jsx";
import Reports from "./pages/Reports.jsx";
import Welcome from "./pages/Welcome.jsx";
import Collabs from "./pages/Collabs.jsx";
import Analytics from "./pages/Analytics.jsx";
// ➕ НОВОЕ:
import Transfers from "./pages/Transfers.jsx";

export default function PosApp() {
    return (
        <Routes>
            <Route path="login" element={<Login />} />
            <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
                <Route index element={<RoleRedirect />} />

                {/* всем авторизованным */}
                <Route path="sales" element={<Sales />} />
                <Route path="shifts" element={<Shifts />} />
                <Route path="receiving" element={<Receiving />} />
                <Route path="loyalty" element={<Loyalty />} />

                {/* только OWNER */}
                <Route path="welcome" element={<RequireRole allow={["OWNER"]}><Welcome /></RequireRole>} />
                <Route path="reports" element={<RequireRole allow={["OWNER"]}><Reports /></RequireRole>} />
                <Route path="receipts" element={<RequireRole allow={["OWNER"]}><Receipts /></RequireRole>} />
                <Route path="suppliers" element={<RequireRole allow={["OWNER"]}><Suppliers /></RequireRole>} />
                <Route path="brands" element={<RequireRole allow={["OWNER"]}><Brands /></RequireRole>} />
                <Route path="flavors" element={<RequireRole allow={["OWNER"]}><Flavors /></RequireRole>} />
                <Route path="products" element={<RequireRole allow={["OWNER"]}><Products /></RequireRole>} />
                <Route path="users" element={<RequireRole allow={["OWNER"]}><Users /></RequireRole>} />
                <Route path="analytics" element={<Analytics />} />
                <Route path="collabs" element={<Collabs />} />

                {/* ➕ НОВОЕ: Перемещения только для владельца */}
                <Route
                    path="transfers"
                    element={
                        <RequireRole allow={["OWNER"]}>
                            <Transfers />
                        </RequireRole>
                    }
                />
            </Route>

            <Route path="*" element={<Navigate to="/pos/login" replace />} />
        </Routes>
    );
}
