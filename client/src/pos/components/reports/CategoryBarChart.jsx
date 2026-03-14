// client/src/components/reports/CategoryBarChart.jsx
import {
    BarChart,
    Bar,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip,
    ResponsiveContainer,
} from "recharts";
import { CATEGORY_NAME_RU } from "../../utils/categoryNames";

const violet = "#b026ff";

function getCategoryLabel(key) {
    return CATEGORY_NAME_RU[key] || key;
}

export default function CategoryBarChart({ data, compact = false }) {
    const height = compact ? 220 : 260;

    return (
        <div
            className="rounded-2xl border p-4 md:p-5 bg-zinc-900/60"
            style={{ borderColor: violet }}
        >
            <h2 className="text-lg md:text-xl font-semibold mb-4">
                Продажи по категориям
            </h2>

            <div style={{ width: "100%", height }}>
                <ResponsiveContainer>
                    <BarChart
                        data={data}
                        margin={
                            compact
                                ? { top: 10, right: 5, left: -10, bottom: 10 }
                                : { top: 10, right: 10, left: -20, bottom: 20 }
                        }
                    >
                        <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="rgba(255,255,255,0.07)"
                        />

                        {/* Ось X — русские названия категорий */}
                        <XAxis
                            dataKey="name"
                            tickFormatter={getCategoryLabel}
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
                            cursor={{ fill: "rgba(255,255,255,0.02)" }}
                            contentStyle={{
                                background: "#020617",
                                borderRadius: "12px",
                                border: `1px solid ${violet}`,
                                color: "#e5e5e5",
                            }}
                            labelStyle={{ color: "#9ca3af" }}
                            // заголовок тултипа — русское имя категории
                            labelFormatter={(key) => getCategoryLabel(key)}
                            // строка данных
                            formatter={(value, _name, entry) => {
                                const key = entry?.payload?.name;
                                const ru = getCategoryLabel(key);
                                // если у тебя здесь доля в %, можно вернуть `${value}%`
                                return [`${value}`, ru];
                            }}
                        />

                        <Bar
                            dataKey="value"
                            radius={[6, 6, 0, 0]}
                            fill={violet}
                            maxBarSize={compact ? 32 : 48}
                        />
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}
