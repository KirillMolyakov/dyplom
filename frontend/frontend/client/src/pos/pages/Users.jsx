// client/src/pos/pages/Users.jsx
import { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";

const violet = "#b026ff";

/* ============== Базовая кнопка/инпут/селект ============== */
function Button({ variant = "default", className = "", children, ...props }) {
    const cls =
        variant === "danger"
            ? "border-red-500 text-red-300 hover:bg-red-500/10"
            : variant === "ghost"
                ? "border-zinc-700 text-white/80 hover:bg-white/5"
                : "hover:bg-white/5";
    return (
        <button
            {...props}
            className={`px-4 py-2 rounded-xl border transition disabled:opacity-50 disabled:cursor-not-allowed ${cls} ${className}`}
            style={{ borderColor: variant === "danger" ? undefined : violet }}
        >
            {children}
        </button>
    );
}
function Input({ label, className = "", ...props }) {
    return (
        <div>
            {label && <label className="text-sm text-white/70">{label}</label>}
            <input
                {...props}
                className={`mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white ${className}`}
                style={{ borderColor: violet, ...(props.style || {}) }}
            />
        </div>
    );
}
function Select({ label, children, className = "", ...props }) {
    return (
        <div>
            {label && <label className="text-sm text-white/70">{label}</label>}
            <select
                {...props}
                className={`mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white ${className}`}
                style={{ borderColor: violet }}
            >
                {children}
            </select>
        </div>
    );
}
const Pill = ({ children, color = "green" }) => (
    <span
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border bg-black/40 ${
            color === "green"
                ? "border-green-500 text-green-300"
                : color === "red"
                    ? "border-red-500 text-red-300"
                    : "border-white/30 text-white/70"
        }`}
        style={{ borderColor: color === "zinc" ? violet : undefined }}
    >
    {children}
  </span>
);

/* ===================== Модалки (база) ===================== */
function Modal({ open, title, onClose, children, footer, maxWidth = "max-w-lg" }) {
    if (!open) return null;
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" onClick={onClose}>
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
            <div
                className={`relative w-full ${maxWidth} rounded-2xl border bg-zinc-950 shadow-2xl overflow-hidden animate-popIn`}
                style={{ borderColor: violet }}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-4 sm:px-5 py-3 border-b flex items-center gap-2 rounded-t-2xl" style={{ borderColor: violet }}>
                    <h3 className="text-lg sm:text-xl font-semibold">{title}</h3>
                    <Button onClick={onClose} className="ml-auto" variant="ghost">Закрыть</Button>
                </div>
                <div className="p-4 sm:p-5 max-h-[70vh] overflow-y-auto">{children}</div>
                {footer && (
                    <div className="px-4 sm:px-5 py-3 border-t flex items-center gap-2 justify-end" style={{ borderColor: violet }}>
                        {footer}
                    </div>
                )}
            </div>
            <style>{`
        @keyframes popIn { 0% { opacity:0; transform: translateY(10px) scale(.98) } 100% { opacity:1; transform: translateY(0) scale(1) } }
        .animate-popIn { animation: popIn .18s ease-out }
      `}</style>
        </div>
    );
}

/* Notice (info/success/error) */
function NoticeModal({ open, onClose, type = "info", title = "Уведомление", message = "" }) {
    const color =
        type === "error" ? "text-red-300 border-red-500" :
            type === "success" ? "text-green-300 border-green-500" :
                "text-white/80";

    const icon =
        type === "error" ? (
            <svg viewBox="0 0 24 24" className="w-9 h-9">
                <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M15 9L9 15M9 9l6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
        ) : type === "success" ? (
            <svg viewBox="0 0 24 24" className="w-9 h-9">
                <path fill="currentColor" d="M9.55 17.54 4.8 12.8l1.41-1.41 3.34 3.34 8.24-8.24 1.41 1.41-9.65 9.64z" />
            </svg>
        ) : (
            <svg viewBox="0 0 24 24" className="w-9 h-9">
                <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M12 8.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm-1 3h2v6h-2z" fill="currentColor" />
            </svg>
        );

    return (
        <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md"
               footer={<Button onClick={onClose} variant="ghost">ОК</Button>}
        >
            <div className="text-center">
                <div className={`mx-auto w-16 h-16 rounded-full border flex items-center justify-center shadow ${color.replace("text","border")}`}>
                    <div className={color}>{icon}</div>
                </div>
                <div className="mt-3 text-sm text-white/80">{message}</div>
            </div>
        </Modal>
    );
}

/* ===== Подтверждение (может пригодиться в будущем) ===== */
function ConfirmModal({ open, title = "Подтверждение", message, onConfirm, onCancel }) {
    if (!open) return null;
    return (
        <Modal
            open={open}
            onClose={onCancel}
            title={title}
            maxWidth="max-w-md"
            footer={
                <>
                    <Button onClick={onCancel} variant="ghost">Отмена</Button>
                    <Button onClick={onConfirm} variant="danger">Подтвердить</Button>
                </>
            }
        >
            <div className="text-white/80">{message}</div>
        </Modal>
    );
}

/* ====== Новая модалка удаления пользователя (единая: мобила/ПК) ====== */
function DeleteUserModal({ open, user, onClose, onDeleted, notify }) {
    const [confirmed, setConfirmed] = useState(false);
    const [typedId, setTypedId] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open) { setConfirmed(false); setTypedId(""); setBusy(false); }
    }, [open]);

    if (!open || !user) return null;

    const canDelete = confirmed && String(typedId).trim() === String(user.id);

    const doDelete = async () => {
        if (!canDelete || busy) return;
        try {
            setBusy(true);
            await api(`/users/${user.id}`, { method: "DELETE" });
            notify?.("success", "Удалено", `Пользователь «${user.name}» удалён.`);
            onDeleted?.();
            onClose?.();
        } catch (e) {
            notify?.("error", "Ошибка", e?.message || "Не удалось удалить пользователя");
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal
            open={open}
            onClose={busy ? undefined : onClose}
            title="Удаление пользователя"
            maxWidth="max-w-lg"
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
                        <span className="text-sm text-white/90">Я понимаю, что восстановить пользователя будет невозможно</span>
                    </label>

                    <div className="flex flex-col sm:flex-row gap-2">
                        <Button onClick={doDelete} variant="danger" disabled={!canDelete || busy}>
                            {busy ? "Удаление…" : "Удалить навсегда"}
                        </Button>
                        <Button onClick={onClose} variant="ghost" disabled={busy}>Отмена</Button>
                    </div>
                </div>
            }
        >
            <div className="space-y-3 sm:space-y-4 text-sm sm:text-base">
                {/* предупреждение */}
                <div
                    className="flex items-start gap-2 sm:gap-3 rounded-lg sm:rounded-xl border p-2.5 sm:p-3 bg-black/30"
                    style={{borderColor: "#ef4444"}}>
                    <div className="text-red-400 mt-0.5">⚠️</div>
                    <div className="leading-snug">
                        <div className="text-white font-semibold">Это действие необратимо</div>
                        <div className="text-white/70 text-xs sm:text-sm">
                            Будет удалён пользователь <b className="text-white">{user.name}</b> (ID {user.id}).
                        </div>
                    </div>
                </div>

                {/* превью — компактное */}
                <div className="rounded-lg sm:rounded-xl border p-3 sm:p-3.5 bg-zinc-900/40" style={{ borderColor: violet }}>
                    <div className="grid grid-cols-2 gap-y-1.5 gap-x-3">
                        <div className="text-[11px] sm:text-xs text-white/60">Имя</div>
                        <div className="font-medium break-words">{user.name}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">E-mail</div>
                        <div className="font-medium break-all">{user.email}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">Роль</div>
                        <div className="font-medium">{user.role === "OWNER" ? "Владелец" : "Продавец"}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">Магазин</div>
                        <div className="font-medium">
                            {user.role === "OWNER" ? "—" : (user.shop_name || (user.shop_id ? `#${user.shop_id}` : "—"))}
                        </div>

                        <div className="text-[11px] sm:text-xs text-white/60">Статус</div>
                        <div className="font-medium">{user.active !== false ? "Активен" : "Архив"}</div>

                        <div className="text-[11px] sm:text-xs text-white/60">ID</div>
                        <div className="font-medium">#{user.id}</div>
                    </div>
                </div>

                {/* ввод ID */}
                <div>
                    <label className="text-xs sm:text-sm text-white/70">Для подтверждения введите ID пользователя</label>
                    <input
                        value={typedId}
                        onChange={(e) => setTypedId(e.target.value)}
                        className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                        style={{ borderColor: "#ef4444" }}
                        placeholder={`ID: ${user.id}`}
                        inputMode="numeric"
                    />
                    <p className="mt-1 text-[11px] sm:text-xs text-white/60">
                        Введите <b className="text-white">#{user.id}</b> без решётки. Кнопка станет активной после совпадения.
                    </p>
                </div>
            </div>
        </Modal>
    );
}

