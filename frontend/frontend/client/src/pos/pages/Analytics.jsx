// client/src/pos/pages/Analytics.jsx
import { useState, useEffect, useMemo } from "react";
import { TabBtn } from "../components/ui/TabBtn.jsx";
import CategoryBarChart from "../components/reports/CategoryBarChart.jsx";
import FinanceLineChart from "../components/reports/FinanceLineChart.jsx";
import { useIsMobile } from "../utils/useIsMobile.js";
import { daysAgo, today } from "../utils/dates.js";
import { api } from "../api.js";
import { useShopId } from "../utils/useShop.js";
import { CATEGORY_NAME_RU } from "../utils/categoryNames";
import CompareLineChart from "../components/reports/CompareLineChart.jsx";
import SeasonalityHeatmap from "../components/reports/SeasonalityHeatmap.jsx";

const violet = "#b026ff";

/* ====== хелперы для аналитики ====== */
function toNum(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
}

function sum(arr) {
    return arr.reduce((s, v) => s + toNum(v), 0);
}

function median(arr) {
    if (!arr.length) return 0;
    const sorted = [...arr].map(toNum).sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2
        ? sorted[mid]
        : (sorted[mid - 1] + sorted[mid]) / 2;
}

function fmt2(v) {
    return toNum(v).toFixed(2);
}

/* ====== маленький бейджик для мини-стат ====== */
function MiniStat({ label, value }) {
    return (
        <div
            className="rounded-full border px-3 py-1 text-[11px] sm:text-xs flex flex-col sm:flex-row sm:items-baseline gap-0.5"
            style={{ borderColor: violet }}
        >
            <span className="text-white/60">{label}</span>
            <span className="font-semibold">{value}</span>
        </div>
    );
}

/* ====== значение тренда с стрелочками ====== */
function TrendValue({ value }) {
    let label = "Без изменений";
    let icon = "→";
    let color = "text-white";

    if (value > 1) {
        label = "Рост";
        icon = "↑";
        color = "text-emerald-400";
    } else if (value < -1) {
        label = "Падение";
        icon = "↓";
        color = "text-red-400";
    }

    return (
        <div className={`text-sm font-semibold flex items-center gap-1 ${color}`}>
            <span>{icon}</span>
            <span>{label}</span>
            <span className="text-xs text-white/60">
                ({fmt2(value)}%)
            </span>
        </div>
    );
}

