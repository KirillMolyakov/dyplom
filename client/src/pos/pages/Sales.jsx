// client/src/pos/pages/Sales.jsx
import { useEffect, useMemo, useState, useCallback } from "react";
import { useAuth } from "../AuthContext.jsx";
import { api } from "../api.js";
import { HelpButton } from "../components/HelpModal.jsx";

const violet = "#b026ff";
const LOYALTY_PERCENT = 10;
const MAX_PROMO_CAP = 40;

/* ====== хелперы ====== */
function calcTotals(sale, loyalty, campaign) {
    const items = sale?.items || [];
    const subtotal = items.reduce((s, it) => s + Number(it.price) * Number(it.qty || 0), 0);

    const discountCard = loyalty
        ? +(subtotal * (Number(loyalty.percent) / 100)).toFixed(2)
        : 0;

    let discountPromo = 0;
    if (campaign?.discount_type && campaign?.discount_value != null) {
        if (campaign.discount_type === "PERCENT") {
            discountPromo = +(subtotal * (Number(campaign.discount_value) / 100)).toFixed(2);
        } else if (campaign.discount_type === "ABS") {
            discountPromo = +Number(campaign.discount_value).toFixed(2);
        }
        const capAbs = +(subtotal * (MAX_PROMO_CAP / 100)).toFixed(2);
        discountPromo = Math.max(0, Math.min(discountPromo, capAbs));
    }

    const total = Math.max(0, +(subtotal - discountCard - discountPromo).toFixed(2));
    return { subtotal, discountCard, discountPromo, total };
}

