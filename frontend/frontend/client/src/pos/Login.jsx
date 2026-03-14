// client/src/pos/Login.jsx
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "./AuthContext.jsx";

const BRAND = {
    primary: "#b026ff",
    glow:
        "0 0 16px rgba(176,38,255,0.7), 0 0 36px rgba(176,38,255,0.55), 0 0 72px rgba(176,38,255,0.45)",
};

export default function Login() {
    const { login } = useAuth();
    const nav = useNavigate();
    const loc = useLocation();

    const [email, setEmail] = useState("");
    const [pin, setPin] = useState("");
    const [err, setErr] = useState("");
    const [showPin, setShowPin] = useState(false);
    const [caps, setCaps] = useState(false);
    const [loading, setLoading] = useState(false);

    const emailOk = useMemo(() => /\S+@\S+\.\S+/.test(email.trim()), [email]);
    const pinOk = useMemo(() => String(pin).trim().length >= 4, [pin]);
    const canSubmit = emailOk && pinOk && !loading;

    useEffect(() => {
        const onKey = (e) => setCaps(e.getModifierState && e.getModifierState("CapsLock"));
        window.addEventListener("keydown", onKey);
        window.addEventListener("keyup", onKey);
        return () => {
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("keyup", onKey);
        };
    }, []);

    const onSubmit = async (e) => {
        e.preventDefault();
        if (!canSubmit) return;
        setErr("");
        setLoading(true);
        try {
            const { user } = await login(email.trim(), pin.trim());
            const fallbackOwner = loc.state?.from?.pathname || "/pos/welcome";
            const to = user?.role === "EMPLOYEE" ? "/pos/shifts" : fallbackOwner;
            nav(to, { replace: true });
        } catch (e) {
            setErr(e?.message || "Ошибка входа");
            setLoading(false);
        }
    };

    return (
        <div className="relative min-h-screen grid place-items-center overflow-hidden">
            <div
                className="absolute inset-0 -z-10"
                style={{
                    background:
                        "radial-gradient(60vw 60vh at 15% 25%, rgba(176,38,255,0.12), transparent 60%), radial-gradient(50vw 50vh at 85% 70%, rgba(176,38,255,0.1), transparent 60%), #0a0a0a",
                }}
            />
            <div
                className="absolute left-0 right-0 top-0 h-[2px] -z-10"
                style={{
                    background: `linear-gradient(90deg, transparent, ${BRAND.primary}, transparent)`,
                    filter: "blur(0.6px)",
                }}
            />

            <motion.form
                onSubmit={onSubmit}
                initial={{ y: 16, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: "spring", stiffness: 130, damping: 14 }}
                className="w-[92vw] max-w-md relative rounded-3xl p-6 md:p-8 bg-zinc-950/70 backdrop-blur-md border"
                style={{ borderColor: BRAND.primary, boxShadow: BRAND.glow }}
            >
                <motion.div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 rounded-3xl"
                    style={{ boxShadow: BRAND.glow }}
                    animate={{ opacity: [0.8, 1, 0.8] }}
                    transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                />

                <div className="flex items-center gap-3 mb-5">
                    <div
                        className="h-10 w-10 rounded-2xl border grid place-items-center"
                        style={{ borderColor: BRAND.primary, boxShadow: BRAND.glow }}
                    >
            <span className="text-xs font-extrabold" style={{ color: BRAND.primary }}>
              CO
            </span>
                    </div>
                    <div className="flex-1">
                        <h1
                            className="text-white text-xl md:text-2xl font-extrabold leading-tight"
                            style={{ textShadow: BRAND.glow }}
                        >
                            Вход для сотрудников
                        </h1>
                        <p className="text-white/50 text-xs">
                            Доступ к POS и управлению сменами
                        </p>
                    </div>
                </div>

                {/* Email */}
                <label className="block text-white/80 text-sm mb-1">Email</label>
                <input
                    type="email"
                    inputMode="email"
                    autoComplete="username"
                    autoFocus
                    className="w-full mb-3 px-3 py-2.5 rounded-xl bg-black/60 border text-white placeholder-white/30 outline-none focus:ring-0"
                    style={{ borderColor: email ? (emailOk ? BRAND.primary : "#ef4444") : "#3f3f46" }}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@work.com"
                />

                {/* PIN */}
                <div className="flex items-center justify-between">
                    <label className="block text-white/80 text-sm mb-1">PIN / Пароль</label>
                    <button
                        type="button"
                        className="text-xs text-white/60 hover:text-white/90"
                        onClick={() => setShowPin((v) => !v)}
                    >
                        {showPin ? "Скрыть" : "Показать"}
                    </button>
                </div>
                <input
                    type={showPin ? "text" : "password"}
                    autoComplete="current-password"
                    className="w-full mb-2 px-3 py-2.5 rounded-xl bg-black/60 border text-white placeholder-white/30 outline-none focus:ring-0"
                    style={{ borderColor: pin ? (pinOk ? BRAND.primary : "#ef4444") : "#3f3f46" }}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)} // ✅ теперь можно вводить буквы и цифры
                    placeholder="Введите PIN или пароль"
                    maxLength={32}
                />

                <div className="h-5 mb-2">
                    <AnimatePresence>
                        {caps && (
                            <motion.div
                                key="caps"
                                initial={{ opacity: 0, y: -4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -4 }}
                                className="text-amber-300 text-xs"
                            >
                                Включён Caps Lock
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                {err && <p className="text-red-400 text-sm mb-3">{err}</p>}

                <button
                    disabled={!canSubmit}
                    className="w-full px-4 py-3 rounded-2xl border font-semibold transition active:scale-[0.99]"
                    style={{
                        borderColor: canSubmit ? BRAND.primary : "#3f3f46",
                        color: "#fff",
                        boxShadow: canSubmit ? BRAND.glow : "none",
                        background: canSubmit
                            ? "linear-gradient(90deg, rgba(176,38,255,0.18), rgba(176,38,255,0.08) 60%, rgba(176,38,255,0.18))"
                            : "transparent",
                        opacity: loading ? 0.8 : 1,
                    }}
                >
                    {loading ? "Входим…" : "Войти"}
                </button>

                <div className="mt-4 flex items-center justify-between text-xs text-white/50">
                    <Link to="/" className="hover:text-white/80">← На сайт</Link>
                    {/*<a href="tel:+375297865736" className="hover:text-white/80">*/}
                    {/*    Забыли пароль? Позвоните управляющему*/}
                    {/*</a>*/}
                </div>
            </motion.form>
        </div>
    );
}