export default function Analytics() {
    const isMobile = useIsMobile();
    const shopId = useShopId();

    /* период аналитики */
    const [mode, setMode] = useState("preset"); // preset | custom
    const [period, setPeriod] = useState("30");  // 7 | 30 | 90

    const [fromStr, setFromStr] = useState(daysAgo(29));
    const [toStr,   setToStr]   = useState(today());

    /* данные графиков / чеков */
    const [categoriesData, setCategoriesData] = useState([]);
    const [financeData,    setFinanceData]    = useState([]);
    const [seriesData,     setSeriesData]     = useState([]);
    const [prevSeriesData, setPrevSeriesData] = useState([]);
    const [seasonality,    setSeasonality]    = useState(null);
    const [topProducts,    setTopProducts]    = useState([]); // опционально с бэка

    const [loading, setLoading]   = useState(false);
    const [error,   setError]     = useState(null);

    /* вычисляем фактический период */
    let from = mode === "preset" ? daysAgo(Number(period) - 1) : fromStr || today();
    let to   = mode === "preset" ? today() : toStr || today();
    if (from > to) [from, to] = [to, from];

    /* загрузка аналитики */
    useEffect(() => {
        if (!shopId) return;

        setLoading(true);
        setError(null);

        Promise.all([
            api(`/dashboard/charts?from=${from}&to=${to}&shop_id=${shopId}`),
            api(`/dashboard?from=${from}&to=${to}&group=day&shop_id=${shopId}&compare=prev`),
            api(`/dashboard/seasonality?from=${from}&to=${to}&shop_id=${shopId}`),
        ])
            .then(([chartsResp, dashResp, seasonResp]) => {
                setCategoriesData(chartsResp?.categories || []);
                setFinanceData(chartsResp?.finance || []);

                setSeriesData(dashResp?.series || []);
                setPrevSeriesData(dashResp?.prevSeries || []);

                setSeasonality(seasonResp || null);

                // топ-товары, если будут
                setTopProducts(
                    chartsResp?.top_products ||
                    dashResp?.top_products ||
                    []
                );
            })
            .catch((e) => {
                console.error("[Analytics] load error:", e);
                setError("Не удалось загрузить аналитику");
                setCategoriesData([]);
                setFinanceData([]);
                setSeriesData([]);
                setPrevSeriesData([]);
                setSeasonality(null);
                setTopProducts([]);
            })
            .finally(() => setLoading(false));
    }, [from, to, mode, period, shopId]);


    /* ====== расчёт метрик ====== */
    const metrics = useMemo(() => {
        if (!financeData.length) {
            return {
                days: 0,
                totalRevenue: 0,
                totalProfit: 0,
                avgRevenue: 0,
                avgProfit: 0,
                medianRevenue: 0,
                medianProfit: 0,
                maxRevenue: 0,
                minRevenue: 0,
                maxProfit: 0,
                minProfit: 0,
                trendRevenuePct: 0,
                trendProfitPct: 0,
                forecastRevenue30: 0,
                forecastProfit30: 0,
                totalChecks: 0,
                avgChecksPerDay: 0,
                profitMarginPct: 0,
            };
        }

        const revenues = financeData.map((r) => toNum(r.revenue));
        const profits  = financeData.map((r) => toNum(r.profit));

        const days = financeData.length;
        const totalRevenue = sum(revenues);
        const totalProfit  = sum(profits);

        const avgRevenue   = days ? totalRevenue / days : 0;
        const avgProfit    = days ? totalProfit / days : 0;

        const medianRevenue = median(revenues);
        const medianProfit  = median(profits);

        const maxRevenue = Math.max(...revenues);
        const minRevenue = Math.min(...revenues);
        const maxProfit  = Math.max(...profits);
        const minProfit  = Math.min(...profits);

        const firstRevenue = revenues[0];
        const lastRevenue  = revenues[revenues.length - 1];
        const firstProfit  = profits[0];
        const lastProfit   = profits[profits.length - 1];

        const trendRevenuePct = firstRevenue > 0
            ? ((lastRevenue - firstRevenue) / firstRevenue) * 100
            : 0;
        const trendProfitPct = firstProfit > 0
            ? ((lastProfit - firstProfit) / firstProfit) * 100
            : 0;

        // прогноз на 30 дней по средней
        const forecastRevenue30 = avgRevenue * 30;
        const forecastProfit30  = avgProfit * 30;

        // чеки
        const checks = seriesData.map((r) => toNum(r.sales_count));
        const totalChecks = sum(checks);
        const avgChecksPerDay = days ? totalChecks / days : 0;

        const profitMarginPct = totalRevenue > 0
            ? (totalProfit / totalRevenue) * 100
            : 0;

        return {
            days,
            totalRevenue,
            totalProfit,
            avgRevenue,
            avgProfit,
            medianRevenue,
            medianProfit,
            maxRevenue,
            minRevenue,
            maxProfit,
            minProfit,
            trendRevenuePct,
            trendProfitPct,
            forecastRevenue30,
            forecastProfit30,
            totalChecks,
            avgChecksPerDay,
            profitMarginPct,
        };
    }, [financeData, seriesData]);

    const {
        days,
        totalRevenue,
        totalProfit,
        avgRevenue,
        avgProfit,
        medianRevenue,
        // medianProfit, // пока не используем
        maxRevenue,
        minRevenue,
        // maxProfit,
        // minProfit,
        trendRevenuePct,
        trendProfitPct,
        forecastRevenue30,
        forecastProfit30,
        totalChecks,
        avgChecksPerDay,
        profitMarginPct,
    } = metrics;

    /* ====== лидер категории по выручке/значению ====== */
    const bestCategory = useMemo(() => {
        if (!categoriesData?.length) return null;

        return categoriesData.reduce((best, cur) => {
            const curVal = toNum(
                cur.total_revenue ??
                cur.revenue ??
                cur.total ??
                cur.value
            );
            if (!best) return cur;
            const bestVal = toNum(
                best.total_revenue ??
                best.revenue ??
                best.total ??
                best.value
            );
            return curVal > bestVal ? cur : best;
        }, null);
    }, [categoriesData]);

    // красиво достаем имя и значение для карточки лидера
    const bestCategoryName = bestCategory
        ? (bestCategory.label ||
            bestCategory.name ||
            bestCategory.category ||
            bestCategory.key)
        : "";
    const bestCategoryValue = bestCategory
        ? toNum(
            bestCategory.total_revenue ??
            bestCategory.revenue ??
            bestCategory.total ??
            bestCategory.value
        )
        : 0;

    return (
        <div className="p-4 sm:p-6 text-white">
            <h1 className="text-xl sm:text-2xl font-bold mb-4">Аналитика</h1>

            {/* выбор периода */}
            <div className="mb-4 flex flex-wrap gap-2 items-center">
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

                {mode === "custom" && (
                    <div className="flex flex-wrap gap-3 ml-2">
                        <div>
                            <label className="text-xs text-white/60 block">От</label>
                            <input
                                type="date"
                                value={fromStr}
                                onChange={(e) => setFromStr(e.target.value)}
                                className="mt-1 px-3 py-1.5 rounded bg-black/60 border text-sm"
                                style={{ borderColor: violet }}
                            />
                        </div>
                        <div>
                            <label className="text-xs text-white/60 block">До</label>
                            <input
                                type="date"
                                value={toStr}
                                onChange={(e) => setToStr(e.target.value)}
                                className="mt-1 px-3 py-1.5 rounded bg-black/60 border text-sm"
                                style={{ borderColor: violet }}
                            />
                        </div>
                    </div>
                )}
            </div>

            {loading && <div className="text-white/70 mb-3">Загружаем аналитику…</div>}
            {error && !loading && (
                <div className="text-red-400 mb-3">{error}</div>
            )}

            {/* ====== БЛОК: ключевые метрики периода ====== */}
            <div className="grid gap-3 sm:gap-4 md:grid-cols-2 lg:grid-cols-3 mb-6">
                <MetricCard title="Выручка за период" variant="primary">
                    <div className="text-lg sm:text-xl font-semibold">
                        {fmt2(totalRevenue)} BYN
                    </div>
                    <div className="text-xs text-white/60">
                        Дней в периоде: {days || 0}
                    </div>
                </MetricCard>

                <MetricCard title="Прибыль за период" variant="primary">
                    <div className="text-lg sm:text-xl font-semibold">
                        {fmt2(totalProfit)} BYN
                    </div>
                    <div className="text-xs text-white/60">
                        Маржа: {fmt2(profitMarginPct)}%
                    </div>
                </MetricCard>

                <MetricCard title="Средние значения">
                    <div className="text-xs text-white/60">
                        Средняя выручка:
                    </div>
                    <div className="text-sm font-semibold mb-1">
                        {fmt2(avgRevenue)} BYN / день
                    </div>
                    <div className="text-xs text-white/60">
                        Средняя прибыль:
                    </div>
                    <div className="text-sm font-semibold">
                        {fmt2(avgProfit)} BYN / день
                    </div>
                </MetricCard>

                <MetricCard title="Медиана / Макс / Мин (выручка)">
                    <div className="text-xs text-white/60">Медиана:</div>
                    <div className="text-sm font-semibold mb-1">
                        {fmt2(medianRevenue)} BYN
                    </div>
                    <div className="text-xs text-white/60">
                        Макс: {fmt2(maxRevenue)} BYN
                    </div>
                    <div className="text-xs text-white/60">
                        Мин: {fmt2(minRevenue)} BYN
                    </div>
                </MetricCard>

                <MetricCard title="Чеки">
                    <div className="text-sm font-semibold mb-1">
                        Всего чеков: {totalChecks}
                    </div>
                    <div className="text-xs text-white/60">
                        В среднем: {fmt2(avgChecksPerDay)} чеков / день
                    </div>
                </MetricCard>

                <MetricCard title="Тренд">
                    <div className="text-xs text-white/60 mb-1">Выручка:</div>
                    <TrendValue value={trendRevenuePct} />
                    <div className="text-xs text-white/60 mt-2 mb-1">Прибыль:</div>
                    <TrendValue value={trendProfitPct} />
                </MetricCard>

                {bestCategory && (
                    <MetricCard title="Лидер категории">
                        <div className="text-sm font-semibold mb-1">
                            {/* bestCategoryName — это слаг/ключ категории, переводим его через словарь */}
                            {CATEGORY_NAME_RU[bestCategoryName] || bestCategoryName}
                        </div>
                        <div className="text-xs text-white/60">
                            Выручка: {fmt2(bestCategoryValue)} BYN
                        </div>
                    </MetricCard>
                )}


                {topProducts?.length > 0 && (
                    <MetricCard title="Топ-3 товара">
                        <ol className="text-xs space-y-1">
                            {topProducts.slice(0, 3).map((p, idx) => (
                                <li key={p.id ?? p.product_id ?? idx}>
                                    <span className="text-white/60">
                                        {idx + 1}){" "}
                                    </span>
                                    <span className="font-semibold">
                                        {p.name || p.title || "Товар"}
                                    </span>
                                    {p.revenue != null && (
                                        <span className="text-white/60">
                                            {" "}
                                            — {fmt2(p.revenue)} BYN
                                        </span>
                                    )}
                                </li>
                            ))}
                        </ol>
                    </MetricCard>
                )}
            </div>

            {/* ====== БЛОК: прогноз на 30 дней ====== */}
            <div
                className="rounded-2xl border bg-zinc-900/60 p-4 md:p-5 mb-6"
                style={{ borderColor: violet }}
            >
                <h2 className="text-lg md:text-xl font-semibold mb-2">
                    Прогноз на 30 дней
                </h2>
                <p className="text-xs text-white/60 mb-3">
                    Простой прогноз по средней за выбранный период (без учёта
                    сезонности и внешних факторов).
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                        <div className="text-xs text-white/60">
                            Прогноз выручки:
                        </div>
                        <div className="text-lg sm:text-xl font-semibold">
                            {fmt2(forecastRevenue30)} BYN
                        </div>
                    </div>
                    <div>
                        <div className="text-xs text-white/60">
                            Прогноз прибыли:
                        </div>
                        <div className="text-lg sm:text-xl font-semibold">
                            {fmt2(forecastProfit30)} BYN
                        </div>
                    </div>
                </div>
            </div>

            {/* ====== ГРАФИКИ: категории + финансы + сравнение ====== */}
            <div className={isMobile ? "space-y-4" : "grid grid-cols-1 lg:grid-cols-2 gap-6"}>
                <CategoryBarChart data={categoriesData} compact={isMobile} />

                <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                        <MiniStat
                            label="Средняя выручка"
                            value={`${fmt2(avgRevenue)} BYN / день`}
                        />
                        <MiniStat
                            label="Средняя прибыль"
                            value={`${fmt2(avgProfit)} BYN / день`}
                        />
                    </div>
                    <FinanceLineChart data={financeData} compact={isMobile} />
                </div>
            </div>

            {/* Сравнение с прошлым периодом */}
            {seriesData.length > 0 && prevSeriesData.length > 0 && (
                <div className="mt-6">
                    <CompareLineChart
                        current={seriesData}
                        previous={prevSeriesData}
                        compact={isMobile}
                    />
                </div>
            )}

            {/*/!* Карта сезонности (часы / дни недели / месяцы) *!/*/}
            {/*{seasonality && (*/}
            {/*    <div className="mt-6">*/}
            {/*        <SeasonalityHeatmap seasonality={seasonality} />*/}
            {/*    </div>*/}
            {/*)}*/}
        </div>
    );
}

/* ====== маленькая карточка-плашка ====== */
function MetricCard({ title, children, variant = "default" }) {
    const isPrimary = variant === "primary";

    return (
        <div
            className={
                "rounded-2xl border p-3 sm:p-4 flex flex-col justify-between" +
                (isPrimary ? " bg-black/70" : " bg-zinc-900/50")
            }
            style={{
                borderColor: violet,
                boxShadow: isPrimary
                    ? "0 0 20px rgba(176, 38, 255, 0.45)"
                    : undefined,
            }}
        >
            <div className="text-xs sm:text-sm text-white/70 mb-1">
                {title}
            </div>
            {children}
        </div>
    );
}


