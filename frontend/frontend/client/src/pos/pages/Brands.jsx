// client/src/pos/pages/Brands.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api.js";
import { useShopId } from "../utils/useShop.js";

const violet = "#b026ff";

/* ------------------------- toast ------------------------- */
function useToast() {
    const [toast, setToast] = useState(null);
    const show = (t) =>
        setToast({
            id: Date.now(),
            type: t.type || "success",
            title: t.title || "",
            message: t.message || "",
            timeout: t.timeout ?? 2200,
        });
    const hide = () => setToast(null);
    useEffect(() => {
        if (!toast) return;
        const tm = setTimeout(() => setToast(null), toast.timeout);
        return () => clearTimeout(tm);
    }, [toast?.id]);
    return { toast, show, hide };
}
function TopToast({ toast, onClose }) {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        if (!toast) {
            setMounted(false);
            return;
        }
        const r = requestAnimationFrame(() => setMounted(true));
        return () => cancelAnimationFrame(r);
    }, [toast?.id]); // ok, когда toast null — эффект просто сбросит mounted

    if (!toast) return null;

    const colors =
        toast.type === "danger"
            ? "border-red-500/60 shadow-red-500/10"
            : toast.type === "info"
                ? "border-blue-500/60 shadow-blue-500/10"
                : "border-emerald-500/60 shadow-emerald-500/10";

    return (
        <div className="pointer-events-none fixed top-4 left-0 right-0 z-[60] flex justify-center items-start">
            <div
                className={`pointer-events-auto inline-flex max-w-[640px] items-center gap-3 rounded-2xl border bg-zinc-900/90 px-4 py-3 text-white shadow-xl ${colors}`}
                style={{
                    transition: "transform .22s ease, opacity .22s ease",
                    transform: mounted ? "translateY(0) scale(1)" : "translateY(-6px) scale(.98)",
                    opacity: mounted ? 1 : 0,
                }}
                role="status"
            >
                <div className="text-base font-semibold truncate">{toast.title}</div>
                {toast.message ? (
                    <div className="truncate text-sm text-white/80">{toast.message}</div>
                ) : null}
                <button
                    onClick={onClose}
                    className="ml-2 rounded-lg px-2 py-1 text-white/60 hover:text-white"
                    title="Закрыть"
                >
                    ×
                </button>
            </div>
        </div>
    );
}

/* ----------------------- /toast ------------------------- */

/* ----------------------- Modal -------------------------- */
function Modal({ open, onClose, title, children, footer }) {
    const [mounted, setMounted] = useState(false);
    const backdropRef = useRef(null);

    useEffect(() => {
        if (!open) return;
        const r = requestAnimationFrame(() => setMounted(true));
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const onKey = (e) => e.key === "Escape" && onClose?.();
        window.addEventListener("keydown", onKey);
        return () => {
            cancelAnimationFrame(r);
            document.body.style.overflow = prev;
            window.removeEventListener("keydown", onKey);
            setMounted(false);
        };
    }, [open, onClose]);

    if (!open) return null;

    const closeOnBackdrop = (e) => {
        if (e.target === backdropRef.current) onClose?.();
    };

    return (
        <div
            ref={backdropRef}
            onMouseDown={closeOnBackdrop}
            className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/50"
            style={{ backdropFilter: "blur(2px)" }}
            aria-modal="true"
            role="dialog"
        >
            <div
                className="w-full sm:w-[560px] max-h-[92vh] sm:max-h-[86vh] overflow-auto rounded-t-2xl sm:rounded-2xl border bg-zinc-900"
                style={{
                    borderColor: violet,
                    transition: "transform .22s ease, opacity .22s ease",
                    transform: mounted ? "translateY(0)" : "translateY(8px)",
                    opacity: mounted ? 1 : 0,
                }}
                onMouseDown={(e) => e.stopPropagation()}
            >
                <div
                    className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-zinc-900/80 px-4 py-3"
                    style={{ borderColor: violet }}
                >
                    <h3 className="text-lg font-semibold text-white">{title}</h3>
                    <button
                        onClick={onClose}
                        className="rounded-lg px-2 py-1 text-white/60 hover:text-white"
                        aria-label="Закрыть"
                    >
                        ×
                    </button>
                </div>
                <div className="p-4">{children}</div>
                {footer ? (
                    <div className="sticky bottom-0 border-t bg-zinc-900/80 px-4 py-3" style={{ borderColor: violet }}>
                        {footer}
                    </div>
                ) : null}
            </div>
        </div>
    );
}
/* --------------------- /Modal --------------------------- */