/* ===== Форма пользователя ===== */
function UserFormModal({ open, initial, shops, onClose, onSubmit, onError }) {
    const [data, setData] = useState(initial);
    const isEdit = !!initial?.id;

    useEffect(() => setData(initial), [initial, open]);

    const onRoleChange = (role) => {
        setData((d) => ({
            ...d,
            role,
            shop_id: role === "OWNER" ? null : (d.shop_id ?? shops[0]?.id ?? null),
        }));
    };

    const save = () => {
        const { name, email, role, pin, shop_id } = data;
        if (!String(name).trim()) return onError?.("Введите имя");
        if (!String(email).trim()) return onError?.("Введите e-mail");
        if (!isEdit && !String(pin).trim()) return onError?.("Задайте PIN для нового пользователя");
        if (role === "EMPLOYEE" && !shop_id) return onError?.("Выберите магазин для продавца");
        onSubmit(data);
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={isEdit ? "Редактирование пользователя" : "Новый пользователь"}
            footer={
                <>
                    {isEdit ? <div className="mr-auto text-xs text-white/50">ID: {data.id}</div> : null}
                    <Button onClick={onClose} variant="ghost">Отмена</Button>
                    <Button onClick={save}>{isEdit ? "Сохранить" : "Создать"}</Button>
                </>
            }
        >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Имя" value={data.name} onChange={(e) => setData((d) => ({ ...d, name: e.target.value }))} autoFocus />
                <Input label="E-mail" value={data.email} onChange={(e) => setData((d) => ({ ...d, email: e.target.value }))} />

                <Select label="Роль" value={data.role} onChange={(e) => onRoleChange(e.target.value)}>
                    <option value="EMPLOYEE">Продавец</option>
                    <option value="OWNER">Владелец</option>
                </Select>

                {data.role === "EMPLOYEE" && (
                    <Select
                        label="Магазин"
                        value={data.shop_id ?? ""}
                        onChange={(e) => setData((d) => ({ ...d, shop_id: e.target.value ? Number(e.target.value) : null }))}
                    >
                        {shops.map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.name || `Магазин #${s.id}`}
                            </option>
                        ))}
                    </Select>
                )}

                <Input
                    label={isEdit ? "Новый PIN (необязательно)" : "PIN"}
                    type="password"
                    value={data.pin}
                    onChange={(e) => setData((d) => ({ ...d, pin: e.target.value }))}
                />

                <div className="flex items-end">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                            type="checkbox"
                            className="accent-white"
                            checked={data.active !== false}
                            onChange={(e) => setData((d) => ({ ...d, active: e.target.checked }))}
                        />
                        <span>{data.active !== false ? "Активен" : "Архив"}</span>
                    </label>
                </div>
            </div>
        </Modal>
    );
}

