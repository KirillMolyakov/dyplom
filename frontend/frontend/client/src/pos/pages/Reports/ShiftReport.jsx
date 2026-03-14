import { useEffect, useState } from "react";
import { api } from "../../api.js";
import { fmt2 } from "../../utils/fmt.js";
import Card from "../../components/ui/Card.jsx";
import { KV } from "../../components/ui/KV.jsx";
import { useShopId } from "../../utils/useShop.js";

/* диаграммы */
import {
    RevenueProfitCard,
    TenderSplitCard,
    SkeletonCard,
} from "../../components/reports/ShiftCharts.jsx";

const violet = "#b026ff";

const TYPE_CM_LABEL = {
    OPEN: "OPEN (открытие)",
    CLOSE: "CLOSE (закрытие)",
    CASH_IN: "CASH_IN (внесение)",
    CASH_OUT: "CASH_OUT (изъятие)",
};

export default function ShiftReport() {
    const shopId = useShopId();

    const [shifts, setShifts] = useState([]);
    const [shiftId, setShiftId] = useState("");
    const [summary, setSummary] = useState(null);
    const [sales, setSales] = useState([]);
    const [recons, setRecons] = useState([]);
    const [loading, setLoading] = useState(false);

    // список смен
    useEffect(() => {
        api("/shifts?limit=50").then(setShifts).catch(() => setShifts([]));
        // сбросим выбранную смену при смене магазина
        setShiftId("");
    }, [shopId]);

    // выбрать первую по умолчанию
    useEffect(() => {
        if (shifts.length && !shiftId) setShiftId(String(shifts[0].id));
    }, [shifts, shiftId]);

    // данные по смене + сверки
    useEffect(() => {
        if (!shiftId) return;

        let alive = true;
        (async () => {
            try {
                setLoading(true);
                const r = await api(`/reports/shift/${shiftId}`);
                if (alive) {
                    setSummary(r);
                    setSales(r?.sales || []);
                }
            } catch {
                /* noop */
            } finally {
                if (alive) setLoading(false);
            }
        })();

        api(`/shifts/${shiftId}/reconciliations`)
            .then(setRecons)
            .catch(() => setRecons([]));

        return () => {
            alive = false;
        };
    }, [shiftId, shopId]);

    // значения для диаграмм
    const revenue = Number(summary?.payments?.turnover || 0);
    const profit = Number(summary?.profit || 0);
    const cash = Number(summary?.payments?.cash || 0);
    const card = Number(summary?.payments?.card || 0); // у тебя поле называется card

    return (
        <>
            {/* селектор смены */}
            <div className="mb-4 flex flex-wrap items-center gap-2">
                <label className="text-sm text-white/70">Смена</label>
                <div className="min-w-0 w-full sm:w-[460px]">
                    <select
                        value={shiftId}
                        onChange={(e) => setShiftId(e.target.value)}
                        className="w-full px-3 py-2 rounded bg-black/60 border text-white"
                        style={{ borderColor: violet }}
                    >
                        {shifts.map((s) => (
                            <option key={s.id} value={String(s.id)}>
                                #{s.id} • {new Date(s.opened_at).toLocaleString()}{" "}
                                {s.is_open
                                    ? "(открыта)"
                                    : s.closed_at
                                        ? "— " + new Date(s.closed_at).toLocaleString()
                                        : ""}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {/* топ-карточки */}
            <div className="grid md:grid-cols-3 gap-4">
                <Card>
                    <h3 className="font-semibold mb-2">Выручка</h3>
                    <p className="text-white/70">
                        Наличные: <b>{fmt2(summary?.payments?.cash)}</b>
                    </p>
                    <p className="text-white/70">
                        Карта: <b>{fmt2(summary?.payments?.card)}</b>
                    </p>
                    <p className="mt-1 text-lg font-bold">
                        Итого: {fmt2(summary?.payments?.turnover)} BYN
                    </p>
                    <p className="text-white/40 text-sm mt-1">
                        Ожидаемая наличность: {fmt2(summary?.payments?.expectedCash)} BYN
                    </p>
                </Card>

                <Card>
                    <h3 className="font-semibold mb-2">Прибыль</h3>
                    <p className="text-white/70">
                        Себестоимость: <b>{fmt2(summary?.cogs)}</b>
                    </p>
                    <p className="text-white/70">
                        Скидки: <b>{fmt2(summary?.discounts)}</b>
                    </p>
                    <p className="mt-1 text-lg font-bold">
                        Чистая прибыль: {fmt2(summary?.profit)} BYN
                    </p>
                </Card>

                <Card>
                    <h3 className="font-semibold mb-2">Чеки и позиции</h3>
                    <p className="text-white/70">
                        Чеков: <b>{summary?.sales_count || 0}</b>
                    </p>
                    <p className="text-white/70">
                        Позиции (шт): <b>{summary?.items_count || 0}</b>
                    </p>
                </Card>
            </div>

            {/* ДИАГРАММЫ ПО СМЕНЕ */}
            <div className="grid lg:grid-cols-2 gap-4 my-4">
                {loading ? (
                    <>
                        <SkeletonCard title="Выручка и прибыль" />
                        <SkeletonCard title="Способ оплаты" />
                    </>
                ) : (
                    <>
                        <RevenueProfitCard revenue={revenue} profit={profit} />
                        {/* во второй карточке используем cash + card */}
                        <TenderSplitCard cash={cash} cashless={card} title="Способ оплаты" />
                    </>
                )}
            </div>

            {/* История X/Z — только просмотр */}
            <div className="mt-5 grid md:grid-cols-2 gap-4">
                <Card>
                    <h3 className="font-semibold mb-3">История сверок (X/Z)</h3>
                    <div
                        className="hidden md:block overflow-auto rounded-lg border border-zinc-800"
                        aria-label="История сверок"
                    >
                        <table className="min-w-full text-sm">
                            <thead className="bg-zinc-900/60">
                            <tr>
                                <th className="text-left p-2 w-10">Тип</th>
                                <th className="text-left p-2">Дата</th>
                                <th className="text-right p-2">Факт</th>
                                <th className="text-right p-2">Ожид.</th>
                                <th className="text-right p-2">Расх.</th>
                                <th className="text-left p-2">Комментарий</th>
                            </tr>
                            </thead>
                            <tbody>
                            {recons.map((r) => (
                                <tr key={r.id} className="border-t border-zinc-800">
                                    <td className="p-2">{r.type}</td>
                                    <td className="p-2">
                                        {r.created_at ? new Date(r.created_at).toLocaleString() : "—"}
                                    </td>
                                    <td className="p-2 text-right">{fmt2(r.actual_cash)}</td>
                                    <td className="p-2 text-right">{fmt2(r.expected_cash)}</td>
                                    <td
                                        className={`p-2 text-right ${
                                            Number(r.diff) < 0
                                                ? "text-amber-300"
                                                : Number(r.diff) > 0
                                                    ? "text-emerald-300"
                                                    : "text-white"
                                        }`}
                                    >
                                        {fmt2(r.diff)}
                                    </td>
                                    <td className="p-2">{r.comment || "—"}</td>
                                </tr>
                            ))}
                            {!recons.length && (
                                <tr>
                                    <td className="p-3 text-white/60" colSpan={6}>
                                        Сверок пока нет
                                    </td>
                                </tr>
                            )}
                            </tbody>
                        </table>
                    </div>

                    {/* mobile */}
                    <div className="md:hidden space-y-2">
                        {!recons.length && <div className="text-white/60">Сверок пока нет</div>}
                        {recons.map((r) => (
                            <div key={r.id} className="rounded-lg border border-zinc-800 p-2 text-sm">
                                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-lg border text-xs border-white/30">
                    {r.type}
                  </span>
                                    <div className="text-white/60 text-xs">
                                        {r.created_at ? new Date(r.created_at).toLocaleString() : "—"}
                                    </div>
                                    <div className="ml-auto text-sm">
                                        {fmt2(r.actual_cash)} / {fmt2(r.expected_cash)} BYN
                                    </div>
                                </div>
                                <div
                                    className={`${
                                        Number(r.diff) === 0
                                            ? "text-white/60"
                                            : Number(r.diff) > 0
                                                ? "text-emerald-300"
                                                : "text-amber-300"
                                    } text-sm mt-1`}
                                >
                                    Расхождение: {fmt2(r.diff)}
                                </div>
                                {r.comment && <div className="mt-1 text-white/80">{r.comment}</div>}
                            </div>
                        ))}
                    </div>
                </Card>
            </div>

            {/* движение кассы */}
            <Card>
                <h3 className="font-semibold mb-3">Движение кассы</h3>

                <div className="text-sm text-white/70 space-y-1 mb-3">
                    <div>
                        Открытие:{" "}
                        <b>{fmt2(summary?.cash?.opening_cash ?? summary?.opening_cash)}</b>
                    </div>
                    <div>
                        Внесено (CASH_IN): <b>{fmt2(summary?.cash?.cash_in)}</b>
                    </div>
                    <div>
                        Изъято (CASH_OUT): <b>{fmt2(summary?.cash?.cash_out)}</b>
                    </div>
                    <div>
                        Наличные продажи: <b>{fmt2(summary?.payments?.cash)}</b>
                    </div>
                    <div className="text-white/60">
                        Ожидаемая наличность: {fmt2(summary?.payments?.expectedCash)} BYN
                    </div>
                    {(summary?.cash?.closing_cash ?? summary?.closing_cash) !== undefined && (
                        <div>
                            Закрытие:{" "}
                            <b>{fmt2(summary?.cash?.closing_cash ?? summary?.closing_cash)}</b>
                        </div>
                    )}
                </div>

                <div className="hidden md:block overflow-auto rounded-lg border border-zinc-800">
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
                        {(summary?.cash?.movements || []).map((m) => (
                            <tr key={m.id} className="border-t border-zinc-800">
                                <td className="p-2">{TYPE_CM_LABEL[m.type] || m.type}</td>
                                <td className="p-2">
                                    {m.ts ? new Date(m.ts).toLocaleString() : "—"}
                                </td>
                                <td className="p-2 text-right">{fmt2(m.amount)}</td>
                                <td className="p-2">{m.comment || "—"}</td>
                            </tr>
                        ))}
                        {!(summary?.cash?.movements || []).length && (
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
                <div className="md:hidden space-y-2">
                    {!(summary?.cash?.movements || []).length && (
                        <div className="text-white/60">Движений нет</div>
                    )}
                    {(summary?.cash?.movements || []).map((m) => (
                        <div key={m.id} className="rounded-lg border border-zinc-800 p-2 text-sm">
                            <div className="font-medium">{TYPE_CM_LABEL[m.type] || m.type}</div>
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

            {/* чеки */}
            <div className="mt-5">
                {/* Desktop */}
                <div
                    className="hidden md:block overflow-auto rounded-xl border bg-zinc-900/40"
                    style={{ borderColor: violet }}
                >
                    <table className="min-w-full text-sm">
                        <thead className="bg-zinc-900/60">
                        <tr>
                            <th className="text-left p-3">Чек</th>
                            <th className="text-left p-3">Дата</th>
                            <th className="text-right p-3">Сумма</th>
                            <th className="text-left p-3">Позиции</th>
                        </tr>
                        </thead>
                        <tbody>
                        {sales.map((s) => (
                            <tr key={s.id} className="border-t border-zinc-800 align-top">
                                <td className="p-3">#{s.id}</td>
                                <td className="p-3">
                                    {s.completed_at ? new Date(s.completed_at).toLocaleString() : "—"}
                                </td>
                                <td className="p-3 text-right">{fmt2(s?.totals?.total)} BYN</td>
                                <td className="p-3">
                                    <div className="text-white/70 mb-1">
                                        Скидка на чек:{" "}
                                        <b>{fmt2(s?.discounts?.total ?? s?.totals?.discount ?? 0)}</b>
                                        {s?.discounts ? (
                                            <> (позиции {fmt2(s.discounts.items)} + чек {fmt2(s.discounts.order)})</>
                                        ) : null}
                                    </div>
                                    <div className="space-y-1">
                                        {s.items.map((it, idx) => (
                                            <div key={idx} className="text-white/80">
                                                {it.name || `#${it.product_id}`} — {it.qty} × {fmt2(it.price)} ⇒ маржа{" "}
                                                {fmt2(it.margin)}
                                            </div>
                                        ))}
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {!sales.length && (
                            <tr>
                                <td className="p-4 text-white/60" colSpan={4}>
                                    Нет чеков
                                </td>
                            </tr>
                        )}
                        </tbody>
                    </table>
                </div>

                {/* Mobile */}
                <div className="md:hidden space-y-3">
                    {sales.length === 0 && <Card className="text-white/60">Нет чеков</Card>}
                    {sales.map((s) => (
                        <Card key={s.id}>
                            <div className="flex items-center gap-2">
                                <div className="font-semibold">Чек #{s.id}</div>
                                <div className="ml-auto text-xs text-white/60">
                                    {s.completed_at ? new Date(s.completed_at).toLocaleString() : "—"}
                                </div>
                            </div>
                            <div className="mt-2 text-sm">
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
                            <div className="mt-2 border-t border-zinc-800 pt-2 space-y-1 text-sm">
                                {s.items.map((it, idx) => (
                                    <div key={idx} className="text-white/80">
                                        {it.name || `#${it.product_id}`} — {it.qty} × {fmt2(it.price)} ⇒ маржа{" "}
                                        {fmt2(it.margin)}
                                    </div>
                                ))}
                            </div>
                        </Card>
                    ))}
                </div>
            </div>
        </>
    );
}
