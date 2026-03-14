import { useEffect, useMemo, useState } from "react";
import { Card } from "../ui/Card.jsx";
import { fmt2 } from "../../utils/fmt.js";
import { api } from "../../api.js";
import { useShopId } from "../../utils/useShop.js";

const violet = "#b026ff";
const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

/* ===== локальные даты (без UTC-сдвигов) ===== */
function toISODateLocal(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}
function startOfMonthISO_Local(baseISO) {
    const src = baseISO ? new Date(baseISO) : new Date();
    const d = new Date(src.getFullYear(), src.getMonth(), 1);
    return toISODateLocal(d); // YYYY-MM-01
}
function endOfMonthISO_Local(baseISO) {
    const src = baseISO ? new Date(baseISO) : new Date();
    const d = new Date(src.getFullYear(), src.getMonth() + 1, 0);
    return toISODateLocal(d); // YYYY-MM-DD (последний день)
}

/* сетка на 6 недель, неделя начинается в понедельник */
function buildMonthGrid(anchorISO) {
    const anchor = new Date(anchorISO);
    const y = anchor.getFullYear();
    const m = anchor.getMonth();

    const first = new Date(y, m, 1);
    const last = new Date(y, m + 1, 0);

    const wd = (first.getDay() + 6) % 7; // Пн=0
    const start = new Date(first);
    start.setDate(first.getDate() - wd);

    const cells = [];
    for (let i = 0; i < 42; i++) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        cells.push({
            date: d,
            day: d.getDate(),
            iso: toISODateLocal(d),
            inMonth: d >= first && d <= last,
        });
    }
    return cells;
}
function heatClass(p) {
    if (p <= 0) return "bg-black/10";
    if (p < 50) return "bg-emerald-900/10";
    if (p < 150) return "bg-emerald-900/20";
    if (p < 300) return "bg-emerald-900/30";
    return "bg-emerald-900/40";
}
const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export default function DashboardCalendar({ onOpenDay, periodModeTiles }) {
    const shopId = useShopId(); // << подписка на текущий магазин

    // якорь = первый день ТЕКУЩЕГО месяца, локально
    const [anchor, setAnchor] = useState(() => startOfMonthISO_Local());
    const [series, setSeries] = useState([]);

    // загрузка дневных агрегатов на видимый месяц
    useEffect(() => {
        const from = startOfMonthISO_Local(anchor);
        const to = endOfMonthISO_Local(anchor);
        api(`/dashboard?from=${from}&to=${to}&group=day`)
            .then((r) => setSeries(r?.series || []))
            .catch(() => setSeries([]));
    }, [anchor, shopId]); // << перезагружаем при смене магазина

    // индекс по дате
    const byDay = useMemo(() => {
        const m = new Map();
        for (const r of series) m.set(r.bucket, r);
        return m;
    }, [series]);

    const grid = useMemo(() => buildMonthGrid(anchor), [anchor]);

    const monthTitle = new Date(anchor).toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
    });

    // навигация по месяцам — строго локально
    const goPrev = () => {
        const d = new Date(anchor);
        d.setMonth(d.getMonth() - 1, 1);
        setAnchor(toISODateLocal(d));
    };
    const goNext = () => {
        const d = new Date(anchor);
        d.setMonth(d.getMonth() + 1, 1);
        setAnchor(toISODateLocal(d));
    };

    const todayISO = toISODateLocal(new Date());

    return (
        <Card className="p-0 overflow-hidden">
            {/* header */}
            <div
                className="flex items-center gap-2 px-4 py-3 border-b bg-zinc-900/60"
                style={{ borderColor: violet }}
            >
                <button
                    onClick={goPrev}
                    className="px-3 py-1 rounded-lg border hover:bg-black/40"
                    style={{ borderColor: violet }}
                >
                    ←
                </button>
                <div className="font-semibold">{capFirst(monthTitle)}</div>
                <button
                    onClick={goNext}
                    className="ml-auto px-3 py-1 rounded-lg border hover:bg-black/40"
                    style={{ borderColor: violet }}
                >
                    →
                </button>
            </div>

            {periodModeTiles}

            {/* week header */}
            <div className="grid grid-cols-7 gap-px px-2 pt-2 text-xs text-white/60">
                {WEEKDAYS.map((d) => (
                    <div key={d} className="text-center">
                        {d}
                    </div>
                ))}
            </div>

            {/* grid */}
            <div className="grid grid-cols-7 gap-2 p-2">
                {grid.map((cell, i) => {
                    const key = `${cell.iso}-${i}`;
                    const data = byDay.get(cell.iso);
                    const rev = Number(data?.revenue || 0);
                    const prof = Number(data?.profit || 0);
                    const heat = heatClass(prof);

                    return (
                        <button
                            key={key}
                            disabled={!cell.inMonth}
                            onClick={() => cell.inMonth && onOpenDay?.(cell.iso)}
                            className={[
                                "rounded-lg border transition-colors",
                                "min-h-16 md:h-24",
                                "flex items-start md:block",
                                "p-2",
                                cell.inMonth ? "hover:bg-black/30" : "opacity-40",
                                heat,
                                "relative",
                            ].join(" ")}
                            style={{ borderColor: violet }}
                            title={cell.iso}
                            aria-label={cell.iso}
                        >
                            <span className="text-xs font-semibold">{cell.day}</span>

                            <div className="hidden md:block mt-2 text-[11px] space-y-1">
                                <div className="flex justify-between">
                                    <span className="text-white/60">Выручка</span>
                                    <b>{rev ? fmt2(rev) : "0.00"}</b>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-white/60">Прибыль</span>
                                    <b>{prof ? fmt2(prof) : "0.00"}</b>
                                </div>
                            </div>

                            {cell.iso === todayISO && (
                                <span
                                    className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-inset"
                                    style={{ boxShadow: `0 0 0 1px ${violet} inset` }}
                                />
                            )}
                        </button>
                    );
                })}
            </div>
        </Card>
    );
}