/* ===================== Страница ===================== */
export default function Users() {
    const [rows, setRows] = useState([]);
    const [shops, setShops] = useState([]);
    const [q, setQ] = useState("");
    const [includeArchived, setIncludeArchived] = useState(false);

    // notice
    const [notice, setNotice] = useState({ open: false, type: "info", title: "", message: "" });
    const showNotice = (type, title, message) => setNotice({ open: true, type, title, message });

    // delete modal
    const [delOpen, setDelOpen] = useState(false);
    const [delTarget, setDelTarget] = useState(null);

    // form
    const [showForm, setShowForm] = useState(false);
    const [draft, setDraft] = useState({
        id: null,
        name: "",
        email: "",
        role: "EMPLOYEE",
        pin: "",
        active: true,
        shop_id: null,
    });

    const load = async () => {
        const [list, shopsList] = await Promise.all([
            api(`/users${includeArchived ? "?includeArchived=1" : ""}`),
            api("/users/shops"),
        ]);
        setRows(list);
        setShops(shopsList);
    };
    useEffect(() => { load(); }, [includeArchived]);

    const filtered = useMemo(() => {
        const s = q.trim().toLowerCase();
        if (!s) return rows;
        return rows.filter(
            (r) =>
                String(r.name || "").toLowerCase().includes(s) ||
                String(r.email || "").toLowerCase().includes(s)
        );
    }, [rows, q]);

    const startCreate = () => {
        setDraft({
            id: null,
            name: "",
            email: "",
            role: "EMPLOYEE",
            pin: "",
            active: true,
            shop_id: shops[0]?.id ?? null,
        });
        setShowForm(true);
    };

    const startEdit = (r) => {
        setDraft({
            id: r.id,
            name: r.name,
            email: r.email,
            role: r.role,
            pin: "",
            active: r.active !== false,
            shop_id: r.shop_id ?? null,
        });
        setShowForm(true);
    };

    const saveFromModal = async (form) => {
        const { id, name, email, role, pin, active, shop_id } = form;
        try {
            if (id) {
                await api(`/users/${id}`, {
                    method: "PATCH",
                    body: {
                        name: name.trim(),
                        email: email.trim(),
                        role,
                        active: !!active,
                        pin: pin.trim() || undefined,
                        shop_id: role === "EMPLOYEE" ? shop_id : null,
                    },
                });
                showNotice("success", "Сохранено", `Пользователь «${name}» обновлён.`);
            } else {
                await api("/users", {
                    method: "POST",
                    body: {
                        name: name.trim(),
                        email: email.trim(),
                        role,
                        pin: pin.trim(),
                        active: !!active,
                        shop_id: role === "EMPLOYEE" ? shop_id : null,
                    },
                });
                showNotice("success", "Создано", `Пользователь «${name}» добавлен.`);
            }
            setShowForm(false);
            await load();
        } catch (e) {
            showNotice("error", "Ошибка", e?.message || "Не удалось сохранить пользователя");
        }
    };

    const toggleActive = async (r) => {
        try {
            await api(`/users/${r.id}`, {
                method: "PATCH",
                body: { active: !(r.active !== false) },
            });
            await load();
            showNotice("success", "Готово", `Пользователь «${r.name}» ${r.active !== false ? "перемещён в архив" : "восстановлен"}.`);
        } catch (e) {
            showNotice("error", "Ошибка", e?.message || "Не удалось изменить статус");
        }
    };

    // открываем новую модалку удаления
    const delRow = (r) => {
        setDelTarget(r);
        setDelOpen(true);
    };

    return (
        <div className="p-4 sm:p-6 text-white">
            <h1 className="text-xl sm:text-2xl font-bold mb-4">Пользователи</h1>

            {/* Фильтры и действия */}
            <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center">
                <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Поиск по имени/e-mail"
                    className="px-3 py-2 rounded bg-black/60 border text-white w-full md:w-80"
                    style={{ borderColor: violet }}
                />
                <label className="flex items-center gap-2 text-sm text-white/80 md:ml-4">
                    <input
                        type="checkbox"
                        checked={includeArchived}
                        onChange={(e) => setIncludeArchived(e.target.checked)}
                        className="accent-white"
                    />
                    Показывать архив
                </label>
                <Button onClick={startCreate} className="md:ml-auto">Создать пользователя</Button>
            </div>

            {/* DESKTOP таблица */}
            <div className="hidden md:block rounded-xl border bg-zinc-900/40" style={{ borderColor: violet }}>
                <div className="overflow-x-auto max-h-[60vh] overflow-y-auto">
                    <table className="min-w-full text-sm table-fixed">
                        <thead className="bg-zinc-900/60 sticky top-0">
                        <tr>
                            <th className="text-left p-3 w-16">ID</th>
                            <th className="text-left p-3 w-[18%]">Имя</th>
                            <th className="text-left p-3 w-[22%]">E-mail</th>
                            <th className="text-left p-3 w-[14%]">Роль</th>
                            <th className="text-left p-3 w-[18%]">Магазин</th>
                            <th className="text-left p-3 w-[10%]">Статус</th>
                            <th className="text-left p-3 w-[22%]">Действия</th>
                        </tr>
                        </thead>
                        <tbody>
                        {filtered.map((r) => (
                            <tr key={r.id} className="border-t border-zinc-800">
                                <td className="p-3">{r.id}</td>
                                <td className="p-3">{r.name}</td>
                                <td className="p-3 break-all">{r.email}</td>
                                <td className="p-3">{r.role === "OWNER" ? "Владелец" : "Продавец"}</td>
                                <td className="p-3">{r.role === "OWNER" ? "—" : r.shop_name || (r.shop_id ? `#${r.shop_id}` : "—")}</td>
                                <td className="p-3">
                                    {r.active !== false ? <Pill color="green">Активен</Pill> : <Pill color="zinc">Архив</Pill>}
                                </td>
                                <td className="p-3">
                                    <div className="flex items-center gap-2 whitespace-nowrap">
                                        <Button onClick={() => startEdit(r)} className="px-3 py-1">Изменить</Button>
                                        <Button onClick={() => toggleActive(r)} className="px-3 py-1">
                                            {r.active !== false ? "В архив" : "Вернуть"}
                                        </Button>
                                        <Button onClick={() => delRow(r)} className="px-3 py-1" variant="danger">Удалить</Button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {filtered.length === 0 && (
                            <tr>
                                <td className="p-4 text-white/60" colSpan={7}>Пусто</td>
                            </tr>
                        )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* MOBILE карточки */}
            <div className="md:hidden space-y-3">
                {filtered.length === 0 && (
                    <div className="rounded-xl border bg-zinc-900/40 p-3 text-white/60" style={{ borderColor: violet }}>
                        Пусто
                    </div>
                )}
                {filtered.map((r) => (
                    <div key={r.id} className="rounded-xl border bg-zinc-900/40 p-3" style={{ borderColor: violet }}>
                        <div className="flex items-center gap-2">
                            <div className="font-semibold truncate">{r.name}</div>
                            <span className="ml-auto text-xs px-2 py-0.5 rounded border" style={{ borderColor: violet }}>
                {r.role === "OWNER" ? "Владелец" : "Продавец"}
              </span>
                        </div>
                        <div className="mt-1 text-white/70 text-sm break-all">{r.email}</div>
                        <div className="mt-1 text-white/70 text-sm">
                            {r.role === "OWNER" ? "—" : r.shop_name || (r.shop_id ? `Магазин #${r.shop_id}` : "—")}
                        </div>
                        <div className="mt-2">
                            {r.active !== false ? <Pill color="green">Активен</Pill> : <Pill color="zinc">Архив</Pill>}
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                            <Button onClick={() => startEdit(r)} className="px-3 py-2 text-sm">Изменить</Button>
                            <Button onClick={() => toggleActive(r)} className="px-3 py-2 text-sm">
                                {r.active !== false ? "В архив" : "Вернуть"}
                            </Button>
                            <Button onClick={() => delRow(r)} className="col-span-2 px-3 py-2 text-sm" variant="danger">
                                Удалить
                            </Button>
                        </div>
                    </div>
                ))}
            </div>

            {/* Модалки */}
            <UserFormModal
                open={showForm}
                initial={draft}
                shops={shops}
                onClose={() => setShowForm(false)}
                onSubmit={saveFromModal}
                onError={(msg) => showNotice("error", "Ошибка", msg)}
            />

            <NoticeModal
                open={notice.open}
                onClose={() => setNotice((n) => ({ ...n, open: false }))}
                type={notice.type}
                title={notice.title}
                message={notice.message}
            />

            {/* Новая модалка удаления */}
            <DeleteUserModal
                open={delOpen}
                user={delTarget}
                onClose={() => { setDelOpen(false); setDelTarget(null); }}
                onDeleted={load}
                notify={showNotice}
            />
        </div>
    );
}
