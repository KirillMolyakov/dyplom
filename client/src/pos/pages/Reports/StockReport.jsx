// client/src/pos/pages/reports/StockReport.jsx
import { Fragment, useEffect, useMemo, useState } from "react";
import { api } from "../../api.js";
import { fmt2 } from "../../utils/fmt.js";
import Card from "../../components/ui/Card.jsx";
import { Row } from "../../components/ui/Row.jsx";
import { useShopId } from "../../utils/useShop.js";

const violet = "#b026ff";
const NUM = "proportional-nums";

/* ===== helpers ===== */
function getBrandName(it) {
    return (
        it.brand ||
        it.brand_name ||
        it.brandTitle ||
        it.manufacturer ||
        it.manufacturer_name ||
        "Без бренда"
    );
}
function groupByBrand(items = []) {
    const map = new Map();
    for (const it of items) {
        const b = getBrandName(it);
        if (!map.has(b)) {
            map.set(b, {
                brand: b,
                items: [],
                qty: 0,
                inventory_cost: 0,
                if_sold_revenue: 0,
                if_sold_profit: 0,
            });
        }
        const g = map.get(b);
        g.items.push(it);
        g.qty += Number(it.qty || 0);
        g.inventory_cost += Number(it.inventory_cost || 0);
        g.if_sold_revenue += Number(it.if_sold_revenue || 0);
        g.if_sold_profit += Number(it.if_sold_profit || 0);
    }
    return Array.from(map.values());
}
const brandKey = (catKey, brand) => `${catKey}|${brand}`;

