// client/src/pos/pages/Flavors.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api.js";
import { useShopId } from "../utils/useShop.js";

const violet = "#b026ff";

/* ---------- toast ---------- */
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
        return () => {
            cancelAnimationFrame(r);
            setMounted(false);
        };
    }, [toast?.id]);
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
                {toast.message ? <div className="truncate text-sm text-white/80">{toast.message}</div> : null}
                <button onClick={onClose} className="ml-2 rounded-lg px-2 py-1 text-white/60 hover:text-white" title="Закрыть">×</button>
            </div>
        </div>
    );
}
/* ---------- /toast ---------- */

/* ---------- Универсальная модалка ---------- */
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

    const closeOnBackdrop = (e) => { if (e.target === backdropRef.current) onClose?.(); };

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
                <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-zinc-900/80 px-4 py-3" style={{ borderColor: violet }}>
                    <h3 className="text-lg font-semibold text-white">{title}</h3>
                    <button onClick={onClose} className="rounded-lg px-2 py-1 text-white/60 hover:text-white" aria-label="Закрыть">×</button>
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
/* -------------------------------------------------------------------- */

/* =================== Новая модалка удаления вкуса =================== */
function DeleteFlavorModal({ open, row, brandName, onClose, onDeleted, show }) {
    const [confirmed, setConfirmed] = useState(false);
    const [typedId, setTypedId] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open) { setConfirmed(false); setTypedId(""); setBusy(false); }
    }, [open]);

    if (!open || !row) return null;

    const canDelete = confirmed && String(typedId).trim() === String(row.id);

    const doDelete = async () => {
        if (!canDelete || busy) return;
        try {
            setBusy(true);
            await api("/flavors/delete", { method: "POST", body: { id: row.id } });
            show?.({ type: "success", title: "Вкус удалён", message: `«${row.name}» — ${brandName} • ${labelCat(row.brand_cat)}` });
            onDeleted?.();
            onClose?.();
        } catch (e) {
            show?.({ type: "danger", title: "Ошибка удаления", message: e?.message || "Не удалось удалить вкус" });
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal
            open={open}
            onClose={busy ? undefined : onClose}
            title="Удаление вкуса"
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
                        <span className="text-sm text-white/90">Я понимаю, что восстановить вкус будет невозможно</span>
                    </label>

                    <div className="flex flex-col sm:flex-row gap-2">
                        <button
                            onClick={doDelete}
                            disabled={!canDelete || busy}
                            className={`px-4 py-2 rounded-xl border font-semibold ${(!canDelete || busy) ? "opacity-60 cursor-not-allowed" : ""} text-red-300`}
                            style={{ borderColor: "#ef4444" }}
                        >
                            {busy ? "Удаление…" : "Удалить навсегда"}
                        </button>
                        <button onClick={onClose} disabled={busy} className="px-4 py-2 rounded-xl border text-white/80" style={{ borderColor: violet }}>
                            Отмена
                        </button>
                    </div>
                </div>
            }
        >
            <div className="space-y-3 sm:space-y-4 text-sm sm:text-base">
                {/* предупреждение */}
                <div className="flex items-start gap-2 sm:gap-3 rounded-lg sm:rounded-xl border p-2.5 sm:p-3 bg-black/30"
                     style={{ borderColor: "#ef4444" }}>
                    <div className="text-red-400 mt-0.5">⚠️</div>
                    <div className="leading-snug">
                        <div className="text-white font-semibold">Это действие необратимо</div>
                        <div className="text-white/70 text-xs sm:text-sm">
                            Будет удалён вкус <b className="text-white">{row.name}</b> (ID {row.id}).
                        </div>
                    </div>
                </div>

                {/* превью */}
                <div className="rounded-lg sm:rounded-xl border p-3 sm:p-3.5 bg-zinc-900/40" style={{ borderColor: violet }}>
                    <div className="grid grid-cols-2 gap-y-1.5 gap-x-3">
                        <div className="text-[11px] sm:text-xs text-white/60">Категория</div>
                        <div className="font-medium">{labelCat(row.brand_cat)}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">Бренд</div>
                        <div className="font-medium">{brandName}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">Вкус</div>
                        <div className="font-medium">{row.name}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">Статус</div>
                        <div className="font-medium">{row.active !== false ? "Активен" : "Архив"}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">ID</div>
                        <div className="font-medium">#{row.id}</div>
                    </div>
                </div>

                {/* ввод ID */}
                <div>
                    <label className="text-xs sm:text-sm text-white/70">Для подтверждения введите ID вкуса</label>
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
/* ==================================================================== */

export default function Flavors() {
    const shopId = useShopId();

    const [cats, setCats] = useState([]);        // [{id,key,title,flavor_allowed}]
    const [brands, setBrands] = useState([]);    // [{id,name,category,active}]
    const [rows, setRows] = useState([]);        // flavors
    const [cat, setCat] = useState("");          // выбранная категория (key) или ""
    const [brandId, setBrandId] = useState("");  // выбранный бренд или ""

    // модалки
    const [modalOpen, setModalOpen] = useState(false);
    const [form, setForm] = useState({ id: null, category: "", brand_id: "", name: "", active: true });

    // новая модалка удаления
    const [delOpen, setDelOpen] = useState(false);
    const [delRowData, setDelRowData] = useState(null);

    const { toast, show, hide } = useToast();

    /* ------------ loaders ------------ */
    const loadCats = async () => {
        try {
            const list = await api("/categories?includeArchived=1&onlyFlavor=1");
            const arr = Array.isArray(list) ? list : [];
            setCats(arr);
            return arr;
        } catch (e) {
            setCats([]);
            show({ type: "danger", title: "Ошибка загрузки категорий", message: e?.message || "Не удалось получить категории" });
            return [];
        }
    };


    const loadBrands = async (catsList) => {
        try {
            const sourceCats = Array.isArray(catsList) ? catsList : cats;

            const allowedCats = sourceCats
                .filter((c) => c.flavor_allowed !== false)
                .map((c) => c.key);

            if (!allowedCats.length) {
                setBrands([]);
                return;
            }

            const all = [];
            for (const key of allowedCats) {
                const part = await api(`/brands?includeArchived=1&category=${encodeURIComponent(key)}`);
                if (Array.isArray(part)) all.push(...part);
            }

            const map = new Map();
            for (const b of all) map.set(String(b.id), b);

            setBrands([...map.values()]);
        } catch (e) {
            setBrands([]);
            show({ type: "danger", title: "Ошибка загрузки брендов", message: e?.message || "Не удалось получить бренды" });
        }
    };




    const loadFlavors = async () => {
        try {
            const list = await api("/flavors/list", {
                method: "POST",
                body: { brand_id: brandId ? Number(brandId) : null, includeArchived: 1 },
            });
            setRows(Array.isArray(list) ? list : []);
        } catch (e) {
            setRows([]);
            show({ type: "danger", title: "Ошибка загрузки вкусов", message: e?.message || "Не удалось получить вкусы" });
        }
    };

    // при смене магазина — перезагружаем
    useEffect(() => {
        let cancelled = false;

        (async () => {
            setRows([]);
            setBrands([]);
            setCats([]);

            const catsList = await loadCats();
            if (cancelled) return;

            await loadBrands(catsList);
            if (cancelled) return;

            await loadFlavors();
        })();

        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [shopId]);


    // сменили категорию — сбросили бренд
    useEffect(() => { setBrandId(""); }, [cat]);

    const allowedBrandOptions = useMemo(() => {
        const allowedKeys = new Set(cats.filter(c => c.flavor_allowed !== false).map(c => c.key));
        return brands
            .filter(b => b.active !== false && allowedKeys.has(b.category))
            .filter(b => !cat || b.category === cat)
            .sort((a, b) => (a.name || "").localeCompare(b.name || "", "ru"));
    }, [brands, cats, cat]);

    /* ------------ CRUD ------------ */
    const list = useMemo(() => {
        const bmap = new Map(brands.map((b) => [Number(b.id), b]));
        let arr = rows.map((f) => {
            const b = bmap.get(Number(f.brand_id));
            return { ...f, brand_name: b?.name || "—", brand_cat: b?.category || "" };
        });

        const allowedKeys = new Set(cats.filter(c => c.flavor_allowed !== false).map(c => c.key));
        arr = arr.filter(x => allowedKeys.has(x.brand_cat));

        if (cat) arr = arr.filter((x) => x.brand_cat === cat);
        if (brandId) arr = arr.filter((x) => String(x.brand_id) === String(brandId));

        return arr.sort(
            (a, b) =>
                (a.brand_cat || "").localeCompare(b.brand_cat || "", "ru") ||
                (a.brand_name || "").localeCompare(b.brand_name || "", "ru") ||
                (a.name || "").localeCompare(b.name || "", "ru")
        );
    }, [rows, brands, cats, cat, brandId]);

    const startCreate = () => {
        setForm({ id: null, category: cat || "", brand_id: brandId || "", name: "", active: true });
        setModalOpen(true);
    };
    const startEdit = (row) => {
        const b = brands.find((x) => Number(x.id) === Number(row.brand_id));
        setForm({
            id: row.id,
            category: b?.category || "",
            brand_id: String(row.brand_id || ""),
            name: row.name || "",
            active: row.active !== false,
        });
        setModalOpen(true);
    };
    const closeModal = () => {
        setModalOpen(false);
        setForm({ id: null, category: cat || "", brand_id: brandId || "", name: "", active: true });
    };

    const save = async () => {
        if (!form.category) return alert("Выберите категорию");
        if (!form.brand_id) return alert("Выберите бренд");
        const name = (form.name || "").trim();
        if (!name) return alert("Введите название вкуса");

        const dup = rows.some(
            (f) =>
                String(f.brand_id) === String(form.brand_id) &&
                f.id !== form.id &&
                (f.name || "").trim().toLowerCase() === name.toLowerCase()
        );
        if (dup) return alert("Такой вкус уже есть у выбранного бренда");

        try {
            const payload = { brand_id: Number(form.brand_id), name, active: form.active !== false };
            if (form.id) {
                const updated = await api("/flavors/update", { method: "POST", body: { id: form.id, ...payload } });
                show({
                    type: "success",
                    title: "Изменения сохранены",
                    message: `«${updated.name}» — ${brands.find((b) => Number(b.id) === Number(updated.brand_id))?.name || ""} • ${labelCat(form.category)}`,
                });
            } else {
                const bName = brands.find((b) => Number(b.id) === Number(form.brand_id))?.name || "";
                await api("/flavors/create", { method: "POST", body: payload });
                show({ type: "success", title: "Вкус создан", message: `«${name}» — ${bName} • ${labelCat(form.category)}` });
            }
            closeModal();
            await loadFlavors();
        } catch (e) {
            show({ type: "danger", title: "Не удалось сохранить", message: e?.message || "Ошибка сохранения" });
        }
    };

    const toggleActive = async (row) => {
        try {
            await api("/flavors/update", { method: "POST", body: { id: row.id, active: !(row.active !== false) } });
        } catch (e) {
            show({ type: "danger", title: "Ошибка изменения статуса", message: e?.message || "Не удалось изменить статус" });
        } finally {
            await loadFlavors();
            show({ type: "success", title: row.active !== false ? "Отправлен в архив" : "Вернули из архива" });
        }
    };

    // новое удаление — открываем модалку
    const openDelete = (row) => {
        setDelRowData(row);
        setDelOpen(true);
    };

    return (
        <div className="p-6 text-white">
            <TopToast toast={toast} onClose={hide} />

            <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center">
                <h1 className="text-2xl font-bold">Вкусы</h1>
                <div className="md:ml-auto text-white/60 text-sm">Магазин: #{shopId}</div>
            </div>

            {/* Панель фильтров и действий */}
            <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center">
                <div className="order-2 md:order-1 w-full">
                    <div className="flex gap-2 overflow-x-auto whitespace-nowrap py-1 pr-1" style={{ WebkitOverflowScrolling: "touch" }}>
                        <button
                            onClick={() => setCat("")}
                            className={`inline-flex shrink-0 items-center justify-center px-3 py-1.5 rounded-2xl border ${cat === "" ? "bg-black/60" : "hover:bg-black/40"}`}
                            style={{ borderColor: violet }}
                        >
                            Все категории
                        </button>
                        {cats.map((c) => (
                            <button
                                key={c.key}
                                onClick={() => setCat(c.key)}
                                className={`inline-flex shrink-0 items-center justify-center px-3 py-1.5 rounded-2xl border ${cat === c.key ? "bg-black/60" : "hover:bg-black/40"}`}
                                style={{ borderColor: violet }}
                                title={c.title}
                            >
                                {c.title}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="order-1 md:order-2 flex w-full gap-2 md:ml-auto">
                    <select
                        value={brandId}
                        onChange={(e) => { setBrandId(e.target.value); }}
                        className="w-full px-3 py-2 rounded bg-zinc-900/70 border text-white/90"
                        style={{ borderColor: violet }}
                    >
                        <option value="">
                            {!cat ? "— все бренды —" : allowedBrandOptions.length ? "— бренды категории —" : "— нет брендов —"}
                        </option>
                        {allowedBrandOptions.map((b) => (<option key={b.id} value={b.id}>{b.name}</option>))}
                    </select>

                    <button onClick={startCreate} className="shrink-0 px-3 py-2 rounded-xl border" style={{ borderColor: violet }}>
                        Создать вкус
                    </button>
                </div>
            </div>

            {/* DESKTOP/TABLET: таблица */}
            <div className="hidden md:block rounded-xl border bg-zinc-900/40" style={{ borderColor: violet }}>
                <div className="overflow-auto">
                    <table className="min-w-full text-sm">
                        <thead className="bg-zinc-900/60">
                        <tr>
                            <th className="text-left p-3 w-14">ID</th>
                            <th className="text-left p-3 w-36">Категория</th>
                            <th className="text-left p-3">Бренд</th>
                            <th className="text-left p-3">Вкус</th>
                            <th className="text-left p-3 w-28">Статус</th>
                            <th className="text-left p-3 w-[18rem]">Действия</th>
                        </tr>
                        </thead>
                        <tbody>
                        {list.map((row) => (
                            <tr key={row.id} className="border-t border-zinc-800">
                                <td className="p-3">{row.id}</td>
                                <td className="p-3">{labelCat(row.brand_cat)}</td>
                                <td className="p-3">{row.brand_name}</td>
                                <td className="p-3">{row.name}</td>
                                <td className="p-3">
                    <span className={`px-2 py-0.5 rounded ${row.active !== false ? "bg-green-700/40" : "bg-zinc-700/40"}`}>
                      {row.active !== false ? "Активен" : "Архив"}
                    </span>
                                </td>
                                <td className="p-3">
                                    <div className="flex items-center gap-2 whitespace-nowrap">
                                        <button onClick={() => startEdit(row)} className="px-3 py-1 rounded-lg border shrink-0" style={{ borderColor: violet }}>
                                            Изменить
                                        </button>
                                        <button onClick={() => toggleActive(row)} className="px-3 py-1 rounded-lg border shrink-0" style={{ borderColor: violet }}>
                                            {row.active !== false ? "В архив" : "Вернуть"}
                                        </button>
                                        <button onClick={() => openDelete(row)} className="px-3 py-1 rounded-lg border border-red-500 text-red-300 shrink-0">
                                            Удалить
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {list.length === 0 && (
                            <tr><td className="p-4 text-white/60" colSpan={6}>Пусто</td></tr>
                        )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* MOBILE: карточки */}
            <div className="md:hidden space-y-3">
                {list.length === 0 && (
                    <div className="rounded-xl border bg-zinc-900/40 p-3 text-white/60" style={{ borderColor: violet }}>
                        Пусто
                    </div>
                )}
                {list.map((row) => (
                    <FlavorCard
                        key={row.id}
                        row={row}
                        onEdit={() => startEdit(row)}
                        onToggle={() => toggleActive(row)}
                        onDelete={() => openDelete(row)}
                    />
                ))}
            </div>

            {/* МОДАЛКИ */}
            <FlavorModal
                open={modalOpen}
                onClose={closeModal}
                onSave={save}
                form={form}
                setForm={setForm}
                brands={brands}
                cats={cats}
                title={form.id ? "Редактирование вкуса" : "Новый вкус"}
            />

            <DeleteFlavorModal
                open={delOpen}
                row={delRowData}
                brandName={brands.find(b => Number(b.id) === Number(delRowData?.brand_id))?.name || ""}
                onClose={() => { setDelOpen(false); setDelRowData(null); }}
                onDeleted={loadFlavors}
                show={show}
            />
        </div>
    );
}

/* ---------- Мобильная карточка вкуса ---------- */
function FlavorCard({ row, onEdit, onToggle, onDelete }) {
    const active = row.active !== false;
    return (
        <div className="rounded-xl border bg-zinc-900/40 p-3" style={{ borderColor: violet }}>
            <div className="flex items-start gap-2">
                <div className="font-semibold truncate">{row.name}</div>
                <span className="ml-auto text-xs px-2 py-0.5 rounded border" style={{ borderColor: violet }}>ID {row.id}</span>
            </div>

            <div className="mt-1 text-sm text-white/80">
                <div>Категория: <b>{labelCat(row.brand_cat)}</b></div>
                <div>Бренд: <b>{row.brand_name}</b></div>
            </div>

            <div className="mt-2">
        <span className={`px-2 py-0.5 rounded text-xs ${active ? "bg-green-700/40" : "bg-zinc-700/40"}`}>
          {active ? "Активен" : "Архив"}
        </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
                <button onClick={onEdit} className="px-3 py-2 rounded-lg border text-sm" style={{ borderColor: violet }}>Изменить</button>
                <button onClick={onToggle} className="px-3 py-2 rounded-lg border text-sm" style={{ borderColor: violet }}>
                    {active ? "В архив" : "Вернуть"}
                </button>
                <button onClick={onDelete} className="col-span-2 px-3 py-2 rounded-lg border text-sm border-red-500 text-red-300">Удалить</button>
            </div>
        </div>
    );
}

/* ---------- Контент модалки ---------- */
function FlavorModal({ open, onClose, onSave, form, setForm, brands, cats, title }) {
    const inputRef = useRef(null);
    useEffect(() => {
        if (open) {
            const t = setTimeout(() => inputRef.current?.focus(), 10);
            return () => clearTimeout(t);
        }
    }, [open]);

    const allowedKeys = useMemo(() => new Set(cats.filter(c => c.flavor_allowed !== false).map(c => c.key)), [cats]);

    const brandListForCat = useMemo(
        () =>
            brands
                .filter((b) => b.active !== false && allowedKeys.has(b.category))
                .filter((b) => !form.category || b.category === form.category)
                .sort((a, b) => (a.name || "").localeCompare(b.name || "", "ru")),
        [brands, allowedKeys, form.category]
    );

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={title}
            footer={
                <div className="flex flex-col sm:flex-row gap-2 sm:justify-end">
                    <button onClick={onSave} className="px-4 py-2 rounded-xl border text-white font-semibold" style={{ borderColor: violet }}>
                        Сохранить
                    </button>
                    <button onClick={onClose} className="px-4 py-2 rounded-xl border text-white/80" style={{ borderColor: violet }}>
                        Отмена
                    </button>
                </div>
            }
        >
            <div className="grid sm:grid-cols-3 gap-3">
                <div>
                    <label className="text-sm text-white/70">Категория</label>
                    <select
                        value={form.category}
                        onChange={(e) => setForm((f) => ({ ...f, category: e.target.value, brand_id: "" }))}
                        className="block mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                        style={{ borderColor: violet }}
                    >
                        <option value="">— выберите категорию —</option>
                        {cats.map((c) => (<option key={c.key} value={c.key}>{c.title}</option>))}
                    </select>
                </div>

                <div className="sm:col-span-2">
                    <label className="text-sm text-white/70">Бренд</label>
                    <select
                        value={form.brand_id}
                        onChange={(e) => setForm((f) => ({ ...f, brand_id: e.target.value }))}
                        className="block mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                        style={{ borderColor: violet }}
                        disabled={!form.category}
                    >
                        <option value="">{form.category ? "— выберите бренд —" : "— выберите категорию —"}</option>
                        {brandListForCat.map((b) => (<option key={b.id} value={b.id}>{b.name}</option>))}
                    </select>
                </div>

                <div className="sm:col-span-3">
                    <label className="text-sm text-white/70">Вкус</label>
                    <input
                        ref={inputRef}
                        value={form.name}
                        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                        style={{ borderColor: violet }}
                        placeholder="Например: Манго Маракуйя"
                    />
                </div>

                <div className="sm:col-span-3 flex items-end">
                    <label className="inline-flex items-center gap-2">
                        <input
                            type="checkbox"
                            className="accent-white"
                            checked={form.active !== false}
                            onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                        />
                        Активен
                    </label>
                </div>
            </div>
        </Modal>
    );
}

/* --------- helpers --------- */
function labelCat(c) {
    return (
        {
            vapes: "Вейпы",
            liquids: "Жидкости",
            disposables: "Одноразки",
            coils: "Испарители",
            cartridges: "Картриджи",
            pouches: "Паучи",
            snus: "Снюс",
            hookah: "Кальяны",
            "hookah-mix": "Смеси (для кальяна)",
            "": "—",
        }[c] || c
    );
}
