// client/src/pos/components/reports/SeasonalityHeatmap.jsx
const violet = "#b026ff";

const WEEKDAYS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

function norm(v, max) {
    if (!max || max <= 0) return 0;
    return v / max;
}

// простой квадратик
function Cell({ label, value, max }) {
    const k = norm(value, max); // 0..1
    const bg = `rgba(176, 38, 255, ${0.15 + k * 0.55})`;

    return (
        <div className="flex flex-col items-center gap-1">
            <div
                className="w-7 h-7 rounded-lg border"
                style={{
                    borderColor: violet,
                    background: bg,
                }}
                title={`${label}: ${value.toFixed(2)} BYN`}
            />
            <span className="text-[10px] text-white/70">{label}</span>
        </div>
    );
}

export default function SeasonalityHeatmap({ seasonality }) {
    if (!seasonality) return null;

    const { byWeekday = [], byHour = [], byMonth = [] } = seasonality;

    const maxWD = Math.max(...byWeekday.map(r => Number(r.revenue || 0)), 0);
    const maxHour = Math.max(...byHour.map(r => Number(r.revenue || 0)), 0);
    const maxMonth = Math.max(...byMonth.map(r => Number(r.revenue || 0)), 0);

    const wdMap = new Map(byWeekday.map(r => [Number(r.dow), Number(r.revenue || 0)]));
    const hourMap = new Map(byHour.map(r => [Number(r.hour), Number(r.revenue || 0)]));
    const monthMap = new Map(byMonth.map(r => [new Date(r.month).getMonth(), Number(r.revenue || 0)]));

    const monthLabels = ["Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"];

    return (
        <div
            className="rounded-2xl border bg-zinc-900/60 p-4 md:p-5 mt-6"
            style={{ borderColor: violet }}
        >
            <h2 className="text-lg md:text-xl font-semibold mb-3">
                Сезонность продаж
            </h2>

            {/* Дни недели */}
            <div className="mb-4">
                <div className="text-xs text-white/60 mb-2">
                    Выручка по дням недели
                </div>
                <div className="flex gap-2">
                    {WEEKDAYS.map((label, idx) => (
                        <Cell
                            key={idx}
                            label={label}
                            value={wdMap.get(idx) || 0}
                            max={maxWD}
                        />
                    ))}
                </div>
            </div>

            {/* Часы */}
            <div className="mb-4">
                <div className="text-xs text-white/60 mb-2">
                    Выручка по часам суток
                </div>
                <div className="grid grid-cols-8 gap-1">
                    {Array.from({ length: 24 }).map((_, hour) => (
                        <Cell
                            key={hour}
                            label={hour.toString().padStart(2, "0")}
                            value={hourMap.get(hour) || 0}
                            max={maxHour}
                        />
                    ))}
                </div>
            </div>

            {/* Месяцы */}
            <div>
                <div className="text-xs text-white/60 mb-2">
                    Выручка по месяцам
                </div>
                <div className="grid grid-cols-6 gap-1">
                    {monthLabels.map((label, idx) => (
                        <Cell
                            key={idx}
                            label={label}
                            value={monthMap.get(idx) || 0}
                            max={maxMonth}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}
