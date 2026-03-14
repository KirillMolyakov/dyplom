// client/src/pos/pages/Loyalty.jsx
import { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../AuthContext.jsx";
import { useShopId } from "../utils/useShop.js";

const violet = "#b026ff";

/* ---------------- UI helpers ---------------- */
function Card({ title, right, children, className = "" }) {
    return (
        <div className={`rounded-2xl border bg-zinc-900/40 shadow-sm ${className}`} style={{ borderColor: violet }}>
            {(title || right) && (
                <div className="px-4 sm:px-5 py-3 sm:py-4 border-b rounded-t-2xl flex items-center gap-2" style={{ borderColor: violet }}>
                    {title ? <h2 className="text-lg sm:text-xl font-semibold truncate">{title}</h2> : null}
                    {right ? <div className="ml-auto shrink-0">{right}</div> : null}
                </div>
            )}
            <div className="p-4 sm:p-5">{children}</div>
        </div>
    );
}
function Field({ label, hint, children, className = "" }) {
    return (
        <div className={`mb-3 ${className}`}>
            {label ? <label className="block text-sm text-white/70 mb-1">{label}</label> : null}
            {children}
            {hint ? <p className="text-xs text-white/60 mt-1">{hint}</p> : null}
        </div>
    );
}
function Input({ className = "", ...props }) {
    return (
        <input
            {...props}
            className={`w-full px-3 py-2 rounded-xl bg-black/60 border text-white placeholder-white/40 ${className}`}
            style={{ borderColor: violet, ...(props.style || {}) }}
        />
    );
}
function Button({ children, className = "", variant = "default", ...props }) {
    const variantCls =
        variant === "danger"
            ? "border-red-500 text-red-300 hover:bg-red-500/10"
            : variant === "ghost"
                ? "border-zinc-700 text-white/80 hover:bg-white/5"
                : "hover:bg-white/5";
    return (
        <button
            {...props}
            className={`px-4 py-2 rounded-xl border transition disabled:opacity-50 disabled:cursor-not-allowed ${variantCls} ${className}`}
            style={{ borderColor: variant === "danger" ? undefined : violet }}
        >
            {children}
        </button>
    );
}
const fmtTs = (ts) => (ts ? new Date(ts).toLocaleString() : "—");
const fmtTsShort = (ts) => {
    if (!ts) return "—";
    const d = new Date(ts);
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yy = String(d.getFullYear()).slice(2);
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    return `${dd}.${mm}.${yy} ${hh}:${mi}`;
};

const Pill = ({ children, color = "zinc" }) => (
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

/* ---------------- Base Modal ---------------- */
function Modal({ open, onClose, title, children, footer, maxWidth = "max-w-xl" }) {
    if (!open) return null;
    return (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" onClick={onClose}>
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm animate-fadeIn" />
            <div
                className={`absolute left-0 right-0 top-[6svh] sm:top-[10svh] mx-auto ${maxWidth} rounded-2xl border bg-zinc-950 shadow-2xl animate-popIn`}
                style={{ borderColor: violet }}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-4 sm:px-5 py-3 border-b rounded-t-2xl flex items-center gap-2" style={{ borderColor: violet }}>
                    <h3 className="text-lg sm:text-xl font-semibold truncate">{title}</h3>
                    <Button onClick={onClose} className="ml-auto" variant="ghost">Закрыть</Button>
                </div>
                <div className="px-4 sm:px-5 py-4">{children}</div>
                {footer ? (
                    <div className="px-4 sm:px-5 py-3 border-t rounded-b-2xl flex items-center gap-2 justify-end" style={{ borderColor: violet }}>
                        {footer}
                    </div>
                ) : null}
            </div>
            <style>{`
        @keyframes fadeIn { from { opacity:0 } to { opacity:1 } }
        @keyframes popIn { 0% { opacity:0; transform: translateY(10px) scale(.98) } 100% { opacity:1; transform: translateY(0) scale(1) } }
        .animate-fadeIn { animation: fadeIn .15s ease-out }
        .animate-popIn { animation: popIn .18s ease-out }
      `}</style>
        </div>
    );
}

/* ---------------- Notice Modal (info/error/success) ---------------- */
function NoticeModal({ open, onClose, type = "info", title = "Уведомление", message = "" }) {
    const color =
        type === "error" ? "text-red-300 border-red-500" :
            type === "success" ? "text-green-300 border-green-500" :
                "text-white/80";

    const icon =
        type === "error" ? (
            // ❌ крестик в кружке
            <svg viewBox="0 0 24 24" className="w-9 h-9">
                <circle cx="12" cy="12" r="10" fill="currentColor"/>
                <path d="M15 9L9 15M9 9l6 6" stroke="#0b0b0b" strokeWidth="2" strokeLinecap="round"/>
            </svg>

        ) : type === "success" ? (
            // ✅ галочка (как было)
            <svg viewBox="0 0 24 24" className="w-9 h-9">
                <path fill="currentColor" d="M9.55 17.54 4.8 12.8l1.41-1.41 3.34 3.34 8.24-8.24 1.41 1.41-9.65 9.64z" />
            </svg>
        ) : (
            // ℹ️ инфо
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

/* ---------------- Create Card Modal ---------------- */
function CreateCardModal({ open, onClose, onSaved, onError, userEmail, shopId, defaultPercent = 10 }) {
    const [number, setNumber] = useState("");
    const [toWhom, setToWhom] = useState("");
    const [percent, setPercent] = useState(defaultPercent);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (open) {
            setNumber("");
            setToWhom("");
            setPercent(defaultPercent);
        }
    }, [open, defaultPercent]);

    const save = async () => {
        const n = Number(number);
        if (!Number.isInteger(n) || n <= 0) return onError?.("Некорректный номер карты. Введите целое число > 0.");
        if (!toWhom.trim()) return onError?.("Укажите, кому выдали карту.");

        const payload = {
            number: n,
            issued_to: toWhom.trim(),
            discount_percent: Math.round(Number(percent ?? defaultPercent) * 100) / 100,
        };

        try {
            setSaving(true);
            const created = await api("/loyalty/cards", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-Shop-Id": String(shopId || ""),
                },
                body: JSON.stringify(payload),
            });

            // аккуратно собираем объект для модалки успеха
            const data = {
                ...(created || {}),
                number: created?.number ?? n,
                issued_to: created?.issued_to ?? payload.issued_to,
                discount_percent: created?.discount_percent ?? payload.discount_percent,
                is_active: created?.is_active ?? true,
                shop_id: created?.shop_id ?? (shopId ? Number(shopId) : null),
                issued_at: created?.issued_at ?? new Date().toISOString(),
                issued_by: created?.issued_by ?? (userEmail || null),
            };

            onSaved?.(data);
            onClose();
        } catch (e) {
            const msg = String(e?.message || "");
            if (msg.toLowerCase().includes("существует") || e.status === 409) {
                onError?.("Карта с таким номером уже существует.");
            } else {
                onError?.(msg || "Не удалось создать карту");
            }
        } finally {
            setSaving(false);
        }
    };


    return (
        <Modal
            open={open}
            onClose={onClose}
            title="Выдать карту"
            maxWidth="max-w-lg"
            footer={
                <>
                    <Button onClick={onClose} variant="ghost">Отмена</Button>
                    <Button onClick={save} disabled={saving}>{saving ? "Сохраняю…" : "Сохранить"}</Button>
                </>
            }
        >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Номер карты">
                    <Input type="number" inputMode="numeric" min="1" step="1" placeholder="Например: 12345"
                           value={number} onChange={(e) => setNumber(e.target.value)} />
                </Field>
                <Field label="Скидка, %">
                    <Input type="number" inputMode="decimal" min="0" max="100" step="0.1"
                           value={percent} onChange={(e) => setPercent(e.target.value)} />
                </Field>
                <Field className="sm:col-span-2" label="Кому выдали (ФИО / Телефон)">
                    <Input placeholder="Иванов Иван / +375 29 XXX-XX-XX"
                           value={toWhom} onChange={(e) => setToWhom(e.target.value)} />
                </Field>
            </div>
            <div className="mt-3 text-xs text-white/60">
                Сохранится <b>кто</b> выдал (ваш email), <b>когда</b> (текущее время) и <b>ID магазина</b> из выбранного контекста.
            </div>
        </Modal>
    );
}

