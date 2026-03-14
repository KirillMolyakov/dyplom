// client/src/pos/pages/Suppliers.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../AuthContext.jsx";
import { api } from "../api.js";
import { useShopId } from "../utils/useShop.js";

const violet = "#b026ff";

/* ============== Мини-тост ============== */
function useTopToast() {
    const [toast, setToast] = useState(null); // {id, title, message, type, timeout}
    const show = (t) => {
        const id = Date.now();
        const timeout = t?.timeout ?? 2200;
        setToast({ id, type: "success", ...t, timeout });
        const to = setTimeout(() => setToast(null), timeout);
        return () => clearTimeout(to);
    };
    const hide = () => setToast(null);
    return { toast, show, hide };
}
function TopToast({ toast, onClose }) {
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

/* ========================== Универсальная модалка ===================== */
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
                    <div
                        className="sticky bottom-0 border-t bg-zinc-900/80 px-4 py-3"
                        style={{ borderColor: violet }}
                    >
                        {footer}
                    </div>
                ) : null}
            </div>
        </div>
    );
}

/* ======================= Модалка удаления (единый стиль) ======================= */
function DeleteSupplierModal({ open, onClose, onConfirm, row, busy }) {
    const [confirmed, setConfirmed] = useState(false);
    const [typedId, setTypedId] = useState("");
    useEffect(() => {
        if (open) {
            setConfirmed(false);
            setTypedId("");
        }
    }, [open]);
    if (!open || !row) return null;
    const canDelete = confirmed && String(typedId).trim() === String(row.id);

    return (
        <Modal
            open={open}
            onClose={busy ? undefined : onClose}
            title="Удаление поставщика"
            footer={
                /* чекбокс — прямо перед кнопками */
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <label className="inline-flex items-center gap-2">
                        <input
                            type="checkbox"
                            className="accent-white"
                            checked={confirmed}
                            onChange={(e) => setConfirmed(e.target.checked)}
                            disabled={busy}
                        />
                        <span className="text-sm text-white/80">
              Я понимаю, что восстановить поставщика будет невозможно
            </span>
                    </label>
                    <div className="flex gap-2 sm:justify-end">
                        <button
                            onClick={onConfirm}
                            disabled={!canDelete || busy}
                            className={`px-4 py-2 rounded-2xl border font-semibold ${
                                !canDelete || busy ? "opacity-60 cursor-not-allowed" : ""
                            } text-red-300`}
                            style={{ borderColor: "#ef4444" }}
                        >
                            {busy ? "Удаление…" : "Удалить навсегда"}
                        </button>
                        <button
                            onClick={onClose}
                            disabled={busy}
                            className="px-4 py-2 rounded-2xl border text-white/80 disabled:opacity-60"
                            style={{ borderColor: violet }}
                        >
                            Отмена
                        </button>
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
                {/* предупреждение */}
                <div
                    className="flex items-start gap-3 rounded-2xl border p-3 bg-black/30"
                    style={{borderColor: "#ef4444"}}
                >
                    <div className="text-red-400 mt-0.5">⚠️</div>
                    <div>
                        <div className="text-white font-semibold">Это действие необратимо</div>
                        <div className="text-white/70 text-sm">
                            Будет удалён поставщик <b className="text-white">{row.name}</b> (ID {row.id}).
                        </div>
                    </div>
                </div>

                {/* превью */}
                <div className="grid sm:grid-cols-2 gap-3">
                    <div
                        className="rounded-2xl border p-3 bg-zinc-900/40"
                        style={{ borderColor: violet }}
                    >
                        <div className="text-sm text-white/70">Телефон</div>
                        <div className="font-medium">{row.phone || "—"}</div>
                        <div className="mt-2 text-sm text-white/70">Заметки</div>
                        <div className="font-medium break-words">{row.notes || "—"}</div>
                    </div>
                    <div
                        className="rounded-2xl border p-3 bg-zinc-900/40"
                        style={{ borderColor: violet }}
                    >
                        <div className="text-sm text-white/70">Статус</div>
                        <div className="font-medium">
                            {row.active ? "Активен" : "Архив"}
                        </div>
                        <div className="mt-2 text-sm text-white/70">ID</div>
                        <div className="font-medium">{row.id}</div>
                    </div>
                </div>

                {/* подтверждение ID */}
                <div className="grid sm:grid-cols-[1fr_auto] gap-2 items-end">
                    <div>
                        <label className="text-sm text-white/70">
                            Для подтверждения введите ID поставщика
                        </label>
                        <input
                            value={typedId}
                            onChange={(e) => setTypedId(e.target.value)}
                            className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                            style={{ borderColor: "#ef4444" }}
                            placeholder={`ID: ${row.id}`}
                            inputMode="numeric"
                        />
                        <p className="mt-1 text-xs text-white/60">
                            Введите <b className="text-white">#{row.id}</b> без решётки. Кнопка станет активной после совпадения.
                        </p>
                    </div>
                    <button
                        onClick={onConfirm}
                        disabled={!canDelete || busy}
                        className={`px-4 py-2 rounded-2xl border font-semibold ${
                            !canDelete || busy ? "opacity-60 cursor-not-allowed" : ""
                        } text-red-300`}
                        style={{ borderColor: "#ef4444" }}
                    >
                        {busy ? "Удаление…" : "Удалить"}
                    </button>
                </div>
            </div>
        </Modal>
    );
}

/* ================================ Страница ================================ */
export default function Suppliers() {
    const { user } = useAuth();
    const shopId = useShopId();

    const [rows, setRows] = useState([]);
    const [query, setQuery] = useState("");

    // модалки
    const [modalOpen, setModalOpen] = useState(false);          // форма создания/редактирования
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState({ name: "", phone: "", notes: "", active: true });

    const [delOpen, setDelOpen] = useState(false);              // модалка удаления
    const [delRowData, setDelRowData] = useState(null);
    const [delBusy, setDelBusy] = useState(false);

    const { toast, show, hide } = useTopToast();

    // ===== Загрузка списка (через body) =====
    const load = async () => {
        try {
            const list = await api("/suppliers/list", {
                method: "POST",
                body: { q: query.trim() || "", includeArchived: 1 },
            });
            setRows(Array.isArray(list) ? list : []);
        } catch (e) {
            setRows([]);
            show({
                title: "Ошибка загрузки",
                message: e?.message || "Не удалось получить список поставщиков",
                type: "danger",
            });
        }
    };

    useEffect(() => { load(); /* eslint-disable-next-line */ }, []);
    useEffect(() => { load(); /* eslint-disable-next-line */ }, [query]);
    useEffect(() => { setRows([]); load(); /* eslint-disable-next-line */ }, [shopId]);

    const filtered = useMemo(() => rows, [rows]);

    const startNew = () => {
        setEditingId(null);
        setForm({ name: "", phone: "", notes: "", active: true });
        setModalOpen(true);
    };
    const startEdit = (id) => {
        const r = rows.find((x) => x.id === id);
        if (!r) return;
        setEditingId(id);
        setForm({ name: r.name, phone: r.phone || "", notes: r.notes || "", active: !!r.active });
        setModalOpen(true);
    };
    const closeModal = () => {
        setModalOpen(false);
        setEditingId(null);
        setForm({ name: "", phone: "", notes: "", active: true });
    };

    // ===== Создать/обновить =====
    const save = async () => {
        const name = (form.name || "").trim();
        if (!name) return alert("Введите название поставщика");

        try {
            if (editingId == null) {
                await api("/suppliers/create", {
                    method: "POST",
                    body: {
                        name,
                        phone: form.phone || null,
                        notes: form.notes || null,
                        active: form.active !== false,
                    },
                });
                show({ title: "Поставщик создан", message: `«${name}»`, type: "success" });
            } else {
                await api("/suppliers/update", {
                    method: "POST",
                    body: {
                        id: editingId,
                        name,
                        phone: form.phone || null,
                        notes: form.notes || null,
                        active: form.active !== false,
                    },
                });
                show({ title: "Изменения сохранены", message: `«${name}»`, type: "success" });
            }
            closeModal();
            await load();
        } catch (e) {
            show({
                title: "Ошибка сохранения",
                message: e?.message || "Не удалось сохранить поставщика",
                type: "danger",
            });
        }
    };

    // ===== Переключить активность =====
    const toggleActive = async (id) => {
        const r = rows.find((x) => x.id === id);
        if (!r) return;
        try {
            await api("/suppliers/update", { method: "POST", body: { id, active: !r.active } });
            show({
                title: r.active ? "Перемещён в архив" : "Возвращён из архива",
                message: `«${r.name}»`,
                type: "info",
            });
            await load();
        } catch (e) {
            show({ title: "Ошибка", message: e?.message || "Не удалось изменить статус", type: "danger" });
        }
    };

    // ===== Удаление через нашу модалку =====
    const openDelete = (id) => {
        const r = rows.find((x) => x.id === id);
        if (!r) return;
        setDelRowData(r);
        setDelOpen(true);
    };
    const reallyDelete = async () => {
        if (!delRowData) return;
        try {
            setDelBusy(true);
            await api("/suppliers/delete", { method: "POST", body: { id: delRowData.id } });
            show({ title: "Поставщик удалён", message: `«${delRowData.name}»`, type: "success" });
            setDelOpen(false);
            setDelRowData(null);
            await load();
        } catch (e) {
            show({ title: "Ошибка удаления", message: e?.message || "Не удалось удалить поставщика", type: "danger" });
        } finally {
            setDelBusy(false);
        }
    };

    if (user?.role !== "OWNER") {
        return <div className="p-6 text-white/80">Недостаточно прав</div>;
    }

    return (
        <div className="p-6 text-white relative">
            <TopToast toast={toast} onClose={hide} />

            <h1 className="text-2xl font-bold mb-4">Поставщики</h1>

            {/* Панель поиска и действий */}
            <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center">
                <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Поиск по названию, телефону или заметкам…"
                    className="px-3 py-2 rounded-2xl bg-zinc-900/70 border text-white/90 w-full md:w-96"
                    style={{ borderColor: violet }}
                />
                <button
                    onClick={startNew}
                    className="md:ml-auto px-3 py-2 rounded-2xl border"
                    style={{ borderColor: violet }}
                >
                    Создать
                </button>
            </div>

            {/* DESKTOP/TABLET: таблица */}
            <div
                className="hidden md:block overflow-auto rounded-2xl border bg-zinc-900/40"
                style={{ borderColor: violet }}
            >
                <table className="min-w-full text-sm">
                    <thead className="bg-zinc-900/60">
                    <tr>
                        <th className="text-left p-3">ID</th>
                        <th className="text-left p-3">Название</th>
                        <th className="text-left p-3">Телефон</th>
                        <th className="text-left p-3">Заметки</th>
                        <th className="text-left p-3">Статус</th>
                        <th className="text-left p-3">Действия</th>
                    </tr>
                    </thead>
                    <tbody>
                    {filtered.map((r) => (
                        <tr key={r.id} className="border-t border-zinc-800">
                            <td className="p-3">{r.id}</td>
                            <td className="p-3">{r.name}</td>
                            <td className="p-3">{r.phone || "—"}</td>
                            <td className="p-3">{r.notes || "—"}</td>
                            <td className="p-3">
                  <span
                      className={`px-2 py-0.5 rounded-2xl ${
                          r.active ? "bg-green-700/40" : "bg-zinc-700/40"
                      }`}
                  >
                    {r.active ? "Активен" : "Архив"}
                  </span>
                            </td>
                            <td className="p-3">
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        onClick={() => startEdit(r.id)}
                                        className="px-3 py-1.5 rounded-2xl border"
                                        style={{ borderColor: violet }}
                                    >
                                        Изменить
                                    </button>
                                    <button
                                        onClick={() => toggleActive(r.id)}
                                        className="px-3 py-1.5 rounded-2xl border"
                                        style={{ borderColor: violet }}
                                    >
                                        {r.active ? "В архив" : "Вернуть"}
                                    </button>
                                    <button
                                        onClick={() => openDelete(r.id)}
                                        className="px-3 py-1.5 rounded-2xl border border-red-500 text-red-300"
                                    >
                                        Удалить
                                    </button>
                                </div>
                            </td>
                        </tr>
                    ))}
                    {filtered.length === 0 && (
                        <tr>
                            <td className="p-4 text-white/60" colSpan={6}>
                                Ничего не найдено
                            </td>
                        </tr>
                    )}
                    </tbody>
                </table>
            </div>

            {/* MOBILE: карточки */}
            <div className="md:hidden space-y-3">
                {filtered.length === 0 && (
                    <div
                        className="rounded-2xl border bg-zinc-900/40 p-3 text-white/60"
                        style={{ borderColor: violet }}
                    >
                        Ничего не найдено
                    </div>
                )}
                {filtered.map((r) => (
                    <SupplierCard
                        key={r.id}
                        row={r}
                        onEdit={() => startEdit(r.id)}
                        onToggle={() => toggleActive(r.id)}
                        onDelete={() => openDelete(r.id)}
                    />
                ))}
            </div>

            {/* МОДАЛКИ */}
            <SupplierModal
                open={modalOpen}
                onClose={closeModal}
                onSave={save}
                form={form}
                setForm={setForm}
                title={editingId == null ? "Новый поставщик" : "Редактирование поставщика"}
            />

            <DeleteSupplierModal
                open={delOpen}
                onClose={() => setDelOpen(false)}
                onConfirm={reallyDelete}
                row={delRowData}
                busy={delBusy}
            />
        </div>
    );
}

/* ---------- Мобильная карточка поставщика ---------- */
function SupplierCard({ row, onEdit, onToggle, onDelete }) {
    const active = !!row.active;
    return (
        <div
            className="rounded-2xl border bg-zinc-900/40 p-3"
            style={{ borderColor: violet }}
        >
            <div className="flex items-start gap-2">
                <div className="font-semibold truncate">{row.name}</div>
                <span
                    className="ml-auto text-xs px-2 py-0.5 rounded-2xl border"
                    style={{ borderColor: violet }}
                >
          ID {row.id}
        </span>
            </div>

            {row.phone ? (
                <div className="mt-1 text-sm text-white/80 break-all">📞 {row.phone}</div>
            ) : (
                <div className="mt-1 text-sm text-white/40">Телефон: —</div>
            )}
            <div className="mt-1 text-sm text-white/70 break-words">
                {row.notes ? row.notes : "—"}
            </div>

            <div className="mt-2">
        <span
            className={`px-2 py-0.5 rounded-2xl text-xs ${
                active ? "bg-green-700/40" : "bg-zinc-700/40"
            }`}
        >
          {active ? "Активен" : "Архив"}
        </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                    onClick={onEdit}
                    className="px-3 py-2 rounded-2xl border text-sm"
                    style={{ borderColor: violet }}
                >
                    Изменить
                </button>
                <button
                    onClick={onToggle}
                    className="px-3 py-2 rounded-2xl border text-sm"
                    style={{ borderColor: violet }}
                >
                    {active ? "В архив" : "Вернуть"}
                </button>
                <button
                    onClick={onDelete}
                    className="col-span-2 px-3 py-2 rounded-2xl border text-sm border-red-500 text-red-300"
                >
                    Удалить
                </button>
            </div>
        </div>
    );
}

/* ---------- Контент модалки (форма) ---------- */
function SupplierModal({ open, onClose, onSave, form, setForm, title }) {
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
                        className="px-4 py-2 rounded-2xl border text-white font-semibold"
                        style={{ borderColor: violet }}
                    >
                        Сохранить
                    </button>
                    <button
                        onClick={onClose}
                        className="px-4 py-2 rounded-2xl border text-white/80"
                        style={{ borderColor: violet }}
                    >
                        Отмена
                    </button>
                </div>
            }
        >
            <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                    <label className="text-sm text-white/70">Название поставщика *</label>
                    <input
                        ref={inputRef}
                        value={form.name}
                        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        className="mt-1 w-full px-3 py-2 rounded-2xl bg-black/60 border text-white"
                        style={{ borderColor: violet }}
                        placeholder="Например: ООО «Поставщик»"
                    />
                </div>
                <div>
                    <label className="text-sm text-white/70">Телефон</label>
                    <input
                        value={form.phone}
                        onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                        className="mt-1 w-full px-3 py-2 rounded-2xl bg-black/60 border text-white"
                        style={{ borderColor: violet }}
                        placeholder="+375 (..)"
                    />
                </div>

                <div className="sm:col-span-3">
                    <label className="text-sm text-white/70">Заметки</label>
                    <input
                        value={form.notes}
                        onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                        className="mt-1 w-full px-3 py-2 rounded-2xl bg-black/60 border text-white"
                        style={{ borderColor: violet }}
                        placeholder="Комментарий, условия, контакты и т.п."
                    />
                </div>

                <div className="sm:col-span-3">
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