/* -------- карточка бренда для мобилки -------- */
function BrandCard({ row, onEdit, onToggle, onDelete }) {
    const active = row.active !== false;
    return (
        <div className="rounded-xl border bg-zinc-900/40 p-3" style={{ borderColor: violet }}>
            <div className="flex items-center gap-2">
                <div className="font-semibold truncate">{row.name}</div>
                <span className="ml-auto text-xs px-2 py-0.5 rounded border" style={{ borderColor: violet }}>
          ID {row.id}
        </span>
            </div>

            <div className="mt-2">
        <span className={`px-2 py-0.5 rounded text-xs ${active ? "bg-green-700/40" : "bg-zinc-700/40"}`}>
          {active ? "Активен" : "Архив"}
        </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
                <button onClick={onEdit} className="px-3 py-2 rounded-lg border text-sm" style={{ borderColor: violet }}>
                    Изменить
                </button>
                <button onClick={onToggle} className="px-3 py-2 rounded-lg border text-sm" style={{ borderColor: violet }}>
                    {active ? "В архив" : "Вернуть"}
                </button>
                <button
                    onClick={onDelete}
                    className="col-span-2 px-3 py-2 rounded-lg border text-sm border-red-500 text-red-300"
                >
                    Удалить
                </button>
            </div>
        </div>
    );
}