/* ====== Brand card (used on mobile and inside desktop expand) ====== */
function BrandCard({ brandBlock, open, onToggle, onDetails, compact = false }) {
    return (
        <div
            className="rounded-2xl border bg-black/35 shadow-sm my-2 ring-1 font-sans"
            style={{
                borderColor: violet,
                boxShadow: "0 1px 0 rgba(255,255,255,0.04)",
                ringColor: `${violet}33`,
            }}
        >
            <button
                onClick={onToggle}
                className={`w-full flex items-center gap-3 px-4 ${
                    compact ? "py-2" : "py-2.5"
                } rounded-t-2xl bg-zinc-900/60 hover:bg-zinc-900/75 transition-colors`}
                style={{ borderBottom: `1px solid ${violet}33` }}
                aria-expanded={open}
            >
                <span className="text-lg">{open ? "▾" : "▸"}</span>
                <span className="font-semibold text-[15px] truncate">{brandBlock.brand}</span>
                <span
                    className="ml-3 text-[11px] px-2 py-0.5 rounded-full border shrink-0"
                    style={{ borderColor: violet, color: violet }}
                >
          маржа {fmt2(brandBlock.if_sold_profit)} BYN
        </span>
                <span className="ml-auto text-xs text-white/60 whitespace-nowrap">
          {fmt2(brandBlock.qty)} шт • себест {fmt2(brandBlock.inventory_cost)}
        </span>
            </button>

            {open && (
                <div className="px-2 py-2">
                    {/* Горскролл только для таблицы, чтобы карточка не распиралась */}
                    <div className="-mx-2 overflow-x-auto" style={{ WebkitOverflowScrolling: "touch" }}>
                        <table className="w-full min-w-[640px] text-sm font-sans table-fixed">
                            <thead className="text-[11px] uppercase tracking-wide text-white/50">
                            <tr>
                                <th className="text-left pl-4 py-2 w-[48%]">Товар</th>
                                <th className={`text-right py-2 w-[13%] ${NUM}`}>Кол-во</th>
                                <th className={`text-right py-2 w-[13%] ${NUM}`}>Себест.</th>
                                <th className={`text-right py-2 w-[13%] ${NUM}`}>Если продать</th>
                                <th className={`text-right pr-4 py-2 w-[13%] ${NUM}`}>Маржа</th>
                            </tr>
                            </thead>
                            <tbody>
                            {(brandBlock.items || []).map((it, i) => (
                                <tr
                                    key={it.product_id}
                                    className={`${i % 2 === 0 ? "bg-black/20" : "bg-black/10"} hover:bg-black/25 transition-colors`}
                                >
                                    <td className="pl-4 py-2 align-top">
                                        <div className="font-medium break-words" title={it.name}>
                                            {it.name}
                                        </div>
                                        <div className="text-[11px] text-white/40">
                                            ID: {it.product_id}{it.sku ? ` • SKU: ${it.sku}` : ""}
                                        </div>
                                    </td>
                                    <td className={`text-right py-2 align-top ${NUM} whitespace-nowrap`}>{fmt2(it.qty)}</td>
                                    <td className={`text-right py-2 align-top ${NUM} whitespace-nowrap`}>{fmt2(it.inventory_cost)}</td>
                                    <td className={`text-right py-2 align-top ${NUM} whitespace-nowrap`}>{fmt2(it.if_sold_revenue)}</td>
                                    <td className="text-right pr-2 py-2 align-top whitespace-nowrap">
                                        <div className="inline-flex items-center gap-2">
                                            <span className={NUM}>{fmt2(it.if_sold_profit)}</span>
                                            <button
                                                onClick={() => onDetails(it)}
                                                className="h-7 w-7 rounded-lg border grid place-items-center opacity-80 hover:opacity-100 shrink-0"
                                                style={{ borderColor: violet }}
                                                title="Подробнее"
                                            >
                                                ⓘ
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Итоги бренда — разрешаем перенос и не даём распирать карточку */}
                    <div
                        className="mt-2 text-xs px-4 py-2 rounded-b-2xl flex gap-4 flex-wrap border font-sans"
                        style={{ borderColor: `${violet}33`, background: "linear-gradient(180deg, rgba(255,255,255,0.02), rgba(255,255,255,0))" }}
                    >
                        <span className={NUM}>шт: {fmt2(brandBlock.qty)}</span>
                        <span className={NUM}>себест: {fmt2(brandBlock.inventory_cost)} BYN</span>
                        <span className={NUM}>выручка: {fmt2(brandBlock.if_sold_revenue)} BYN</span>
                        <span className={NUM}>маржа: {fmt2(brandBlock.if_sold_profit)} BYN</span>
                    </div>
                </div>
            )}

        </div>
    );
}

/* ====== Category card for MOBILE ====== */
function CategoryMobile({
                            cat,
                            open,
                            onToggle,
                            sortKey,
                            onDetails,
                            expanded,
                            setExpanded,
                        }) {
    const brands = useMemo(() => {
        const base = groupByBrand(cat.items);
        if (sortKey === "brand") return base.sort((a, b) => a.brand.localeCompare(b.brand, "ru"));
        return base.sort((a, b) => (b[sortKey] || 0) - (a[sortKey] || 0));
    }, [cat.items, sortKey]);

    const toggleBrand = (b) => {
        const key = brandKey(cat.category_key, b.brand);
        setExpanded((s) => {
            const n = new Set(s);
            n.has(key) ? n.delete(key) : n.add(key);
            return n;
        });
    };

    return (
        <div className="rounded-2xl border bg-zinc-900/40 mb-3" style={{ borderColor: violet }}>
            <button
                onClick={() => onToggle(cat.category_key)}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-t-2xl bg-black/40"
                style={{ borderBottom: `1px solid ${violet}44` }}
                aria-expanded={open}
            >
                <span className="text-lg">{open ? "▾" : "▸"}</span>
                <span className="font-semibold">{cat.category_title}</span>
                <span className="ml-auto text-xs text-white/70">
          {fmt2(cat.qty)} шт • себест {fmt2(cat.inventory_cost)}
        </span>
            </button>

            {open && (
                <div className="p-2">
                    {brands.map((b) => (
                        <BrandCard
                            key={brandKey(cat.category_key, b.brand)}
                            brandBlock={b}
                            open={expanded.has(brandKey(cat.category_key, b.brand))}
                            onToggle={() => toggleBrand(b)}
                            onDetails={onDetails}
                            compact
                        />
                    ))}

                    <div
                        className="mt-2 rounded-xl bg-black/30 border px-3 py-2 text-xs"
                        style={{ borderColor: `${violet}55` }}
                    >
            <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: "#d9b3ff" }}>
              Итого категории
            </span>
                        <div className="mt-1 grid grid-cols-2 gap-2">
                            <span className={NUM}>шт: {fmt2(cat.qty)}</span>
                            <span className={NUM}>себест: {fmt2(cat.inventory_cost)} BYN</span>
                            <span className={NUM}>выручка: {fmt2(cat.if_sold_revenue)} BYN</span>
                            <span className={NUM}>маржа: {fmt2(cat.if_sold_profit)} BYN</span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

/* ==================== PAGE ==================== */
export default function StockReport() {
    const shopId = useShopId();
    const [rep, setRep] = useState(null);
    const [expanded, setExpanded] = useState(() => new Set());
    const [itemDetails, setItemDetails] = useState(null);
    const [sortKey, setSortKey] = useState("brand");

    useEffect(() => {
        api("/reports/stock").then(setRep).catch(() => setRep(null));
        setExpanded(new Set());
        setItemDetails(null);
    }, [shopId]);

    const toggle = (key) =>
        setExpanded((s) => {
            const n = new Set(s);
            n.has(key) ? n.delete(key) : n.add(key);
            return n;
        });

    const expandAll = () => {
        const n = new Set();
        for (const c of rep?.by_category || []) n.add(c.category_key);
        setExpanded(n);
    };
    const collapseAll = () => setExpanded(new Set());

    const sortBrands = (arr) => {
        if (sortKey === "brand") return [...arr].sort((a, b) => a.brand.localeCompare(b.brand, "ru"));
        return [...arr].sort((a, b) => (b[sortKey] || 0) - (a[sortKey] || 0));
    };

    return (
        <div className="font-sans">
            {/* ===== Summary cards ===== */}
            <div className="grid md:grid-cols-3 gap-4">
                <Card>
                    <h3 className="font-semibold mb-2">Сводка остатков</h3>
                    <p className="text-white/70">
                        Категорий с остатком: <b>{rep?.categories_count || 0}</b>
                    </p>
                    <p className="text-white/70">
                        Товарных позиций: <b>{rep?.positions_count || 0}</b>
                    </p>
                    <p className="mt-1 text-lg font-bold">
                        Себестоимость запасов: {fmt2(rep?.total_inventory_cost)} BYN
                    </p>
                    <p className="text-white/70 mt-1">
                        Если всё продать: {fmt2(rep?.total_if_sold_revenue)} BYN, маржа{" "}
                        {fmt2(rep?.total_if_sold_profit)} BYN
                    </p>
                </Card>
            </div>

            {/* ===== Controls: desktop ===== */}
            <div className="hidden md:flex items-center gap-2 mt-4">
                <button
                    onClick={expandAll}
                    className="px-3 py-1.5 rounded-lg border hover:bg-black/30"
                    style={{ borderColor: violet }}
                >
                    Раскрыть всё
                </button>
                <button
                    onClick={collapseAll}
                    className="px-3 py-1.5 rounded-lg border hover:bg-black/30"
                    style={{ borderColor: violet }}
                >
                    Свернуть всё
                </button>

                <div className="ml-auto flex items-center gap-2">
                    <label className="text-sm text-white/60">Сортировать бренды по:</label>
                    <select
                        className="bg-zinc-900/60 border rounded-lg px-2 py-1 text-sm"
                        style={{ borderColor: violet }}
                        value={sortKey}
                        onChange={(e) => setSortKey(e.target.value)}
                    >
                        <option value="brand">Алфавиту</option>
                        <option value="qty">Остатку</option>
                        <option value="if_sold_profit">Марже</option>
                        <option value="if_sold_revenue">Выручке</option>
                    </select>
                </div>
            </div>

            {/* ===== Controls: mobile ===== */}
            <div className="md:hidden mt-3 grid grid-cols-2 gap-2">
                <button
                    onClick={expandAll}
                    className="px-3 py-2 rounded-xl border text-sm"
                    style={{ borderColor: violet }}
                >
                    Раскрыть всё
                </button>
                <button
                    onClick={collapseAll}
                    className="px-3 py-2 rounded-xl border text-sm"
                    style={{ borderColor: violet }}
                >
                    Свернуть всё
                </button>
                <div className="col-span-2">
                    <label className="text-xs text-white/60">Сортировать бренды по</label>
                    <select
                        className="mt-1 w-full bg-zinc-900/60 border rounded-xl px-3 py-2 text-sm"
                        style={{ borderColor: violet }}
                        value={sortKey}
                        onChange={(e) => setSortKey(e.target.value)}
                    >
                        <option value="brand">Алфавиту</option>
                        <option value="qty">Остатку</option>
                        <option value="if_sold_profit">Марже</option>
                        <option value="if_sold_revenue">Выручке</option>
                    </select>
                </div>
            </div>

            {/* ===== Desktop table ===== */}
            <div
                className="hidden md:block mt-3 overflow-auto rounded-xl border bg-zinc-900/40"
                style={{ borderColor: violet }}
            >
                <table className="min-w-full text-sm font-sans">
                    <thead className="bg-zinc-900/70 sticky top-0 z-10 backdrop-blur">
                    <tr>
                        <th className="text-left p-3 w-10"></th>
                        <th className="text-left p-3">Категория / Бренды</th>
                        <th className={`text-right p-3 ${NUM}`}>Кол-во, шт</th>
                        <th className={`text-right p-3 ${NUM}`}>Себестоимость</th>
                        <th className={`text-right p-3 ${NUM}`}>Если продать</th>
                        <th className={`text-right p-3 ${NUM}`}>Потенц. маржа</th>
                    </tr>
                    </thead>
                    <tbody>
                    {(rep?.by_category || []).map((c) => {
                        const catOpen = expanded.has(c.category_key);
                        const brands = sortBrands(groupByBrand(c.items));
                        return (
                            <Fragment key={c.category_key}>
                                <tr className="border-t border-zinc-800 bg-zinc-900/30">
                                    <td className="p-3">
                                        <button
                                            onClick={() => toggle(c.category_key)}
                                            className="px-2 py-1 rounded-lg border hover:bg-black/40"
                                            style={{ borderColor: violet }}
                                        >
                                            {catOpen ? "▾" : "▸"}
                                        </button>
                                    </td>
                                    <td className="p-3 font-semibold">{c.category_title}</td>
                                    <td className={`p-3 text-right ${NUM}`}>{fmt2(c.qty)}</td>
                                    <td className={`p-3 text-right ${NUM}`}>{fmt2(c.inventory_cost)}</td>
                                    <td className={`p-3 text-right ${NUM}`}>{fmt2(c.if_sold_revenue)}</td>
                                    <td className={`p-3 text-right ${NUM}`}>{fmt2(c.if_sold_profit)}</td>
                                </tr>

                                {catOpen && (
                                    <tr>
                                        <td colSpan={6} className="p-3">
                                            <div className="pl-2 border-l" style={{ borderColor: violet }}>
                                                {brands.map((b) => {
                                                    const key = brandKey(c.category_key, b.brand);
                                                    const open = expanded.has(key);
                                                    return (
                                                        <BrandCard
                                                            key={key}
                                                            brandBlock={b}
                                                            open={open}
                                                            onToggle={() => toggle(key)}
                                                            onDetails={(it) => setItemDetails(it)}
                                                        />
                                                    );
                                                })}

                                                <div
                                                    className="mt-3 rounded-xl bg-zinc-900/40 border px-4 py-2 font-sans"
                                                    style={{ borderColor: `${violet}55` }}
                                                >
                            <span
                                className="text-[11px] font-semibold tracking-wide uppercase"
                                style={{
                                    color: "#d9b3ff",
                                    textShadow: "0 0 8px rgba(176,38,255,0.35)",
                                }}
                            >
                              Итого категории
                            </span>
                                                    <div className="mt-1 grid grid-cols-4 gap-4 text-xs">
                                                        <span className={NUM}> шт: {fmt2(c.qty)}</span>
                                                        <span className={NUM}> себест: {fmt2(c.inventory_cost)} BYN</span>
                                                        <span className={NUM}> выручка: {fmt2(c.if_sold_revenue)} BYN</span>
                                                        <span className={NUM}> маржа: {fmt2(c.if_sold_profit)} BYN</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </Fragment>
                        );
                    })}
                    {(!rep || !rep.by_category?.length) && (
                        <tr>
                            <td className="p-4 text-white/60" colSpan={6}>
                                Остатков нет
                            </td>
                        </tr>
                    )}
                    </tbody>
                </table>
            </div>

            {/* ===== Mobile list ===== */}
            <div className="md:hidden mt-3">
                {(rep?.by_category || []).map((c) => (
                    <CategoryMobile
                        key={c.category_key}
                        cat={c}
                        open={expanded.has(c.category_key)}
                        onToggle={toggle}
                        sortKey={sortKey}
                        onDetails={(it) => setItemDetails(it)}
                        expanded={expanded}
                        setExpanded={setExpanded}
                    />
                ))}
                {(!rep || !rep.by_category?.length) && (
                    <div
                        className="rounded-xl border bg-zinc-900/40 p-3 text-white/60"
                        style={{ borderColor: violet }}
                    >
                        Остатков нет
                    </div>
                )}
            </div>

            {itemDetails && <DetailsModal item={itemDetails} onClose={() => setItemDetails(null)} />}
        </div>
    );
}

/* ===== Details modal ===== */
function DetailsModal({ item, onClose }) {
    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-4" role="dialog" aria-modal="true">
            <div className="absolute inset-0 bg-black/60" onClick={onClose} />
            <div
                className="relative w-full max-w-[680px] max-h-[90vh] rounded-xl border bg-zinc-900 text-white flex flex-col"
                style={{ borderColor: violet }}
            >
                <div
                    className="flex items-center gap-3 px-5 py-3 border-b bg-zinc-900/95 backdrop-blur"
                    style={{ borderColor: violet }}
                >
                    <h3 className="text-lg font-semibold truncate">{item.name}</h3>
                    <span className="ml-auto text-white/60">ID: {item.product_id}</span>
                    <button
                        onClick={onClose}
                        className="px-3 py-1 rounded-lg border"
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
                    <div className="grid grid-cols-2 gap-3 text-sm font-sans">
                        <Row k="Категория" v={item.category_title || item.category} />
                        <Row k="Бренд" v={getBrandName(item)} />
                        <Row k="SKU" v={item.sku || "—"} />
                        <Row k="Остаток, шт" v={fmt2(item.qty)} />
                        <Row k="Средняя себестоимость, BYN" v={fmt2(item.avg_cost)} />
                        <Row k="Себестоимость запасов, BYN" v={fmt2(item.inventory_cost)} />
                        <Row k="Цена продажи, BYN" v={fmt2(item.price)} />
                        <Row k="Если продать (выручка), BYN" v={fmt2(item.if_sold_revenue)} />
                        <Row k="Потенциальная маржа, BYN" v={fmt2(item.if_sold_profit)} />
                    </div>
                </div>
            </div>
        </div>
    );
}