/* ---------------- Success Modal ---------------- */
function SuccessIcon() {
    return (
        <div className="mx-auto w-16 h-16 rounded-full border flex items-center justify-center shadow" style={{ borderColor: violet }}>
            <svg viewBox="0 0 24 24" className="w-9 h-9 text-green-400">
                <path fill="currentColor" d="M9.55 17.54 4.8 12.8l1.41-1.41 3.34 3.34 8.24-8.24 1.41 1.41-9.65 9.64z" />
            </svg>
        </div>
    );
}
function SuccessModal({ open, onClose, data, onEdit }) {
    const { number, issued_to, discount_percent, shop_id, issued_at } = data || {};
    return (
        <Modal open={open} onClose={onClose} title="Карта создана" maxWidth="max-w-md"
               footer={
                   <>
                       {onEdit ? <Button onClick={onEdit}>Открыть в редактировании</Button> : null}
                       <Button onClick={onClose} variant="ghost">ОК</Button>
                   </>
               }
        >
            <div className="text-center">
                <SuccessIcon />
                <div className="mt-3 text-lg font-semibold">Успешно сохранено</div>
                <div className="mt-1 text-white/60 text-sm">Данные новой карты:</div>

                <div className="mt-4 grid grid-cols-2 gap-2 text-left text-sm">
                    <div className="text-white/60">Номер</div><div className="font-medium">№ {number}</div>
                    <div className="text-white/60">Кому</div><div className="font-medium break-words">{issued_to || "—"}</div>
                    <div className="text-white/60">Скидка</div><div className="font-medium">{Number(discount_percent ?? 0).toFixed(2)}%</div>
                    <div className="text-white/60">Магазин</div><div className="font-medium">{shop_id ?? "—"}</div>
                    <div className="text-white/60">Когда</div><div className="font-medium">{fmtTsShort(issued_at)}</div>
                </div>
            </div>
        </Modal>
    );
}
// ====== ConfirmDeleteCardModal (как в Users) ======
function ConfirmDeleteCardModal({ open, data, onCancel, onConfirm, loading = false }) {
    const violet = "#b026ff";
    const [agree, setAgree] = useState(false);
    const [typed, setTyped] = useState("");
    const number = data?.number;

    useEffect(() => {
        if (open) { setAgree(false); setTyped(""); }
    }, [open]);

    useEffect(() => {
        const onKey = (e) => {
            if (!open) return;
            if (e.key === "Escape") onCancel?.();
            if (e.key === "Enter" && agree && String(typed).trim() === String(number) && !loading) {
                onConfirm?.();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, agree, typed, number, loading, onCancel, onConfirm]);

    if (!open) return null;
    const canConfirm = agree && String(typed).trim() === String(number);

    const stop = (e) => e.stopPropagation();

    return (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4" role="dialog" aria-modal="true" onClick={onCancel}>
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
            <div
                onClick={stop}
                className="relative w-full max-w-lg rounded-2xl border bg-zinc-950 text-white shadow-2xl overflow-hidden"
                style={{ borderColor: violet }}
            >
                {/* header */}
                <div className="px-5 py-3 border-b flex items-center gap-2" style={{ borderColor: violet }}>
                    <h3 className="text-lg font-semibold">Удаление карты</h3>
                    <button onClick={onCancel} className="ml-auto px-3 py-1.5 rounded-xl border border-zinc-700 hover:bg-white/5">Закрыть</button>
                </div>

                <div className="p-5 space-y-3">
                    {/* WARNING block */}
                    <div className="rounded-xl border px-3.5 py-3 flex items-start gap-3"
                         style={{ borderColor: "#ef4444", background: "rgba(239,68,68,.08)" }}>
                        <div className="text-red-400 mt-0.5">⚠️</div>
                        <div className="min-w-0">
                            <div className="font-semibold text-red-300">Это действие необратимо</div>
                            <div className="text-sm text-white/80">Будет удалена карта № {number}</div>
                        </div>
                    </div>

                    {/* DETAILS block */}
                    <div className="rounded-xl border p-3.5" style={{ borderColor: violet }}>
                        <div className="grid grid-cols-[140px_1fr] gap-y-1.5 gap-x-3 text-sm">
                            <div className="text-white/60">Номер</div><div className="font-medium">№ {number}</div>
                            <div className="text-white/60">Кому</div><div className="font-medium break-words">{data?.issued_to || "—"}</div>
                            <div className="text-white/60">Скидка</div><div className="font-medium">{Number(data?.discount_percent ?? 0).toFixed(2)}%</div>
                            <div className="text-white/60">Магазин</div><div className="font-medium">{data?.shop_id ?? "—"}</div>
                            <div className="text-white/60">Статус</div><div className="font-medium">{data?.is_active === false ? "Неактивна" : "Активна"}</div>
                            <div className="text-white/60">Кто выдал</div><div className="font-medium break-all">{data?.issued_by || "—"}</div>
                            <div className="text-white/60">Когда</div><div className="font-medium">{fmtTsShort(data?.issued_at) || fmtTsShort(data?.created_at)}</div>
                        </div>
                    </div>

                    {/* CONFIRM input */}
                    <div className="space-y-1.5">
                        <label className="block text-sm text-white/70">Для подтверждения введите номер карты</label>
                        <div className="grid grid-cols-[56px_1fr] gap-2">
                            <div className="h-10 rounded-xl border bg-black/60 flex items-center justify-center text-white/70 select-none">№</div>
                            <input
                                value={typed}
                                onChange={(e)=>setTyped(e.target.value)}
                                className="h-10 px-3 rounded-xl bg-black/60 border text-white"
                                style={{ borderColor: canConfirm ? violet : "#ef4444" }}
                                placeholder={`Введите: ${number}`}
                                inputMode="numeric"
                            />
                        </div>
                        <p className="text-xs text-white/50">Вводите число без символа «№».</p>
                    </div>

                    {/* CHECKBOX */}
                    <label className="inline-flex items-center gap-2 mt-1">
                        <input type="checkbox" className="accent-red-500" checked={agree} onChange={(e)=>setAgree(e.target.checked)} />
                        <span className="text-sm">Я понимаю, что восстановить карту будет невозможно</span>
                    </label>
                </div>

                {/* footer */}
                <div className="px-5 py-3 border-t flex items-center gap-2 justify-end" style={{ borderColor: violet }}>
                    <button onClick={onCancel} className="px-4 py-2 rounded-xl border border-zinc-700 text-white/80 hover:bg-white/5">Отмена</button>
                    <button
                        onClick={onConfirm}
                        disabled={!canConfirm || loading}
                        className="px-4 py-2 rounded-xl border text-red-300 disabled:opacity-50 hover:bg-red-500/10"
                        style={{ borderColor: "#ef4444" }}
                    >
                        {loading ? "Удаляю…" : "Удалить навсегда"}
                    </button>
                </div>
            </div>
        </div>
    );
}



/* ========================================================= */
export default function Loyalty() {
    const { user } = useAuth();
    const shopId = useShopId();
    const isOwner = (user?.role || "").toUpperCase() === "OWNER";

    const authHeaders = useMemo(
        () => ({
            "X-User-Email": user?.email || "",
            "X-User-Role": user?.role || "",
            "X-Shop-Id": shopId ? String(shopId) : "",
            "Content-Type": "application/json",
        }),
        [user, shopId]
    );

    // модалка-уведомление
    const [notice, setNotice] = useState({ open: false, type: "info", title: "", message: "" });
    const showNotice = (type, title, message) => setNotice({ open: true, type, title, message });

    /* ---------- Owner list & search ---------- */
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(false);
    const [q, setQ] = useState("");

    const loadList = async () => {
        if (!isOwner) return;
        try {
            setLoading(true);
            const qs = shopId ? `?shop_id=${encodeURIComponent(shopId)}` : "?";
            const list = await api(`/loyalty/cards${qs}limit=200`, { headers: authHeaders });

            setRows(Array.isArray(list) ? list : []);
        } catch (e) {
            console.error(e);
            setRows([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (isOwner) loadList().catch(console.error);
        else setRows([]);
    }, [isOwner, shopId]); // eslint-disable-line

    const filtered = useMemo(() => {
        if (!isOwner) return [];
        if (!q.trim()) return rows;
        const s = q.trim().toLowerCase();
        return rows.filter(
            (r) =>
                String(r.number || "").toLowerCase().includes(s) ||
                String(r.issued_to || "").toLowerCase().includes(s) ||
                String(r.issued_by || "").toLowerCase().includes(s)
        );
    }, [rows, q, isOwner]);
// подтверждение удаления
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [confirmLoading, setConfirmLoading] = useState(false);

    /* ---------- Edit modal ---------- */
    const [editOpen, setEditOpen] = useState(false);
    const [edit, setEdit] = useState({
        number: null,
        issued_to: "",
        is_active: true,
        discount_percent: 10,
        issued_by: "",
        issued_at: null,
        created_at: null,
        shop_id: null,
        id: null,
    });

    const [editSaving, setEditSaving] = useState(false);
    const [delSaving, setDelSaving] = useState(false);
    const removeCardApi = async (numberToDelete) => {
        await api(`/loyalty/cards/${encodeURIComponent(numberToDelete)}`, {
            method: "DELETE",
            headers: authHeaders,
        });
    };

    const openEdit = (r) => {
        setEdit({
            number: r.number,
            issued_to: r.issued_to || "",
            is_active: r.is_active ?? true,
            discount_percent: Number(r.discount_percent ?? 10),

            // добавили:
            issued_by: r.issued_by || "",
            issued_at: r.issued_at || r.created_at || null,
            created_at: r.created_at || null,
            shop_id: r.shop_id ?? null,
            id: r.id ?? null,
        });
        setEditOpen(true);
    };


    const saveEdit = async () => {
        let pct = Number(edit.discount_percent);
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) return showNotice("error", "Ошибка", "Скидка должна быть числом от 0 до 100");
        pct = Math.round(pct * 100) / 100;
        try {
            setEditSaving(true);
            await api(`/loyalty/cards/${encodeURIComponent(edit.number)}`, {
                method: "PATCH",
                headers: authHeaders,
                body: JSON.stringify({ issued_to: edit.issued_to, is_active: !!edit.is_active, discount_percent: pct }),
            });
            setEditOpen(false);
            await loadList();
            showNotice("success", "Сохранено", `Данные карты №${edit.number} обновлены.`);
        } catch (e) {
            showNotice("error", "Ошибка", e?.message || "Не удалось сохранить");
        } finally {
            setEditSaving(false);
        }
    };

    const deleteCard = async () => {
        if (!confirm(`Удалить карту № ${edit.number}? Это действие необратимо.`)) return;
        try {
            setDelSaving(true);
            await api(`/loyalty/cards/${encodeURIComponent(edit.number)}`, {
                method: "DELETE",
                headers: authHeaders,
            });
            setEditOpen(false);
            await loadList();
            showNotice("success", "Удалено", `Карта №${edit.number} удалена.`);
        } catch (e) {
            showNotice("error", "Ошибка", e?.message || "Не удалось удалить карту");
        } finally {
            setDelSaving(false);
        }
    };

    /* ---------- Create + Success modals ---------- */
    const [createOpen, setCreateOpen] = useState(false);
    const [successOpen, setSuccessOpen] = useState(false);
    const [createdData, setCreatedData] = useState(null);

    const handleCreated = async (data) => {
        setCreatedData(data);
        setSuccessOpen(true);
        if (isOwner) await loadList();
    };

    /* ---------- Render ---------- */
    return (
        <div className="p-4 sm:p-6 text-white overflow-x-hidden">
            <h1 className="text-xl sm:text-2xl font-bold mb-4 sm:mb-6">Карта постоянного клиента</h1>

            <div
                className={`grid gap-4 sm:gap-6 items-start ${
                    isOwner ? "lg:[grid-template-columns:minmax(300px,420px)_1fr]" : "grid-cols-1"
                } [&>*]:min-w-0`}
            >
                {/* Блок действий */}
                <Card
                    title="Выдать карту"
                    right={
                        <div className="hidden sm:flex gap-2">
                            <Button onClick={() => setCreateOpen(true)}>Новая карта</Button>
                        </div>
                    }
                >
                    <p className="text-white/75 text-sm">
                        Оформите новую карту постоянного клиента. Нажмите&nbsp;<b>«Новая карта»</b>, заполните данные в модалке и сохраните.
                    </p>
                    <div className="sm:hidden mt-3">
                        <Button onClick={() => setCreateOpen(true)} className="w-full">Новая карта</Button>
                    </div>
                </Card>

                {/* Поиск по картам — только владелец */}
                {isOwner && (
                    <Card
                        className="min-w-0"
                        title="Поиск по картам"
                        right={<div className="text-xs text-white/50 hidden sm:block">Всего: {filtered.length}</div>}
                    >
                        <Field label="Поиск (номер / кому / кто выдал)">
                            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Начните вводить..." />
                        </Field>

                        {/* desktop table — горизонтальный и вертикальный скролл внутри */}
                        <div className="hidden md:block rounded-xl border bg-zinc-900/30" style={{ borderColor: violet }}>
                            <div className="overflow-x-auto max-h-[60vh] overflow-y-auto">
                                <table className="w-full table-fixed text-[13px]">
                                    <thead className="bg-zinc-900/60 sticky top-0">
                                    <tr>
                                        <th className="text-left p-2 w-24">№</th>
                                        <th className="text-left p-2 w-[22%]">Кому</th>
                                        <th className="text-left p-2 w-[46%]">Кто / когда</th>
                                        <th className="text-left p-2 w-16">%</th>
                                        <th className="text-left p-2 w-16">Маг.</th>
                                        <th className="text-left p-2 w-28">Действие</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {filtered.map((r) => (
                                        <tr key={r.id || `${r.number}-${r.issued_at}`} className="border-t border-zinc-800 align-top">
                                            <td className="p-2 whitespace-nowrap">№ {r.number}</td>
                                            <td className="p-2">
                                                <div className="max-w-[240px] truncate" title={r.issued_to || "—"}>
                                                    {r.issued_to || "—"}
                                                </div>
                                            </td>
                                            <td className="p-2">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <div className="min-w-0 max-w-[360px] truncate break-all" title={r.issued_by || "—"}>
                                                        {r.issued_by || "—"}
                                                    </div>
                                                    {r.is_active === false ? <Pill color="red">Неактивна</Pill> : <Pill color="green">Активна</Pill>}
                                                </div>
                                                <div className="text-white/60">{fmtTsShort(r.issued_at) || fmtTsShort(r.created_at)}</div>
                                            </td>
                                            <td className="p-2 whitespace-nowrap">{Number(r.discount_percent ?? 0).toFixed(2)}</td>
                                            <td className="p-2 whitespace-nowrap">{r.shop_id ?? "—"}</td>
                                            <td className="p-2">
                                                <Button onClick={() => openEdit(r)} className="px-2 py-1 text-sm">Редакт.</Button>
                                            </td>
                                        </tr>
                                    ))}
                                    {!loading && filtered.length === 0 && (
                                        <tr>
                                            <td className="p-4 text-white/60" colSpan={6}>Ничего не найдено</td>
                                        </tr>
                                    )}
                                    {loading && (
                                        <tr>
                                            <td className="p-4 text-white/60" colSpan={6}>Загрузка…</td>
                                        </tr>
                                    )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* mobile list */}
                        <div className="md:hidden space-y-3 mt-2">
                            {loading && (
                                <div className="rounded-xl border bg-zinc-900/30 p-3 text-white/60" style={{ borderColor: violet }}>
                                    Загрузка…
                                </div>
                            )}
                            {!loading && filtered.length === 0 && (
                                <div className="rounded-xl border bg-zinc-900/30 p-3 text-white/60" style={{ borderColor: violet }}>
                                    Ничего не найдено
                                </div>
                            )}
                            {filtered.map((r) => (
                                <button
                                    key={r.id || `${r.number}-${r.issued_at}-m`}
                                    onClick={() => openEdit(r)}
                                    className="w-full text-left rounded-xl border bg-zinc-900/30 p-3 hover:bg-white/5"
                                    style={{ borderColor: violet }}
                                >
                                    <div className="flex items-center gap-2">
                                        <div className="font-semibold">№ {r.number}</div>
                                        <div className="ml-auto text-xs text-white/60">
                                            {fmtTs(r.issued_at) || fmtTs(r.created_at)}
                                        </div>
                                    </div>
                                    <div className="mt-1 text-sm text-white/80 break-words">
                                        Кому: <b>{r.issued_to || "—"}</b>
                                    </div>
                                    <div className="mt-1 flex items-center gap-2 text-xs text-white/60">
                                        {r.is_active === false ? <Pill color="red">Неактивна</Pill> : <Pill color="green">Активна</Pill>}
                                        <span>• {Number(r.discount_percent ?? 0).toFixed(2)}%</span>
                                        <span>• Магазин: {r.shop_id ?? "—"}</span>
                                    </div>
                                </button>
                            ))}
                        </div>
                    </Card>
                )}
            </div>

            {/* Модалки */}
            <CreateCardModal
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                onSaved={handleCreated}
                onError={(msg) => showNotice("error", "Ошибка", msg)}
                userEmail={user?.email}
                shopId={shopId}
                defaultPercent={10}
            />

            <SuccessModal
                open={successOpen}
                onClose={() => setSuccessOpen(false)}
                data={createdData}
                onEdit={
                    createdData
                        ? () => {
                            setSuccessOpen(false);
                            openEdit(createdData);
                        }
                        : null
                }
            />

            <NoticeModal
                open={notice.open}
                onClose={() => setNotice((n) => ({ ...n, open: false }))}
                type={notice.type}
                title={notice.title}
                message={notice.message}
            />

            {/* Модалка редактирования */}
            <Modal
                open={editOpen}
                onClose={() => setEditOpen(false)}
                title={`Карта № ${edit.number ?? ""}`}
                maxWidth="max-w-lg"
                footer={
                    <>
                        <Button variant="danger" onClick={() => setConfirmOpen(true)} disabled={delSaving}>
                            Удалить
                        </Button>
                        <Button onClick={saveEdit} disabled={editSaving}>
                            {editSaving ? "Сохраняю…" : "Сохранить"}
                        </Button>
                    </>
                }

            >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Field label="Номер карты">
                        <Input value={edit.number ?? ""} readOnly className="opacity-70 cursor-not-allowed" />
                    </Field>
                    <Field label="Статус">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={!!edit.is_active}
                                onChange={(e) => setEdit((x) => ({ ...x, is_active: e.target.checked }))}
                            />
                            <span>{edit.is_active ? "Активна" : "Неактивна"}</span>
                        </label>
                    </Field>
                    <Field label="Кому выдана">
                        <Input
                            placeholder="ФИО / телефон"
                            value={edit.issued_to}
                            onChange={(e) => setEdit((x) => ({ ...x, issued_to: e.target.value }))}
                        />
                    </Field>
                    <Field label="Скидка, %">
                        <Input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            max="100"
                            step="0.1"
                            value={edit.discount_percent}
                            onChange={(e) => setEdit((x) => ({ ...x, discount_percent: e.target.value }))}
                        />
                    </Field>
                </div>
            </Modal>
            <ConfirmDeleteCardModal
                open={confirmOpen}
                data={edit}                 // передаём все поля для блока деталей
                onCancel={() => setConfirmOpen(false)}
                loading={confirmLoading}
                onConfirm={async () => {
                    try {
                        setConfirmLoading(true);
                        await removeCardApi(edit.number);
                        setConfirmOpen(false);
                        setEditOpen(false);
                        await loadList();
                        showNotice("success", "Удалено", `Карта №${edit.number} удалена.`);
                    } catch (e) {
                        showNotice("error", "Ошибка", e?.message || "Не удалось удалить карту");
                    } finally {
                        setConfirmLoading(false);
                    }
                }}
            />

        </div>
    );
}