/* ---------- Универсальная модалка ---------- */
function UiModal({ open, kind = "info", title = "", message = "", onClose, actions }) {
    if (!open) return null;
    const border =
        kind === "success" ? "border-green-500" :
            kind === "warning" ? "border-amber-500" :
                kind === "error"   ? "border-red-500"   :
                    "border-violet-500";
    const glow =
        kind === "success" ? "shadow-green-500/20" :
            kind === "warning" ? "shadow-amber-500/20" :
                kind === "error"   ? "shadow-red-500/20"   :
                    "shadow-violet-500/20";
    const defaultAction = [{ label: "Понятно", onClick: onClose, role: "primary" }];

    return (
        <div className="fixed inset-0 z-50">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
            <div className="absolute inset-0 flex items-end sm:items-center justify-center p-3">
                <div className={`w-full max-w-lg rounded-2xl border ${border} bg-zinc-950 shadow-xl ${glow} p-4 sm:p-5`} role="dialog" aria-modal="true">
                    <div className="flex items-start gap-3 min-w-0">
                        <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                            kind === "success" ? "border-green-500 text-green-400"
                                : kind === "warning" ? "border-amber-500 text-amber-400"
                                    : kind === "error"   ? "border-red-500 text-red-400"
                                        : "border-violet-500 text-violet-300"
                        }`}>{kind === "success" ? "✓" : kind === "error" ? "!" : "i"}</div>

                        <div className="min-w-0 flex-1">
                            {title && <h3 className="text-lg font-semibold">{title}</h3>}
                            {message && <p className="mt-1 text-white/80 whitespace-pre-line break-words">{message}</p>}
                        </div>

                        <button
                            onClick={onClose}
                            className="ml-2 px-2 py-1 rounded-lg border text-white/60 hover:text-white hover:bg-white/5"
                            style={{ borderColor: violet }}
                            aria-label="Закрыть"
                        >×</button>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2 justify-end">
                        {(actions?.length ? actions : defaultAction).map((a, idx) => {
                            const role = a.role || (kind === "error" ? "danger" : kind === "warning" ? "secondary" : "primary");
                            const cls = role === "danger" ? "border-red-500 text-red-300 hover:bg-red-500/10"
                                : role === "secondary" ? "border-white/30 text-white/80 hover:bg-white/5"
                                    : "border-violet-500 text-white hover:bg-violet-500/10";
                            return (
                                <button key={idx} onClick={a.onClick}
                                        className={`px-3 py-2 rounded-xl border ${cls}`}
                                        style={{ borderColor: role === "danger" ? undefined : violet }}>
                                    {a.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
            <div className="h-[env(safe-area-inset-bottom,0)]" />
        </div>
    );
}

/* ---------- Мобильные табы категорий ---------- */
function CatTabsMobile({ catKey, setCatKey, cats }) {
    if (!cats?.length) return null;
    return (
        <div className="sm:hidden -mt-1 mb-2">
            <div className="overflow-x-auto pb-1">
                <div className="flex gap-2 min-w-max pr-1">
                    {cats.map((c) => (
                        <button
                            key={c.key}
                            onClick={() => setCatKey(c.key)}
                            className={`px-3 py-1.5 rounded-2xl border whitespace-nowrap ${catKey === c.key ? "bg-black/60" : "hover:bg-black/40"}`}
                            style={{ borderColor: violet }}
                        >
                            {c.title}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

export default function Sales() {
    const { user } = useAuth();

    /* ---------- модалка ---------- */
    const [modal, setModal] = useState({ open: false, kind: "info", title: "", message: "", actions: null });
    const closeModal = useCallback(() => setModal((m) => ({ ...m, open: false })), []);
    const showModal  = useCallback((opts) => setModal({ open: true, kind: opts.kind || "info", title: opts.title || "", message: opts.message || "", actions: opts.actions || null }), []);

    /* ---------- смена ---------- */
    const [shift, setShift] = useState(null);
    useEffect(() => {
        let alive = true;
        const load = () =>
            api("/shifts/current", { method: "POST", body: {} })
                .then((s) => alive && setShift(s || null));
        load();
        const onFocus = () => load();
        window.addEventListener("focus", onFocus);
        return () => { alive = false; window.removeEventListener("focus", onFocus); };
    }, []);

    // есть ли уже продажи в этой смене
    const [hasSales, setHasSales] = useState(false);
    useEffect(() => {
        if (!shift?.id) {
            setHasSales(false);
            return;
        }
        api(`/sales?shift_id=${shift.id}&limit=1`)
            .then((rows) => {
                setHasSales(Array.isArray(rows) && rows.length > 0);
            })
            .catch(() => setHasSales(false));
    }, [shift?.id]);

    /* ---------- категории (динамически) ---------- */
    const [cats, setCats] = useState([]);             // [{ key, title, flavor_allowed, active }]
    const [catKey, setCatKey] = useState(null);       // выбранный key

    // гибкая загрузка категорий: сперва /catalog/categories (POST), если нет — /categories (GET)
    async function loadCategories() {
        // попытка №1: /catalog/categories
        try {
            const rows = await api("/catalog/categories", { method: "POST", body: { active: 1 } });
            if (Array.isArray(rows) && rows.length) {
                const mapped = rows
                    .map(r => ({
                        key: r.key || r.id || r.category || String(r).trim(),
                        title: r.title || r.name || r.key,
                        flavor_allowed: !!(r.flavor_allowed || r.flavors_allowed),
                        active: r.active ?? true,
                    }))
                    .filter(x => x.active);
                if (mapped.length) return mapped;
            }
        } catch (e) { /* fallthrough */ }

        // попытка №2: /categories (то, что у тебя в справочнике)
        try {
            const rows = await api("/categories"); // GET
            if (Array.isArray(rows) && rows.length) {
                const mapped = rows
                    .map(r => ({
                        key: r.key || r.category || r.id,
                        title: r.title || r.name || r.key,
                        flavor_allowed: !!r.flavor_allowed,
                        active: r.active ?? true,
                    }))
                    .filter(x => x.active);
                return mapped;
            }
        } catch (e) { /* ignore */ }

        return [];
    }

    useEffect(() => {
        let stop = false;
        (async () => {
            const list = await loadCategories();
            if (stop) return;
            setCats(list);
            // если текущая выбранная категория отсутствует — выберем первую активную
            if (!list.find(c => c.key === catKey)) {
                setCatKey(list[0]?.key || null);
            }
        })();
        return () => { stop = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [shift?.id]); // при открытии смены подтянем категории

    const flavorAllowed = useMemo(
        () => !!cats.find(c => c.key === catKey)?.flavor_allowed,
        [cats, catKey]
    );

    /* ---------- каталог ---------- */
    const [catalogRev, setCatalogRev] = useState(0);
    const [brands, setBrands] = useState([]);
    const [flavors, setFlavors] = useState([]);
    const [products, setProducts] = useState([]);
    const [stockById, setStockById] = useState({});
    const [brandId, setBrandId] = useState("");
    const [flavorId, setFlavorId] = useState("");
    const [miniQuery, setMiniQuery] = useState("");

    /* ---------- чек / платеж ---------- */
    const [sale, setSale] = useState(null);
    const [cash, setCash] = useState("");
    const [card, setCard] = useState("");
    const [loyalty, setLoyalty] = useState(null);
    const [campaign, setCampaign] = useState(null);
    const [activeCamps, setActiveCamps] = useState([]);
    const [campsLoading, setCampsLoading] = useState(false);

    const [drawer, setDrawer] = useState(0);
    useEffect(() => {
        if (!shift?.id) return;
        api("/shifts/summary", { method: "POST", body: { shift_id: shift.id } })
            .then((x) => setDrawer(Number(x?.expectedCash || 0)))
            .catch(() => {});
    }, [shift?.id, sale?.id, catalogRev]);

    /* ---------- загрузчики ---------- */
    async function loadBrands(categoryKey) {
        if (!categoryKey) return [];
        const rows = await api("/catalog/brands", { method: "POST", body: { category: categoryKey } });
        return Array.isArray(rows) ? rows : [];
    }
    async function loadFlavors(brand_id) {
        if (!brand_id) return [];
        const rows = await api("/catalog/flavors", { method: "POST", body: { brand_id: Number(brand_id) } });
        return Array.isArray(rows) ? rows : [];
    }
    async function loadProducts({ category, brandId, flavorId, q, limit }) {
        if (!category) return [];
        const rows = await api("/catalog/products", {
            method: "POST",
            body: {
                category,
                brand_id: brandId ? Number(brandId) : null,
                flavor_id: flavorId ? Number(flavorId) : null,
                q: q || "",
                limit: Number(limit) || 300,
            },
        });
        return Array.isArray(rows) ? rows : [];
    }

    // смена категории
    useEffect(() => {
        setBrandId(""); setFlavorId(""); setMiniQuery("");
        if (catKey) loadBrands(catKey).then(setBrands).catch(console.error);
        else setBrands([]);
    }, [catKey]);

    // смена бренда
    useEffect(() => {
        setFlavorId(""); setMiniQuery("");
        if (brandId && flavorAllowed) loadFlavors(brandId).then(setFlavors).catch(console.error);
        else setFlavors([]);
    }, [brandId, flavorAllowed]);

    // загрузка товаров
    useEffect(() => {
        loadProducts({ category: catKey, brandId, flavorId, q: miniQuery, limit: 300 })
            .then((rows) => {
                setProducts(rows);
                const map = Object.fromEntries(rows.map((p) => [Number(p.id), Number(p.stock || 0)]));
                setStockById(map);
            })
            .catch(console.error);
    }, [catKey, brandId, flavorId, miniQuery, catalogRev]);

    const brandOptions = brands;
    const flavorOptions = flavors;

    /* ---------- начало чека ---------- */
    const startSale = () => {
        if (!shift?.id) {
            showModal({ kind: "warning", title: "Смена закрыта", message: "Сначала откройте смену в разделе «Смены»." });
            return;
        }
        if (!catKey && cats[0]?.key) setCatKey(cats[0].key);
        setSale({ id: Date.now(), shift_id: shift.id, created_by: user?.email || "POS", items: [] });
        setLoyalty(null); setCampaign(null); setCash(""); setCard("");
    };

    const stockOf = (productId) => Number(stockById[Number(productId)] || 0);

    /* ---------- корзина ---------- */
    const add = (p) => {
        if (!sale) return;
        const pid = Number(p.id);
        const inCart = sale?.items.find((x) => x.id === pid)?.qty || 0;
        const left = stockOf(pid) - inCart;
        if (left <= 0) {
            showModal({ kind: "warning", title: "Нет остатка", message: `По товару «${p.name}» недостаточно остатка.` });
            return;
        }
        const next = { ...sale };
        const found = next.items.find((x) => x.id === pid);
        if (found) found.qty = Number(found.qty) + 1;
        else next.items.push({ id: pid, name: p.name, price: Number(p.price) || 0, qty: 1 });
        setSale(next);
        setMiniQuery("");
    };

    const removeItem = (pid) => sale && setSale({ ...sale, items: sale.items.filter((x) => x.id !== pid) });

    const changeQty = (pid, delta) => {
        if (!sale) return;
        const i = sale.items.find((x) => x.id === pid);
        if (!i) return;
        const maxStock = stockOf(pid);
        let qty = Math.max(0, Number(i.qty) + delta);
        if (qty > maxStock) {
            qty = maxStock;
            if (delta > 0) showModal({ kind: "warning", title: "Недостаточно остатка", message: `В наличии: ${maxStock}.` });
        }
        const next = { ...sale };
        const idx = next.items.findIndex((x) => x.id === pid);
        if (qty <= 0) next.items.splice(idx, 1);
        else next.items[idx] = { ...next.items[idx], qty };
        setSale(next);
    };

    const totals = calcTotals(sale, loyalty, campaign);

    const onPayFull = (method) => {
        if (method === "CASH") { setCash(String(totals.total)); setCard("0"); }
        else { setCard(String(totals.total)); setCash("0"); }
    };

    const payState = useMemo(() => {
        const total = totals.total;
        const cardAmt = Math.max(0, Number(card) || 0);
        const needCash = Math.max(0, total - cardAmt);
        const cashGiven = Math.max(0, Number(cash) || 0);
        const change = Math.max(0, cashGiven - needCash);
        const tooMuchCard = cardAmt > total + 1e-9;
        const notEnoughGiven = cashGiven + 1e-9 < needCash;
        const notEnoughDrawer = change > drawer + 1e-9;
        const disabled = sale?.items?.length === 0 || tooMuchCard || notEnoughGiven || notEnoughDrawer;
        return { total, cardAmt, needCash, cashGiven, change, tooMuchCard, notEnoughGiven, notEnoughDrawer, disabled };
    }, [totals.total, card, cash, drawer, sale?.items?.length]);

    const resetAfterCharge = useCallback((serverTotals, change, promoNote) => {
        setSale(null); setCash(""); setCard(""); setMiniQuery(""); setLoyalty(null); setCampaign(null);
        setCatalogRev((r) => r + 1);
        const promoMsg = promoNote ? `\n${promoNote}` : "";
        showModal({
            kind: "success",
            title: "Чек проведён",
            message: `Оплата принята.\nИтог по серверу: ${Number(serverTotals?.total || 0).toFixed(2)} BYN${promoMsg}${change > 0 ? `\nСдача: ${change.toFixed(2)} BYN` : ""}`
        });
    }, [showModal]);

    const onCharge = async () => {
        if (!sale || sale.items.length === 0) {
            showModal({ kind: "error", title: "Чек пустой", message: "Добавьте товары перед оплатой." });
            return;
        }
        if (payState.tooMuchCard) {
            showModal({ kind: "error", title: "Неверная сумма по карте", message: "Сумма по карте не может превышать сумму к оплате." });
            return;
        }
        if (payState.notEnoughGiven) {
            showModal({ kind: "error", title: "Недостаточно наличных", message: `Нужно минимум ${payState.needCash.toFixed(2)} BYN.` });
            return;
        }
        if (payState.notEnoughDrawer) {
            showModal({ kind: "error", title: "Не хватает наличности для сдачи", message: `Нужно выдать: ${payState.change.toFixed(2)} BYN\nВ кассе сейчас: ${drawer.toFixed(2)} BYN` });
            return;
        }

        const payload = {
            shift_id: shift.id,
            created_by: user?.email || "POS",
            items: sale.items.map((it) => ({
                product_id: Number(it.id),
                name: it.name,
                qty: Number(it.qty) || 0,
                price: Number(it.price) || 0,
                discount_abs: 0,
            })),
            payments: [
                ...(payState.cardAmt > 0 ? [{ method: "CARD", amount: payState.cardAmt }] : []),
                ...(payState.cashGiven  > 0 ? [{ method: "CASH", amount: payState.cashGiven }] : []),
            ],
            loyalty_card_number: loyalty?.number ?? null,
            promo: campaign ? { campaign_id: campaign.id } : null,
        };

        try {
            const resp = await api("/sales/charge", { method: "POST", body: payload });
            const totalsFromServer = resp?.totals || null;
            const promoResp = resp?.promo || null;
            const promoNote = promoResp
                ? (promoResp.applied
                    ? "Акция применена."
                    : `Акция не применена${promoResp.reason ? ` (${promoResp.reason})` : ""}.`)
                : "";
            resetAfterCharge(totalsFromServer, Number(resp?.change_abs || 0), promoNote);
        } catch (e) {
            showModal({ kind: "error", title: "Ошибка проведения", message: e?.message || "Не удалось провести чек." });
        }
    };

    /* ---------- раскрытие фильтров и оплата на мобиле ---------- */
    const [filtersOpen, setFiltersOpen] = useState(true);
    useEffect(() => { try { if (window.innerWidth < 640) setFiltersOpen(false); } catch {} }, []);
    const [mobilePayOpen, setMobilePayOpen] = useState(false);
    const mobileListMaxH = filtersOpen ? "max-h-[42svh]" : "max-h-[70svh]";

    if (!shift) {
        return (
            <div className="p-4 sm:p-6 text-white">
                <h1 className="text-xl sm:text-2xl font-bold mb-2">Продажа</h1>
                <p className="text-white/80">Смена закрыта. Откройте смену в разделе «Смены».</p>
            </div>
        );
    }

    return (
        <div className="p-3 sm:p-6 text-white pb-[calc(env(safe-area-inset-bottom,0)+76px)] lg:pb-6 min-h-[100svh] flex flex-col overflow-x-hidden max-w-screen">
            <UiModal
                open={modal.open}
                kind={modal.kind}
                title={modal.title}
                message={modal.message}
                actions={modal.actions}
                onClose={closeModal}
            />

            {/* Заголовок + кнопка нового чека */}
            <div className="mb-3 sm:mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
                    Продажа <HelpButton scope="SALES" />
                </h1>

                {/*<button*/}
                {/*    onClick={startSale}*/}
                {/*    className={`*/}
                {/*        w-full sm:w-auto px-4 py-2 rounded-2xl border text-sm sm:text-base font-semibold*/}
                {/*        flex items-center justify-center gap-2*/}
                {/*        hover:bg-violet-500/10 hover:shadow-[0_0_20px_rgba(176,38,255,0.35)]*/}
                {/*        active:scale-[0.98]*/}
                {/*        transition*/}
                {/*        ${sale ? "opacity-80" : ""}*/}
                {/*    `}*/}
                {/*    style={{ borderColor: violet }}*/}
                {/*>*/}
                {/*    /!*<span className="inline-block w-2 h-2 rounded-full bg-violet-400 shadow-[0_0_8px_rgba(176,38,255,0.9)]" />*!/*/}
                {/*    /!*Новый чек*!/*/}
                {/*</button>*/}
            </div>

            {/* Если чека нет — красивая заглушка по центру */}
            {!sale && (
                <div className="flex-1 flex items-center justify-center">
                    <div
                        className="
                            w-full max-w-2xl px-4 sm:px-6 py-6 sm:py-8
                            rounded-3xl border bg-gradient-to-br
                            from-zinc-950/95 via-zinc-900/95 to-black/95
                            border-violet-500/70
                            shadow-[0_0_40px_rgba(176,38,255,0.22)]
                        "
                    >
                        <div className="flex items-start gap-3">
                            <div
                                className="
                                    w-10 h-10 sm:w-11 sm:h-11
                                    rounded-2xl border border-violet-400
                                    flex items-center justify-center
                                    text-violet-300 text-2xl
                                "
                            >
                                😎
                            </div>
                            <div className="space-y-2 sm:space-y-3">
                                <h2 className="text-lg sm:text-2xl font-semibold">
                                    {hasSales
                                        ? "Продолжим продажи?"
                                        : "Готовы пробить первый чек?"}
                                </h2>

                                <p className="text-sm sm:text-base text-white/70 leading-relaxed">
                                    {hasSales
                                        ? "Нажмите «Новый чек», чтобы оформить следующую продажу. Каталог, остатки, карта клиента и акции уже настроены."
                                        : "Нажмите «Новый чек», чтобы открыть каталог, добавить товары и провести первую продажу в эту смену. Остатки, карта клиента и акции подтянутся автоматически."}
                                </p>

                                <ul className="text-xs sm:text-sm text-white/55 space-y-1.5">
                                    <li>• Выберите категорию, бренд и вкус — позиции добавляются в один клик.</li>
                                    <li>• Система не даст продать больше, чем есть на остатке.</li>
                                    <li>• Итоги, скидки и способы оплаты — в правом блоке, всегда под рукой.</li>
                                </ul>

                                <button
                                    onClick={startSale}
                                    className="
                                        mt-3 inline-flex items-center justify-center
                                        px-4 sm:px-5 py-2.5 rounded-2xl border
                                        border-violet-400 bg-violet-500/10
                                        text-sm sm:text-base font-semibold text-violet-100
                                        hover:bg-violet-500/20
                                        hover:shadow-[0_0_26px_rgba(176,38,255,0.45)]
                                        active:scale-[0.98]
                                        transition
                                    "
                                >
                                    Начать новый чек
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}


            {/* Основной интерфейс — только когда чек уже начат */}
            {sale && (
                <>
                    {/* мобильные табы категорий */}
                    <CatTabsMobile catKey={catKey} setCatKey={setCatKey} cats={cats} />

                    <div className="grid lg:grid-cols-3 gap-3 sm:gap-5 min-h-0">
                        {/* левая часть: фильтры + каталог + корзина */}
                        <div className="lg:col-span-2 space-y-3 sm:space-y-4 flex flex-col min-h-0 min-w-0">
                            {/* показать/скрыть фильтры (мобайл) */}
                            <div className="sm:hidden -mt-1">
                                <button
                                    onClick={() => setFiltersOpen((x) => !x)}
                                    className="w-full px-3 py-2.5 rounded-xl border flex items-center justify-between"
                                    style={{ borderColor: violet }}
                                >
                                    <span className="font-medium">Фильтры каталога</span>
                                    <span className="text-white/60">
                                        {filtersOpen ? "Скрыть ▴" : "Показать ▾"}
                                    </span>
                                </button>
                            </div>

                            {/* фильтры + список товаров */}
                            <div
                                className={`
                                    p-2 sm:p-4 rounded-xl border bg-zinc-900/40 min-h-0
                                    ${!filtersOpen ? "hidden sm:block" : ""}
                                `}
                                style={{ borderColor: violet }}
                            >
                                {/* десктопные табы категорий */}
                                <div className="overflow-x-auto pb-1 px-1">
                                    <div className="flex gap-2 flex-wrap justify-center sm:justify-start">
                                        {cats.map((c) => (
                                            <button
                                                key={c.key}
                                                onClick={() => setCatKey(c.key)}
                                                className={`
                                                    px-3 py-1.5 rounded-2xl border whitespace-nowrap
                                                    ${catKey === c.key
                                                    ? "bg-black/70 text-violet-200 shadow-[0_0_12px_rgba(176,38,255,0.35)]"
                                                    : "hover:bg-black/40 text-white/85"}
                                                `}
                                                style={{ borderColor: violet }}
                                            >
                                                {c.title}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* селекты */}
                                <div className="mt-2 sm:mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <div className="min-w-0">
                                        <label className="text-xs sm:text-sm text-white/70">
                                            Бренд
                                        </label>
                                        <select
                                            value={brandId}
                                            onChange={(e) => setBrandId(e.target.value)}
                                            className="mt-1 w-full h-11 px-3 rounded bg-black/60 border text-white"
                                            style={{ borderColor: violet }}
                                            disabled={!catKey}
                                        >
                                            <option value="">
                                                {catKey
                                                    ? "— выберите бренд —"
                                                    : "— выберите категорию —"}
                                            </option>
                                            {brandOptions.map((b) => (
                                                <option key={b.id} value={b.id}>
                                                    {b.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    {flavorAllowed && (
                                        <div className="min-w-0">
                                            <label className="text-xs sm:text-sm text-white/70">
                                                Вкус
                                            </label>
                                            <select
                                                disabled={!Number(brandId)}
                                                value={flavorId}
                                                onChange={(e) => setFlavorId(e.target.value)}
                                                className="mt-1 w-full h-11 px-3 rounded bg-black/60 border text-white disabled:opacity-60"
                                                style={{ borderColor: violet }}
                                            >
                                                <option value="">
                                                    {Number(brandId)
                                                        ? "— все вкусы —"
                                                        : "— выберите бренд —"}
                                                </option>
                                                {flavorOptions.map((f) => (
                                                    <option key={f.id} value={f.id}>
                                                        {f.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    )}
                                </div>

                                {/* поиск */}
                                <div className="mt-3">
                                    <input
                                        type="search"
                                        value={miniQuery}
                                        onChange={(e) => setMiniQuery(e.target.value)}
                                        placeholder="Поиск (название / SKU)…"
                                        className="w-full h-11 px-3 rounded bg-black/60 border text-white placeholder-white/40"
                                        style={{ borderColor: violet }}
                                        disabled={!catKey}
                                    />
                                </div>

                                {/* список товаров */}
                                <div
                                    className={`
                                        mt-3 ${mobileListMaxH}
                                        lg:max-h-[420px]
                                        overflow-y-auto space-y-2 pr-0.5
                                    `}
                                >
                                    {!catKey && (
                                        <p className="text-white/60">
                                            Выберите категорию, чтобы увидеть товары.
                                        </p>
                                    )}

                                    {catKey &&
                                        products.map((p) => {
                                            const pid = Number(p.id);
                                            const inCart =
                                                sale.items.find((x) => x.id === pid)?.qty || 0;
                                            const leftAll = stockOf(pid);
                                            const leftForAdd = Math.max(
                                                0,
                                                leftAll - inCart
                                            );
                                            const canAdd = leftForAdd > 0;
                                            return (
                                                <button
                                                    key={p.key ?? pid}
                                                    onClick={() => add(p)}
                                                    disabled={!canAdd}
                                                    className={`
                                                        w-full text-left px-3 py-3 rounded-xl border
                                                        hover:bg-black/40
                                                        ${
                                                        !canAdd
                                                            ? "opacity-60 cursor-not-allowed"
                                                            : ""
                                                    }
                                                    `}
                                                    style={{ borderColor: violet }}
                                                    title={
                                                        !canAdd
                                                            ? "Нет остатка"
                                                            : undefined
                                                    }
                                                >
                                                    <div className="flex items-center justify-between gap-3">
                                                        <div className="min-w-0">
                                                            <div className="truncate">
                                                                {p.name}
                                                            </div>
                                                            <div className="text-white/50 text-xs">
                                                                {p.sku
                                                                    ? `SKU: ${p.sku} • `
                                                                    : ""}
                                                                Остаток:{" "}
                                                                {leftForAdd}
                                                            </div>
                                                        </div>
                                                        <div className="text-white/90 font-medium whitespace-nowrap">
                                                            {Number(
                                                                p.price
                                                            ).toFixed(2)}{" "}
                                                            BYN
                                                        </div>
                                                    </div>
                                                </button>
                                            );
                                        })}

                                    {catKey && products.length === 0 && (
                                        <p className="text-white/60">
                                            {brandOptions.length === 0
                                                ? "В этой категории ещё нет товаров."
                                                : Number(brandId)
                                                    ? "Нет товаров под выбранные фильтры."
                                                    : "Выберите бренд, чтобы увидеть товары."}
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* Корзина — моб. Карточки */}
                            <div className="md:hidden space-y-2">
                                {sale.items.map((it) => {
                                    const base =
                                        Number(it.price) * Number(it.qty);
                                    const out =
                                        it.qty >= stockOf(it.id);
                                    return (
                                        <div
                                            key={it.id}
                                            className="p-3 rounded-xl border bg-zinc-900/40"
                                            style={{ borderColor: violet }}
                                        >
                                            <div className="flex items-start gap-3 min-w-0">
                                                <div className="min-w-0 flex-1">
                                                    <div className="font-medium truncate">
                                                        {it.name}
                                                    </div>
                                                    <div className="text-xs text-white/60">
                                                        {Number(
                                                            it.price
                                                        ).toFixed(2)}{" "}
                                                        × {it.qty} ={" "}
                                                        <b>
                                                            {base.toFixed(2)}{" "}
                                                            BYN
                                                        </b>
                                                    </div>
                                                </div>
                                                <button
                                                    onClick={() =>
                                                        removeItem(it.id)
                                                    }
                                                    className="shrink-0 px-2 py-1.5 rounded-lg border border-red-500 text-red-300"
                                                >
                                                    Удалить
                                                </button>
                                            </div>
                                            <div className="mt-2 flex items-center gap-2">
                                                <button
                                                    onClick={() =>
                                                        changeQty(
                                                            it.id,
                                                            -1
                                                        )
                                                    }
                                                    className="w-10 h-10 rounded-lg border text-lg"
                                                    style={{
                                                        borderColor: violet,
                                                    }}
                                                    aria-label="Уменьшить"
                                                >
                                                    –
                                                </button>
                                                <div className="px-2 min-w-[2ch] text-center">
                                                    {it.qty}
                                                </div>
                                                <button
                                                    onClick={() =>
                                                        changeQty(
                                                            it.id,
                                                            +1
                                                        )
                                                    }
                                                    disabled={out}
                                                    className={`
                                                        w-10 h-10 rounded-lg border text-lg
                                                        ${
                                                        out
                                                            ? "opacity-50 cursor-not-allowed"
                                                            : ""
                                                    }
                                                    `}
                                                    style={{
                                                        borderColor: violet,
                                                    }}
                                                    aria-label="Увеличить"
                                                    title={
                                                        out
                                                            ? "Нет остатка"
                                                            : undefined
                                                    }
                                                >
                                                    +
                                                </button>
                                                <div className="ml-auto text-sm text-white/50">
                                                    Остаток:{" "}
                                                    {Math.max(
                                                        0,
                                                        stockOf(it.id) -
                                                        it.qty
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                                {sale.items.length === 0 && (
                                    <div
                                        className="p-3 rounded-xl border bg-zinc-900/30 text-white/60"
                                        style={{ borderColor: violet }}
                                    >
                                        Добавьте товары в чек
                                    </div>
                                )}
                            </div>

                            {/* корзина — таблица (≥ md) */}
                            <div
                                className="hidden md:block rounded-xl border"
                                style={{ borderColor: violet }}
                            >
                                <div className="overflow-x-auto">
                                    <table className="min-w-[720px] w-full text-sm">
                                        <thead className="bg-zinc-900/60">
                                        <tr>
                                            <th className="text-left p-3">
                                                Товар
                                            </th>
                                            <th className="text-right p-3">
                                                Цена
                                            </th>
                                            <th className="text-center p-3">
                                                Кол-во
                                            </th>
                                            <th className="text-right p-3">
                                                Итого
                                            </th>
                                            <th className="text-left p-3">
                                                Действия
                                            </th>
                                        </tr>
                                        </thead>
                                        <tbody>
                                        {sale.items.map((it) => {
                                            const base =
                                                Number(it.price) *
                                                Number(it.qty);
                                            return (
                                                <tr
                                                    key={it.id}
                                                    className="border-t border-zinc-800"
                                                >
                                                    <td className="p-3 break-words">
                                                        {it.name}
                                                    </td>
                                                    <td className="p-3 text-right whitespace-nowrap">
                                                        {Number(
                                                            it.price
                                                        ).toFixed(2)}
                                                    </td>
                                                    <td className="p-3 text-center">
                                                        <div className="inline-flex items-center gap-2">
                                                            <button
                                                                onClick={() =>
                                                                    changeQty(
                                                                        it.id,
                                                                        -1
                                                                    )
                                                                }
                                                                className="px-2 py-1 rounded border"
                                                                style={{
                                                                    borderColor:
                                                                    violet,
                                                                }}
                                                            >
                                                                –
                                                            </button>
                                                            <span>
                                                                    {it.qty}
                                                                </span>
                                                            <button
                                                                onClick={() =>
                                                                    changeQty(
                                                                        it.id,
                                                                        +1
                                                                    )
                                                                }
                                                                disabled={
                                                                    it.qty >=
                                                                    stockOf(
                                                                        it.id
                                                                    )
                                                                }
                                                                className={`
                                                                        px-2 py-1 rounded border
                                                                        ${
                                                                    it.qty >=
                                                                    stockOf(
                                                                        it.id
                                                                    )
                                                                        ? "opacity-60 cursor-not-allowed"
                                                                        : ""
                                                                }
                                                                    `}
                                                                style={{
                                                                    borderColor:
                                                                    violet,
                                                                }}
                                                                title={
                                                                    it.qty >=
                                                                    stockOf(
                                                                        it.id
                                                                    )
                                                                        ? "Нет остатка"
                                                                        : undefined
                                                                }
                                                            >
                                                                +
                                                            </button>
                                                        </div>
                                                    </td>
                                                    <td className="p-3 text-right whitespace-nowrap">
                                                        {base.toFixed(2)}
                                                    </td>
                                                    <td className="p-3">
                                                        <div className="flex flex-wrap gap-2">
                                                            <button
                                                                onClick={() =>
                                                                    removeItem(
                                                                        it.id
                                                                    )
                                                                }
                                                                className="px-2 py-1 rounded border border-red-500 text-red-300"
                                                            >
                                                                Удалить
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {sale.items.length === 0 && (
                                            <tr>
                                                <td
                                                    className="p-4 text-white/60"
                                                    colSpan={5}
                                                >
                                                    Добавьте товары в чек
                                                </td>
                                            </tr>
                                        )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>

                        {/* правая колонка */}
                        <div className="lg:col-span-1 space-y-3 sm:space-y-4 lg:sticky lg:top-4">
                            <LoyaltyCardPanel
                                loyalty={loyalty}
                                setLoyalty={setLoyalty}
                                showModal={showModal}
                            />
                            <CampaignPanel
                                campaign={campaign}
                                setCampaign={setCampaign}
                                activeCamps={activeCamps}
                                setActiveCamps={setActiveCamps}
                                loading={campsLoading}
                                setLoading={setCampsLoading}
                            />
                            <div className="hidden lg:block">
                                <TotalsCard
                                    totals={totals}
                                    loyalty={loyalty}
                                    campaign={campaign}
                                    onPayFull={onPayFull}
                                    cash={cash}
                                    setCash={setCash}
                                    card={card}
                                    setCard={setCard}
                                    onCharge={onCharge}
                                    drawer={drawer}
                                    payState={payState}
                                />
                            </div>
                        </div>
                    </div>

                    {/* мобильный липкий бар */}
                    <MobileStickyBar
                        total={totals.total}
                        onCharge={onCharge}
                        onCashFull={() => onPayFull("CASH")}
                        onCardFull={() => onPayFull("CARD")}
                        openPaySheet={() => setMobilePayOpen(true)}
                        disabled={payState.disabled}
                    />

                    {/* нижний шит частичной оплаты */}
                    <MobilePaySheet
                        open={mobilePayOpen}
                        onClose={() => setMobilePayOpen(false)}
                        totals={totals}
                        drawer={drawer}
                        cash={cash}
                        setCash={setCash}
                        card={card}
                        setCard={setCard}
                        onPayFull={onPayFull}
                    />
                </>
            )}
        </div>
    );

}

/* ---------- Карта постоянного клиента ---------- */
function LoyaltyCardModal({ open, onClose, onApply }) {
    const [num, setNum] = useState("");
    useEffect(() => { if (!open) setNum(""); }, [open]);
    if (!open) return null;

    return (
        <div className="fixed inset-0 z-50">
            <div className="absolute inset-0 bg-black/60" onClick={onClose} />
            {/* mobile sheet */}
            <div className="sm:hidden absolute left-0 right-0 bottom-0 rounded-t-2xl border bg-zinc-950 p-4 max-w-screen overflow-x-hidden" style={{ borderColor: violet }}>
                <div className="mx-auto max-w-xl">
                    <div className="flex items-center gap-2">
                        <h3 className="text-lg font-semibold">Карта постоянного клиента</h3>
                        <button onClick={onClose} className="ml-auto px-3 py-1 rounded-lg border" style={{ borderColor: violet }}>
                            Закрыть
                        </button>
                    </div>
                    <div className="mt-3 space-y-3">
                        <div>
                            <label className="text-sm text-white/70">Номер карты</label>
                            <input
                                autoFocus
                                inputMode="numeric"
                                type="number"
                                placeholder="Введите номер…"
                                value={num}
                                onChange={(e) => setNum(e.target.value)}
                                className="mt-1 w-full px-3 py-3 rounded-xl bg-black/60 border text-white"
                                style={{ borderColor: violet }}
                            />
                        </div>
                        <div className="flex gap-2">
                            <button onClick={() => onApply?.(num)} className="flex-1 px-4 py-3 rounded-xl border font-semibold" style={{ borderColor: violet }}>
                                Применить
                            </button>
                            <button onClick={onClose} className="px-4 py-3 rounded-xl border" style={{ borderColor: violet }}>
                                Отмена
                            </button>
                        </div>
                        <p className="text-white/60 text-xs">Скидка будет рассчитана после проверки номера.</p>
                    </div>
                    <div className="h-[env(safe-area-inset-bottom,0)]" />
                </div>
            </div>

            {/* desktop dialog */}
            <div className="hidden sm:flex absolute inset-0 items-center justify-center p-3">
                <div className="w-full max-w-lg rounded-2xl border bg-zinc-950 p-5 shadow-xl" style={{ borderColor: violet }}>
                    <div className="flex items-center gap-2">
                        <h3 className="text-lg font-semibold">Карта постоянного клиента</h3>
                        <button onClick={onClose} className="ml-auto px-3 py-1 rounded-lg border" style={{ borderColor: violet }}>
                            Закрыть
                        </button>
                    </div>
                    <div className="mt-3 space-y-3">
                        <div>
                            <label className="text-sm text-white/70">Номер карты</label>
                            <input
                                autoFocus
                                inputMode="numeric"
                                type="number"
                                placeholder="Введите номер…"
                                value={num}
                                onChange={(e) => setNum(e.target.value)}
                                className="mt-1 w-full px-3 py-3 rounded-xl bg-black/60 border text-white"
                                style={{ borderColor: violet }}
                            />
                        </div>
                        <div className="flex gap-2 justify-end">
                            <button onClick={onClose} className="px-4 py-2 rounded-xl border" style={{ borderColor: violet }}>
                                Отмена
                            </button>
                            <button onClick={() => onApply?.(num)} className="px-4 py-2 rounded-xl border font-semibold" style={{ borderColor: violet }}>
                                Применить
                            </button>
                        </div>
                        <p className="text-white/60 text-xs">Скидка будет рассчитана после проверки номера.</p>
                    </div>
                </div>
            </div>
        </div>
    );
}

function LoyaltyCardPanel({ loyalty, setLoyalty, showModal }) {
    const [open, setOpen] = useState(false);
    const handleApply = async (num) => {
        const n = Number(num);
        if (!Number.isInteger(n) || n <= 0) {
            showModal?.({ kind: "warning", title: "Некорректный номер", message: "Введите номер карты — целое число больше 0." });
            return false;
        }
        try {
            const data = await api("/loyalty/cards/get", { method: "POST", body: { number: n } });
            const percent = Number(data.discount_percent) || LOYALTY_PERCENT;
            setLoyalty({ number: n, percent });
            return true;
        } catch (e) {
            showModal?.({ kind: "error", title: "Карта не найдена", message: e?.message || "Карта не найдена или неактивна." });
            return false;
        }
    };

    return (
        <div className="p-3 sm:p-4 rounded-xl border bg-zinc-900/40" style={{ borderColor: violet }}>
            <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
                <h3 className="text-base sm:text-lg font-semibold truncate">Карта постоянного клиента</h3>
                {loyalty ? (
                    <span className="inline-flex items-center gap-2 text-sm px-2 py-1 rounded-full border shrink-0" style={{ borderColor: violet }}>
            № {loyalty.number} • {loyalty.percent}%
            <button className="ml-1 text-white/60 hover:text-white" onClick={() => setLoyalty(null)} aria-label="Сбросить карту">×</button>
          </span>
                ) : (
                    <button onClick={() => setOpen(true)} className="px-3 py-1 rounded-lg border text-sm sm:text-base whitespace-nowrap hover:bg白/5" style={{ borderColor: violet }}>
                        Ввести номер карты
                    </button>
                )}
            </div>

            {!loyalty && <p className="mt-2 text-white/60 text-sm">Скидка по карте применяется автоматически после проверки номера.</p>}

            <LoyaltyCardModal
                open={open}
                onClose={() => setOpen(false)}
                onApply={async (num) => { const ok = await handleApply(num); if (ok) setOpen(false); }}
            />
        </div>
    );
}

/* ---------- Акции ---------- */
function CampaignPanel({ campaign, setCampaign, activeCamps, setActiveCamps, loading, setLoading }) {
    const [open, setOpen] = useState(false);
    const loadActive = async () => {
        setLoading(true);
        try {
            const rows = await api("/collabs/active", { method: "POST", body: {} });
            setActiveCamps(Array.isArray(rows) ? rows : []);
        } catch {
            setActiveCamps([]);
        } finally {
            setLoading(false);
        }
    };
    useEffect(() => { if (open && activeCamps.length === 0 && !loading) loadActive(); }, [open]); // eslint-disable-line

    return (
        <div className="p-3 sm:p-4 rounded-xl border bg-zinc-900/40" style={{ borderColor: violet }}>
            <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-base sm:text-lg font-semibold truncate">Акция / кампания</h3>
                {campaign ? (
                    <span className="ml-auto inline-flex items-center gap-2 text-sm px-2 py-1 rounded-full border shrink-0" style={{ borderColor: violet }}>
            {campaign.title}
                        <button className="ml-1 text-white/60 hover:text-white" onClick={() => setCampaign(null)}>×</button>
          </span>
                ) : (
                    <button onClick={() => setOpen(true)} className="ml-auto px-3 py-1.5 rounded-xl border shrink-0" style={{ borderColor: violet }}>Выбрать</button>
                )}
            </div>

            {!campaign && <p className="mt-2 text-white/60 text-sm">Можно выбрать активную сегодня кампанию для чека.</p>}

            {open && (
                <div className="fixed inset-0 z-50">
                    <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
                    <div className="absolute inset-0 flex items-center justify-center p-3">
                        <div className="w-full max-w-xl rounded-2xl border bg-zinc-950 p-4" style={{ borderColor: violet }}>
                            <div className="flex items-center gap-2 mb-2">
                                <h3 className="text-lg font-semibold">Выберите акцию</h3>
                                <button onClick={() => setOpen(false)} className="ml-auto px-3 py-1 rounded-lg border" style={{ borderColor: violet }}>Закрыть</button>
                            </div>
                            {loading ? <div className="text-white/70 p-3">Загрузка…</div> :
                                activeCamps.length === 0 ? <div className="text-white/60 p-3">Активных кампаний на сегодня нет.</div> :
                                    <div className="space-y-2 max-h-[60svh] overflow-auto">
                                        {activeCamps.map((c) => (
                                            <button key={c.id} onClick={() => { setCampaign(c); setOpen(false); }}
                                                    className="w-full text-left px-3 py-2 rounded-xl border hover:bg-black/40"
                                                    style={{ borderColor: violet }}>
                                                <div className="font-medium truncate">{c.title}</div>
                                                <div className="text-white/60 text-sm">
                                                    {c.discount_type === "PERCENT" ? `${Number(c.discount_value)}%` : `${Number(c.discount_value).toFixed(2)} BYN`}
                                                    {" • "}
                                                    {String(c.date_start).slice(0, 10)} — {String(c.date_end).slice(0, 10)}
                                                </div>
                                            </button>
                                        ))}
                                    </div>}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

/* ---------- Итоги/оплата (десктоп) ---------- */
function TotalsCard({ totals, loyalty, campaign, onPayFull, cash, setCash, card, setCard, onCharge, drawer, payState }) {
    const { needCash, change, tooMuchCard, notEnoughGiven, notEnoughDrawer, disabled } = payState;

    return (
        <div className="p-3 sm:p-4 rounded-xl border bg-zinc-900/40" style={{ borderColor: violet }}>
            <h3 className="text-base sm:text-lg font-semibold mb-2">Итоги</h3>
            <div className="text-white/80 space-y-1">
                <p>Сумма по товарам: <b>{totals.subtotal.toFixed(2)}</b></p>
                {loyalty ? <p>Скидка по карте: <b>−{totals.discountCard.toFixed(2)}</b></p> : <p className="text-white/50">Скидка по карте: <b>0.00</b></p>}
                {campaign ? <p>Акция: <b>−{totals.discountPromo.toFixed(2)}</b> <span className="text-white/60">(точную сумму посчитает сервер)</span></p> : <p className="text-white/50">Акция: <b>0.00</b></p>}
                <p className="mt-2 text-lg sm:text-xl font-bold">К оплате: {totals.total.toFixed(2)} BYN</p>
            </div>

            <div className="mt-4 space-y-2">
                <div className="flex gap-2">
                    <button onClick={() => onPayFull("CASH")} className="flex-1 px-3 py-2 rounded-xl border" style={{ borderColor: violet }}>Наличные</button>
                    <button onClick={() => onPayFull("CARD")} className="flex-1 px-3 py-2 rounded-xl border" style={{ borderColor: violet }}>Картой</button>
                </div>
                <div className="rounded-lg bg-black/40 p-3 border" style={{ borderColor: violet }}>
                    <div className="flex items-center gap-2 mb-2">
                        <span className="w-28 text-white/80 text-sm">Картой списать</span>
                        <input type="number" inputMode="decimal" step="0.01" value={card} onChange={(e) => setCard(e.target.value)} className="flex-1 px-2 py-1 rounded bg-black/60 border text-white" style={{ borderColor: violet }} />
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="w-28 text-white/80 text-sm">Получено нал.</span>
                        <input type="number" inputMode="decimal" step="0.01" value={cash} onChange={(e) => setCash(e.target.value)} className="flex-1 px-2 py-1 rounded bg-black/60 border text-white" style={{ borderColor: violet }} />
                    </div>
                    <div className="mt-2 text-sm">
                        <div className="text-white/70">Нужно наличными: <b>{needCash.toFixed(2)}</b></div>
                        <div className={`${change > 0 ? "text-amber-300" : "text-white/60"}`}>Сдача: <b>{change.toFixed(2)}</b></div>
                        <div className="text-white/40">В кассе сейчас: {drawer.toFixed(2)} BYN</div>
                        {tooMuchCard && <div className="text-red-400 mt-1">Сумма по карте больше итога.</div>}
                        {notEnoughGiven && <div className="text-red-400 mt-1">Недостаточно наличных от клиента.</div>}
                        {notEnoughDrawer && <div className="text-red-400 mt-1">В кассе не хватает наличности для сдачи.</div>}
                    </div>
                </div>
                <button
                    onClick={onCharge}
                    disabled={disabled}
                    className={`w-full px-4 py-2 rounded-xl border font-semibold ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
                    style={{ borderColor: violet }}
                >
                    Провести
                </button>
            </div>
        </div>
    );
}

/* ---------- Мобильная нижняя панель ---------- */
function MobileStickyBar({ total, onCharge, onCashFull, onCardFull, openPaySheet, disabled }) {
    return (
        <div className="lg:hidden fixed left-0 right-0 bottom-0 z-40 border-t bg-black/80 backdrop-blur-md" style={{ borderColor: violet }}>
            <div className="px-4 py-2 flex items-center gap-2">
                <div className="flex-1 min-w-0">
                    <div className="text-xs text-white/60">К оплате</div>
                    <div className="text-lg font-bold truncate">{total.toFixed(2)} BYN</div>
                </div>
                <button onClick={onCashFull} className="px-3 py-2 rounded-xl border text-xs" style={{ borderColor: violet }}>
                    Нал
                </button>
                <button onClick={onCardFull} className="px-3 py-2 rounded-xl border text-xs" style={{ borderColor: violet }}>
                    Карта
                </button>
                <button onClick={openPaySheet} className="px-3 py-2 rounded-xl border text-xs" style={{ borderColor: violet }}>
                    Ч/Опл
                </button>
                <button
                    onClick={onCharge}
                    disabled={disabled}
                    className={`px-4 py-2 rounded-xl border font-semibold ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
                    style={{ borderColor: violet }}
                >
                    Провести
                </button>
            </div>
            <div className="h-[env(safe-area-inset-bottom,0)]" />
        </div>
    );
}

/* ---------- Мобильный шит частичной оплаты ---------- */
function MobilePaySheet({ open, onClose, totals, drawer, cash, setCash, card, setCard, onPayFull }) {
    if (!open) return null;
    const total = totals.total;
    const cardAmt = Math.max(0, Number(card) || 0);
    const needCash = Math.max(0, total - cardAmt);
    const cashGiven = Math.max(0, Number(cash) || 0);
    const change = Math.max(0, cashGiven - needCash);
    const tooMuchCard = cardAmt > total + 1e-9;
    const notEnoughGiven = cashGiven + 1e-9 < needCash;
    const notEnoughDrawer = change > drawer + 1e-9;

    return (
        <div className="fixed inset-0 z-50">
            <div className="absolute inset-0 bg-black/60" onClick={onClose} />
            <div className="absolute left-0 right-0 bottom-0 rounded-t-2xl border bg-zinc-950 p-4" style={{ borderColor: violet }}>
                <div className="mx-auto max-w-xl">
                    <div className="flex items-center gap-2">
                        <h3 className="text-lg font-semibold">Оплата</h3>
                        <button onClick={onClose} className="ml-auto px-3 py-1 rounded-lg border" style={{ borderColor: violet }}>
                            Закрыть
                        </button>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                        <button onClick={() => onPayFull("CASH")} className="px-3 py-2 rounded-xl border" style={{ borderColor: violet }}>
                            Наличными полностью
                        </button>
                        <button onClick={() => onPayFull("CARD")} className="px-3 py-2 rounded-xl border" style={{ borderColor: violet }}>
                            Картой полностью
                        </button>
                    </div>

                    <div className="mt-3 rounded-lg bg-black/40 p-3 border" style={{ borderColor: violet }}>
                        <div className="flex items-center gap-2 mb-2">
                            <span className="w-28 text-white/80 text-sm">Картой списать</span>
                            <input
                                type="number"
                                inputMode="decimal"
                                step="0.01"
                                value={card}
                                onChange={(e) => setCard(e.target.value)}
                                className="flex-1 px-2 py-2 rounded bg-black/60 border text-white"
                                style={{ borderColor: violet }}
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="w-28 text-white/80 text-sm">Получено нал.</span>
                            <input
                                type="number"
                                inputMode="decimal"
                                step="0.01"
                                value={cash}
                                onChange={(e) => setCash(e.target.value)}
                                className="flex-1 px-2 py-2 rounded bg-black/60 border text-white"
                                style={{ borderColor: violet }}
                            />
                        </div>

                        <div className="mt-2 text-sm">
                            <div className="text-white/70">Нужно наличными: <b>{needCash.toFixed(2)}</b></div>
                            <div className={`${change > 0 ? "text-amber-300" : "text-white/60"}`}>Сдача: <b>{change.toFixed(2)}</b></div>
                            <div className="text-white/40">В кассе сейчас: {drawer.toFixed(2)} BYN</div>
                            {tooMuchCard && <div className="text-red-400 mt-1">Сумма по карте больше итога.</div>}
                            {notEnoughGiven && <div className="text-red-400 mt-1">Недостаточно наличных от клиента.</div>}
                            {notEnoughDrawer && <div className="text-red-400 mt-1">В кассе не хватает наличности для сдачи.</div>}
                        </div>
                    </div>

                    <div className="h-2" />
                    <div className="h-[env(safe-area-inset-bottom,0)]" />
                </div>
            </div>
        </div>
    );
}
