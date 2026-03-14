// client/src/pos/components/reports/FinanceLineChart.jsx
import {
    LineChart,
    Line,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip,
    ResponsiveContainer,
    Legend,
} from "recharts";

const violet = "#b026ff";
const green = "#22c55e";
const orange = "#f97316";

// простой форматтер денег
function fmtMoney(v) {
    if (v == null || Number.isNaN(v)) return "0.00";
    return Number(v).toFixed(2);
}

// посчитать среднее по полю
function avg(data, key) {
    if (!Array.isArray(data) || !data.length) return 0;
    const sum = data.reduce((acc, row) => acc + Number(row[key] || 0), 0);
    return sum / data.length;
}

export default function FinanceLineChart({ data, compact = false }) {
    const height = compact ? 230 : 260;

    const avgRevenue = avg(data, "revenue");
    const avgProfit  = avg(data, "profit");

    return (
        <div
            className="rounded-2xl border p-4 md:p-5 bg-zinc-900/60"
            style={{ borderColor: violet }}
        >
            <h2 className="text-lg md:text-xl font-semibold mb-2">
                Выручка / Себестоимость / Прибыль
            </h2>

            {/* ---- маленькие плашки со средними значениями ---- */}
            <div className="mb-3 flex flex-wrap gap-2 text-xs md:text-sm text-white/80">
                <span
                    className="px-2 py-1 rounded-full border bg-black/40"
                    style={{ borderColor: violet }}
                >
                    Средняя выручка:&nbsp;
                    <span className="font-semibold text-white">
                        {fmtMoney(avgRevenue)} BYN
                    </span>
                </span>
                <span
                    className="px-2 py-1 rounded-full border bg-black/40"
                    style={{ borderColor: green }}
                >
                    Средняя прибыль:&nbsp;
                    <span className="font-semibold text-white">
                        {fmtMoney(avgProfit)} BYN
                    </span>
                </span>
            </div>

            <div style={{ width: "100%", height }}>
                <ResponsiveContainer>
                    <LineChart
                        data={data}
                        margin={
                            compact
                                ? { top: 5, right: 5, left: -10, bottom: 5 }
                                : { top: 10, right: 20, left: -20, bottom: 20 }
                        }
                    >
                        <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="rgba(255,255,255,0.07)"
                        />
                        <XAxis
                            dataKey="label"
                            stroke="#e5e5e5"
                            tickLine={false}
                            tick={{ fontSize: compact ? 9 : 11 }}
                        />
                        <YAxis
                            stroke="#e5e5e5"
                            tickLine={false}
                            tick={{ fontSize: compact ? 9 : 11 }}
                        />
                        <Tooltip
                            cursor={{ stroke: "rgba(255,255,255,0.15)" }}
                            contentStyle={{
                                background: "#020617",
                                borderRadius: "12px",
                                border: `1px solid ${violet}`,
                                color: "#e5e5e5",
                            }}
                            labelStyle={{ color: "#9ca3af" }}
                            formatter={(v, name) => {
                                const labelMap = {
                                    revenue: "Выручка",
                                    profit: "Прибыль",
                                    cost: "Себестоимость",
                                };
                                return [`${fmtMoney(v)} BYN`, labelMap[name] || name];
                            }}
                        />
                        <Legend
                            wrapperStyle={{
                                fontSize: compact ? 10 : 12,
                            }}
                        />

                        <Line
                            type="monotone"
                            dataKey="revenue"
                            name="Выручка"
                            stroke={violet}
                            strokeWidth={2}
                            dot={false}
                        />
                        <Line
                            type="monotone"
                            dataKey="profit"
                            name="Прибыль"
                            stroke={green}
                            strokeWidth={2}
                            dot={false}
                        />
                        <Line
                            type="monotone"
                            dataKey="cost"
                            name="Себестоимость"
                            stroke={orange}
                            strokeWidth={2}
                            dot={false}
                        />
                    </LineChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}
