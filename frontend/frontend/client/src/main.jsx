// src/main.jsx
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import App from "./App.jsx";
import PosApp from "./pos/PosApp.jsx";
import { AuthProvider } from "./pos/AuthContext.jsx";
import "./index.css";

// ✅ sonner (toasts)
import { Toaster } from "sonner";
import "sonner/dist/styles.css";

ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
        <BrowserRouter>
            <AuthProvider>
                <Routes>
                    <Route path="/" element={<App />} />
                    <Route path="/pos/*" element={<PosApp />} />
                    <Route path="*" element={<Navigate to="/" />} />
                </Routes>

                {/* ✅ Toaster должен быть смонтирован один раз в корне */}
                <Toaster
                    position="top-right"
                    closeButton
                    richColors
                    expand={false}
                    duration={3200}
                />
            </AuthProvider>
        </BrowserRouter>
    </React.StrictMode>
);
