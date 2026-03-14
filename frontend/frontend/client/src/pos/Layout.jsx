import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "./AuthContext.jsx";
import GlobalHelpButton from "./components/GlobalHelpButton.jsx";
import { motion, AnimatePresence } from "framer-motion";

const violet = "#b026ff";
const linkBaseCls =
    "block w-full text-left px-3 py-2 rounded-xl transition text-white/90";
const activeLinkStyle = (isActive) => ({
    boxShadow: isActive ? `0 0 20px ${violet}` : "none",
    background: "transparent",
    color: "white",
    border: isActive ? `2px solid ${violet}` : `1px solid ${violet}`,
});

export default function Layout() {
    const { user, logout } = useAuth();
    const nav = useNavigate();
    const [open, setOpen] = useState(false);

    const exit = () => {
        logout();
        nav("/pos/login", { replace: true });
    };

    return (
        <div className="min-h-screen bg-black text-white">
            {/* mobile header */}
            <div
                className="lg:hidden sticky top-0 z-50 bg-black/80 backdrop-blur border-b h-12 px-4 flex items-center justify-between"
                style={{ borderColor: violet }}
            >
                <div className="font-semibold">Чилл Аут — POS</div>
                <button
                    onClick={() => setOpen((v) => !v)}
                    className="p-2 rounded-lg border text-white/90"
                    style={{ borderColor: violet }}
                    aria-label="Открыть меню"
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                        <path
                            d="M3 6h18M3 12h18M3 18h18"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                        />
                    </svg>
                </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[260px,1fr]">
                {/* mobile drawer */}
                <div className={`${open ? "fixed inset-0 z-40" : "hidden"} lg:hidden`}>
                    <div
                        className="absolute inset-0 bg-black/60"
                        onClick={() => setOpen(false)}
                    />
                    <aside
                        className="absolute left-0 top-0 bottom-0 w-[260px] bg-black border-r p-4 overflow-y-auto"
                        style={{ borderColor: violet }}
                    >
                        <SideNav
                            role={user?.role}
                            onNavigate={() => setOpen(false)}
                            onExit={() => {
                                setOpen(false);
                                exit();
                            }}
                        />
                    </aside>
                </div>

                {/* desktop sidebar */}
                <aside
                    className="hidden lg:block border-r p-4 lg:sticky lg:top-0 lg:h-[100dvh] overflow-y-auto"
                    style={{ borderColor: violet }}
                >
                    <SideNav role={user?.role} onExit={exit} />
                </aside>

                {/* content with transition */}
                <main className="min-w-0 p-4 sm:p-6">
                    <RouteTransition>
                        <Outlet />
                    </RouteTransition>
                </main>
            </div>
        </div>
    );
}

function RouteTransition({ children }) {
    const location = useLocation();
    return (
        <AnimatePresence mode="wait">
            <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
            >
                {children}
            </motion.div>
        </AnimatePresence>
    );
}

function Item({ to, icon, children, onClick }) {
    const handleClick = (e) => {
        if (window.location.pathname === to) {
            e.preventDefault();
            onClick?.();
            return;
        }
        onClick?.();
    };

    return (
        <NavLink
            to={to}
            end
            className={linkBaseCls}
            style={({ isActive }) => activeLinkStyle(isActive)}
            onClick={handleClick}
        >
            <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 inline-grid place-items-center leading-none">
                    {icon}
                </span>
                {children}
            </span>
        </NavLink>
    );
}

