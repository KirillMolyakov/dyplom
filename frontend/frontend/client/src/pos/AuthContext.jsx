// src/pos/AuthContext.jsx
import { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api.js";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(() => {
        try {
            const raw = localStorage.getItem("pos:current_user");
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    });

    // синхронизация между вкладками
    useEffect(() => {
        const onStorage = (e) => {
            if (e.key === "pos:current_user") {
                try { setUser(e.newValue ? JSON.parse(e.newValue) : null); }
                catch { setUser(null); }
            }
        };
        window.addEventListener("storage", onStorage);
        return () => window.removeEventListener("storage", onStorage);
    }, []);

    // (опционально) синк сессии при загрузке вкладки
    useEffect(() => {
        let stop = false;
        (async () => {
            try {
                const r = await api("/auth/me");
                if (!stop && r?.user) {
                    setUser(r.user);
                    localStorage.setItem("pos:current_user", JSON.stringify(r.user));
                }
            } catch {
                // молча, если нет сессии
            }
        })();
        return () => { stop = true; };
    }, []);

    const login = async (email, pin) => {
        const r = await api("/auth/login", {
            method: "POST",
            body: { email, pin },        // без JSON.stringify
        });
        const u = r?.user ?? null;
        if (!u) throw new Error("Ошибка входа");
        setUser(u);
        localStorage.setItem("pos:current_user", JSON.stringify(u));
        return { user: u };
    };

    const logout = async () => {
        try { await api("/auth/logout", { method: "POST" }); } catch {}
        localStorage.removeItem("pos:current_user");
        setUser(null);
    };

    // подтверждение владельцем — не меняем текущую сессию!
    const approveDiscount = async (ownerEmail, ownerPin) => {
        try {
            const r = await api("/auth/approve-owner", {
                method: "POST",
                body: { email: ownerEmail, pin: ownerPin },
            });
            return !!r?.ok;
        } catch {
            return false;
        }
    };

    return (
        <AuthCtx.Provider value={{ user, login, logout, approveDiscount }}>
            {children}
        </AuthCtx.Provider>
    );
}

export const useAuth = () => useContext(AuthCtx);