/* ---------- Быстрая модалка создания категории ---------- */
function QuickCategoryModal({ open, onClose, onSaved, show }) {
    const [title, setTitle] = useState("");
    const [key, setKey] = useState("");
    const [flavorAllowed, setFlavorAllowed] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open) {
            setTitle("");
            setKey("");
            setFlavorAllowed(false);
        }
    }, [open]);

    const toKey = (s) =>
        s
            .toLowerCase()
            .replace(/[ .,+()]/g, "-")
            .replace(/[^a-z0-9-_]+/g, "")
            .replace(/-+/g, "-")
            .replace(/^[-_]+|[-_]+$/g, "");

    const save = async () => {
        const t = title.trim();
        const k = key.trim() || toKey(t);
        if (!t) return show({ type: "danger", title: "Введите название категории" });
        if (!k) return show({ type: "danger", title: "Неверный ключ категории" });

        try {
            setBusy(true);
            const created = await api("/categories", {
                method: "POST",
                body: { key: k, title: t, active: true, flavor_allowed: !!flavorAllowed },
            });
            show({ title: "Категория создана", message: `«${t}»${flavorAllowed ? " • для страницы «Вкусы»" : ""}` });
            onSaved?.(created);
            onClose();
        } catch (e) {
            show({ type: "danger", title: "Ошибка", message: e?.message || "Не удалось создать категорию" });
        } finally {
            setBusy(false);
        }
    };

    if (!open) return null;
    return (
        <Modal
            open={open}
            onClose={onClose}
            title="Новая категория"
            footer={
                <div className="flex gap-2 justify-end">
                    <button onClick={onClose} className="px-4 py-2 rounded-xl border text-white/80" style={{ borderColor: violet }}>
                        Отмена
                    </button>
                    <button onClick={save} disabled={busy} className="px-4 py-2 rounded-xl border text-white font-semibold" style={{ borderColor: violet }}>
                        {busy ? "Создаю…" : "Создать"}
                    </button>
                </div>
            }
        >
            <div>
                <label className="text-sm text-white/70">Название</label>
                <input
                    value={title}
                    onChange={(e) => {
                        const v = e.target.value;
                        setTitle(v);
                        if (!key) setKey(toKey(v));
                    }}
                    className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                    style={{ borderColor: violet }}
                    placeholder="Например: Аксессуары"
                />

                <label className="text-sm text-white/70 mt-3 block">Ключ (slug)</label>
                <input
                    value={key}
                    onChange={(e) => setKey(toKey(e.target.value))}
                    className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                    style={{ borderColor: violet }}
                    placeholder="accessories"
                />
                <p className="text-xs text-white/60 mt-1">
                    Используется в API в поле <b>category</b>. Только латиница/цифры/дефис.
                </p>

                <div className="mt-4">
                    <label className="inline-flex items-center gap-2">
                        <input
                            type="checkbox"
                            className="accent-white"
                            checked={flavorAllowed}
                            onChange={(e) => setFlavorAllowed(e.target.checked)}
                        />
                        <span className="text-white/90">Показывать на странице «Вкусы»</span>
                    </label>
                    <p className="text-xs text-white/60 mt-1">
                        Если включить — категория будет доступна при создании вкусов (liquids/одноразки/снюс/смеси и т.п.).
                    </p>
                </div>
            </div>
        </Modal>
    );
}
/* ---------- Модалка редактирования категории ---------- */
/* ---------- Модалка редактирования категории ---------- */
function EditCategoryModal({ open, category, onClose, onChanged, onAskDelete, show }) {
    const [title, setTitle] = useState("");
    const [key, setKey] = useState("");
    const [flavorAllowed, setFlavorAllowed] = useState(false);
    const [active, setActive] = useState(true);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open && category) {
            setTitle(category.title || "");
            setKey(category.key || "");
            setFlavorAllowed(!!category.flavor_allowed);
            setActive(category.active !== false);
            setBusy(false);
        }
    }, [open, category?.id]);

    if (!open || !category) return null;

    const toKey = (s) =>
        s
            .toLowerCase()
            .replace(/[ .,+()]/g, "-")
            .replace(/[^a-z0-9-_]+/g, "")
            .replace(/-+/g, "-")
            .replace(/^[-_]+|[-_]+$/g, "");

    const save = async () => {
        const t = title.trim();
        const k = key.trim() || toKey(t);
        if (!t) return show({ type: "danger", title: "Введите название категории" });
        if (!k || !/^[a-z0-9-]+$/.test(k))
            return show({
                type: "danger",
                title: "Неверный ключ категории",
                message: "Разрешены только латиница, цифры и дефис",
            });

        try {
            setBusy(true);
            const updated = await api(`/categories/${category.id}`, {
                method: "PATCH",
                body: {
                    title: t,
                    key: k,
                    active,
                    flavor_allowed: !!flavorAllowed,
                },
            });
            show({ title: "Категория обновлена", message: `«${updated.title}»` });
            onChanged?.(updated, "updated");
            onClose?.();
        } catch (e) {
            show({ type: "danger", title: "Ошибка сохранения", message: e?.message || "Не удалось сохранить" });
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal
            open={open}
            onClose={busy ? undefined : onClose}
            title="Редактирование категории"
            footer={
                <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
                    <button
                        type="button"
                        onClick={() => onAskDelete?.(category)}
                        disabled={busy}
                        className="px-4 py-2 rounded-xl border border-red-500 text-red-300 disabled:opacity-60"
                    >
                        Удалить категорию
                    </button>
                    <div className="flex flex-col sm:flex-row gap-2">
                        <button
                            type="button"
                            onClick={save}
                            disabled={busy}
                            className="px-4 py-2 rounded-xl border text-white font-semibold disabled:opacity-60"
                            style={{ borderColor: violet }}
                        >
                            {busy ? "Сохранение…" : "Сохранить"}
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={busy}
                            className="px-4 py-2 rounded-xl border text-white/80 disabled:opacity-60"
                            style={{ borderColor: violet }}
                        >
                            Отмена
                        </button>
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
                <div>
                    <label className="text-sm text-white/70">Название</label>
                    <input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                        style={{ borderColor: violet }}
                        placeholder="Например: Жидкости"
                    />
                </div>

                <div>
                    <label className="text-sm text-white/70">Ключ (slug)</label>
                    <input
                        value={key}
                        onChange={(e) => setKey(toKey(e.target.value))}
                        className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                        style={{ borderColor: violet }}
                        placeholder="liquids"
                    />
                    <p className="text-xs text-white/60 mt-1">
                        Используется в API в поле <b>category</b>. Только латиница/цифры/дефис.
                    </p>
                </div>

                <div className="flex flex-col gap-2">
                    <label className="inline-flex items-center gap-2">
                        <input
                            type="checkbox"
                            className="accent-white"
                            checked={flavorAllowed}
                            onChange={(e) => setFlavorAllowed(e.target.checked)}
                        />
                        <span className="text-white/90">Показывать на странице «Вкусы»</span>
                    </label>
                    <label className="inline-flex items-center gap-2">
                        <input
                            type="checkbox"
                            className="accent-white"
                            checked={active}
                            onChange={(e) => setActive(e.target.checked)}
                        />
                        <span className="text-white/90">Категория активна</span>
                    </label>
                </div>
            </div>
        </Modal>
    );
}

/* ====== МОДАЛКА УДАЛЕНИЯ КАТЕГОРИИ ====== */
function DeleteCategoryModal({ open, row, onClose, onDeleted, show }) {
    const [confirmed, setConfirmed] = useState(false);
    const [typedId, setTypedId] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open) {
            setConfirmed(false);
            setTypedId("");
            setBusy(false);
        }
    }, [open]);

    if (!open || !row) return null;

    const canDelete = confirmed && String(typedId).trim() === String(row.id);

    const doDelete = async () => {
        if (!canDelete || busy) return;
        try {
            setBusy(true);
            await api(`/categories/${row.id}`, { method: "DELETE" });
            show({ title: "Категория удалена", message: `«${row.title}»` });
            onDeleted?.();
            onClose?.();
        } catch (e) {
            show({
                type: "danger",
                title: "Не удалось удалить",
                message: e?.message || "Возможно, есть бренды или товары в этой категории",
            });
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal
            open={open}
            onClose={busy ? undefined : onClose}
            title="Удаление категории"
            footer={
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <label className="inline-flex items-center gap-2">
                        <input
                            type="checkbox"
                            className="accent-red-500"
                            checked={confirmed}
                            onChange={(e) => setConfirmed(e.target.checked)}
                            disabled={busy}
                        />
                        <span className="text-xs sm:text-sm text-white/90">
                            Я понимаю, что восстановить категорию будет невозможно
                        </span>
                    </label>

                    <div className="flex flex-col sm:flex-row gap-2">
                        <button
                            onClick={doDelete}
                            disabled={!canDelete || busy}
                            className={`px-3 py-2 sm:px-4 sm:py-2 rounded-xl border font-semibold text-red-300 ${
                                (!canDelete || busy) ? "opacity-60 cursor-not-allowed" : ""
                            }`}
                            style={{ borderColor: "#ef4444" }}
                        >
                            {busy ? "Удаление…" : "Удалить навсегда"}
                        </button>
                        <button
                            onClick={onClose}
                            disabled={busy}
                            className="px-3 py-2 sm:px-4 sm:py-2 rounded-xl border text-white/70 disabled:opacity-60"
                            style={{ borderColor: violet }}
                        >
                            Отмена
                        </button>
                    </div>
                </div>
            }
        >
            <div className="space-y-3 sm:space-y-4 text-sm sm:text-base">
                <div
                    className="flex items-start gap-2 sm:gap-3 rounded-lg sm:rounded-xl border p-2.5 sm:p-3 bg-black/30"
                    style={{ borderColor: "#ef4444" }}
                >
                    <div className="text-red-400 mt-0.5">⚠️</div>
                    <div className="leading-snug">
                        <div className="text-white font-semibold">Это действие необратимо</div>
                        <div className="text-white/70 text-xs sm:text-sm">
                            Будет удалена категория <b className="text-white">{row.title}</b> (ID {row.id},
                            ключ: <code className="text-xs">{row.key}</code>).
                        </div>
                    </div>
                </div>

                <div className="rounded-lg sm:rounded-xl border p-3 sm:p-3.5 bg-zinc-900/40" style={{ borderColor: violet }}>
                    <div className="grid grid-cols-2 gap-y-1.5 gap-x-3">
                        <div className="text-[11px] sm:text-xs text-white/60">Название</div>
                        <div className="font-medium break-words">{row.title}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">Ключ (slug)</div>
                        <div className="font-medium break-words">{row.key}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">Статус</div>
                        <div className="font-medium">{row.active !== false ? "Активна" : "Архив"}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">ID</div>
                        <div className="font-medium">#{row.id}</div>
                    </div>
                </div>

                <div>
                    <label className="text-xs sm:text-sm text-white/70">
                        Для подтверждения введите ID категории
                    </label>
                    <input
                        value={typedId}
                        onChange={(e) => setTypedId(e.target.value)}
                        className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                        style={{ borderColor: "#ef4444" }}
                        placeholder={`ID: ${row.id}`}
                        inputMode="numeric"
                    />
                    <p className="mt-1 text-[11px] sm:text-xs text-white/60">
                        Введите <b className="text-white">#{row.id}</b> без решётки. Кнопка станет активной после совпадения.
                    </p>
                </div>
            </div>
        </Modal>
    );
}