function Zone({ title, icon, children, defaultOpen = false }) {
    const [open, setOpen] = useState(defaultOpen);

    return (
        <div className="mt-3">
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="
                    w-full px-3 py-2 rounded-xl border
                    flex items-center justify-between gap-2
                    text-white text-sm
                    transition
                    hover:shadow-[0_0_20px_#b026ff]
                "
                style={{ borderColor: violet }}
            >
                <span className="inline-flex items-center gap-2 font-semibold">
                    <span className="text-lg">{icon}</span>
                    {title}
                </span>

                <motion.span
                    animate={{ rotate: open ? 0 : -90 }}
                    transition={{ duration: 0.15 }}
                    className="text-white/80"
                >
                    ▸
                </motion.span>
            </button>

            <AnimatePresence initial={false}>
                {open && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden mt-2 pl-2"
                    >
                        <div className="space-y-2">{children}</div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

function SideNav({ role, onNavigate, onExit }) {
    const isOwner = role === "OWNER";
    const isAdmin = role === "ADMIN";
    const isSeller = role === "SELLER";
    const canAdminister = isOwner || isAdmin;

    const roleLabel = isSeller
        ? "Продавец"
        : isAdmin
            ? "Администратор"
            : isOwner
                ? "Владелец"
                : role || "Пользователь";

    return (
        <nav>
            <h2 className="text-white font-bold text-lg mb-3">Чилл Аут — POS</h2>
            <p className="text-white/60 text-sm mb-4">
                Вы вошли как: <b>{roleLabel}</b>
            </p>

            {/* ГЛАВНАЯ — отдельная первая кнопка (только админ / владелец) */}
            {canAdminister && (
                <div className="mb-2">
                    <Item to="/pos/welcome" icon="🏠" onClick={onNavigate}>
                        Главная
                    </Item>
                </div>
            )}

            {/* ЗОНА 1: Продажи и касса */}
            <Zone title="Продажи и касса" icon="🧾" defaultOpen={false}>
                <Item to="/pos/sales" icon="🛒" onClick={onNavigate}>
                    Продажа
                </Item>
                <Item to="/pos/shifts" icon="📅" onClick={onNavigate}>
                    Смены
                </Item>

                {/* История чеков — только админ/владелец */}
                {canAdminister && (
                    <Item to="/pos/receipts" icon="📜" onClick={onNavigate}>
                        История чеков
                    </Item>
                )}

                <Item to="/pos/loyalty" icon="🎟️" onClick={onNavigate}>
                    Карта постоянного клиента
                </Item>
            </Zone>

            {/* ЗОНА 2: Товары и склад (только админ / владелец) */}
            {canAdminister && (
                <Zone title="Товары и склад" icon="📦" defaultOpen={false}>
                    <Item to="/pos/brands" icon="🏷️" onClick={onNavigate}>
                        Бренды
                    </Item>
                    <Item to="/pos/flavors" icon="🌈" onClick={onNavigate}>
                        Вкусы
                    </Item>
                    <Item to="/pos/products" icon="📦" onClick={onNavigate}>
                        Товары и цены
                    </Item>
                </Zone>
            )}

            {/* ЗОНА 3: Закупки (только админ / владелец) */}
            {canAdminister && (
                <Zone title="Закупки" icon="🚚" defaultOpen={false}>
                    <Item to="/pos/receiving" icon="🚚" onClick={onNavigate}>
                        Приёмка
                    </Item>
                    <Item to="/pos/suppliers" icon="📖" onClick={onNavigate}>
                        Поставщики
                    </Item>
                </Zone>
            )}

            {/* ЗОНА 4: Управление (только админ / владелец) */}
            {canAdminister && (
                <Zone title="Управление" icon="⚙️" defaultOpen={false}>
                    <Item to="/pos/users" icon="👥" onClick={onNavigate}>
                        Пользователи
                    </Item>
                    <div className="pt-1">
                        <GlobalHelpButton />
                    </div>
                </Zone>
            )}

            {/* ЗОНА 5: Отчетность и аналитика (только админ / владелец) */}
            {canAdminister && (
                <Zone title="Отчетность и аналитика" icon="📊" defaultOpen={false}>
                    <Item to="/pos/reports" icon="📈" onClick={onNavigate}>
                        Отчёты
                    </Item>
                    <Item to="/pos/analytics" icon="📊" onClick={onNavigate}>
                        Аналитика
                    </Item>
                </Zone>
            )}

            <button
                onClick={onExit}
                className="mt-6 w-full px-3 py-2 rounded-xl border text-white inline-flex items-center justify-center gap-2"
                style={{ borderColor: violet }}
            >
                <span className="w-4 h-4 inline-flex items-center justify-center">
                    🚪
                </span>
                Выйти
            </button>
        </nav>
    );
}
