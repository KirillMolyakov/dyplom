import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";

export default function MobileNav({
                                      open,
                                      onClose,
                                      brand = { name: "Меню", logo: "", primary: "#b026ff" },
                                      items = [],
                                      onNavigate,  // (item) => void
                                      footer,      // произвольный JSX снизу
                                  }) {
    const primary = brand?.primary || "#b026ff";

    // Лочим скролл страницы, пока открыта шторка
    useEffect(() => {
        if (!open) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.body.style.overflow = prev; };
    }, [open]);

    const go = (item) => {
        if (onNavigate) onNavigate(item);
        onClose?.();
    };

    return (
        <AnimatePresence>
            {open && (
                <motion.div
                    className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={onClose}
                >
                    <motion.aside
                        initial={{ x: "100%" }}
                        animate={{ x: 0 }}
                        exit={{ x: "100%" }}
                        transition={{ type: "spring", stiffness: 260, damping: 28 }}
                        className="absolute right-0 top-0 h-full w-[86vw] max-w-[420px] bg-zinc-950 border-l p-5 flex flex-col"
                        style={{ borderColor: primary }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Заголовок шторки */}
                        <div className="flex items-center gap-3">
                            <div
                                className="h-9 w-9 rounded-full overflow-hidden border flex items-center justify-center bg-black"
                                style={{ borderColor: primary, boxShadow: `0 0 20px ${primary}66` }}
                            >
                                {brand?.logo ? (
                                    <img src={brand.logo} alt="logo" className="h-7 w-7 object-contain" />
                                ) : (
                                    <span style={{ color: primary }}>LOGO</span>
                                )}
                            </div>
                            <div className="font-semibold text-white/90 truncate">
                                {brand?.name || "Меню"}
                            </div>
                            <button
                                onClick={onClose}
                                className="ml-auto p-2 rounded-lg border text-white/70 hover:text-white"
                                aria-label="Закрыть меню"
                                style={{ borderColor: primary }}
                            >
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                                    <path d="M6 6l12 12M18 6l-12 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                                </svg>
                            </button>
                        </div>

                        {/* Пункты меню */}
                        <nav className="mt-4 flex-1 overflow-y-auto divide-y divide-zinc-800">
                            {items.map((it) => (
                                <button
                                    key={it.label}
                                    onClick={() => go(it)}
                                    className="w-full text-left px-1 py-3 text-white/90 hover:text-white"
                                >
                                    {it.label}
                                </button>
                            ))}
                        </nav>

                        {/* Нижняя зона (кнопки «Вход», «Позвонить», и т.п.) */}
                        {footer ? <div className="pt-3 border-t border-zinc-800">{footer}</div> : null}
                    </motion.aside>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