/* ====== МОДАЛКА УДАЛЕНИЯ БРЕНДА ====== */
function DeleteBrandModal({ open, row, onClose, onDeleted, show }) {
    const [confirmed, setConfirmed] = useState(false);
    const [typedId, setTypedId] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open) {
            setConfirmed(false);
            setTypedId("");
            setBusy(false);
        }
    }, [open]);

    if (!open || !row) return null;

    const canDelete = confirmed && String(typedId).trim() === String(row.id);

    const doDelete = async () => {
        if (!canDelete || busy) return;
        try {
            setBusy(true);
            await api(`/brands/${row.id}`, { method: "DELETE" });
            show({ title: "Бренд удалён", message: `«${row.name}»` });
            onDeleted?.();
            onClose?.();
        } catch (e) {
            show({ type: "danger", title: "Ошибка удаления", message: e?.message });
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal
            open={open}
            onClose={busy ? undefined : onClose}
            title="Удаление бренда"
            footer={
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <label className="inline-flex items-center gap-2">
                        <input
                            type="checkbox"
                            className="accent-red-500"
                            checked={confirmed}
                            onChange={(e) => setConfirmed(e.target.checked)}
                            disabled={busy}
                        />
                        <span className="text-sm text-white/90">Я понимаю, что восстановить бренд будет невозможно</span>
                    </label>

                    <div className="flex flex-col sm:flex-row gap-2">
                        <button
                            onClick={doDelete}
                            disabled={!canDelete || busy}
                            className={`px-4 py-2 rounded-xl border font-semibold text-red-300 ${
                                (!canDelete || busy) ? "opacity-60 cursor-not-allowed" : ""
                            }`}
                            style={{ borderColor: "#ef4444" }}
                        >
                            {busy ? "Удаление…" : "Удалить навсегда"}
                        </button>
                        <button
                            onClick={onClose}
                            disabled={busy}
                            className="px-4 py-2 rounded-xl border text-white/80 disabled:opacity-60"
                            style={{ borderColor: violet }}
                        >
                            Отмена
                        </button>
                    </div>
                </div>
            }
        >
            <div className="space-y-3 sm:space-y-4 text-sm sm:text-base">
                <div
                    className="flex items-start gap-2 sm:gap-3 rounded-lg sm:rounded-xl border p-2.5 sm:p-3 bg-black/30"
                    style={{ borderColor: "#ef4444" }}
                >
                    <div className="text-red-400 mt-0.5">⚠️</div>
                    <div className="leading-snug">
                        <div className="text-white font-semibold">Это действие необратимо</div>
                        <div className="text-white/70 text-xs sm:text-sm">
                            Будет удалён бренд <b className="text-white">{row.name}</b> (ID {row.id}).
                        </div>
                    </div>
                </div>

                <div className="rounded-lg sm:rounded-xl border p-3 sm:p-3.5 bg-zinc-900/40" style={{ borderColor: violet }}>
                    <div className="grid grid-cols-2 gap-y-1.5 gap-x-3">
                        <div className="text-[11px] sm:text-xs text-white/60">Бренд</div>
                        <div className="font-medium break-words">{row.name}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">Статус</div>
                        <div className="font-medium">{row.active !== false ? "Активен" : "Архив"}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">ID</div>
                        <div className="font-medium">#{row.id}</div>
                    </div>
                </div>

                <div>
                    <label className="text-xs sm:text-sm text-white/70">Для подтверждения введите ID бренда</label>
                    <input
                        value={typedId}
                        onChange={(e) => setTypedId(e.target.value)}
                        className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                        style={{ borderColor: "#ef4444" }}
                        placeholder={`ID: ${row.id}`}
                        inputMode="numeric"
                    />
                    <p className="mt-1 text-[11px] sm:text-xs text-white/60">
                        Введите <b className="text-white">#{row.id}</b> без решётки. Кнопка станет активной после совпадения.
                    </p>
                </div>
            </div>
        </Modal>
    );
}

