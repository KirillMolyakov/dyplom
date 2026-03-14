import { useEffect, useState } from "react";
import { Card } from "../ui/Card.jsx";
import { LabeledInput } from "../ui/LabeledInput.jsx";
import { KV } from "../ui/KV.jsx";
import { fmt2 } from "../../utils/fmt.js";
import { api } from "../../api.js";
import { useShopId } from "../../utils/useShop.js";

const violet = "#b026ff";

const TYPE_CM_LABEL = {
    OPEN: "OPEN (открытие)",
    CLOSE: "CLOSE (закрытие)",
    CASH_IN: "CASH_IN (внесение)",
    CASH_OUT: "CASH_OUT (изъятие)",
};

export default function ShiftEditModal({ shiftId, onClose, onChange }) {
    const shopId = useShopId(); // << подписка на текущий магазин
    const [rep, setRep] = useState(null);
    const [saving, setSaving] = useState(false);

    // shift level
    const [openingCash, setOpeningCash] = useState("");
    const [closingCash, setClosingCash] = useState("");
    const [cmType, setCmType] = useState("CASH_IN");
    const [cmAmount, setCmAmount] = useState("");
    const [cmComment, setCmComment] = useState("");

    const round2 = (x) => Math.round((Number(x) || 0) * 100) / 100;

    const refresh = async () => {
        const r = await api(`/reports/shift/${shiftId}`);
        setRep(r);
        return r;
    };
    useEffect(() => {
        refresh();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [shiftId, shopId]); // << на всякий случай — если смена «из другого магазина», обновим

    const adjustPaymentsForSale = async (saleId, repData) => {
        const data = repData || (await refresh());
        const sale = (data?.sales || []).find(
            (s) => Number(s.id) === Number(saleId)
        );
        if (!sale) return;

        const target = round2(sale?.totals?.total ?? 0);
        const pays = (sale.payments || []).filter((p) => p && p.id);
        if (!pays.length) return;

        const current = round2(
            pays.reduce((a, p) => a + Number(p.amount || 0), 0)
        );
        if (Math.abs(target - current) < 0.01) return;

        let updates = [];
        if (pays.length === 1 || current === 0) {
            updates = [{ id: pays[0].id, amount: target }];
        } else {
            const factor = target / current;
            let acc = 0;
            for (let i = 0; i < pays.length; i++) {
                const base = Number(pays[i].amount) || 0;
                const isLast = i === pays.length - 1;
                const amount = isLast ? round2(target - acc) : round2(base * factor);
                acc = round2(acc + amount);
                updates.push({ id: pays[i].id, amount });
            }
        }
        for (const u of updates) {
            await api(`/admin/sale-payments/${u.id}`, {
                method: "PATCH",
                body: JSON.stringify({ amount: u.amount }),
            });
        }
        await refresh();
    };

    const afterSave = async () => {
        setSaving(false);
        onChange?.(); // обновить карточки и таблицу дашборда
    };

    const saveOrderDiscount = async (saleId, value) => {
        setSaving(true);
        await api(`/admin/sales/${saleId}`, {
            method: "PATCH",
            body: JSON.stringify({ order_discount_abs: Number(value) || 0 }),
        });
        const r = await refresh();
        await adjustPaymentsForSale(saleId, r);
        await afterSave();
    };

    const saveItem = async (itemId, patch, saleId) => {
        if (!itemId) return;
        setSaving(true);
        await api(`/admin/sale-items/${itemId}`, {
            method: "PATCH",
            body: JSON.stringify(patch),
        });
        const r = await refresh();
        await adjustPaymentsForSale(saleId, r);
        await afterSave();
    };

    const savePayment = async (paymentId, patch) => {
        if (!paymentId) return;
        setSaving(true);
        await api(`/admin/sale-payments/${paymentId}`, {
            method: "PATCH",
            body: JSON.stringify(patch),
        });
        await refresh();
        await afterSave();
    };

    const saveShiftCash = async () => {
        setSaving(true);
        await api(`/admin/shifts/${shiftId}`, {
            method: "PATCH",
            body: JSON.stringify({
                opening_cash: openingCash === "" ? undefined : Number(openingCash),
                closing_cash: closingCash === "" ? undefined : Number(closingCash),
            }),
        });
        await refresh();
        setOpeningCash("");
        setClosingCash("");
        await afterSave();
    };

    const addCashMovement = async () => {
        if (!cmAmount) return;
        setSaving(true);
        await api(`/admin/cash-movements`, {
            method: "POST",
            body: JSON.stringify({
                shift_id: shiftId,
                type: cmType,
                amount: Number(cmAmount),
                comment: cmComment || null,
            }),
        });
        await refresh();
        setCmAmount("");
        setCmComment("");
        await afterSave();
    };

    if (!rep) return null;

    const canEdit = !!rep?.sales?.some(
        (s) =>
            s.items?.some((it) => it?.id) || s.payments?.some((p) => p?.id)
    );

    return (
        <div
            className="fixed inset-0 z-[70] flex items-start justify-center p-4"
            role="dialog"
            aria-modal="true"
        >
            <div className="absolute inset-0 bg-black/60" onClick={onClose} />
            <div
                className="relative w-full max-w-[1100px] max-h-[90vh] rounded-2xl border bg-zinc-900 text-white flex flex-col"
                style={{ borderColor: violet }}
            >
                {/* header */}
                <div
                    className="flex items-center gap-3 px-5 py-3 border-b bg-zinc-900/95 backdrop-blur"
                    style={{ borderColor: violet }}
                >
                    <h3 className="text-lg font-semibold">Смена #{shiftId}</h3>
                    <button
                        onClick={refresh}
                        className="px-3 py-1 rounded-lg border"
                        style={{ borderColor: violet }}
                    >
                        Обновить
                    </button>
                    <div className="ml-auto text-white/60">
                        {saving ? "Сохранение…" : ""}
                    </div>
                    <button
                        onClick={onClose}
                        className="px-3 py-1 rounded-lg border"
                        style={{ borderColor: violet }}
                    >
                        Закрыть
                    </button>
                </div>

                {/* body (scrollable) */}
                <div
                    className="px-5 py-4 space-y-4 flex-1 min-h-0 overflow-y-auto"
                    style={{
                        WebkitOverflowScrolling: "touch",
                        overscrollBehavior: "contain",
                        touchAction: "pan-y",
                    }}
                >
                    {!canEdit && (
                        <Card className="text-amber-300">
                            Редактирование недоступно: сервер не возвращает <b>id</b> у
                            позиций/платежей. Обновите бэкенд /reports/shift/:id
                            (items[].id, payments[].id).
                        </Card>
                    )}

                    {/* top stats */}
                    <div className="grid md:grid-cols-3 gap-3">
                        <Card>
                            <div className="font-semibold mb-1">Выручка</div>
                            <div>Итого: {fmt2(rep?.payments?.turnover)} BYN</div>
                            <div className="text-sm text-white/60 mt-1">
                                Ожидаемая наличность: {fmt2(rep?.payments?.expectedCash)} BYN
                            </div>
                        </Card>
                        <Card>
                            <div className="font-semibold mb-1">Прибыль</div>
                            <div>{fmt2(rep?.profit)} BYN</div>
                        </Card>
                        <Card>
                            <div className="font-semibold mb-2">Наличные в смене</div>
                            <div className="grid grid-cols-2 gap-2 text-sm">
                                <LabeledInput
                                    label="Opening cash"
                                    placeholder={fmt2(
                                        rep?.cash?.opening_cash ?? rep?.opening_cash
                                    )}
                                    onBlurSave={(v) => setOpeningCash(v)}
                                />
                                <LabeledInput
                                    label="Closing cash"
                                    placeholder={fmt2(
                                        rep?.cash?.closing_cash ?? rep?.closing_cash
                                    )}
                                    onBlurSave={(v) => setClosingCash(v)}
                                />
                            </div>
                            <div className="mt-2">
                                <button
                                    onClick={saveShiftCash}
                                    className="px-3 py-1.5 rounded-lg border"
                                    style={{ borderColor: violet }}
                                >
                                    Сохранить кассу
                                </button>
                            </div>
                        </Card>
                    </div>

                    {/* cash movements */}
                    <Card>
                        <div className="font-semibold mb-2">Движение наличных</div>
                        <div className="grid md:grid-cols-4 gap-2">
                            <label className="text-xs text-white/70">
                                Тип
                                <select
                                    value={cmType}
                                    onChange={(e) => setCmType(e.target.value)}
                                    className="mt-1 w-full px-2 py-1.5 rounded bg-black/60 border text-white"
                                    style={{ borderColor: violet }}
                                >
                                    <option value="CASH_IN">CASH_IN (внесение)</option>
                                    <option value="CASH_OUT">CASH_OUT (изъятие)</option>
                                </select>
                            </label>
                            <LabeledInput
                                label="Сумма, BYN"
                                init={cmAmount}
                                onBlurSave={setCmAmount}
                            />
                            <LabeledInput
                                label="Комментарий"
                                init={cmComment}
                                onBlurSave={setCmComment}
                            />
                            <div className="flex items-end">
                                <button
                                    onClick={addCashMovement}
                                    className="w-full px-3 py-2 rounded-lg border"
                                    style={{ borderColor: violet }}
                                >
                                    Добавить
                                </button>
                            </div>
                        </div>

                        {/* итоги по кассе за смену */}
                        <div className="mt-3 grid sm:grid-cols-2 lg:grid-cols-3 gap-2 text-sm text-white/70">
                            <div>
                                Открытие:{" "}
                                <b>{fmt2(rep?.cash?.opening_cash ?? rep?.opening_cash)}</b>
                            </div>
                            <div>
                                Внесено (CASH_IN): <b>{fmt2(rep?.cash?.cash_in || 0)}</b>
                            </div>
                            <div>
                                Изъято (CASH_OUT): <b>{fmt2(rep?.cash?.cash_out || 0)}</b>
                            </div>
                            <div>
                                Наличные продажи: <b>{fmt2(rep?.payments?.cash || 0)}</b>
                            </div>
                            <div className="col-span-2">
                                Ожидаемая наличность:{" "}
                                <b>{fmt2(rep?.payments?.expectedCash || 0)} BYN</b>
                            </div>
                            {(rep?.cash?.closing_cash ?? rep?.closing_cash) !== undefined && (
                                <div>
                                    Закрытие:{" "}
                                    <b>{fmt2(rep?.cash?.closing_cash ?? rep?.closing_cash)}</b>
                                </div>
                            )}
                        </div>

                        {/* таблица движений */}
                        <div className="mt-3 hidden md:block overflow-auto rounded-lg border border-zinc-800">
                            <table className="min-w-full text-sm">
                                <thead className="bg-zinc-900/60">
                                <tr>
                                    <th className="text-left p-2 w-28">Тип</th>
                                    <th className="text-left p-2">Дата</th>
                                    <th className="text-right p-2">Сумма</th>
                                    <th className="text-left p-2">Комментарий</th>
                                </tr>
                                </thead>
                                <tbody>
                                {(rep?.cash?.movements || []).map((m) => (
                                    <tr key={m.id} className="border-t border-zinc-800">
                                        <td className="p-2">{TYPE_CM_LABEL[m.type] || m.type}</td>
                                        <td className="p-2">
                                            {m.ts ? new Date(m.ts).toLocaleString() : "—"}
                                        </td>
                                        <td className="p-2 text-right">{fmt2(m.amount)}</td>
                                        <td className="p-2">{m.comment || "—"}</td>
                                    </tr>
                                ))}
                                {!(rep?.cash?.movements || []).length && (
                                    <tr>
                                        <td className="p-3 text-white/60" colSpan={4}>
                                            Движений нет
                                        </td>
                                    </tr>
                                )}
                                </tbody>
                            </table>
                        </div>

                        {/* mobile */}
                        <div className="mt-3 md:hidden space-y-2">
                            {!(rep?.cash?.movements || []).length && (
                                <div className="text-white/60">Движений нет</div>
                            )}
                            {(rep?.cash?.movements || []).map((m) => (
                                <div
                                    key={m.id}
                                    className="rounded-lg border border-zinc-800 p-2 text-sm"
                                >
                                    <div className="font-medium">
                                        {TYPE_CM_LABEL[m.type] || m.type}
                                    </div>
                                    <div className="text-white/60 text-xs">
                                        {m.ts ? new Date(m.ts).toLocaleString() : "—"}
                                    </div>
                                    <div className="mt-1 flex justify-between">
                                        <span>Сумма</span>
                                        <b>{fmt2(m.amount)}</b>
                                    </div>
                                    <div className="text-white/70 mt-1">{m.comment || "—"}</div>
                                </div>
                            ))}
                        </div>
                    </Card>

                    {/* SALES — desktop table */}
                    <div className="hidden md:block overflow-auto rounded-xl border border-zinc-800">
                        <table className="min-w-[900px] text-sm">
                            <thead className="bg-zinc-900/60">
                            <tr>
                                <th className="text-left p-3 w-20">Чек</th>
                                <th className="text-left p-3">Дата</th>
                                <th className="text-right p-3">Сумма</th>
                                <th className="text-left p-3">Платежи</th>
                                <th className="text-left p-3">Позиции</th>
                                <th className="text-left p-3 w-56">Скидка на чек</th>
                            </tr>
                            </thead>
                            <tbody>
                            {(rep?.sales || []).map((s) => (
                                <tr key={s.id} className="border-t border-zinc-800 align-top">
                                    <td className="p-3">#{s.id}</td>
                                    <td className="p-3">
                                        {s.completed_at
                                            ? new Date(s.completed_at).toLocaleString()
                                            : "—"}
                                    </td>
                                    <td className="p-3 text-right">{fmt2(s?.totals?.total)} BYN</td>

                                    {/* payments */}
                                    <td className="p-3">
                                        <div className="space-y-2">
                                            {(s.payments || []).map((p, i) => (
                                                <div key={i} className="flex items-center gap-2">
                                                    <span className="text-white/60 w-16">{p.method}</span>
                                                    <input
                                                        defaultValue={p.amount}
                                                        disabled={!p.id}
                                                        title={!p.id ? "API должен возвращать id платежа" : ""}
                                                        onBlur={(e) =>
                                                            p.id &&
                                                            savePayment(p.id, {
                                                                amount: Number(e.target.value) || 0,
                                                            })
                                                        }
                                                        className="w-28 px-2 py-1.5 rounded bg-black/60 border text-white disabled:opacity-50"
                                                        style={{ borderColor: violet }}
                                                    />
                                                </div>
                                            ))}
                                        </div>
                                    </td>

                                    {/* items */}
                                    <td className="p-3">
                                        <div className="space-y-2">
                                            {(s.items || []).map((it, idx) => (
                                                <div
                                                    key={idx}
                                                    className="rounded-lg border border-zinc-800 p-2"
                                                >
                                                    <div className="text-white/80 mb-1">
                                                        {it.name || `#${it.product_id}`}
                                                    </div>
                                                    <div className="grid grid-cols-3 gap-2">
                                                        <LabeledInput
                                                            label="Цена"
                                                            init={it.price}
                                                            disabled={!it.id}
                                                            onBlurSave={(v) =>
                                                                saveItem(
                                                                    it.id,
                                                                    { price: Number(v) || 0 },
                                                                    s.id
                                                                )
                                                            }
                                                        />
                                                        <LabeledInput
                                                            label="Кол-во"
                                                            init={it.qty}
                                                            disabled={!it.id}
                                                            onBlurSave={(v) =>
                                                                saveItem(
                                                                    it.id,
                                                                    { qty: Number(v) || 0 },
                                                                    s.id
                                                                )
                                                            }
                                                        />
                                                        <LabeledInput
                                                            label="Скидка"
                                                            init={it.discount_abs}
                                                            disabled={!it.id}
                                                            onBlurSave={(v) =>
                                                                saveItem(
                                                                    it.id,
                                                                    { discount_abs: Number(v) || 0 },
                                                                    s.id
                                                                )
                                                            }
                                                        />
                                                    </div>
                                                    <div className="text-xs text-white/50 mt-1">
                                                        Маржа: {fmt2(it.margin)}
                                                    </div>
                                                    {!it.id && (
                                                        <div className="text-[11px] text-amber-300 mt-1">
                                                            Для редактирования позиций добавьте в API поле{" "}
                                                            <b>id</b>.
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </td>

                                    {/* order discount */}
                                    <td className="p-3">
                                        <LabeledInput
                                            label="Скидка на чек, BYN"
                                            init={s?.discounts?.order ?? 0}
                                            onBlurSave={(v) => saveOrderDiscount(s.id, v)}
                                        />
                                    </td>
                                </tr>
                            ))}
                            {!rep?.sales?.length && (
                                <tr>
                                    <td className="p-4 text-white/60" colSpan={6}>
                                        Нет чеков
                                    </td>
                                </tr>
                            )}
                            </tbody>
                        </table>
                    </div>

                    {/* SALES — mobile cards */}
                    <div className="md:hidden space-y-4">
                        {(!rep?.sales || !rep.sales.length) && (
                            <Card className="text-white/60">Нет чеков</Card>
                        )}
                        {(rep?.sales || []).map((s) => (
                            <Card key={s.id}>
                                <div className="flex items-center gap-2">
                                    <div className="font-semibold">Чек #{s.id}</div>
                                    <div className="ml-auto text-xs text-white/60">
                                        {s.completed_at
                                            ? new Date(s.completed_at).toLocaleString()
                                            : "—"}
                                    </div>
                                </div>

                                <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                                    <KV k="Сумма" v={`${fmt2(s?.totals?.total)} BYN`} />
                                    <KV
                                        k="Скидка на чек"
                                        v={
                                            s?.discounts
                                                ? `${fmt2(s.discounts.total)} BYN (поз. ${fmt2(
                                                    s.discounts.items
                                                )} + чек ${fmt2(s.discounts.order)})`
                                                : `${fmt2(s?.totals?.discount || 0)} BYN`
                                        }
                                        full
                                    />
                                </div>

                                {/* payments */}
                                <div className="mt-3">
                                    <div className="text-xs text-white/60 mb-1">Платежи</div>
                                    {(s.payments || []).map((p, i) => (
                                        <div key={i} className="flex items-center gap-2 mb-2">
                                            <span className="text-white/60 w-16">{p.method}</span>
                                            <input
                                                defaultValue={p.amount}
                                                disabled={!p.id}
                                                onBlur={(e) =>
                                                    p.id &&
                                                    savePayment(p.id, {
                                                        amount: Number(e.target.value) || 0,
                                                    })
                                                }
                                                className="flex-1 px-2 py-1.5 rounded bg-black/60 border text-white disabled:opacity-50"
                                                style={{ borderColor: violet }}
                                            />
                                        </div>
                                    ))}
                                </div>

                                {/* items */}
                                <div className="mt-3 space-y-2">
                                    <div className="text-xs text-white/60">Позиции</div>
                                    {(s.items || []).map((it, idx) => (
                                        <div
                                            key={idx}
                                            className="rounded-lg border border-zinc-800 p-3"
                                        >
                                            <div className="font-medium">
                                                {it.name || `#${it.product_id}`}
                                            </div>
                                            <div className="grid grid-cols-3 gap-2 mt-2">
                                                <LabeledInput
                                                    label="Цена"
                                                    init={it.price}
                                                    disabled={!it.id}
                                                    onBlurSave={(v) =>
                                                        saveItem(it.id, { price: Number(v) || 0 }, s.id)
                                                    }
                                                />
                                                <LabeledInput
                                                    label="Кол-во"
                                                    init={it.qty}
                                                    disabled={!it.id}
                                                    onBlurSave={(v) =>
                                                        saveItem(it.id, { qty: Number(v) || 0 }, s.id)
                                                    }
                                                />
                                                <LabeledInput
                                                    label="Скидка"
                                                    init={it.discount_abs}
                                                    disabled={!it.id}
                                                    onBlurSave={(v) =>
                                                        saveItem(
                                                            it.id,
                                                            { discount_abs: Number(v) || 0 },
                                                            s.id
                                                        )
                                                    }
                                                />
                                            </div>
                                            <div className="text-xs text-white/50 mt-1">
                                                Маржа: {fmt2(it.margin)}
                                            </div>
                                            {!it.id && (
                                                <div className="text-[11px] text-amber-300 mt-1">
                                                    Для редактирования позиций нужен <b>id</b> из API.
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>

                                {/* order discount */}
                                <div className="mt-3">
                                    <LabeledInput
                                        label="Скидка на чек, BYN"
                                        init={s?.discounts?.order ?? 0}
                                        onBlurSave={(v) => saveOrderDiscount(s.id, v)}
                                    />
                                </div>
                            </Card>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
