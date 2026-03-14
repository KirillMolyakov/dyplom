// client/src/pos/components/reports/CompareLineChart.jsx
import {
    ResponsiveContainer,
    LineChart,
    Line,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip,
    Legend,
} from "recharts";

const violet = "#b026ff";

function fmtDateLabel(d) {
    if (!d) return "";
    // ожидаем строку 'YYYY-MM-DD'
    const [y, m, day] = d.split("-");
    return `${day}.${m}`;
}

export default function CompareLineChart({ current = [], previous = [], compact = false }) {
    // подготавливаем данные: считаем, что длины одинаковые,
    // и сопоставляем по индексу (0 .. n-1)
    const len = Math.max(current.length, previous.length);

    const data = Array.from({ length: len }).map((_, idx) => {
        const cur = current[idx] || {};
        const prev = previous[idx] || {};
        return {
            idx,
            label: fmtDateLabel(cur.day || cur.date || ""),
            currentRevenue: Number(cur.revenue || 0),
            prevRevenue: Number(prev.revenue || 0),
        };
    });

    const height = compact ? 220 : 260;

    return (
        <div
            className="rounded-2xl border p-4 md:p-5 bg-zinc-900/60"
            style={{ borderColor: violet }}
        >
            <h2 className="text-lg md:text-xl font-semibold mb-4">
                Выручка: текущий период vs прошлый
            </h2>
            <div style={{ width: "100%", height }}>
                <ResponsiveContainer>
                    <LineChart data={data} margin={{ top: 10, right: 20, left: -10, bottom: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" />
                        <XAxis
                            dataKey="label"
                            stroke="#e5e5e5"
                            tickLine={false}
                            tick={{ fontSize: compact ? 10 : 12 }}
                        />
                        <YAxis
                            stroke="#e5e5e5"
                            tickLine={false}
                            tick={{ fontSize: compact ? 10 : 12 }}
                        />
                        <Tooltip
                            cursor={{ stroke: "rgba(255,255,255,0.3)" }}
                            contentStyle={{
                                background: "#020617",
                                borderRadius: "12px",
                                border: `1px solid ${violet}`,
                                color: "#e5e5e5",
                            }}
                            labelFormatter={(v, payload) =>
                                payload && payload[0]?.payload?.label
                                    ? `Дата: ${payload[0].payload.label}`
                                    : ""
                            }
                            formatter={(val, name) => {
                                const label =
                                    name === "currentRevenue"
                                        ? "Текущий период"
                                        : "Прошлый период";
                                return [`${val.toFixed(2)} BYN`, label];
                            }}
                        />
                        <Legend
                            formatter={(value) =>
                                value === "currentRevenue"
                                    ? "Текущий период"
                                    : "Прошлый период"
                            }
                        />
                        <Line
                            type="monotone"
                            dataKey="currentRevenue"
                            stroke={violet}
                            strokeWidth={2}
                            dot={false}
                        />
                        <Line
                            type="monotone"
                            dataKey="prevRevenue"
                            stroke="#22c55e"
                            strokeWidth={2}
                            dot={false}
                        />
                    </LineChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}