/* ----------------------- Страница ----------------------- */
export default function Brands() {
    const shopId = useShopId();

    const [categories, setCategories] = useState([]); // {id,key,title,active,flavor_allowed}
    const [cat, setCat] = useState("");
    const [rows, setRows] = useState([]);
    const [q, setQ] = useState("");
    const [catEditOpen, setCatEditOpen] = useState(false);
    const [catDelOpen, setCatDelOpen] = useState(false);
    const [catDelTarget, setCatDelTarget] = useState(null);


    const [form, setForm] = useState({ id: null, name: "", active: true });
    const [modalOpen, setModalOpen] = useState(false);

    const [showQuickCat, setShowQuickCat] = useState(false);

    const [delOpen, setDelOpen] = useState(false);
    const [delTarget, setDelTarget] = useState(null);

    const { toast, show, hide } = useToast();

    /* загрузка категорий */
    const loadCategories = async () => {
        try {
            const list = await api("/categories"); // GET
            const visible = (list || []).filter((c) => c.active !== false);
            const sorted = visible.sort((a, b) => (a.title || "").localeCompare(b.title || "", "ru"));

            setCategories(sorted);

            setCat((prev) => {
                if (prev && sorted.some((c) => c.key === prev)) return prev;
                return sorted[0]?.key || "";
            });
        } catch (e) {
            show({ type: "danger", title: "Ошибка категорий", message: e?.message || "Не удалось загрузить" });
        }
    };

    const currentCategory = useMemo(
        () => categories.find((c) => c.key === cat) || null,
        [categories, cat]
    );

    const load = async () => {
        if (!cat) {
            setRows([]);
            return;
        }
        const list = await api(`/brands?includeArchived=1&category=${encodeURIComponent(cat)}`);
        setRows(list || []);
    };

    useEffect(() => {
        loadCategories();
    }, [shopId]);
    useEffect(() => {
        setRows([]);
        load(); // eslint-disable-line
    }, [cat, shopId]);

    const list = useMemo(() => {
        const s = q.trim().toLowerCase();
        const src = rows.slice().sort((a, b) => (a.name || "").localeCompare(b.name || "", "ru"));
        return s ? src.filter((b) => (b.name || "").toLowerCase().includes(s)) : src;
    }, [rows, q]);

    const startCreate = () => {
        setForm({ id: null, name: "", active: true });
        setModalOpen(true);
    };
    const startEdit = (row) => {
        setForm({ id: row.id, name: row.name, active: row.active !== false });
        setModalOpen(true);
    };
    const closeModal = () => {
        setModalOpen(false);
        setForm({ id: null, name: "", active: true });
    };

    const save = async () => {
        const name = (form.name || "").trim();
        if (!name) return show({ type: "danger", title: "Введите название бренда" });

        try {
            if (form.id) {
                await api(`/brands/${form.id}`, {
                    method: "PATCH",
                    body: { name, category: cat, active: form.active !== false },
                });
                show({ type: "success", title: "Изменения сохранены", message: `«${name}»` });
            } else {
                await api(`/brands`, {
                    method: "POST",
                    body: { name, category: cat, active: true },
                });
                show({ type: "success", title: "Бренд создан", message: `«${name}»` });
            }
            closeModal();
            await load();
        } catch (e) {
            show({ type: "danger", title: "Не удалось сохранить", message: e?.message || "Ошибка" });
        }
    };

    const toggleActive = async (row) => {
        try {
            await api(`/brands/${row.id}`, {
                method: "PATCH",
                body: { active: !(row.active !== false) },
            });
            await load();
            show({
                type: "success",
                title: row.active !== false ? "Отправлен в архив" : "Вернули из архива",
                message: `«${row.name}»`,
            });
        } catch (e) {
            show({ type: "danger", title: "Ошибка изменения статуса", message: e?.message });
        }
    };

    const delRow = (row) => {
        setDelTarget(row);
        setDelOpen(true);
    };

    const labelCatByKey = (key) => categories.find((c) => c.key === key)?.title || key;

    return (
        <div className="p-4 sm:p-6 text-white relative">
            <TopToast toast={toast} onClose={hide}/>
            <h1 className="text-2xl font-bold mb-3 sm:mb-4">Бренды по категориям</h1>

            {/* ---- Контрол-бар (всегда видны поиск и кнопки) ---- */}
            <div className="mb-2 grid gap-2 md:grid-cols-[1fr_auto_auto_auto] md:items-center">
                <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Поиск по брендам…"
                    className="w-full px-3 py-2 rounded bg-zinc-900/70 border text-white/90"
                    style={{borderColor: violet}}
                />

                <button
                    onClick={startCreate}
                    className="px-3 py-2 rounded-xl border md:justify-self-end"
                    style={{borderColor: violet}}
                >
                    Создать бренд
                </button>

                <button
                    onClick={() => setCatEditOpen(true)}
                    disabled={!currentCategory}
                    className={`px-3 py-2 rounded-xl border ${
                        !currentCategory ? "opacity-50 cursor-not-allowed" : ""
                    }`}
                    style={{borderColor: violet}}
                >
                    Ред. категорию
                </button>

                <button
                    onClick={() => setShowQuickCat(true)}
                    className="px-3 py-2 rounded-xl border"
                    style={{borderColor: violet}}
                >
                    + Категория
                </button>
            </div>


            {/* ---- Чипсы категорий ниже и со своим горизонтальным скроллом ---- */}
            <div
                className="mb-3 -mx-1 overflow-x-auto pb-1"
                style={{WebkitOverflowScrolling: "touch"}}
            >
                <div className="flex gap-2 px-1 min-w-max">
                    {categories.map((c) => (
                        <button
                            key={c.key}
                            onClick={() => {
                                setCat(c.key);
                                closeModal();
                            }}
                            className={`inline-flex shrink-0 items-center justify-center px-3 py-1.5 rounded-2xl border ${
                                cat === c.key ? "bg-black/60" : "hover:bg-black/40"
                            }`}
                            style={{borderColor: violet}}
                            title={c.title}
                        >
              <span className="inline-flex items-center gap-2">
                {c.title}
                  {c.flavor_allowed ? (
                      <span
                          className="text-[10px] px-1.5 py-0.5 rounded border border-emerald-500/60 text-emerald-300/90">
                    вкусы
                  </span>
                  ) : null}
              </span>
                        </button>
                    ))}
                </div>
            </div>

            {/* DESKTOP/TABLET: таблица */}
            <div className="hidden md:block rounded-xl border bg-zinc-900/40" style={{borderColor: violet}}>
                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                        <thead className="bg-zinc-900/60">
                        <tr>
                            <th className="text-left p-3 w-16">ID</th>
                            <th className="text-left p-3">Бренд</th>
                            <th className="text-left p-3 w-36">Статус</th>
                            <th className="text-left p-3 w-64">Действия</th>
                        </tr>
                        </thead>
                        <tbody>
                        {list.map((row) => (
                            <tr key={row.id} className="border-top border-zinc-800">
                                <td className="p-3">{row.id}</td>
                                <td className="p-3">{row.name}</td>
                                <td className="p-3">
                    <span
                        className={`px-2 py-0.5 rounded ${
                            row.active !== false ? "bg-green-700/40" : "bg-zinc-700/40"
                        }`}
                    >
                      {row.active !== false ? "Активен" : "Архив"}
                    </span>
                                </td>
                                <td className="p-3">
                                    <div className="flex items-center gap-2 whitespace-nowrap">
                                        <button
                                            onClick={() => startEdit(row)}
                                            className="px-3 py-1 rounded-lg border shrink-0"
                                            style={{borderColor: violet}}
                                        >
                                            Изменить
                                        </button>
                                        <button
                                            onClick={() => toggleActive(row)}
                                            className="px-3 py-1 rounded-lg border shrink-0"
                                            style={{borderColor: violet}}
                                        >
                                            {row.active !== false ? "В архив" : "Вернуть"}
                                        </button>
                                        <button
                                            onClick={() => delRow(row)}
                                            className="px-3 py-1 rounded-lg border border-red-500 text-red-300 shrink-0"
                                        >
                                            Удалить
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {list.length === 0 && (
                            <tr>
                                <td className="p-4 text-white/60" colSpan={4}>
                                    Пусто
                                </td>
                            </tr>
                        )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* MOBILE: карточки */}
            <div className="md:hidden space-y-3">
                {list.length === 0 && (
                    <div className="rounded-xl border bg-zinc-900/40 p-3 text-white/60" style={{borderColor: violet}}>
                        Пусто
                    </div>
                )}
                {list.map((row) => (
                    <BrandCard
                        key={row.id}
                        row={row}
                        onEdit={() => startEdit(row)}
                        onToggle={() => toggleActive(row)}
                        onDelete={() => delRow(row)}
                    />
                ))}
            </div>
            {/* МОДАЛКА: редактирование категории */}
            <EditCategoryModal
                open={catEditOpen}
                category={currentCategory}
                onClose={() => setCatEditOpen(false)}
                show={show}
                onChanged={async (updated, mode) => {
                    await loadCategories();
                    if (mode === "updated" && updated?.key) {
                        setCat(updated.key);
                    }
                }}
                onAskDelete={(catRow) => {
                    setCatEditOpen(false);
                    setCatDelTarget(catRow);
                    setCatDelOpen(true);
                }}
            />

            {/* МОДАЛКА: удаление категории */}
            <DeleteCategoryModal
                open={catDelOpen}
                row={catDelTarget}
                onClose={() => { setCatDelOpen(false); setCatDelTarget(null); }}
                onDeleted={async () => {
                    await loadCategories(); // сам подберёт новую текущую категорию
                }}
                show={show}
            />


            {/* МОДАЛКА: создание/редактирование бренда */}
            <BrandModal
                open={modalOpen}
                form={form}
                setForm={setForm}
                onClose={closeModal}
                onSave={save}
                title={form.id ? `Редактирование бренда • ${labelCatByKey(cat)}` : `Новый бренд • ${labelCatByKey(cat)}`}
            />

            {/* МОДАЛКА: быстрая новая категория */}
            <QuickCategoryModal
                open={showQuickCat}
                onClose={() => setShowQuickCat(false)}
                show={show}
                onSaved={(created) => {
                    loadCategories().then(() => {
                        if (created?.key) setCat(created.key);
                    });
                }}
            />

            {/* МОДАЛКА: удаление бренда */}
            <DeleteBrandModal
                open={delOpen}
                row={delTarget}
                onClose={() => {
                    setDelOpen(false);
                    setDelTarget(null);
                }}
                onDeleted={load}
                show={show}
            />

        </div>
    );
}

/* --------- контент модалки бренда (форма) --------- */
function BrandModal({open, onClose, onSave, form, setForm, title}) {
    const inputRef = useRef(null);
    useEffect(() => {
        if (open) {
            const t = setTimeout(() => inputRef.current?.focus(), 10);
            return () => clearTimeout(t);
        }
    }, [open]);

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={title}
            footer={
                <div className="flex flex-col sm:flex-row gap-2 sm:justify-end">
                    <button
                        onClick={onSave}
                        className="px-4 py-2 rounded-xl border text-white font-semibold"
                        style={{borderColor: violet}}
                    >
                        Сохранить
                    </button>
                    <button onClick={onClose} className="px-4 py-2 rounded-xl border text-white/80"
                            style={{borderColor: violet}}>
                        Отмена
                    </button>
                </div>
            }
        >
            <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                    <label className="text-sm text-white/70">Название бренда</label>
                    <input
                        ref={inputRef}
                        value={form.name}
                        onChange={(e) => setForm((f) => ({...f, name: e.target.value}))}
                        className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                        style={{ borderColor: violet }}
                        placeholder="Например: GeekVape"
                    />
                </div>
                <div className="flex items-end">
                    <label className="inline-flex items-center gap-2">
                        <input
                            type="checkbox"
                            checked={form.active !== false}
                            onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                            className="accent-white"
                        />
                        Активен
                    </label>
                </div>
            </div>
        </Modal>
    );
}
