import React from "react";
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    Legend,
    CartesianGrid,
    ResponsiveContainer,
    PieChart,
    Pie,
    Cell,
} from "recharts";

/**
 * Диаграммы для раздела «Отчёты» (тёмная тема, неон-фиолет).
 *
 * Использование:
 *   <RevenueProfitCard revenue={totals.revenue} profit={totals.profit} />
 *   <TenderSplitCard  cash={totals.cash}       cashless={totals.cashless} />
 *
 * Есть также <SkeletonCard /> для состояния загрузки.
 */

const violet = "#b026ff";
const green = "#22c55e";     // акцент прибыли
const slate300 = "#cbd5e1";  // подписи
const slate800 = "#1f2937";  // штрихи/сетка

const num = (n) =>
    Number.isFinite(Number(n)) ? Number(n) : 0;

const fmt2 = (n) =>
    num(n).toLocaleString("ru-RU", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

/* =================== Выручка / Прибыль =================== */
export function RevenueProfitCard({
                                      revenue = 0,
                                      profit = 0,
                                      title = "Выручка и прибыль",
                                      className = "",
                                  }) {
    const data = [
        { name: "Смена", Выручка: num(revenue), Прибыль: num(profit) },
    ];

    return (
        <div
            className={`rounded-2xl border bg-zinc-900/40 text-white shadow-[0_0_0_1px_rgba(176,38,255,.15)] ${className}`}
            style={{ borderColor: violet }}
        >
            <div className="px-4 py-3 border-b border-zinc-800/80 flex items-center justify-between">
                <h3 className="text-sm font-semibold tracking-wide">{title}</h3>
                <div className="text-xs text-white/60">BYN</div>
            </div>

            <div className="h-64 p-3">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} barSize={36}>
                        <CartesianGrid stroke={slate800} strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tickLine={false} axisLine={false} stroke={slate300} />
                        <YAxis tickLine={false} axisLine={false} stroke={slate300} />
                        <Tooltip
                            contentStyle={{ background: "#0b0b0f", border: `1px solid ${violet}` }}
                            formatter={(v) => `${fmt2(v)} BYN`}
                        />
                        <Legend wrapperStyle={{ color: slate300 }} />
                        <Bar dataKey="Выручка" fill={violet} radius={[8, 8, 0, 0]} />
                        <Bar dataKey="Прибыль" fill={green} radius={[8, 8, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            </div>

            <div className="px-4 pb-4 grid grid-cols-2 gap-3 text-sm">
                <Stat label="Выручка" value={`${fmt2(revenue)} BYN`} dotColor={violet} />
                <Stat label="Прибыль" value={`${fmt2(profit)} BYN`} dotColor={green} />
            </div>
        </div>
    );
}

/* =================== Способ оплаты: Нал / Безнал =================== */
export function TenderSplitCard({
                                    cash = 0,
                                    cashless = 0,
                                    title = "Способ оплаты",
                                    className = "",
                                }) {
    const data = [
        { name: "Наличные", value: num(cash) },
        { name: "Безналичные", value: num(cashless) },
    ];
    const colors = [violet, "#64748b"]; // violet + slate-500

    return (
        <div
            className={`rounded-2xl border bg-zinc-900/40 text-white shadow-[0_0_0_1px_rgba(176,38,255,.15)] ${className}`}
            style={{ borderColor: violet }}
        >
            <div className="px-4 py-3 border-b border-zinc-800/80 flex items-center justify-between">
                <h3 className="text-sm font-semibold tracking-wide">{title}</h3>
                <div className="text-xs text-white/60">BYN</div>
            </div>

            <div className="h-64 p-3">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={data}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={60}
                            outerRadius={90}
                            stroke="#27272a"
                            strokeWidth={2}
                            label={({ name, value }) => `${name}: ${fmt2(value)}`}
                        >
                            {data.map((_, i) => (
                                <Cell key={i} fill={colors[i % colors.length]} />
                            ))}
                        </Pie>
                        <Tooltip
                            contentStyle={{ background: "#0b0b0f", border: `1px solid ${violet}` }}
                            formatter={(v) => `${fmt2(v)} BYN`}
                        />
                        <Legend wrapperStyle={{ color: slate300 }} />
                    </PieChart>
                </ResponsiveContainer>
            </div>

            <div className="px-4 pb-4 grid grid-cols-2 gap-3 text-sm">
                <Stat label="Наличные" value={`${fmt2(cash)} BYN`} dotColor={violet} />
                <Stat label="Безналичные" value={`${fmt2(cashless)} BYN`} dotColor="#64748b" />
            </div>
        </div>
    );
}

/* =================== Skeleton (загрузка) =================== */
export function SkeletonCard({ title = "Загрузка…", className = "" }) {
    return (
        <div
            className={`rounded-2xl border bg-zinc-900/40 text-white shadow-[0_0_0_1px_rgba(176,38,255,.15)] ${className}`}
            style={{ borderColor: violet }}
        >
            <div className="px-4 py-3 border-b border-zinc-800/80">
                <h3 className="text-sm font-semibold tracking-wide">{title}</h3>
            </div>
            <div className="h-64 animate-pulse grid place-items-center text-white/40">
                Готовим диаграмму…
            </div>
            <div className="px-4 pb-4 grid grid-cols-2 gap-3 text-sm">
                <div className="h-4 bg-white/10 rounded" />
                <div className="h-4 bg-white/10 rounded" />
            </div>
        </div>
    );
}

/* =================== Вспомогательное =================== */
function Stat({ label, value, dotColor }) {
    return (
        <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-white/80">
        <span
            className="inline-block h-2.5 w-2.5 rounded-full"
            style={{ background: dotColor }}
        />
                <span className="text-xs">{label}</span>
            </div>
            <div className="font-medium tabular-nums">{value}</div>
        </div>
    );
}
