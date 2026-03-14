import { useEffect, useState } from "react";
import { Card } from "../ui/Card.jsx";
import { KV } from "../ui/KV.jsx";
import { fmt2 } from "../../utils/fmt.js";
import { api } from "../../api.js";
import { useShopId } from "../../utils/useShop.js";

const violet = "#b026ff";

export default function DayShiftsModal({ date, onClose, onOpenShift }) {
    const shopId = useShopId(); // << подписка на текущий магазин
    const [rows, setRows] = useState([]);
    const [fallback, setFallback] = useState(false);

    useEffect(() => {
        load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [date, shopId]); // << перезагружаем при смене магазина

    const load = async () => {
        try {
            const r = await api(`/reports/day/${date}/shifts`);
            setRows(r?.shifts || []);
            setFallback(false);
        } catch {
            // серверного эндпоинта нет — строим список сами
            setFallback(true);

            let shifts = [];
            try {
                // попробуем серверный фильтр
                const from = `${date}T00:00:00.000Z`;
                const to = `${date}T23:59:59.999Z`;
                shifts = await api(
                    `/shifts?from=${encodeURIComponent(from)}&to=${encodeURIComponent(
                        to
                    )}`
                );
            } catch {
                // иначе — общий список и фильтруем на клиенте
                shifts = await api(`/shifts?limit=200`);
            }

            const inDay = (shifts || []).filter((s) => {
                const o = (s.opened_at || "").slice(0, 10);
                const c = (s.closed_at || "").slice(0, 10);
                return o === date || c === date;
            });

            const detailed = await Promise.all(
                inDay.map(async (s) => {
                    const rep = await api(`/reports/shift/${s.id}`).catch(() => null);
                    return {
                        id: Number(s.id),
                        opened_at: s.opened_at,
                        closed_at: s.closed_at,
                        turnover: Number(rep?.payments?.turnover || 0),
                        discounts: Number(rep?.discounts || 0),
                        profit: Number(rep?.profit || 0),
                        sales_count: Number(rep?.sales_count || 0),
                    };
                })
            );

            setRows(detailed);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[60] flex items-start justify-center p-4"
            role="dialog"
            aria-modal="true"
        >
            <div className="absolute inset-0 bg-black/60" onClick={onClose} />
            <div
                className="relative w-full max-w-[880px] max-h-[90vh] rounded-2xl border bg-zinc-900 text-white flex flex-col"
                style={{ borderColor: violet }}
            >
                <div
                    className="flex items-center gap-3 px-5 py-3 border-b bg-zinc-900/95 backdrop-blur"
                    style={{ borderColor: violet }}
                >
                    <h3 className="text-lg font-semibold">
                        Смены за {date}{" "}
                        {fallback && (
                            <span className="text-xs text-white/50">(упрощённый режим)</span>
                        )}
                    </h3>
                    <button
                        onClick={onClose}
                        className="ml-auto px-3 py-1 rounded-lg border"
                        style={{ borderColor: violet }}
                    >
                        Закрыть
                    </button>
                </div>

                <div
                    className="px-5 py-4 flex-1 min-h-0 overflow-y-auto"
                    style={{
                        WebkitOverflowScrolling: "touch",
                        overscrollBehavior: "contain",
                        touchAction: "pan-y",
                    }}
                >
                    {/* desktop */}
                    <div className="hidden md:block overflow-auto rounded-xl border border-zinc-800">
                        <table className="min-w-full text-sm">
                            <thead className="bg-zinc-900/60">
                            <tr>
                                <th className="text-left p-3 w-20">ID</th>
                                <th className="text-left p-3">Время</th>
                                <th className="text-right p-3">Выручка</th>
                                <th className="text-right p-3">Прибыль</th>
                                <th className="text-right p-3">Скидки</th>
                                <th className="text-right p-3">Чеков</th>
                                <th className="text-left p-3 w-36">Действия</th>
                            </tr>
                            </thead>
                            <tbody>
                            {rows.map((s) => (
                                <tr key={s.id} className="border-t border-zinc-800">
                                    <td className="p-3">#{s.id}</td>
                                    <td className="p-3">
                                        {new Date(s.opened_at).toLocaleString()}
                                        {s.closed_at
                                            ? ` — ${new Date(s.closed_at).toLocaleString()}`
                                            : " (открыта)"}
                                    </td>
                                    <td className="p-3 text-right">{fmt2(s.turnover)}</td>
                                    <td className="p-3 text-right">{fmt2(s.profit)}</td>
                                    <td className="p-3 text-right">{fmt2(s.discounts)}</td>
                                    <td className="p-3 text-right">{s.sales_count}</td>
                                    <td className="p-3">
                                        <button
                                            onClick={() => onOpenShift(s.id)}
                                            className="px-3 py-1 rounded-lg border"
                                            style={{ borderColor: violet }}
                                        >
                                            Открыть
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            {!rows.length && (
                                <tr>
                                    <td className="p-4 text-white/60" colSpan={7}>
                                        Нет смен
                                    </td>
                                </tr>
                            )}
                            </tbody>
                        </table>
                    </div>

                    {/* mobile */}
                    <div className="md:hidden space-y-3">
                        {!rows.length && <Card className="text-white/60">Нет смен</Card>}
                        {rows.map((s) => (
                            <Card key={s.id}>
                                <div className="flex items-center gap-2">
                                    <div className="font-semibold">Смена #{s.id}</div>
                                    <div className="ml-auto text-xs text-white/50">
                                        {new Date(s.opened_at).toLocaleString()}
                                        {s.closed_at
                                            ? ` — ${new Date(s.closed_at).toLocaleString()}`
                                            : " (открыта)"}
                                    </div>
                                </div>
                                <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                                    <KV k="Выручка" v={`${fmt2(s.turnover)} BYN`} />
                                    <KV k="Прибыль" v={`${fmt2(s.profit)} BYN`} />
                                    <KV k="Скидки" v={`${fmt2(s.discounts)} BYN`} />
                                    <KV k="Чеков" v={s.sales_count} full />
                                </div>
                                <div className="mt-3">
                                    <button
                                        onClick={() => onOpenShift(s.id)}
                                        className="w-full px-3 py-2 rounded-lg border"
                                        style={{ borderColor: violet }}
                                    >
                                        Открыть
                                    </button>
                                </div>
                            </Card>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
