// client/src/pos/pages/Receipts.jsx
import { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import { useShop } from "../utils/useShop.js";

const violet = "#b026ff";

export default function Receipts() {
    const { shopId } = useShop(); // глобальный выбранный магазин

    const [allShifts, setAllShifts] = useState([]);
    const [loadingShifts, setLoadingShifts] = useState(false);

    const [shiftId, setShiftId] = useState("");

    const [sales, setSales] = useState([]);
    const [loadingSales, setLoadingSales] = useState(false);

    const [openId, setOpenId] = useState(null);

    /* ---------- загрузка смен при смене shopId ---------- */
    useEffect(() => {
        let alive = true;
        (async () => {
            if (!shopId) {
                setAllShifts([]);
                setShiftId("");
                return;
            }
            try {
                setLoadingShifts(true);
                const rows = await api(`/shifts?limit=50&shop_id=${encodeURIComponent(shopId)}`);
                if (!alive) return;

                const list = Array.isArray(rows) ? rows : [];
                setAllShifts(list);

                const forShop = list;
                const initial =
                    forShop.find((s) => s.is_open)?.id ??
                    forShop.sort(
                        (a, b) =>
                            new Date(b.opened_at || 0) - new Date(a.opened_at || 0),
                    )[0]?.id ??
                    "";
                setShiftId(initial ? String(initial) : "");
            } catch (e) {
                console.error(e);
                setAllShifts([]);
                setShiftId("");
            } finally {
                if (alive) setLoadingShifts(false);
            }
        })();
        return () => {
            alive = false;
        };
    }, [shopId]);

    const shifts = useMemo(() => allShifts, [allShifts]);

    /* ---------- загрузка чеков по смене ---------- */
    useEffect(() => {
        let alive = true;
        (async () => {
            if (!shiftId) {
                setSales([]);
                return;
            }
            try {
                setLoadingSales(true);
                const rows = await api(`/sales?shift_id=${encodeURIComponent(shiftId)}`);
                if (!alive) return;
                setSales(rows || []);
                setOpenId(null);
            } catch (e) {
                console.error(e);
            } finally {
                if (alive) setLoadingSales(false);
            }
        })();
        return () => {
            alive = false;
        };
    }, [shiftId]);

    const shiftOptions = useMemo(() => [...shifts], [shifts]);

    return (
        <div className="p-4 sm:p-6 text-white">
            <h1 className="text-xl sm:text-2xl font-bold mb-2">История чеков</h1>
            <div className="mb-3 text-white/70 text-sm">
                Текущий магазин: <b>#{shopId || "—"}</b>
            </div>

            {/* шапка с выбором смены */}
            <div className="mb-4 flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="w-full sm:w-auto">
                    <label className="block text-sm text-white/70">Смена</label>
                    <select
                        value={shiftId}
                        onChange={(e) => setShiftId(e.target.value)}
                        className="mt-1 w-full sm:w-[360px] px-3 py-2 rounded bg-black/60 border text-white disabled:opacity-60"
                        style={{ borderColor: violet }}
                        disabled={!shopId || loadingShifts}
                    >
                        <option value="">
                            {!shopId
                                ? "Выберите магазин на странице «Главная»"
                                : loadingShifts
                                    ? "Загрузка…"
                                    : shiftOptions.length === 0
                                        ? "Смен не найдено"
                                        : "— выберите смену —"}
                        </option>
                        {shiftOptions.map((s) => (
                            <option key={s.id} value={s.id}>
                                #{s.id} • {fmtDT(s.opened_at)}
                                {s.is_open
                                    ? " (открыта)"
                                    : s.closed_at
                                        ? ` — ${fmtDT(s.closed_at)}`
                                        : ""}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="sm:ml-auto text-white/80 text-sm sm:text-base">
                    {shiftId ? (
                        <ShiftStats
                            shiftId={Number(shiftId)}
                            receiptsCount={sales.length}
                        />
                    ) : null}
                </div>
            </div>

            {!shopId && (
                <div
                    className="rounded-xl border bg-zinc-900/40 p-4 text-white/70"
                    style={{ borderColor: violet }}
                >
                    Сначала выберите магазин на странице «Главная».
                </div>
            )}

            {/* DESKTOP TABLE */}
            {shopId && (
                <div
                    className="hidden md:block rounded-xl border bg-zinc-900/40"
                    style={{ borderColor: violet }}
                >
                    <div className="overflow-x-auto">
                        <table className="min-w-full text-sm">
                            <thead className="bg-zinc-900/60">
                            <tr>
                                <th className="text-left p-3 w-20">Чек</th>
                                <th className="text-left p-3 w-48">Время</th>
                                <th className="text-left p-3">Продавец</th>
                                <th className="text-right p-3 w-28">Скидка</th>
                                <th className="text-right p-3 w-28">Итого</th>
                                <th className="text-left p-3 w-36">Оплаты</th>
                                <th className="text-left p-3 w-28">Сдача</th>
                                <th className="text-left p-3 w-28">Детали</th>
                            </tr>
                            </thead>
                            <tbody>
                            {sales.map((s) => {
                                const dt = fmtDT(s.completed_at || s.created_at);
                                return (
                                    <tr
                                        key={s.id}
                                        className="border-t border-zinc-800 align-top"
                                    >
                                        <td className="p-3">#{s.id}</td>
                                        <td className="p-3">{dt}</td>
                                        <td className="p-3">
                                            {s.seller_name || "—"}
                                        </td>
                                        <td className="p-3 text-right">
                                            {Number(s.totals_discount || 0).toFixed(2)}
                                        </td>
                                        <td className="p-3 text-right">
                                            {Number(s.totals_total || 0).toFixed(2)}
                                        </td>
                                        <td className="p-3">
                                            <div className="text-white/80">
                                                Нал: {Number(s.paid_cash || 0).toFixed(2)}
                                            </div>
                                            <div className="text-white/60">
                                                Карта: {Number(s.paid_card || 0).toFixed(2)}
                                            </div>
                                        </td>
                                        <td className="p-3 w-28">
                                            {formatChange(s)} BYN
                                        </td>
                                        <td className="p-3">
                                            <button
                                                onClick={() =>
                                                    setOpenId(
                                                        openId === s.id ? null : s.id,
                                                    )
                                                }
                                                className="px-3 py-1 rounded-lg border"
                                                style={{ borderColor: violet }}
                                            >
                                                {openId === s.id ? "Скрыть" : "Показать"}
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                            {!loadingSales && sales.length === 0 && (
                                <tr>
                                    <td
                                        className="p-4 text-white/60"
                                        colSpan={8}
                                    >
                                        Нет чеков для выбранной смены
                                    </td>
                                </tr>
                            )}
                            {loadingSales && (
                                <tr>
                                    <td
                                        className="p-4 text-white/60"
                                        colSpan={8}
                                    >
                                        Загрузка…
                                    </td>
                                </tr>
                            )}
                            </tbody>
                        </table>
                    </div>

                    {openId != null && (
                        <ReceiptDetails
                            saleId={openId}
                            onClose={() => setOpenId(null)}
                        />
                    )}
                </div>
            )}

            {/* MOBILE LIST + MODAL */}
            {shopId && (
                <div className="md:hidden space-y-3">
                    {loadingSales && (
                        <div
                            className="rounded-xl border bg-zinc-900/40 p-3 text-white/60"
                            style={{ borderColor: violet }}
                        >
                            Загрузка…
                        </div>
                    )}
                    {!loadingSales && sales.length === 0 && (
                        <div
                            className="rounded-xl border bg-zinc-900/40 p-3 text-white/60"
                            style={{ borderColor: violet }}
                        >
                            Нет чеков для выбранной смены
                        </div>
                    )}
                    {sales.map((s) => {
                        const dt = fmtDT(s.completed_at || s.created_at);
                        return (
                            <div
                                key={s.id}
                                className="rounded-xl border bg-zinc-900/40 p-3"
                                style={{ borderColor: violet }}
                            >
                                <div className="flex items-center gap-2">
                                    <div className="font-semibold">#{s.id}</div>
                                    <div className="text-white/60 text-xs">
                                        {dt}
                                    </div>
                                    <div className="ml-auto text-sm">
                                        {Number(s.totals_total || 0).toFixed(2)} BYN
                                    </div>
                                </div>
                                <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                                    <div className="text-white/70">
                                        Нал:{" "}
                                        <b>
                                            {Number(s.paid_cash || 0).toFixed(2)}
                                        </b>
                                    </div>
                                    <div className="text-white/70">
                                        Карта:{" "}
                                        <b>
                                            {Number(s.paid_card || 0).toFixed(2)}
                                        </b>
                                    </div>
                                    <div className="text-white/50">
                                        Скидка:{" "}
                                        {Number(s.totals_discount || 0).toFixed(2)}
                                    </div>
                                    <div className="text-white/50">
                                        Сдача: <b>{formatChange(s)}</b>
                                    </div>
                                </div>
                                <div className="mt-1 text-xs text-white/50">
                                    Продавец: {s.seller_name || "—"}
                                </div>
                                <div className="mt-3">
                                    <button
                                        onClick={() => setOpenId(s.id)}
                                        className="w-full px-3 py-2 rounded-lg border text-sm"
                                        style={{ borderColor: violet }}
                                    >
                                        Открыть детали
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {shopId && openId != null && (
                <ReceiptDetailsModal
                    saleId={openId}
                    onClose={() => setOpenId(null)}
                />
            )}
        </div>
    );
}

/* ---------- Детали (десктоп, inline) ---------- */
function ReceiptDetails({ saleId, onClose }) {
    const [sale, setSale] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                setLoading(true);
                const full = await api(`/sales/${saleId}`);
                if (alive) setSale(full);
            } catch (e) {
                console.error(e);
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => {
            alive = false;
        };
    }, [saleId]);

    if (loading) {
        return (
            <div className="border-t border-zinc-800">
                <div className="p-4 text-white/60">Загрузка чека…</div>
            </div>
        );
    }
    if (!sale) return null;

    const itemsDisc = sale.items.reduce(
        (a, i) => a + Number(i.discount_abs || 0),
        0,
    );

    return (
        <div className="border-t border-zinc-800">
            <div className="p-4">
                <div className="flex items-center gap-2">
                    <h3 className="text-lg font-semibold">Чек #{sale.id}</h3>
                    <span className="text-white/60">
                        от {fmtDT(sale.completed_at || sale.created_at)}
                    </span>
                    <span className="text-white/40 ml-4 text-sm">
                        Продавец: {sale.seller_name || "—"}
                    </span>
                    <button
                        onClick={onClose}
                        className="ml-auto px-3 py-1 rounded-lg border"
                        style={{ borderColor: violet }}
                    >
                        Закрыть детали
                    </button>
                </div>

                <div
                    className="mt-3 overflow-auto rounded-xl border"
                    style={{ borderColor: violet }}
                >
                    <table className="min-w-full text-sm">
                        <thead className="bg-zinc-900/60">
                        <tr>
                            <th className="text-left p-3">Товар</th>
                            <th className="text-right p-3 w-24">Цена</th>
                            <th className="text-right p-3 w-24">
                                Кол-во
                            </th>
                            <th className="text-right p-3 w-28">
                                Скидка (строка)
                            </th>
                            <th className="text-right p-3 w-28">Сумма</th>
                        </tr>
                        </thead>
                        <tbody>
                        {sale.items.map((it) => {
                            const base =
                                Number(it.price) * Number(it.qty || 0);
                            const disc =
                                Number(it.discount_abs) || 0;
                            const total = Math.max(0, base - disc);
                            return (
                                <tr
                                    key={it.id}
                                    className="border-t border-zinc-800"
                                >
                                    <td className="p-3">
                                        {it.name || it.product_key}
                                    </td>
                                    <td className="p-3 text-right">
                                        {Number(it.price).toFixed(2)}
                                    </td>
                                    <td className="p-3 text-right">
                                        {Number(it.qty || 0)}
                                    </td>
                                    <td className="p-3 text-right">
                                        {disc.toFixed(2)}
                                    </td>
                                    <td className="p-3 text-right">
                                        {total.toFixed(2)}
                                    </td>
                                </tr>
                            );
                        })}
                        {sale.items.length === 0 && (
                            <tr>
                                <td
                                    className="p-3 text-white/60"
                                    colSpan={5}
                                >
                                    Пусто
                                </td>
                            </tr>
                        )}
                        </tbody>
                    </table>
                </div>

                <div className="mt-3 text-white/80 space-y-1">
                    <div>
                        Скидка на чек:{" "}
                        <b>
                            {Number(
                                sale.order_discount_abs || 0,
                            ).toFixed(2)}
                        </b>
                    </div>
                    <div>
                        Скидка на позиции:{" "}
                        <b>{itemsDisc.toFixed(2)}</b>
                    </div>
                    <div className="text-xl font-semibold">
                        Итого к оплате:{" "}
                        {Number(sale.totals_total || 0).toFixed(2)} BYN
                    </div>
                    <div className="text-white/60">
                        Оплаты — Нал:{" "}
                        <b>{sumMethod(sale.payments, "CASH")}</b>, Карта:{" "}
                        <b>{sumMethod(sale.payments, "CARD")}</b>
                    </div>
                </div>
            </div>
        </div>
    );
}

/* ---------- Детали (модалка, моб/десктоп) ---------- */
function ReceiptDetailsModal({ saleId, onClose }) {
    const [sale, setSale] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                setLoading(true);
                const full = await api(`/sales/${saleId}`);
                if (alive) setSale(full);
            } catch (e) {
                console.error(e);
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => {
            alive = false;
        };
    }, [saleId]);

    const itemsDisc = (sale?.items || []).reduce(
        (a, i) => a + Number(i.discount_abs || 0),
        0,
    );
    const paidCash = sale ? sumMethod(sale.payments, "CASH") : "0.00";
    const paidCard = sale ? sumMethod(sale.payments, "CARD") : "0.00";
    const changeAbs = sale ? Number(sale.change_abs || 0) : 0;

    return (
        <div
            className="fixed inset-0 z-50"
            role="dialog"
            aria-modal="true"
            onClick={onClose}
        >
            {/* dim */}
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />

            {/* sheet */}
            <div
                className="absolute inset-x-0 bottom-0 md:inset-y-0 md:my-auto md:max-w-3xl md:mx-auto rounded-t-3xl md:rounded-2xl border bg-zinc-950 max-h-[90vh] overflow-hidden shadow-2xl"
                style={{ borderColor: violet }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* header */}
                <div
                    className="px-4 sm:px-5 py-3 border-b flex items-center gap-3 rounded-t-3xl md:rounded-t-2xl"
                    style={{ borderColor: violet }}
                >
                    <div className="text-lg sm:text-xl font-semibold">
                        Чек #{saleId}
                    </div>
                    {sale && (
                        <div className="text-xs sm:text-sm text-white/70">
                            {fmtDT(sale.completed_at || sale.created_at)}
                        </div>
                    )}
                    {sale && (
                        <div className="ml-2 text-xs sm:text-sm text-white/50">
                            Продавец: {sale.seller_name || "—"}
                        </div>
                    )}
                    <button
                        onClick={onClose}
                        className="ml-auto px-3 py-1.5 rounded-lg border text-sm hover:bg:white/5 hover:bg-white/5"
                        style={{ borderColor: violet }}
                    >
                        Закрыть
                    </button>
                </div>

                {/* body scroll */}
                <div className="overflow-y-auto max-h-[calc(90vh-52px)] md:max-h-[calc(90vh-56px)] p-4 sm:p-5 space-y-4">
                    {/* totals cards */}
                    {sale && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                            <div
                                className="rounded-xl border bg-black/30 p-3"
                                style={{ borderColor: violet }}
                            >
                                <div className="text-xs text-white/60">
                                    По товарам
                                </div>
                                <div className="text-base font-semibold">
                                    {Number(
                                        sale.totals_subtotal || 0,
                                    ).toFixed(2)}
                                </div>
                            </div>
                            <div
                                className="rounded-xl border bg-black/30 p-3"
                                style={{ borderColor: violet }}
                            >
                                <div className="text-xs text-white/60">
                                    Скидка (чек+позиции)
                                </div>
                                <div className="text-base font-semibold">
                                    {(
                                        Number(
                                            sale.order_discount_abs || 0,
                                        ) + Number(itemsDisc || 0)
                                    ).toFixed(2)}
                                </div>
                            </div>
                            <div
                                className="rounded-xl border bg-black/30 p-3"
                                style={{ borderColor: violet }}
                            >
                                <div className="text-xs text-white/60">
                                    Оплачено
                                </div>
                                <div className="text-sm">
                                    <span className="mr-3">
                                        Нал: <b>{paidCash}</b>
                                    </span>
                                    <br />
                                    <br />
                                    <span>
                                        Карта: <b>{paidCard}</b>
                                    </span>
                                </div>
                            </div>
                            <div
                                className="rounded-xl border bg-black/30 p-3"
                                style={{ borderColor: violet }}
                            >
                                <div className="text-xs text-white/60">
                                    К оплате
                                </div>
                                <div className="text-lg sm:text-xl font-bold">
                                    {Number(
                                        sale.totals_total || 0,
                                    ).toFixed(2)}{" "}
                                    BYN
                                </div>
                            </div>
                        </div>
                    )}

                    {/* change + extras */}
                    {sale && (
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span
                                className="px-2 py-1 rounded-full border"
                                style={{ borderColor: violet }}
                            >
                                Сдача:{" "}
                                <b
                                    className={
                                        changeAbs > 0
                                            ? "text-amber-300"
                                            : "text-white/80"
                                    }
                                >
                                    {changeAbs.toFixed(2)}
                                </b>
                            </span>
                            {sale.loyalty_card_number && (
                                <span
                                    className="px-2 py-1 rounded-full border text-white/80"
                                    style={{ borderColor: violet }}
                                >
                                    Карта: № {sale.loyalty_card_number}
                                </span>
                            )}
                        </div>
                    )}

                    {/* items */}
                    <div
                        className="rounded-2xl border overflow-hidden"
                        style={{ borderColor: violet }}
                    >
                        <table className="min-w-full text-sm">
                            <thead className="bg-zinc-900/60">
                            <tr>
                                <th className="text-left p-3">Товар</th>
                                <th className="text-right p-3 w-24">
                                    Цена
                                </th>
                                <th className="text-right p-3 w-20">
                                    Кол-во
                                </th>
                                <th className="text-right p-3 w-28">
                                    Скидка
                                </th>
                                <th className="text-right p-3 w-28">
                                    Сумма
                                </th>
                            </tr>
                            </thead>
                            <tbody>
                            {loading && (
                                <tr>
                                    <td
                                        className="p-4 text-white/60"
                                        colSpan={5}
                                    >
                                        Загрузка…
                                    </td>
                                </tr>
                            )}
                            {!loading &&
                                sale &&
                                sale.items.map((it) => {
                                    const price =
                                        Number(it.price) || 0;
                                    const qty =
                                        Number(it.qty) || 0;
                                    const disc =
                                        Number(
                                            it.discount_abs,
                                        ) || 0;
                                    const base = price * qty;
                                    const total = Math.max(
                                        0,
                                        base - disc,
                                    );
                                    return (
                                        <tr
                                            key={it.id}
                                            className="border-t border-zinc-800"
                                        >
                                            <td className="p-3">
                                                <div className="font-medium truncate">
                                                    {it.name ||
                                                        it.product_key}
                                                </div>
                                                <div className="text-xs text-white/50">
                                                    {price.toFixed(
                                                        2,
                                                    )}{" "}
                                                    × {qty}
                                                    {disc > 0 ? (
                                                        <span className="ml-2 text-amber-300">
                                                                −
                                                            {disc.toFixed(
                                                                2,
                                                            )}
                                                            </span>
                                                    ) : null}
                                                </div>
                                            </td>
                                            <td className="p-3 text-right">
                                                {price.toFixed(2)}
                                            </td>
                                            <td className="p-3 text-right">
                                                {qty}
                                            </td>
                                            <td className="p-3 text-right">
                                                {disc.toFixed(2)}
                                            </td>
                                            <td className="p-3 text-right">
                                                {total.toFixed(2)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            {!loading && sale && sale.items.length === 0 && (
                                <tr>
                                    <td
                                        className="p-4 text-white/60"
                                        colSpan={5}
                                    >
                                        Пусто
                                    </td>
                                </tr>
                            )}
                            </tbody>
                        </table>
                    </div>

                    {/* footer summary */}
                    {sale && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div
                                className="rounded-xl border p-3 bg-black/30"
                                style={{ borderColor: violet }}
                            >
                                <div className="text-xs text-white/60">
                                    Скидка на чек
                                </div>
                                <div className="text-base font-semibold">
                                    {Number(
                                        sale.order_discount_abs || 0,
                                    ).toFixed(2)}
                                </div>
                            </div>
                            <div
                                className="rounded-xl border p-3 bg-black/30"
                                style={{ borderColor: violet }}
                            >
                                <div className="text-xs text-white/60">
                                    Скидка на позиции
                                </div>
                                <div className="text-base font-semibold">
                                    {itemsDisc.toFixed(2)}
                                </div>
                            </div>
                            <div
                                className="rounded-xl border p-3 bg-black/30"
                                style={{ borderColor: violet }}
                            >
                                <div className="text-xs text-white/60">
                                    Итого к оплате
                                </div>
                                <div className="text-base font-semibold">
                                    {Number(
                                        sale.totals_total || 0,
                                    ).toFixed(2)}{" "}
                                    BYN
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

/* ---------- helpers ---------- */

function sumMethod(payments, method) {
    const v = (payments || [])
        .filter((p) => p.method === method)
        .reduce((a, b) => a + Number(b.amount || 0), 0);
    return v.toFixed(2);
}

function ShiftStats({ shiftId, receiptsCount }) {
    const [sum, setSum] = useState(null);
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const r = await api(`/shifts/${shiftId}/summary`);
                if (alive) setSum(r);
            } catch (e) {
                console.error(e);
            }
        })();
        return () => {
            alive = false;
        };
    }, [shiftId]);

    if (!sum) return null;
    return (
        <div className="text-sm">
            <span className="text-white/60">Смена #{shiftId}: </span>
            <span>
                Чеков: <b>{receiptsCount}</b>
            </span>
            <span className="mx-2">•</span>
            <span>
                Выручка:{" "}
                <b>{Number(sum.turnover || 0).toFixed(2)} BYN</b>
            </span>
            <span className="mx-2">•</span>
            <span>
                Нал: <b>{Number(sum.cash || 0).toFixed(2)}</b>
            </span>
            <span className="mx-2">•</span>
            <span>
                Карта: <b>{Number(sum.card || 0).toFixed(2)}</b>
            </span>
        </div>
    );
}

function fmtDT(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return d.toLocaleString();
}

function calcChangeRow(s) {
    const total = Number(s.totals_total || 0);
    const cash = Number(s.paid_cash || 0);
    const card = Number(s.paid_card || 0);
    const needCash = Math.max(0, total - card);
    const change = Math.max(0, cash - needCash);
    return Number.isFinite(change) ? change : 0;
}

/** Всегда возвращает строку X.XX для сдачи. */
function formatChange(s) {
    const ch =
        s.change_abs !== undefined && s.change_abs !== null
            ? Number(s.change_abs)
            : NaN;
    const val = Number.isFinite(ch) ? ch : calcChangeRow(s);
    const safe = Number.isFinite(val) ? Math.max(0, val) : 0;
    return safe.toFixed(2);
}