import { useState, useEffect } from "react";

/* UI */
import { TabBtn } from "../components/ui/TabBtn.jsx";

/* Дашборд (календарь + тайлы + модалки) */
import DashboardCalendar from "../components/reports/DashboardCalendar.jsx";
import DashboardTopTiles from "../components/reports/DashboardTopTiles.jsx";
import DayShiftsModal from "../components/reports/DayShiftsModal.jsx";
import ShiftEditModal from "../components/reports/ShiftEditModal.jsx";

/* Вкладки: По смене / Остатки */
import ShiftReport from "./Reports/ShiftReport.jsx";
import StockReport from "./Reports/StockReport.jsx";

/* Графики дашборда */
import CategoryBarChart from "../components/reports/CategoryBarChart.jsx";
import FinanceLineChart from "../components/reports/FinanceLineChart.jsx";
import { useIsMobile } from "../utils/useIsMobile.js";

/* Утилы/апи */
import { fmt2 } from "../utils/fmt.js";
import { daysAgo, today } from "../utils/dates.js";
import { api } from "../api.js";
import { useShopId } from "../utils/useShop.js";

const violet = "#b026ff";

/* ----- мок-данные на случай ошибок бэка ----- */
const MOCK_CATEGORY_DATA = [
    { name: "Жидкости", value: 45 },
    { name: "Одноразки", value: 28 },
    { name: "Вейпы", value: 10 },
    { name: "Картриджи", value: 17 },
];

const MOCK_FINANCE_DATA = [
    { label: "01.11", revenue: 200, cost: 120, profit: 80 },
    { label: "02.11", revenue: 150, cost: 90,  profit: 60 },
    { label: "03.11", revenue: 300, cost: 200, profit: 100 },
];

/* ===================== Главная страница «Отчёты» ===================== */
export default function Reports() {
    const [mode, setMode] = useState("DASH"); // DASH | SHIFT | STOCK

    return (
        <div className="p-4 sm:p-6 text-white">
            <h1 className="text-xl sm:text-2xl font-bold mb-4">Отчёты</h1>

            <div className="flex flex-wrap gap-2 mb-4">
                <TabBtn active={mode === "DASH"}  onClick={() => setMode("DASH")}>Дашборд</TabBtn>
                <TabBtn active={mode === "SHIFT"} onClick={() => setMode("SHIFT")}>По смене</TabBtn>
                <TabBtn active={mode === "STOCK"} onClick={() => setMode("STOCK")}>Остатки</TabBtn>
            </div>

            {mode === "DASH"  && <Dashboard />}
            {mode === "SHIFT" && <ShiftReport />}
            {mode === "STOCK" && <StockReport />}
        </div>
    );
}

