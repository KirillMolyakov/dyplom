// client/src/pos/pages/Products.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api.js";
import { useShopId } from "../utils/useShop.js";

const violet = "#b026ff";

/* ==== Старые правила-подсказки (фолбэк, если в БД нет признака) ==== */
const CAT_NO_NAME_FALLBACK = new Set(["liquids", "disposables", "snus", "pouches"]);
const FLAVOR_CATS_FALLBACK = new Set(["liquids", "disposables", "pouches", "snus"]);
const REQUIRED_FLAVOR_CATS = new Set(["liquids", "snus"]);

/* small utils */
const onlyInt = (v) => {
    const m = String(v || "").match(/\d+/g);
    return m ? m.join("") : "";
};
const fmtMoney = (v) =>
    Number(v || 0).toLocaleString("ru-RU", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
const labelCat = (c) => {
    const map = {
        vapes: "Вейпы",
        liquids: "Жидкости",
        disposables: "Одноразки",
        coils: "Испарители",
        cartridges: "Картриджи",
        pouches: "Паучи",
        snus: "Снюс",
    };
    return map[c] || c;
};

/* toast */
function useTopToast() {
    const [toast, setToast] = useState(null);
    const show = (t) => {
        const id = Date.now();
        const timeout = t?.timeout ?? 2200;
        setToast({ id, type: "success", ...t, timeout });
        const to = setTimeout(() => setToast(null), timeout);
        return () => clearTimeout(to);
    };
    return { toast, show, hide: () => setToast(null) };
}
function TopToast({ toast, onClose }) {
    if (!toast) return null;
    const c =
        toast.type === "danger"
            ? "border-red-500/60 shadow-red-500/10"
            : toast.type === "info"
                ? "border-blue-500/60 shadow-blue-500/10"
                : "border-emerald-500/60 shadow-emerald-500/10";
    return (
        <div className="pointer-events-none fixed top-4 left-0 right-0 z-[60] flex justify-center">
            <div
                className={`pointer-events-auto inline-flex max-w-[640px] items-center gap-3 rounded-2xl border bg-zinc-900/90 px-4 py-3 text-white shadow-xl ${c}`}
                role="status"
            >
                <div className="text-base font-semibold truncate">{toast.title}</div>
                {toast.message ? <div className="truncate text-sm text-white/80">{toast.message}</div> : null}
                <button onClick={onClose} className="ml-2 rounded-lg px-2 py-1 text-white/60 hover:text-white">
                    ×
                </button>
            </div>
        </div>
    );
}

/* Modal (base) */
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
    const onBackdrop = (e) => {
        if (e.target === backdropRef.current) onClose?.();
    };
    return (
        <div
            ref={backdropRef}
            onMouseDown={onBackdrop}
            className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/50"
            style={{ backdropFilter: "blur(2px)" }}
            aria-modal
            role="dialog"
        >
            <div
                className="w-full sm:w-[720px] max-h-[92vh] sm:max-h-[86vh] overflow-auto rounded-t-2xl sm:rounded-2xl border bg-zinc-900"
                style={{
                    borderColor: violet,
                    transition: "transform .22s, opacity .22s",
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

/* label composer (в т.ч. для мобилки) */
function displayProductLabel(row) {
    const brand = row.brand_name || "";
    const flav = row.flavor_name || "";
    const nm = (row.name || "").trim();
    const compact = (s) => String(s || "").replace(/\s+/g, " ").trim();
    switch (row.category) {
        case "liquids":
            return compact(
                `${brand} ${flav} ${row.volume_ml ? row.volume_ml + "мл" : ""} ${
                    row.strength_mg ? row.strength_mg + "мг" : ""
                }`
            );
        case "disposables":
            return compact(
                `${nm || "Одноразка"} — ${flav} ${row.puff_count ? row.puff_count + " затяжек" : ""} ${
                    row.strength_mg ? row.strength_mg + "мг" : ""
                }`
            );
        case "pouches":
        case "snus":
            return compact(`${brand} — ${flav} ${row.strength_mg ? row.strength_mg + "мг" : ""}`);
        case "coils":
            return compact(`${brand} ${nm || "Испаритель"} ${row.resistance_ohm ? row.resistance_ohm + "Ω" : ""}`);
        case "cartridges":
            return compact(`${brand} ${nm || "Картридж"} ${row.model || ""}`);
        case "vapes":
            return compact(`${brand} ${nm || "Вейп"}${row.color ? ` (${row.color})` : ""}`);
        default:
            return compact(nm || brand || "Товар");
    }
}
function displayProductLabelFromForm(f, formBrands, formFlavors) {
    const brandName = formBrands.find((b) => String(b.id) === String(f.brand_id))?.name || "";
    const flavorName = formFlavors.find((fl) => String(fl.id) === String(f.flavor_id))?.name || "";
    return displayProductLabel({ ...f, brand_name: brandName, flavor_name: flavorName });
}

/* ====================== Страница ====================== */
export default function Products() {
    const shopId = useShopId();

    // ДИНАМИЧЕСКИЕ категории из API
    const [categories, setCategories] = useState([]); // [{id,key,title,active,flavor_allowed}]
    const [cat, setCat] = useState("");               // key
    const [brandId, setBrandId] = useState("");
    const [flavorId, setFlavorId] = useState("");
    const [q, setQ] = useState("");
    const [includeArchived, setIncludeArchived] = useState(false);

    const [brands, setBrands] = useState([]);
    const [flavors, setFlavors] = useState([]);
    const [rows, setRows] = useState([]);

    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState(initForm("", "", ""));
    const [formBrands, setFormBrands] = useState([]);
    const [formFlavors, setFormFlavors] = useState([]);

    // ===== Остаток (qty) =====
    const [showQty, setShowQty] = useState(false);
    const [qtyRow, setQtyRow] = useState(null);
    const [qtyVal, setQtyVal] = useState("");
    const [qtyMode, setQtyMode] = useState("set"); // "set" | "inc"
    const [qtyBusy, setQtyBusy] = useState(false);

    const openQty = (row) => {
        setQtyRow(row);
        setQtyMode("set");
        setQtyVal(String(row.qty ?? 0));
        setShowQty(true);
    };

    const closeQty = () => {
        setShowQty(false);
        setQtyRow(null);
        setQtyVal("");
        setQtyMode("set");
        setQtyBusy(false);
    };

    const { toast, show, hide } = useTopToast();

    /* ==== helpers зависящие от загруженных категорий ==== */
    const catMap = useMemo(() => {
        const m = new Map();
        for (const c of categories) m.set(c.key, c);
        return m;
    }, [categories]);

    const hasFlavor = (key) => {
        // приоритет – признак из БД; если нет — фолбэк
        const c = catMap.get(key);
        if (c && typeof c.flavor_allowed === "boolean") return !!c.flavor_allowed;
        return FLAVOR_CATS_FALLBACK.has(key);
    };
    const hasNameField = (key) => !CAT_NO_NAME_FALLBACK.has(key);
    const flavorReq = (key) => REQUIRED_FLAVOR_CATS.has(key);

    /* загрузчики */
    const loadCategories = async () => {
        try {
            // Нам здесь нужны просто активные категории
            const list = await api("/categories"); // GET
            const visible = (list || []).filter((c) => c.active !== false);
            visible.sort((a, b) => (a.title || "").localeCompare(b.title || "", "ru"));
            setCategories(visible);
            // Выставить выбранную категорию, если пусто/удалена
            const firstKey = visible[0]?.key || "";
            setCat((prev) => (prev && visible.some((c) => c.key === prev) ? prev : firstKey));
        } catch (e) {
            show({ title: "Ошибка категорий", message: e?.message, type: "danger" });
            setCategories([]);
            setCat("");
        }
    };

    const loadBrands = async () => {
        if (!cat) { setBrands([]); return; }
        try {
            const usp = new URLSearchParams();
            usp.set("category", cat);
            if (includeArchived) usp.set("includeArchived", "1");
            setBrands((await api(`/brands?${usp}`)) || []);
        } catch (e) {
            show({ title: "Ошибка загрузки брендов", message: e?.message, type: "danger" });
            setBrands([]);
        }
    };

    const loadFlavors = async () => {
        if (!brandId || !hasFlavor(cat)) {
            setFlavors([]);
            return;
        }
        try {
            const usp = new URLSearchParams();
            usp.set("brand_id", brandId);
            if (includeArchived) usp.set("includeArchived", "1");
            setFlavors((await api(`/flavors?${usp}`)) || []);
        } catch (e) {
            show({ title: "Ошибка загрузки вкусов", message: e?.message, type: "danger" });
            setFlavors([]);
        }
    };

    const loadProducts = async () => {
        if (!cat) { setRows([]); return; }
        try {
            const p = new URLSearchParams();
            p.set("category", cat);
            if (brandId) p.set("brand_id", brandId);
            if (flavorId && hasFlavor(cat)) p.set("flavor_id", flavorId);
            if (q.trim()) p.set("q", q.trim());
            if (includeArchived) p.set("includeArchived", "1");
            setRows((await api(`/products?${p}`)) || []);
        } catch (e) {
            show({ title: "Ошибка загрузки товаров", message: e?.message, type: "danger" });
            setRows([]);
        }
    };

    const saveQty = async () => {
        if (!qtyRow) return;
        const v = Number(qtyVal);
        if (!Number.isFinite(v)) return show({ title: "Введите число", type: "danger" });
        try {
            setQtyBusy(true);
            await api(`/products/${qtyRow.id}/qty`, {
                method: "PATCH",
                body: { qty: v, mode: qtyMode }, // "set" | "inc"
            });
            show({
                title: qtyMode === "inc" ? "Остаток изменён" : "Остаток выставлен",
                message: `ID ${qtyRow.id}: ${qtyMode === "inc" ? (qtyRow.qty ?? 0) + v : v}`,
            });
            closeQty();
            await loadProducts();
        } catch (e) {
            show({ title: "Не удалось изменить остаток", message: e?.message, type: "danger" });
        } finally {
            setQtyBusy(false);
        }
    };

    // внутри export default function Products() { ... }

    const [showDelete, setShowDelete] = useState(false);
    const [delTarget, setDelTarget] = useState(null);
    const [delBusy, setDelBusy] = useState(false);

    const openDelete = (row) => { setDelTarget(row); setShowDelete(true); };
    const closeDelete = () => { setShowDelete(false); setDelTarget(null); setDelBusy(false); };

    const confirmDelete = async () => {
        if (!delTarget) return;
        try {
            setDelBusy(true);
            await api(`/products/${delTarget.id}`, { method: "DELETE" });
            show({ title: "Товар удалён", message: `«${displayProductLabel(delTarget)}»` });
            closeDelete();
            await loadProducts();
        } catch (e) {
            show({ title: "Не удалось удалить", message: e?.message, type: "danger" });
        } finally {
            setDelBusy(false);
        }
    };


    /* эффекты */
    useEffect(() => { loadCategories(); }, [shopId]); // обновляем список категорий при смене магазина (триггер)
    useEffect(() => { setForm(initForm(cat, brandId, flavorId)); }, [cat, brandId, flavorId]);

    useEffect(() => { loadBrands(); }, [cat, includeArchived, shopId]);
    useEffect(() => { loadFlavors(); }, [brandId, cat, includeArchived, shopId]);
    useEffect(() => { loadProducts(); }, [cat, brandId, flavorId, q, includeArchived, shopId]);

    /* форма: справочники */
    useEffect(() => {
        if (!showForm) return;
        (async () => {
            try {
                const usp = new URLSearchParams();
                usp.set("category", form.category);
                if (includeArchived) usp.set("includeArchived", "1");
                setFormBrands((await api(`/brands?${usp}`)) || []);
            } catch (e) {
                show({ title: "Ошибка загрузки брендов (форма)", message: e?.message, type: "danger" });
            }
        })();
    }, [showForm, form.category, includeArchived]);

    useEffect(() => {
        if (!showForm) return;
        if (!form.brand_id || !hasFlavor(form.category)) {
            setFormFlavors([]);
            return;
        }
        (async () => {
            try {
                const usp = new URLSearchParams();
                usp.set("brand_id", form.brand_id);
                if (includeArchived) usp.set("includeArchived", "1");
                setFormFlavors((await api(`/flavors?${usp}`)) || []);
            } catch (e) {
                show({ title: "Ошибка загрузки вкусов (форма)", message: e?.message, type: "danger" });
            }
        })();
    }, [showForm, form.brand_id, form.category, includeArchived]);

    const list = useMemo(() => rows, [rows]);

    const startCreate = () => {
        setForm(initForm(cat, brandId, flavorId));
        setShowForm(true);
    };
    const startEdit = (row) => {
        setForm({
            id: row.id,
            category: row.category,
            name: row.name || "",
            sku: row.sku || "",
            price: String(row.price ?? 0),
            brand_id: row.brand_id || "",
            flavor_id: row.flavor_id || "",
            volume_ml: row.volume_ml ?? "",
            strength_mg: row.strength_mg ?? "",
            puff_count: row.puff_count ?? "",
            resistance_ohm: row.resistance_ohm ?? "",
            model: row.model ?? "",
            color: row.color ?? "",
            active: row.active !== false,
        });
        setShowForm(true);
    };
    const closeModal = () => {
        setShowForm(false);
        setForm(initForm(cat, brandId, flavorId));
        setFormBrands([]);
        setFormFlavors([]);
    };

    const save = async () => {
        if (flavorReq(form.category)) {
            if (!form.brand_id) return show({ title: "Укажите бренд", type: "danger" });
            if (!form.flavor_id) return show({ title: "Укажите вкус", type: "danger" });
        }
        const payload = normalizeForm(form, (k) => hasFlavor(k));
        if (!payload.category) return show({ title: "Категория обязательна", type: "danger" });
        if (payload.price == null) return show({ title: "Цена обязательна", type: "danger" });

        const label = displayProductLabelFromForm(form, formBrands, formFlavors);
        try {
            if (form.id) {
                await api(`/products/${form.id}`, { method: "PATCH", body: payload });
                show({ title: "Изменения сохранены", message: `«${label}»` });
            } else {
                await api(`/products`, { method: "POST", body: payload });
                show({ title: "Товар создан", message: `«${label}»` });
            }
            closeModal();
            await loadProducts();
        } catch (e) {
            show({ title: "Не удалось сохранить", message: e?.message, type: "danger" });
        }
    };

    const toggleActive = async (row) => {
        try {
            await api(`/products/${row.id}`, {
                method: "PATCH",
                body: { active: !(row.active !== false) },
            });
            show({
                title: row.active !== false ? "Перемещён в архив" : "Возвращён из архива",
                type: "info",
                message: `«${displayProductLabel(row)}»`,
            });
            await loadProducts();
        } catch (e) {
            show({ title: "Ошибка изменения статуса", message: e?.message, type: "danger" });
        }
    };

    const delRow = async (row) => {
        if (!confirm(`Удалить товар #${row.id} «${displayProductLabel(row)}»?`)) return;
        try {
            await api(`/products/${row.id}`, { method: "DELETE" });
            show({ title: "Товар удалён", message: `«${displayProductLabel(row)}»` });
            await loadProducts();
        } catch (e) {
            show({ title: "Не удалось удалить", message: e?.message, type: "danger" });
        }
    };

    return (
        <div className="p-6 text-white relative">
            <TopToast toast={toast} onClose={hide} />

            <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center">
                <h1 className="text-2xl font-bold">Товары и цены</h1>
                <div className="md:ml-auto text-white/60 text-sm">Магазин: #{shopId}</div>
            </div>

            {/* Фильтры */}
            {/* Фильтры */}
            <div className="mb-3 space-y-2">
                {/* ряд с категориями */}
                <div className="w-full">
                    <div
                        className="flex gap-2 overflow-x-auto whitespace-nowrap py-1 pr-1"
                        style={{ WebkitOverflowScrolling: "touch" }}
                    >
                        {categories.map((c) => (
                            <button
                                key={c.key}
                                onClick={() => {
                                    setCat(c.key);
                                    setBrandId("");
                                    setFlavorId("");
                                }}
                                className={`inline-flex items-center justify-center px-3 py-1.5 rounded-2xl border ${
                                    cat === c.key ? "bg-black/60" : "hover:bg-black/40"
                                }`}
                                style={{ borderColor: violet }}
                                title={c.title}
                            >
                                {c.title}
                            </button>
                        ))}
                    </div>
                </div>

                {/* ряд с поиском / брендом / вкусом / чекбоксом */}
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 items-center">
                    <input
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Поиск: название/артикул/бренд/вкус…"
                        className="px-3 py-2 rounded bg-zinc-900/70 border text-white/90"
                        style={{ borderColor: violet }}
                    />

                    <select
                        value={brandId}
                        onChange={(e) => {
                            setBrandId(e.target.value);
                            setFlavorId("");
                        }}
                        className="px-3 py-2 rounded bg-zinc-900/70 border text-white/90"
                        style={{ borderColor: violet }}
                    >
                        <option value="">— все бренды —</option>
                        {brands.map((b) => (
                            <option key={b.id} value={b.id}>
                                {b.name}
                            </option>
                        ))}
                    </select>

                    <select
                        value={flavorId}
                        onChange={(e) => setFlavorId(e.target.value)}
                        className="px-3 py-2 rounded bg-zinc-900/70 border text-white/90 disabled:opacity-50"
                        style={{ borderColor: violet }}
                        disabled={!brandId || !hasFlavor(cat)}
                    >
                        <option value="">
                            {!hasFlavor(cat)
                                ? "— вкусы не применяются —"
                                : brandId
                                    ? "— все вкусы —"
                                    : "— выберите бренд —"}
                        </option>
                        {hasFlavor(cat) &&
                            flavors.map((f) => (
                                <option key={f.id} value={f.id}>
                                    {f.name}
                                </option>
                            ))}
                    </select>

                    <label className="inline-flex items-center justify-self-start sm:justify-self-end gap-2 text-sm text-white/70 whitespace-nowrap">
                        <input
                            type="checkbox"
                            checked={includeArchived}
                            onChange={(e) => setIncludeArchived(e.target.checked)}
                            className="accent-white"
                        />
                        Показать архивные
                    </label>
                </div>
            </div>


            <div className="mb-3">
                <button onClick={startCreate} className="px-3 py-2 rounded-xl border" style={{ borderColor: violet }}>
                    Создать товар
                </button>
            </div>

            {/* Таблица (desktop) */}
            <div className="hidden md:block rounded-xl border bg-zinc-900/40" style={{ borderColor: violet }}>
                <div className="overflow-auto">
                    <table className="min-w-full text-sm">
                        <thead className="bg-zinc-900/60">
                        <tr>
                            <th className="text-left p-3 w-16">ID</th>
                            <th className="text-left p-3">Категория</th>
                            <th className="text-left p-3">Бренд</th>
                            <th className="text-left p-3">Вкус</th>
                            <th className="text-left p-3">Название</th>
                            <th className="text-left p-3 w-28">Цена</th>
                            <th className="text-left p-3 w-28">Себест.</th>
                            <th className="text-left p-3 w-24">Ост.</th>
                            <th className="text-left p-3 w-28">Статус</th>
                            <th className="text-left p-3 w-[22rem]">Действия</th>
                        </tr>
                        </thead>
                        <tbody>
                        {list.map((row) => (
                            <tr key={row.id} className="border-t border-zinc-800">
                                <td className="p-3">{row.id}</td>
                                <td className="p-3">{labelCat(row.category)}</td>
                                <td className="p-3">{row.brand_name || "—"}</td>
                                <td className="p-3">{row.flavor_name || "—"}</td>
                                <td className="p-3">{row.name || "—"}</td>
                                <td className="p-3">{fmtMoney(row.price)}</td>
                                <td className="p-3">{fmtMoney(row.avg_cost)}</td>
                                <td className="p-3">
                                    <button
                                        onClick={() => openQty(row)}
                                        className="px-2 py-1 rounded-lg border hover:bg-black/40"
                                        style={{ borderColor: violet }}
                                        title="Изменить остаток"
                                    >
                                        {row.qty ?? 0}
                                    </button>
                                </td>
                                <td className="p-3">
                    <span className={`px-2 py-0.5 rounded ${row.active !== false ? "bg-green-700/40" : "bg-zinc-700/40"}`}>
                      {row.active !== false ? "Активен" : "Архив"}
                    </span>
                                </td>
                                <td className="p-3">
                                    <div className="flex items-center gap-2 whitespace-nowrap">
                                        <button
                                            onClick={() => startEdit(row)}
                                            className="px-3 py-1 rounded-lg border shrink-0"
                                            style={{ borderColor: violet }}
                                        >
                                            Изменить
                                        </button>
                                        <button
                                            onClick={() => openQty(row)}
                                            className="px-3 py-1 rounded-lg border shrink-0"
                                            style={{ borderColor: violet }}
                                        >
                                            Остаток
                                        </button>
                                        <button
                                            onClick={() => toggleActive(row)}
                                            className="px-3 py-1 rounded-lg border shrink-0"
                                            style={{ borderColor: violet }}
                                        >
                                            {row.active !== false ? "В архив" : "Вернуть"}
                                        </button>
                                        <button
                                            onClick={() => openDelete(row)}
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
                                <td className="p-4 text-white/60" colSpan={10}>
                                    Пусто
                                </td>
                            </tr>
                        )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Mobile list */}
            <div className="md:hidden space-y-3">
                {list.length === 0 && (
                    <div className="rounded-xl border bg-zinc-900/40 p-3 text-white/60" style={{ borderColor: violet }}>
                        Пусто
                    </div>
                )}
                {list.map((row) => (
                    <ProductCard
                        key={row.id}
                        row={row}
                        onEdit={() => startEdit(row)}
                        onToggle={() => toggleActive(row)}
                        onDelete={() => delRow(row)}
                        onQty={() => openQty(row)}
                    />
                ))}
            </div>

            {/* Product form Modal */}
            <ProductModal
                open={showForm}
                onClose={closeModal}
                onSave={save}
                form={form}
                setForm={setForm}
                formBrands={formBrands}
                formFlavors={formFlavors}
                title={form.id ? "Редактирование товара" : "Новый товар"}
                categories={categories}
                hasFlavor={hasFlavor}
            />
            <DeleteModal
                open={showDelete}
                onClose={closeDelete}
                onConfirm={confirmDelete}
                row={delTarget}
                busy={delBusy}
            />

            {/* Qty Modal */}
            <QtyModal
                open={showQty}
                onClose={closeQty}
                onSave={saveQty}
                row={qtyRow}
                qtyVal={qtyVal}
                setQtyVal={setQtyVal}
                qtyMode={qtyMode}
                setQtyMode={setQtyMode}
                busy={qtyBusy}
            />
        </div>

    );

}

/* Mobile product card */
function ProductCard({ row, onEdit, onToggle, onDelete, onQty }) {
    const active = row.active !== false;
    const label = displayProductLabel(row);
    const showFlavor = new Set(["liquids", "disposables", "pouches", "snus"]).has(row.category); // отображение
    return (
        <div className="rounded-xl border bg-zinc-900/40 p-3" style={{ borderColor: violet }}>
            <div className="flex items-start gap-2">
                <div className="font-semibold break-words">{label}</div>
                <span className="ml-auto text-xs px-2 py-0.5 rounded border shrink-0" style={{ borderColor: violet }}>
          ID {row.id}
        </span>
            </div>
            <div className="mt-1 text-sm text-white/80 space-y-0.5">
                <div>Категория: <b>{labelCat(row.category)}</b></div>
                <div>Бренд: <b>{row.brand_name || "—"}</b></div>
                {showFlavor ? (
                    <div>Вкус: <b>{row.flavor_name || "—"}</b></div>
                ) : (
                    <div>Название: <b>{row.name || "—"}</b></div>
                )}
                <div>Цена: <b>{fmtMoney(row.price)}</b> • Себест.: <b>{fmtMoney(row.avg_cost)}</b></div>
                <div>
                    Остаток:{" "}
                    <button
                        onClick={onQty}
                        className="inline px-2 py-0.5 rounded-lg border hover:bg-black/40"
                        style={{ borderColor: violet }}
                        title="Изменить остаток"
                    >
                        <b>{row.qty ?? 0}</b>
                    </button>
                </div>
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
                <button onClick={onQty} className="px-3 py-2 rounded-lg border text-sm col-span-2" style={{ borderColor: violet }}>
                    Остаток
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

/* form modal */
function ProductModal({ open, onClose, onSave, form, setForm, formBrands, formFlavors, title, categories, hasFlavor }) {
    const nameRef = useRef(null);
    useEffect(() => {
        if (open) {
            const t = setTimeout(() => nameRef.current?.focus(), 10);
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
                        style={{ borderColor: violet }}
                    >
                        Сохранить
                    </button>
                    <button onClick={onClose} className="px-4 py-2 rounded-xl border text-white/80" style={{ borderColor: violet }}>
                        Отмена
                    </button>
                </div>
            }
        >
            <div className="grid md:grid-cols-3 gap-3">
                {/* Категория */}
                <div>
                    <label className="text-sm text-white/70">Категория</label>
                    <select
                        value={form.category}
                        onChange={(e) => {
                            const next = e.target.value;
                            setForm((f) => ({
                                ...f,
                                category: next,
                                brand_id: "",
                                flavor_id: hasFlavor(next) ? f.flavor_id : "",
                                name: CAT_NO_NAME_FALLBACK.has(next) ? "" : f.name,
                            }));
                        }}
                        className="block mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                        style={{ borderColor: violet }}
                    >
                        {categories.map((c) => (
                            <option key={c.key} value={c.key}>
                                {c.title}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Бренд */}
                <div>
                    <label className="text-sm text-white/70">Бренд</label>
                    <select
                        value={String(form.brand_id || "")}
                        onChange={(e) => setForm((f) => ({ ...f, brand_id: e.target.value, flavor_id: "" }))}
                        className="block mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                        style={{ borderColor: violet }}
                    >
                        <option value="">— выберите —</option>
                        {formBrands.map((b) => (
                            <option key={b.id} value={b.id}>
                                {b.name}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Вкус — только в нужных категориях */}
                {hasFlavor(form.category) && (
                    <div>
                        <label className="text-sm text-white/70">
                            Вкус{REQUIRED_FLAVOR_CATS.has(form.category) ? " *" : ""}
                        </label>
                        <select
                            value={String(form.flavor_id || "")}
                            onChange={(e) => setForm((f) => ({ ...f, flavor_id: e.target.value }))}
                            disabled={!form.brand_id}
                            className="block mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white disabled:opacity-50"
                            style={{ borderColor: violet }}
                        >
                            <option value="">{form.brand_id ? "— выберите —" : "— выберите бренд —"}</option>
                            {formFlavors.map((fl) => (
                                <option key={fl.id} value={fl.id}>
                                    {fl.name}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                {/* Название */}
                {!CAT_NO_NAME_FALLBACK.has(form.category) && (
                    <div className="md:col-span-2">
                        <label className="text-sm text-white/70">Название</label>
                        <input
                            ref={nameRef}
                            value={form.name}
                            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                            className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                            style={{ borderColor: violet }}
                            placeholder="Например: B-series COIL"
                        />
                    </div>
                )}

                {/* SKU */}
                <div>
                    <label className="text-sm text-white/70">Артикул (SKU)</label>
                    <input
                        value={form.sku}
                        onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                        className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                        style={{ borderColor: violet }}
                    />
                </div>

                {/* Цена */}
                <div>
                    <label className="text-sm text-white/70">Цена, ₽</label>
                    <input
                        value={form.price}
                        onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                        className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                        style={{ borderColor: violet }}
                        inputMode="decimal"
                    />
                </div>

                {/* Поля по категориям */}
                {form.category === "liquids" && (
                    <>
                        <div>
                            <label className="text-sm text-white/70">Объем, мл</label>
                            <input
                                value={form.volume_ml}
                                onChange={(e) => setForm((f) => ({ ...f, volume_ml: onlyInt(e.target.value) }))}
                                className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                                style={{ borderColor: violet }}
                                inputMode="numeric"
                            />
                        </div>
                        <div>
                            <label className="text-sm text-white/70">Крепость, мг</label>
                            <input
                                value={form.strength_mg}
                                onChange={(e) => setForm((f) => ({ ...f, strength_mg: onlyInt(e.target.value) }))}
                                className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                                style={{ borderColor: violet }}
                                inputMode="numeric"
                            />
                        </div>
                    </>
                )}
                {(form.category === "pouches" || form.category === "snus") && (
                    <div>
                        <label className="text-sm text-white/70">Крепость, мг</label>
                        <input
                            value={form.strength_mg}
                            onChange={(e) => setForm((f) => ({ ...f, strength_mg: onlyInt(e.target.value) }))}
                            className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                            style={{ borderColor: violet }}
                            inputMode="numeric"
                        />
                    </div>
                )}
                {form.category === "disposables" && (
                    <>
                        <div>
                            <label className="text-sm text-white/70">Затяжек</label>
                            <input
                                value={form.puff_count}
                                onChange={(e) => setForm((f) => ({ ...f, puff_count: onlyInt(e.target.value) }))}
                                className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                                style={{ borderColor: violet }}
                                inputMode="numeric"
                            />
                        </div>
                        <div>
                            <label className="text-sm text-white/70">Крепость, мг</label>
                            <input
                                value={form.strength_mg}
                                onChange={(e) => setForm((f) => ({ ...f, strength_mg: onlyInt(e.target.value) }))}
                                className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                                style={{ borderColor: violet }}
                                inputMode="numeric"
                            />
                        </div>
                    </>
                )}
                {form.category === "coils" && (
                    <div>
                        <label className="text-sm text-white/70">Сопротивление, Ω</label>
                        <input
                            value={form.resistance_ohm}
                            onChange={(e) => setForm((f) => ({ ...f, resistance_ohm: e.target.value }))}
                            className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                            style={{ borderColor: violet }}
                        />
                    </div>
                )}
                {form.category === "cartridges" && (
                    <div>
                        <label className="text-sm text-white/70">Сопротивление, Ω</label>
                        <input
                            value={form.resistance_ohm}
                            onChange={(e) => setForm((f) => ({ ...f, resistance_ohm: e.target.value }))}
                            className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                            style={{ borderColor: violet }}
                        />
                    </div>
                )}
                {form.category === "vapes" && (
                    <div>
                        <label className="text-sm text-white/70">Цвет</label>
                        <input
                            value={form.color}
                            onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
                            className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                            style={{ borderColor: violet }}
                        />
                    </div>
                )}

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

/* ===== Qty Modal ===== */
function QtyModal({ open, onClose, onSave, row, qtyVal, setQtyVal, qtyMode, setQtyMode, busy }) {
    const inputRef = useRef(null);

    useEffect(() => {
        if (!open) return;
        const t = setTimeout(() => inputRef.current?.select(), 50);
        return () => clearTimeout(t);
    }, [open]);

    const inc = (d) => {
        const n = Number(qtyVal || 0);
        if (!Number.isFinite(n)) return setQtyVal("0");
        setQtyVal(String(n + d));
    };
    const setExact = (v) => setQtyVal(String(v));

    const handleKey = (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            onSave?.();
        }
    };

    if (!open || !row) return null;

    const label = displayProductLabel(row);
    const current = row.qty ?? 0;

    const switchMode = (mode) => {
        setQtyMode(mode);
        if (mode === "set") {
            setQtyVal(String(row?.qty ?? 0));
        } else {
            setQtyVal("0");
        }
    };

    return (
        <Modal
            open={open}
            onClose={busy ? undefined : onClose}
            title={`Остаток: ID ${row.id}`}
            footer={
                <div className="flex flex-col sm:flex-row gap-2 sm:justify-end">
                    <button
                        onClick={onSave}
                        disabled={busy}
                        className={`px-4 py-2 rounded-xl border text-white font-semibold ${busy ? "opacity-60 cursor-not-allowed" : ""}`}
                        style={{ borderColor: violet }}
                    >
                        {busy ? "Сохранение…" : "Сохранить"}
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
            }
        >
            <div className="space-y-4">
                <div className="rounded-xl border p-3 bg-black/30" style={{ borderColor: violet }}>
                    <div className="text-sm text-white/70">Товар</div>
                    <div className="mt-0.5 font-medium">{label || "—"}</div>
                    <div className="mt-1 text-sm text-white/70">
                        Текущий остаток: <b className="text-white">{current}</b>
                    </div>
                </div>

                {/* режим */}
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => switchMode("set")}
                        className={`px-3 py-1.5 rounded-xl border ${qtyMode === "set" ? "bg-black/60" : "hover:bg-black/40"}`}
                        style={{ borderColor: violet }}
                    >
                        Выставить
                    </button>
                    <button
                        type="button"
                        onClick={() => switchMode("inc")}
                        className={`px-3 py-1.5 rounded-xl border ${qtyMode === "inc" ? "bg-black/60" : "hover:bg-black/40"}`}
                        style={{ borderColor: violet }}
                    >
                        Изменить на +/−
                    </button>
                </div>

                {/* поле ввода */}
                <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                        <label className="text-sm text-white/70">
                            {qtyMode === "set" ? "Новый остаток" : "Изменить на"}
                        </label>
                        <input
                            ref={inputRef}
                            value={qtyVal}
                            onChange={(e) => setQtyVal(e.target.value.replace(",", "."))}
                            onKeyDown={handleKey}
                            className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                            style={{ borderColor: violet }}
                            inputMode="decimal"
                            placeholder={qtyMode === "set" ? "Например: 12" : "Например: 5 или -2"}
                        />
                        {qtyMode === "set" ? (
                            <p className="mt-1 text-xs text-white/60">
                                Будет <b>точно</b> выставлено значение {Number(qtyVal || 0) || 0}.
                            </p>
                        ) : (
                            <p className="mt-1 text-xs text-white/60">
                                Будет применено смещение на {Number(qtyVal || 0) || 0}. Новый остаток станет:{" "}
                                <b className="text-white">{(Number(row.qty ?? 0) || 0) + (Number(qtyVal || 0) || 0)}</b>
                            </p>
                        )}
                    </div>

                    {/* быстрые кнопки */}
                    <div>
                        <label className="text-sm text-white/70">Быстрые действия</label>
                        <div className="mt-1 grid grid-cols-3 gap-2">
                            {qtyMode === "set"
                                ? [0, 1, 5, 10, 20, 50].map((v) => (
                                    <button
                                        key={`set-${v}`}
                                        type="button"
                                        onClick={() => setExact(v)}
                                        className="px-2 py-1.5 rounded-lg border hover:bg-black/40"
                                        style={{ borderColor: violet }}
                                    >
                                        {v}
                                    </button>
                                ))
                                : [-10, -5, -1, 1, 5, 10].map((d) => (
                                    <button
                                        key={`inc-${d}`}
                                        type="button"
                                        onClick={() => inc(d)}
                                        className="px-2 py-1.5 rounded-lg border hover:bg-black/40"
                                        style={{ borderColor: violet }}
                                    >
                                        {d > 0 ? `+${d}` : d}
                                    </button>
                                ))}
                        </div>
                    </div>
                </div>
            </div>
        </Modal>
    );
}


function DeleteModal({ open, onClose, onConfirm, row, busy }) {
    const [confirmed, setConfirmed] = useState(false);
    const [typedId, setTypedId] = useState("");

    useEffect(() => { if (open){ setConfirmed(false); setTypedId(""); } }, [open]);
    if (!open || !row) return null;

    const label = displayProductLabel(row);
    const canDelete = confirmed && String(typedId).trim() === String(row.id);

    return (
        <Modal
            open={open}
            onClose={busy ? undefined : onClose}
            title="Удаление товара"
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
              Я понимаю, что восстановить товар будет невозможно
            </span>
                    </label>

                    <div className="flex flex-col sm:flex-row gap-2">
                        <button
                            onClick={onConfirm}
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
                            style={{ borderColor: "#b026ff" }}
                        >
                            Отмена
                        </button>
                    </div>
                </div>
            }
        >
            <div className="space-y-3 sm:space-y-4 text-sm sm:text-base">
                {/* предупреждение – компактные отступы на мобиле */}
                <div
                    className="flex items-start gap-2 sm:gap-3 rounded-lg sm:rounded-xl border p-2.5 sm:p-3 bg-black/30"
                    style={{borderColor: "#ef4444"}}>
                    <div className="text-red-400 mt-0.5">⚠️</div>
                    <div className="leading-snug">
                        <div className="text-white font-semibold">Это действие необратимо</div>
                        <div className="text-white/70 text-xs sm:text-sm">
                            Будет удалён товар <b className="text-white">{label || "—"}</b> (ID {row.id}).
                            {Number(row.qty || 0) > 0 && <> Остаток: <b className="text-white">{row.qty}</b>.</>}
                        </div>
                    </div>
                </div>

                {/* превью — одна карточка-список на мобиле */}
                <div className="rounded-lg sm:rounded-xl border p-3 sm:p-3.5 bg-zinc-900/40"
                     style={{ borderColor: "#b026ff" }}>
                    <div className="grid grid-cols-2 gap-y-1.5 gap-x-3">
                        <div className="text-[11px] sm:text-xs text-white/60">Категория</div>
                        <div className="font-medium">{labelCat(row.category)}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">Бренд</div>
                        <div className="font-medium">{row.brand_name || "—"}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">Вкус / Название</div>
                        <div className="font-medium break-words">{row.flavor_name || row.name || "—"}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">Цена</div>
                        <div className="font-medium">{fmtMoney(row.price)}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">Себест.</div>
                        <div className="font-medium">{fmtMoney(row.avg_cost)}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">Остаток</div>
                        <div className="font-medium">{row.qty ?? 0}</div>
                    </div>
                </div>

                {/* ввод ID — уменьшили вертикальные отступы */}
                <div>
                    <label className="text-xs sm:text-sm text-white/70">Для подтверждения введите ID товара</label>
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



/* helpers */
function initForm(cat, brandId, flavorId) {
    return {
        id: null,
        category: cat || "",
        brand_id: brandId || "",
        flavor_id: flavorId || "",
        name: "",
        sku: "",
        price: "",
        volume_ml: "",
        strength_mg: "",
        puff_count: "",
        resistance_ohm: "",
        model: "",
        color: "",
        active: true,
    };
}
function normalizeForm(f, hasFlavorFn) {
    const num = (v) => (v === "" || v == null ? null : Number(v));
    return {
        category: f.category,
        name: (f.name || "").trim() || null,
        sku: (f.sku || "").trim() || null,
        price: num(f.price) ?? 0,
        brand_id: f.brand_id ? Number(f.brand_id) : null,
        flavor_id: hasFlavorFn(f.category) && f.brand_id && f.flavor_id ? Number(f.flavor_id) : null,
        volume_ml: num(f.volume_ml),
        strength_mg: num(f.strength_mg),
        puff_count: num(f.puff_count),
        resistance_ohm: (f.resistance_ohm || "").trim() || null,
        model: (f.model || "").trim() || null,
        color: (f.color || "").trim() || null,
        active: f.active !== false,
    };
}
