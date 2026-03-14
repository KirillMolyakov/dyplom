// client/src/pos/pages/Welcome.jsx
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import DashboardTopTiles from "../components/reports/DashboardTopTiles.jsx";
import { api, setShopId as persistShopId, getShopId } from "../api.js";
import { today } from "../utils/dates.js";

const BRAND = {
    primary: "#b026ff",
    glow:
        "0 0 16px rgba(176,38,255,0.7), 0 0 36px rgba(176,38,255,0.55), 0 0 72px rgba(176,38,255,0.45)",
};

export default function Welcome() {
    const nav = useNavigate();

    const [shops, setShops] = useState([]);               // [{id, code, title, active}]
    const [shopsLoading, setShopsLoading] = useState(true);

    const [totals, setTotals] = useState(null);
    const [openShift, setOpenShift] = useState(null);

    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const [shopId, setShopIdState] = useState(() => Number(getShopId() || 0));

    const shopsList = useMemo(() => {
        return [...shops]
            .filter((s) => s.active !== false)
            .sort((a, b) => Number(a.id) - Number(b.id));
    }, [shops]);

    async function loadShops() {
        setError("");
        setShopsLoading(true);
        try {
            const list = await api("/shops"); // ожидаем [{id, code, name, active:true}]
            const mapped = (Array.isArray(list) ? list : []).map((s) => ({
                id: Number(s.id),
                code: s.code || "",
                title: s.name || `Shop #${s.id}`,
                active: s.active !== false,
            }));
            setShops(mapped);

            // если магазин не выбран — выберем первый доступный
            const current = Number(getShopId() || 0);
            const currentOk = mapped.some((x) => x.id === current && x.active !== false);
            if (!currentOk) {
                const first = mapped.find((x) => x.active !== false);
                if (first) {
                    persistShopId(first.id);
                    setShopIdState(first.id);
                }
            }
        } catch (e) {
            console.warn("[loadShops]", e);
            setShops([]);
            setError(e?.message || "Не удалось загрузить магазины");
        } finally {
            setShopsLoading(false);
        }
    }

    async function chooseShop(id) {
        const sid = Number(id);
        if (!Number.isInteger(sid) || sid <= 0) return;
        if (busy) return;

        setBusy(true);
        setError("");

        try {
            // локально фиксируем выбор
            persistShopId(sid);
            setShopIdState(sid);

            // сохраняем выбор на бэке (cookie shop_id)
            await api("/pos/shop/select", {
                method: "POST",
                body: { shop_id: sid },
            });

            await loadToday(sid);
        } catch (e) {
            console.warn("[chooseShop]", e);
            setError(e?.message || "Не удалось выбрать магазин");
        } finally {
            setBusy(false);
        }
    }

    async function loadToday(currentShopId = shopId) {
        setError("");
        try {
            const d = today();

            const dashWithShop = api(
                `/dashboard?from=${d}&to=${d}&group=day&shop_id=${encodeURIComponent(currentShopId || "")}`
            );
            const dashNoShop = api(`/dashboard?from=${d}&to=${d}&group=day`);

            const [dash1, dash2, shifts] = await Promise.allSettled([
                dashWithShop,
                dashNoShop,
                api(`/shifts?limit=1`),
            ]);

            if (dash1.status === "fulfilled" && dash1.value) {
                setTotals(dash1.value?.totals || null);
            } else if (dash2.status === "fulfilled") {
                setTotals(dash2.value?.totals || null);
            } else {
                setTotals(null);
            }

            if (shifts.status === "fulfilled") {
                const first = Array.isArray(shifts.value) ? shifts.value[0] : null;
                setOpenShift(first || null);
            } else {
                setOpenShift(null);
            }
        } catch (e) {
            console.warn("[loadToday]", e);
            setError(e?.message || "Ошибка загрузки дашборда");
        }
    }

    // старт: грузим магазины и дашборд
    useEffect(() => {
        (async () => {
            await loadShops();
            await loadToday(Number(getShopId() || shopId || 0));
        })().catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // если shopId меняется — обновим дашборд
    useEffect(() => {
        if (!shopId) return;
        loadToday(shopId).catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [shopId]);

    const shiftChip = useMemo(() => {
        if (!openShift) return { text: "Смена не открыта", tone: "idle" };

        // NOTE: у тебя тут было openShift.is_open(d.display) — это выглядит как баг.
        // оставлю максимально безопасно:
        const isOpen = openShift?.is_open === true || openShift?.is_open === 1;
        return isOpen
            ? { text: `Смена #${openShift.id} открыта`, tone: "ok" }
            : { text: `Смена #${openShift.id} закрыта`, tone: "warn" };
    }, [openShift]);

    return (
        <div className="relative text-white">
            <div
                className="absolute inset-0 -z-10 pointer-events-none"
                style={{
                    background:
                        "radial-gradient(60vw 60vh at 12% 20%, rgba(176,38,255,0.10), transparent 60%), radial-gradient(50vw 50vh at 85% 75%, rgba(176,38,255,0.08), transparent 60%)",
                }}
            />
            <div
                className="absolute left-0 right-0 top-0 h-[2px] -z-10"
                style={{
                    background: `linear-gradient(90deg, transparent, ${BRAND.primary}, transparent)`,
                    filter: "blur(0.6px)",
                }}
            />

            {/* Заголовок и статус */}
            <div className="mb-5 flex flex-wrap items-center gap-3">
                <h1
                    className="text-2xl md:text-3xl font-extrabold leading-tight"
                    style={{ textShadow: BRAND.glow }}
                >
                    Добро пожаловать 👋
                </h1>

                <ShopSwitcher
                    shops={shopsList}
                    currentId={Number(shopId)}
                    busy={busy || shopsLoading}
                    onSelect={chooseShop}
                />

                <StatusChip tone={shiftToneToChip(shiftChip.tone)}>
                    {shiftChip.text}
                </StatusChip>

                {(busy || shopsLoading) && <StatusChip tone="loading">Обновляем…</StatusChip>}
            </div>

            {/* Ошибка */}
            <AnimatePresence>
                {error && (
                    <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="mb-4 rounded-2xl border px-4 py-3 text-sm bg-red-950/30"
                        style={{ borderColor: "#ef4444" }}
                    >
                        {error}
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Верхние тайлы */}
            <div className="relative">
                {totals ? (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                        <DashboardTopTiles totals={totals} />
                    </motion.div>
                ) : (
                    <SkeletonTiles />
                )}
            </div>

            {/* Быстрые действия */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-6">
                <QuickCard icon="🛒" title="К продажам" onClick={() => nav("/pos/sales")} />
                <QuickCard icon="🧾" title="История чеков" onClick={() => nav("/pos/receipts")} />
                <QuickCard icon="📅" title="Смены" onClick={() => nav("/pos/shifts")} />
                <QuickCard icon="📈" title="Отчёты" onClick={() => nav("/pos/reports")} />
            </div>
        </div>
    );
}

/* ===== ShopSwitcher ===== */

function ShopSwitcher({ shops, currentId, busy, onSelect }) {
    const [open, setOpen] = useState(false);
    const [q, setQ] = useState("");

    const current = shops.find((s) => s.id === currentId) || null;

    const filtered = useMemo(() => {
        const query = q.trim().toLowerCase();
        if (!query) return shops;
        return shops.filter((s) => {
            const title = (s.title || "").toLowerCase();
            const code = (s.code || "").toLowerCase();
            return title.includes(query) || code.includes(query);
        });
    }, [shops, q]);

    const handleSelect = (id) => {
        setOpen(false);
        onSelect?.(id);
    };

    return (
        <div className="relative inline-block">
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                disabled={busy}
                className={`
          px-3 py-1.5 rounded-2xl border text-xs sm:text-sm
          inline-flex items-center gap-2
          bg-black/60
          ${busy ? "opacity-60 cursor-default" : "hover:bg-black/80"}
        `}
                style={{ borderColor: BRAND.primary, boxShadow: BRAND.glow }}
            >
                <span className="text-xs text-white/60">Магазин:</span>
                <span className="font-semibold">{current ? current.title : "—"}</span>
                <motion.span
                    animate={{ rotate: open ? 180 : 0 }}
                    transition={{ duration: 0.15 }}
                    className="text-xs text-white/70"
                >
                    ▾
                </motion.span>
            </button>

            <AnimatePresence>
                {open && (
                    <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 6 }}
                        transition={{ duration: 0.16 }}
                        className="
              absolute mt-2 w-[260px] sm:w-[320px] z-30
              rounded-2xl border bg-black/95 backdrop-blur
              shadow-[0_0_40px_rgba(0,0,0,0.8)]
              overflow-hidden
            "
                        style={{ borderColor: BRAND.primary }}
                    >
                        <div className="p-2 border-b border-zinc-800">
                            <input
                                type="text"
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                placeholder="Поиск магазина по названию или коду..."
                                className="
                  w-full px-3 py-1.5 rounded-xl bg-black/60
                  text-xs sm:text-sm text-white
                  outline-none border border-zinc-700
                  focus:border-[#b026ff]
                "
                            />
                        </div>

                        <div className="max-h-72 overflow-y-auto py-1">
                            {filtered.length === 0 && (
                                <div className="px-3 py-2 text-xs text-white/50">Ничего не найдено</div>
                            )}

                            {filtered.map((shop) => {
                                const active = shop.id === currentId;
                                return (
                                    <button
                                        key={shop.id}
                                        type="button"
                                        onClick={() => handleSelect(shop.id)}
                                        className={`
                      w-full px-3 py-2 text-left text-xs sm:text-sm
                      flex items-center gap-2
                      ${active ? "bg-zinc-900" : "hover:bg-zinc-900/70"}
                    `}
                                    >
                                        <span className="font-medium">{shop.title}</span>
                                        {shop.code ? (
                                            <span className="text-[11px] text-white/50">({shop.code})</span>
                                        ) : null}
                                        {active && (
                                            <span className="ml-auto text-[11px] text-emerald-400">выбран</span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

/* ===== UI helpers ===== */

function StatusChip({ tone = "info", children }) {
    const style =
        {
            info: { bc: "bg-black/40", br: BRAND.primary, color: "#fff", glow: BRAND.glow },
            ok: { bc: "bg-emerald-900/20", br: "#10b981", color: "#d1fae5", glow: "0 0 22px rgba(16,185,129,0.35)" },
            warn: { bc: "bg-amber-900/20", br: "#f59e0b", color: "#ffedd5", glow: "0 0 22px rgba(245,158,11,0.35)" },
            idle: { bc: "bg-zinc-900/40", br: "#3f3f46", color: "#d4d4d8", glow: "none" },
            loading: { bc: "bg-indigo-900/20", br: "#818cf8", color: "#e0e7ff", glow: "0 0 22px rgba(129,140,248,0.35)" },
        }[tone] || {};

    return (
        <span
            className={`px-2.5 py-1 rounded-xl text-xs border ${style.bc}`}
            style={{ borderColor: style.br, color: style.color, boxShadow: style.glow }}
        >
      {children}
    </span>
    );
}

function shiftToneToChip(tone) {
    if (tone === "ok") return "ok";
    if (tone === "warn") return "warn";
    return "idle";
}

function QuickCard({ icon, title, onClick }) {
    return (
        <button
            onClick={onClick}
            className="group rounded-2xl border bg-zinc-900/40 p-4 text-left transition hover:bg-zinc-900/60"
            style={{ borderColor: BRAND.primary }}
            aria-label={title}
            type="button"
        >
            <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl border text-lg transition" style={{ borderColor: BRAND.primary, boxShadow: BRAND.glow }}>
                    <span aria-hidden>{icon}</span>
                </div>
                <div className="font-semibold">{title}</div>
            </div>
        </button>
    );
}

function SkeletonTiles() {
    return (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[...Array(4)].map((_, i) => (
                <div
                    key={i}
                    className="rounded-2xl border bg-zinc-900/30 p-4 overflow-hidden"
                    style={{ borderColor: "#3f3f46" }}
                >
                    <div className="h-3 w-24 rounded bg-zinc-800 animate-pulse mb-3" />
                    <div className="h-6 w-32 rounded bg-zinc-800 animate-pulse" />
                </div>
            ))}
        </div>
    );
}