/* ===================== Компонент «Дашборд» ===================== */
function Dashboard() {
    const isMobile = useIsMobile();
    const shopId = useShopId();

    /* ---- общий период дашборда (тайлы + календарь/таблица) ---- */
    const [mode, setMode] = useState("preset"); // preset | custom
    const [period, setPeriod] = useState("30");  // 7 | 30 | 90
    const [group, setGroup] = useState("day");   // day(календарь) | week(таблица)

    const [fromStr, setFromStr] = useState(daysAgo(29));
    const [toStr,   setToStr]   = useState(today());
    const [data, setData]       = useState(null);

    /* ---- отдельный период только для диаграмм ---- */
    const [chartsRange, setChartsRange] = useState("30"); // "7" | "30" | "custom"
    const [chartsFromStr, setChartsFromStr] = useState(daysAgo(29));
    const [chartsToStr,   setChartsToStr]   = useState(today());

    const [chartCategories, setChartCategories] = useState(MOCK_CATEGORY_DATA);
    const [chartFinance,    setChartFinance]    = useState(MOCK_FINANCE_DATA);

    const [bucketDate, setBucketDate]           = useState(null); // YYYY-MM-DD
    const [editingShiftId, setEditingShiftId]   = useState(null);

    /* ---- вычисляем период дашборда ---- */
    let from = mode === "preset" ? daysAgo(Number(period) - 1) : fromStr || today();
    let to   = mode === "preset" ? today() : toStr || today();
    if (from > to) [from, to] = [to, from];

    /* ---- вычисляем период для диаграмм ---- */
    let chartsFrom, chartsTo;
    if (chartsRange === "7") {
        chartsFrom = daysAgo(6);
        chartsTo   = today();
    } else if (chartsRange === "30") {
        chartsFrom = daysAgo(29);
        chartsTo   = today();
    } else { // custom
        chartsFrom = chartsFromStr || today();
        chartsTo   = chartsToStr || today();
        if (chartsFrom > chartsTo) [chartsFrom, chartsTo] = [chartsTo, chartsFrom];
    }

    /* ---- загрузка данных дашборда (тайлы + серия по неделям) ---- */
    const reload = () =>
        api(`/dashboard?from=${from}&to=${to}&group=${group}`)
            .then((resp) => {
                setData(resp || null);
            })
            .catch(() => {
                setData(null);
            });

    /* ---- загрузка данных для диаграмм ---- */
    const reloadCharts = () => {
        if (!shopId) {
            setChartCategories(MOCK_CATEGORY_DATA);
            setChartFinance(MOCK_FINANCE_DATA);
            return;
        }

        return api(`/dashboard/charts?from=${chartsFrom}&to=${chartsTo}&shop_id=${shopId}`)
            .then((resp) => {
                setChartCategories(resp.categories || []);
                setChartFinance(resp.finance || []);
            })
            .catch(() => {
                setChartCategories(MOCK_CATEGORY_DATA);
                setChartFinance(MOCK_FINANCE_DATA);
            });
    };

    /* пересчитываем основные данные при изменении периода дашборда */
    useEffect(() => { reload(); }, [from, to, group, mode, period]);

    /* пересчитываем диаграммы при изменении их периода */
    useEffect(() => { reloadCharts(); }, [chartsFrom, chartsTo, chartsRange, shopId]);

    return (
        <>
            {/* выбор периода и группировки ДЛЯ ВСЕГО ДАШБОРДА */}
            <div className="mb-3 flex flex-wrap gap-2 items-center">
                <TabBtn
                    active={mode === "preset" && period === "7"}
                    onClick={() => {
                        setMode("preset");
                        setPeriod("7");
                    }}
                >
                    7 дней
                </TabBtn>
                <TabBtn
                    active={mode === "preset" && period === "30"}
                    onClick={() => {
                        setMode("preset");
                        setPeriod("30");
                    }}
                >
                    30 дней
                </TabBtn>
                <TabBtn
                    active={mode === "preset" && period === "90"}
                    onClick={() => {
                        setMode("preset");
                        setPeriod("90");
                    }}
                >
                    90 дней
                </TabBtn>
                <TabBtn
                    active={mode === "custom"}
                    onClick={() => setMode("custom")}
                >
                    Произвольно
                </TabBtn>
                <div className="md:ml-2" />
                {/*<TabBtn active={group === "day"}  onClick={() => setGroup("day")}>По дням (календарь)</TabBtn>*/}
                {/*<TabBtn active={group === "week"} onClick={() => setGroup("week")}>По неделям (таблица)</TabBtn>*/}
            </div>

            {/* Произвольные даты для всего дашборда */}
            {mode === "custom" && (
                <div className="mb-4 grid sm:grid-cols-2 gap-3">
                    <div>
                        <label className="text-sm text-white/70">От (дата)</label>
                        <input
                            type="date"
                            value={fromStr}
                            onChange={(e) => setFromStr(e.target.value)}
                            className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                            style={{ borderColor: violet }}
                        />
                    </div>
                    <div>
                        <label className="text-sm text-white/70">До (дата)</label>
                        <input
                            type="date"
                            value={toStr}
                            onChange={(e) => setToStr(e.target.value)}
                            className="mt-1 w-full px-3 py-2 rounded bg-black/60 border text-white"
                            style={{ borderColor: violet }}
                        />
                    </div>
                </div>
            )}

            {/* Верхние метрики */}
            <DashboardTopTiles totals={data?.totals} />

            {/*/!* Управление периодом ИМЕННО ДЛЯ ДИАГРАММ *!/*/}
            {/*<div className="mt-6 mb-3 flex flex-wrap items-center gap-3">*/}
            {/*    <span className="text-sm text-white/70">Период для диаграмм:</span>*/}
            {/*    <select*/}
            {/*        value={chartsRange}*/}
            {/*        onChange={(e) => setChartsRange(e.target.value)}*/}
            {/*        className="px-3 py-2 rounded-lg border bg-black/60 text-sm"*/}
            {/*        style={{ borderColor: violet }}*/}
            {/*    >*/}
            {/*        <option value="7">Последние 7 дней</option>*/}
            {/*        <option value="30">Последние 30 дней</option>*/}
            {/*        <option value="custom">Произвольный период</option>*/}
            {/*    </select>*/}

            {/*    {chartsRange === "custom" && (*/}
            {/*        <div className="flex flex-wrap gap-3">*/}
            {/*            <div>*/}
            {/*                <label className="text-xs text-white/60 block">От</label>*/}
            {/*                <input*/}
            {/*                    type="date"*/}
            {/*                    value={chartsFromStr}*/}
            {/*                    onChange={(e) => setChartsFromStr(e.target.value)}*/}
            {/*                    className="mt-1 px-3 py-1.5 rounded bg-black/60 border text-sm"*/}
            {/*                    style={{ borderColor: violet }}*/}
            {/*                />*/}
            {/*            </div>*/}
            {/*            <div>*/}
            {/*                <label className="text-xs text-white/60 block">До</label>*/}
            {/*                <input*/}
            {/*                    type="date"*/}
            {/*                    value={chartsToStr}*/}
            {/*                    onChange={(e) => setChartsToStr(e.target.value)}*/}
            {/*                    className="mt-1 px-3 py-1.5 rounded bg-black/60 border text-sm"*/}
            {/*                    style={{ borderColor: violet }}*/}
            {/*                />*/}
            {/*            </div>*/}
            {/*        </div>*/}
            {/*    )}*/}
            {/*</div>*/}

            {/*/!* Две диаграммы *!/*/}
            {/*<div className={isMobile ? "space-y-4 mt-4" : "grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6"}>*/}
            {/*    <CategoryBarChart data={chartCategories} compact={isMobile} />*/}
            {/*    <FinanceLineChart data={chartFinance} compact={isMobile} />*/}
            {/*</div>*/}

            {/* Календарь или недельная таблица */}
            {group === "day" ? (
                <DashboardCalendar onOpenDay={(iso) => setBucketDate(iso)} />
            ) : (
                <div
                    className="hidden md:block mt-5 overflow-auto rounded-xl border bg-zinc-900/40"
                    style={{ borderColor: violet }}
                >
                    <table className="min-w-full text-sm">
                        <thead className="bg-zinc-900/60">
                        <tr>
                            <th className="text-left p-3">Неделя</th>
                            <th className="text-right p-3">Выручка</th>
                            <th className="text-right p-3">Прибыль</th>
                            <th className="text-right p-3">Скидки</th>
                            <th className="text-right p-3">Чеков</th>
                            <th className="text-right p-3">Позиции</th>
                        </tr>
                        </thead>
                        <tbody>
                        {(data?.series || []).map((r) => (
                            <tr key={r.bucket} className="border-t border-zinc-800">
                                <td className="p-3">{r.bucket}</td>
                                <td className="p-3 text-right">{fmt2(r.revenue)}</td>
                                <td className="p-3 text-right">{fmt2(r.profit)}</td>
                                <td className="p-3 text-right">{fmt2(r.discounts)}</td>
                                <td className="p-3 text-right">{r.sales_count}</td>
                                <td className="p-3 text-right">{r.items}</td>
                            </tr>
                        ))}
                        {(!data || !data.series?.length) && (
                            <tr>
                                <td className="p-4 text-white/60" colSpan={6}>Нет данных</td>
                            </tr>
                        )}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Модалки (список смен дня и редактор смены) */}
            {group === "day" && bucketDate && (
                <DayShiftsModal
                    date={bucketDate}
                    onClose={() => setBucketDate(null)}
                    onOpenShift={(id) => {
                        setBucketDate(null);
                        setEditingShiftId(id);
                    }}
                />
            )}
            {editingShiftId && (
                <ShiftEditModal
                    shiftId={editingShiftId}
                    onClose={() => setEditingShiftId(null)}
                    onChange={reload}
                />
            )}
        </>
    );
}
