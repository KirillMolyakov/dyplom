// client/src/pos/pages/Receiving.jsx
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../AuthContext.jsx";
import { api } from "../api.js";
import { fetchCatalog } from "../catalogApi.js";
import { HelpButton } from "../components/HelpModal.jsx";
import {
    listPurchases, createDraft, getPurchase, setSupplier, addLine,
    updateLine, removeDraft, submitDraft, setLinePrice, confirmPurchase,
    addNewLine, patchNewItem,
} from "../receivingStore.js";

/* ====== Branding ====== */
const violet = "#b026ff";

/* ====== Категории для поиска ====== */
const CAT_TABS = [
    { id: "liquids", label: "Жидкости" },
    { id: "vapes", label: "Вейпы" },
    { id: "disposables", label: "Одноразки" },
    { id: "coils", label: "Испарители" },
    { id: "cartridges", label: "Картриджи" },
    { id: "pouches", label: "Паучи" },
    { id: "snus", label: "Снюс" },
];


/* ---------------- ohm helpers ---------------- */
function pickOhmRaw(p){
    return p?.resistance_ohm ?? p?.resistance ?? p?.ohm ?? p?.coil_ohm ?? p?.coilOhm ?? p?.coilResistance ?? p?.attributes?.resistance ?? "";
}
function extractOhm(p){
    const candidates = [pickOhmRaw(p), p?.product_name, p?.name, p?.model].filter(Boolean).map(String);
    const rgx = /([0-9]+(?:[.,][0-9]+)?)\s*(?:[oO]hm|[оО]м|Ω)?/g;
    for (const s of candidates){
        let m; while ((m = rgx.exec(s))){
            if (m?.[1]) {
                const num = Number(m[1].replace(",", "."));
                if (Number.isFinite(num)) return num;
            }
        }
    }
    return null;
}
function formatOhm(p){
    const n = extractOhm(p);
    if (n == null) return "";
    return `${(+n.toFixed(3))}Ω`;
}

/* ---------------- labels ---------------- */
function stripLeadingBrand(brand, name){
    if (!brand || !name) return name || "";
    const b = String(brand).trim().toLowerCase();
    let n = String(name).trim();
    if (n.toLowerCase().startsWith(b + " ")) n = n.slice(brand.length).trim();
    return n;
}
function catalogLabel(p){
    const brand = (p?.brand_name || "").trim();
    const flav  = (p?.flavor_name || "").trim();
    const nmRaw = (p?.product_name || p?.name || "").trim();
    const nm    = stripLeadingBrand(brand, nmRaw);
    const compact = (s) => String(s || "").replace(/\s+/g, " ").trim();
    const dashJoin = (...parts) => parts.map((x)=>String(x||"").trim()).filter(Boolean).join(" - ");

    switch (p?.category){
        case "liquids":
            return compact(`${brand} ${flav} ${p.volume_ml ? p.volume_ml + "мл" : ""} ${p.strength_mg ? p.strength_mg + "мг" : ""}`);
        case "disposables":
            return compact(`${nm || "Одноразка"} — ${flav} ${p.puff_count ? p.puff_count + " затяжек" : ""} ${p.strength_mg ? p.strength_mg + "мг" : ""}`);
        case "pouches":
        case "snus":
            return compact(`${brand} — ${flav} ${p.strength_mg ? p.strength_mg + "мг" : ""}`);
        case "coils": {
            const namePart = stripLeadingBrand(brand, nmRaw) || "Испаритель";
            const ohm = formatOhm(p);
            return [brand, namePart, ohm].filter(Boolean).join(" - ");
        }
        case "cartridges": {
            const model = p.model || nm || "Картридж";
            return dashJoin(brand, model);
        }
        case "vapes":
            return compact(`${brand} ${nm || "Вейп"}${p.color ? ` (${p.color})` : ""}`);
        default:
            return compact(nm || brand || "Товар");
    }
}

/* ---------- Базовые UI-компоненты ---------- */
function Button({ variant="default", className="", children, ...props }){
    const cls = variant==="danger"
        ? "border-red-500 text-red-300 hover:bg-red-500/10"
        : variant==="ghost"
            ? "border-zinc-700 text-white/80 hover:bg-white/5"
            : "hover:bg-white/5";
    return (
        <button
            {...props}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl border transition disabled:opacity-50 ${cls} ${className}`}
            style={{ borderColor: variant==="danger" ? undefined : violet }}
        >{children}</button>
    );
}
function Input({ className="", ...props }){
    return (
        <input
            {...props}
            className={`w-full px-3 py-2 rounded bg-black/60 border text-white min-w-0 ${className}`}
            style={{ borderColor: violet, ...(props.style||{}) }}
        />
    );
}
function Select({ className="", ...props }){
    return (
        <select
            {...props}
            className={`w-full h-10 px-3 rounded bg-black/60 border text-white min-w-0 ${className}`}
            style={{ borderColor: violet }}
        />
    );
}

/* ---------- Универсальная модалка (как в Users) ---------- */
function Modal({ open, title, onClose, children, footer, maxWidth = "max-w-lg" }){
    if (!open) return null;
    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true" onClick={onClose}>
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
            <div
                className={`relative w-full ${maxWidth} rounded-2xl border bg-zinc-950 shadow-2xl overflow-hidden animate-popIn`}
                style={{ borderColor: violet }}
                onClick={(e)=>e.stopPropagation()}
            >
                <div className="px-4 sm:px-5 py-3 border-b flex items-center gap-2 rounded-t-2xl" style={{ borderColor: violet }}>
                    <h3 className="text-lg sm:text-xl font-semibold">{title}</h3>
                    <Button onClick={onClose} className="ml-auto" variant="ghost">Закрыть</Button>
                </div>
                <div className="p-4 sm:p-5 max-h-[76vh] overflow-y-auto">{children}</div>
                {footer && (
                    <div className="px-4 sm:px-5 py-3 border-t flex items-center gap-2 justify-end" style={{ borderColor: violet }}>
                        {footer}
                    </div>
                )}
            </div>
            <style>{`
        @keyframes popIn { 0% { opacity:0; transform: translateY(10px) scale(.98) } 100% { opacity:1; transform: translateY(0) scale(1) } }
        .animate-popIn { animation: popIn .18s ease-out }
      `}</style>
        </div>
    );
}

/* ---------- Модалка «Новый товар» ---------- */
function NewItemModal({ open, onClose, onAdd, brands, flavors }){
    const [category, setCategory] = useState("liquids");
    const [state, setState] = useState({ price:"", strength_mg:"", volume_ml:"", puff_count:"", resistance_ohm:"" });
    useEffect(()=>{ if (!open){ setCategory("liquids"); setState({ price:"", strength_mg:"", volume_ml:"", puff_count:"", resistance_ohm:"" }); } },[open]);
    const set = (patch)=> setState((s)=>({ ...s, ...patch }));
    const needsFlavor = ["liquids","disposables","pouches","snus"].includes(category);
    const brandsFiltered = useMemo(()=> brands.filter((b)=>!b.category || b.category===category), [brands, category]);
    const flavorsFiltered = Number(state.brand_id) ? flavors.filter((f)=>Number(f.brand_id)===Number(state.brand_id)) : [];

    const submit = async ()=>{
        await onAdd({ ...state, category });
        onClose?.();
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title="Новый товар"
            maxWidth="max-w-xl"
            footer={<><Button onClick={onClose} variant="ghost">Отмена</Button><Button onClick={submit}>Добавить</Button></>}
        >
            <div className="space-y-3">
                <div>
                    <div className="text-sm text-white/70">Категория</div>
                    <Select value={category} onChange={(e)=>{ setCategory(e.target.value); set({ brand_id:"", brand_name:"", flavor_id:"", flavor_name:"" }); }}>
                        <option value="liquids">Жидкости</option>
                        <option value="vapes">Вейпы</option>
                        <option value="disposables">Одноразки</option>
                        <option value="coils">Расходник — Испаритель</option>
                        <option value="cartridges">Расходник — Картридж</option>
                        <option value="pouches">Паучи</option>
                        <option value="snus">Снюс</option>
                    </Select>
                </div>

                <div className="grid sm:grid-cols-2 gap-2">
                    <div>
                        <div className="text-sm text-white/70">Бренд (существующий)</div>
                        <Select value={state.brand_id || ""} onChange={(e)=> set({ brand_id:e.target.value, brand_name:"", flavor_id:"", flavor_name:"" })}>
                            <option value="">— не выбрано —</option>
                            {brandsFiltered.map((b)=> <option key={b.id} value={b.id}>{b.name}</option>)}
                        </Select>
                    </div>
                    <div>
                        <div className="text-sm text-white/70">Или новый бренд</div>
                        <Input value={state.brand_name || ""} onChange={(e)=> set({ brand_name:e.target.value, brand_id:"", flavor_id:"", flavor_name:"" })} placeholder="Название бренда" />
                    </div>
                </div>

                {needsFlavor && (
                    <div className="grid sm:grid-cols-2 gap-2">
                        <div>
                            <div className="text-sm text-white/70">Вкус (этого бренда)</div>
                            <Select
                                disabled={!Number(state.brand_id)}
                                value={state.flavor_id || ""}
                                onChange={(e)=> set({ flavor_id:e.target.value })}
                            >
                                <option value="">{Number(state.brand_id) ? "— не выбрано —" : "— выберите бренд —"}</option>
                                {flavorsFiltered.map((f)=> <option key={f.id} value={f.id}>{f.name}</option>)}
                            </Select>
                            {!Number(state.brand_id) && <p className="text-xs text-white/40 mt-1">Сначала выберите бренд</p>}
                        </div>
                        <div>
                            <div className="text-sm text-white/70">Или новый вкус</div>
                            <Input value={state.flavor_name || ""} onChange={(e)=> set({ flavor_name:e.target.value })} placeholder="Название вкуса" />
                        </div>
                    </div>
                )}

                {category==="vapes" && (<>
                    <Input placeholder="Модель/название" value={state.name||""} onChange={(e)=>set({ name:e.target.value })} />
                    <Input placeholder="Цвет (необязательно)" value={state.color||""} onChange={(e)=>set({ color:e.target.value })} />
                </>)}
                {category==="liquids" && (<div className="grid sm:grid-cols-2 gap-2">
                    <Input placeholder="Объём (мл)" inputMode="numeric" value={state.volume_ml||""} onChange={(e)=>set({ volume_ml:e.target.value })} />
                    <Input placeholder="Крепость (мг)" inputMode="numeric" value={state.strength_mg||""} onChange={(e)=>set({ strength_mg:e.target.value })} />
                </div>)}
                {category==="disposables" && (<>
                    <Input placeholder="Серия/название" value={state.name||""} onChange={(e)=>set({ name:e.target.value })} />
                    <div className="grid sm:grid-cols-2 gap-2">
                        <Input placeholder="Затяжки" inputMode="numeric" value={state.puff_count||""} onChange={(e)=>set({ puff_count:e.target.value })} />
                        <Input placeholder="Крепость (мг)" inputMode="numeric" value={state.strength_mg||""} onChange={(e)=>set({ strength_mg:e.target.value })} />
                    </div>
                </>)}
                {category==="coils" && (<Input placeholder="Сопротивление (Ω)" value={state.resistance_ohm||""} onChange={(e)=>set({ resistance_ohm:e.target.value })} />)}
                {category==="cartridges" && (<Input placeholder="Модель картриджа" value={state.model||""} onChange={(e)=>set({ model:e.target.value })} />)}
                {(category==="pouches" || category==="snus") && (<Input placeholder="Крепость (мг)" inputMode="numeric" value={state.strength_mg||""} onChange={(e)=>set({ strength_mg:e.target.value })} />)}

                <div className="grid sm:grid-cols-2 gap-2">
                    <Input placeholder="Цена продажи (BYN)" inputMode="decimal" value={state.price||""} onChange={(e)=>set({ price:e.target.value })} />
                    <Input placeholder="SKU (необязательно)" value={state.sku||""} onChange={(e)=>set({ sku:e.target.value })} />
                </div>
            </div>
        </Modal>
    );
}

/* ---------------- Component ---------------- */
export default function Receiving(){
    const { user } = useAuth();
    const isOwner = user?.role === "OWNER";
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [tab, setTab] = useState("DRAFTS");
    const [drafts, setDrafts] = useState([]);
    const [submitted, setSubmitted] = useState([]);
    const [confirmed, setConfirmed] = useState([]);

    const [curId, setCurId] = useState(null);
    const [cur, setCur] = useState(null);
    const [rev, setRev] = useState(0);

    const [catalog, setCatalog] = useState([]);
    const [q, setQ] = useState("");
    const [cat, setCat] = useState("all");
    const [brandFilter, setBrandFilter] = useState("");
    const [typeFilter,  setTypeFilter]  = useState("");
    const [suppliers, setSuppliers] = useState([]);
    const [brands, setBrands] = useState([]);
    const [flavors, setFlavors] = useState([]);

    // модалка: новый товар
    const [newOpen, setNewOpen] = useState(false);

    const [showDelete, setShowDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const { toasts, push, dismiss } = useToasts();

    const supplierName = (id) => suppliers.find((s)=>String(s.id)===String(id))?.name || "—";

// какая колонка у товара считается «типом»
    const getTypeValue = (p) =>
        p?.product_line ?? p?.line ?? p?.series ?? p?.type ?? p?.subtype ?? null;

// бренды по текущей категории
    const brandOptions = useMemo(() => {
        if (cat === "all") return [];
        // приоритет: справочник брендов с совпадающей категорией
        const dict = brands.filter(b => !b.category || b.category === cat).map(b => ({ id:String(b.id), name:b.name }));
        if (dict.length) return dict;

        // иначе — соберём бренды из каталога
        const set = new Map();
        catalog.filter(p => p.category === cat).forEach(p => {
            const name = p.brand_name || p.brand || "";
            if (name) set.set(name.toLowerCase(), { id:name, name });
        });
        return Array.from(set.values()).sort((a,b)=>a.name.localeCompare(b.name));
    }, [brands, catalog, cat]);

// варианты «типа» (только для жидкостей; можно расширить для др. категорий)
    const typeOptions = useMemo(() => {
        if (cat !== "liquids") return [];
        const set = new Set();
        catalog
            .filter(p => p.category === "liquids")
            .filter(p => !brandFilter || (p.brand_id ? String(p.brand_id)===brandFilter : (p.brand_name||"")===brandFilter))
            .forEach(p => {
                const v = getTypeValue(p);
                if (v) set.add(String(v));
            });
        return Array.from(set).sort((a,b)=>a.localeCompare(b));
    }, [catalog, cat, brandFilter]);

    /* ----- справочники + каталог ----- */
    useEffect(()=>{
        let cancelled = false;
        (async ()=>{
            const [S,B,F,C] = await Promise.allSettled([
                api(`/suppliers`),
                api(`/brands?includeArchived=0`),
                api(`/flavors?includeArchived=1`),
                fetchCatalog(),
            ]);
            if (cancelled) return;
            setSuppliers(S.status==="fulfilled" ? (S.value||[]) : []);
            setBrands(   B.status==="fulfilled" ? (B.value||[]) : []);
            setFlavors(  F.status==="fulfilled" ? (F.value||[]) : []);
            setCatalog(  C.status==="fulfilled" ? (C.value||[]) : []);
        })();
        return ()=>{ cancelled = true; };
    },[]);

    /* ----- списки документов ----- */
    const reloadLists = async ()=>{
        const mineOnly = !isOwner ? { created_by: user?.email } : {};
        const [d,s,c] = await Promise.all([
            listPurchases({ status:"DRAFT",     ...mineOnly }),
            listPurchases({ status:"SUBMITTED", ...mineOnly }),
            listPurchases({ status:"CONFIRMED", ...mineOnly }),
        ]);
        setDrafts(d||[]); setSubmitted(s||[]); setConfirmed(c||[]);
    };
    useEffect(()=>{ reloadLists(); }, [tab, user?.email, isOwner, rev]);

    /* ----- текущий документ ----- */
    useEffect(()=>{
        if (!curId){ setCur(null); return; }
        (async ()=>{
            const doc = await getPurchase(curId);
            const items = (doc.items||[]).map((it)=>{
                const fromCatalog =
                    catalog.find((p)=>Number(p.id)===Number(it.product_id)) ||
                    catalog.find((p)=>Number(p.product_id)===Number(it.product_id));
                return { ...it, _label: catalogLabel(fromCatalog ?? it) };
            });
            setCur({ ...doc, items });
        })().catch(console.error);
    }, [curId, rev, catalog]);

    /* ----- поиск по каталогу ----- */
    const found = useMemo(()=>{
        const s = q.trim().toLowerCase();

        const byCat = catalog.filter(p => cat==="all" || p.category===cat);

        const byBrand = !brandFilter ? byCat : byCat.filter(p => {
            if (p.brand_id) return String(p.brand_id) === brandFilter;
            const n = p.brand_name || p.brand || "";
            return n && n === brandFilter;
        });

        const byType = (cat==="liquids" && typeFilter)
            ? byBrand.filter(p => String(getTypeValue(p)||"") === String(typeFilter))
            : byBrand;

        const searchFiltered = !s ? byType : byType.filter(p => {
            const brand = (p.brand_name || p.brand || "").toLowerCase();
            const flavor = (p.flavor_name || "").toLowerCase();
            const name = (p.name || p.product_name || "").toLowerCase();
            const sku = (p.sku || "").toLowerCase();
            const model = (p.model || "").toLowerCase();
            const color = (p.color || "").toLowerCase();

            // подхватим оммы как текст тоже
            const ohm = String(formatOhm(p) || "").toLowerCase();

            return (
                brand.includes(s) ||
                flavor.includes(s) ||
                name.includes(s) ||
                model.includes(s) ||
                color.includes(s) ||
                sku.includes(s) ||
                ohm.includes(s)
            );
        });

        return searchFiltered
            .slice(0, 40)
            .map(p => ({ ...p, _label: catalogLabel(p) }));
    }, [q, catalog, cat, brandFilter, typeFilter]);



    /* ----- actions ----- */
    const startDraft = async ()=>{
        const d = await createDraft(user?.email);
        setCurId(d.id); setTab("DRAFTS"); await reloadLists();
    };
    const openDoc = (id)=> setCurId(id);

    const onSupplier = async (e)=>{ await setSupplier(cur.id, e.target.value); setRev((r)=>r+1); };
    const add       = async (p)=>{ await addLine(cur.id, p); setQ(""); setRev((r)=>r+1); };
    const setQty    = async (key, qty)=>{ await updateLine(cur.id, key, { qty: Math.max(0, Number(qty)||0) }); setRev((r)=>r+1); };
    const delLine   = async (key)=>{ await updateLine(cur.id, key, { qty: 0 }); setRev((r)=>r+1); };
    const putPrice  = async (key, price)=>{ await setLinePrice(cur.id, key, price); setRev((r)=>r+1); };
    const addNew    = async (payload)=>{ await addNewLine(cur.id, payload); setRev((r)=>r+1); };
    const patchNew  = async (key, patch)=>{ await patchNewItem(cur.id, key, patch); setRev((r)=>r+1); };

    const sendToOwner = async ()=>{
        try{
            const summary = summarizeDoc(cur);
            await submitDraft(cur.id);
            setCurId(null); await reloadLists(); setTab("SUBMITTED");
            push({
                type:"success",
                title:`Отправлено владельцу • Приёмка #${cur.id}`,
                content:(
                    <div className="min-w-0">
                        <div className="text-white/70">Поставщик: <b>{supplierName(summary.supplier)}</b></div>
                        <div className="text-white/70">Позиции: <b>{summary.lines}</b>{summary.newCount ? <> (новых: <b>{summary.newCount}</b>)</> : null} • Кол-во: <b>{fmt2(summary.qtySum)}</b></div>
                        {summary.costSum>0 && <div className="text-white/70">Закуп по строкам: <b>{fmt2(summary.costSum)} BYN</b></div>}
                    </div>
                ),
            });
        }catch(e){
            push({ type:"error", title:"Не удалось отправить документ", message:e.message || "Ошибка" });
        }
    };

    const performDelete = async ()=>{
        if (!cur?.id) return;
        try{
            setDeleting(true);
            await removeDraft(cur.id);
            setShowDelete(false); setCurId(null); await reloadLists();
            push({ type:"success", title:`Черновик #${cur.id} удалён`, message:"Документ перемещён в небытие 😌" });
        }catch(e){
            push({ type:"error", title:"Не удалось удалить черновик", message:e.message || "Ошибка" });
        }finally{
            setDeleting(false);
        }
    };

    const onConfirm = async ()=>{
        try{
            const summary = summarizeDoc(cur);
            await confirmPurchase(cur.id, user?.email);
            setCurId(null); await reloadLists(); setTab("CONFIRMED");
            push({
                type:"success",
                title:`Приёмка #${cur.id} подтверждена`,
                ttl:14000,
                content:(
                    <div className="min-w-0">
                        <div className="text-white/70">Поставщик: <b>{supplierName(summary.supplier)}</b></div>
                        <div className="text-white/70">Позиции: <b>{summary.lines}</b>{summary.newCount ? <> (новых: <b>{summary.newCount}</b>)</> : null}</div>
                        <div className="text-white/70">Кол-во: <b>{fmt2(summary.qtySum)}</b> • Закуп: <b>{fmt2(summary.costSum)} BYN</b></div>
                        {!!summary.preview.length && (
                            <div className="mt-2 text-xs text-white/60 space-y-0.5">
                                {summary.preview.map((p)=>(
                                    <div key={p.key} className="flex justify-between gap-2">
                                        <div className="truncate">{p.name}</div>
                                        <div className="shrink-0">x{p.qty} • {fmt2(p.pp)} BYN</div>
                                    </div>
                                ))}
                                {summary.lines > summary.preview.length && (
                                    <div className="mt-0.5">… и ещё {summary.lines - summary.preview.length} поз.</div>
                                )}
                            </div>
                        )}
                    </div>
                ),
            });
        }catch(e){
            push({ type:"error", title:"Подтверждение не удалось", message:e.message || "Ошибка" });
        }
    };

    /* ---------------- UI ---------------- */
    return (
        <div
            className="p-3 sm:p-6 text-white mx-auto touch-pan-y overscroll-contain
                 max-w-[356px] xs:max-w-[384px] sm:max-w-[520px] md:max-w-[1040px] lg:max-w-[1200px]"
        >
            <div className="mb-2 sm:mb-3 flex items-center gap-2">
                <h1 className="text-xl sm:text-3xl font-bold">Приёмка</h1>
                <span className="shrink-0"><HelpButton scope="RECEIVING" /></span>
            </div>

            <div className="-mx-3 px-3 sm:m-0 sm:p-0 mb-3">
                <div className="flex gap-2 overflow-x-auto sm:flex-wrap">
                    <TabBtn active={tab==="DRAFTS"}    onClick={()=>setTab("DRAFTS")}>Черновики</TabBtn>
                    <TabBtn active={tab==="SUBMITTED"} onClick={()=>setTab("SUBMITTED")}>Отправлено</TabBtn>
                    <TabBtn active={tab==="CONFIRMED"} onClick={()=>setTab("CONFIRMED")}>Подтверждено</TabBtn>
                    {!cur && tab==="DRAFTS" && (
                        <Button onClick={startDraft} className="ml-auto sm:ml-0 shrink-0">+ Новая приёмка</Button>
                    )}
                </div>
            </div>

            {!cur && (
                <>
                    {tab==="DRAFTS" && (
                        <>
                            <div className="hidden md:block">
                                <ListDesktop docs={drafts} supplierName={supplierName} onOpen={openDoc} empty="Черновиков пока нет. Создайте новую приёмку." />
                            </div>
                            <div className="md:hidden">
                                <ListCards docs={drafts} supplierName={supplierName} onOpen={openDoc} empty="Черновиков пока нет. Создайте новую приёмку." />
                            </div>
                        </>
                    )}
                    {tab==="SUBMITTED" && (
                        <>
                            <div className="hidden md:block">
                                <ListDesktop docs={submitted} supplierName={supplierName} onOpen={openDoc} empty="Отправленных документов пока нет." />
                            </div>
                            <div className="md:hidden">
                                <ListCards docs={submitted} supplierName={supplierName} onOpen={openDoc} empty="Отправленных документов пока нет." />
                            </div>
                        </>
                    )}
                    {tab==="CONFIRMED" && (
                        <>
                            <div className="hidden md:block">
                                <ListDesktop docs={confirmed} supplierName={supplierName} onOpen={openDoc} empty="Подтверждённых документов пока нет." />
                            </div>
                            <div className="md:hidden">
                                <ListCards docs={confirmed} supplierName={supplierName} onOpen={openDoc} empty="Подтверждённых документов пока нет." />
                            </div>
                        </>
                    )}
                </>
            )}

            {cur && (
                /* xl: фиксированная сетка 1fr + 420px — аккуратный десктоп */
                <div className="grid gap-4 sm:gap-5 xl:[grid-template-columns:1fr_420px]">
                    {/* Левая зона */}
                    <div>
                        <div className="p-2.5 md:p-4 rounded-xl border bg-zinc-900/50" style={{ borderColor: violet }}>
                            <div className="flex flex-wrap items-center gap-3">
                <span className="px-2 py-0.5 text-[11px] rounded-full border shadow-[0_0_0_1px_rgba(176,38,255,0.35)_inset]" style={{ borderColor: violet }}>
                  {labelStatus(cur.status)}
                </span>
                                <div className="ml-auto" />
                                <span className="text-white/60 text-sm">ID: {cur.id}</span>
                            </div>

                            {/* Поставщик */}
                            <div className="mt-2">
                                <Select
                                    disabled={cur.status!=="DRAFT"}
                                    value={String(cur.supplier_id || "")}
                                    onChange={onSupplier}
                                >
                                    <option value="">{suppliers.length ? "— выберите поставщика —" : "— нет поставщиков —"}</option>
                                    {suppliers.map((s)=> <option key={s.id} value={String(s.id)}>{s.name}</option>)}
                                </Select>
                            </div>
                            {!suppliers.length && <p className="text-xs text-amber-400 mt-1">Справочник пуст. Заполните «Поставщики».</p>}

                            {/* Таблица строк — desktop (компактная) */}
                            <div className="hidden md:block mt-3 rounded-xl border overflow-hidden" style={{ borderColor: violet }}>
                                <div className="max-h-[52vh] overflow-y-auto">
                                    <table className="min-w-full text-sm table-fixed">
                                        <thead className="bg-zinc-900/60 sticky top-0 z-10">
                                        <tr>
                                            <th className="text-left p-2.5 md:p-3.5 w-[52%]">Товар</th>
                                            <th className="text-left p-2.5 md:p-3.5 w-[12%]">Кол-во</th>
                                            {isOwner && cur.status==="SUBMITTED" && <th className="text-left p-2.5 md:p-3.5 w-[18%]">Продажа</th>}
                                            {isOwner && cur.status==="SUBMITTED" && <th className="text-left p-2.5 md:p-3.5 w-[18%]">Закуп</th>}
                                            <th className="text-left p-2.5 md:p-3.5 w-[14%]">Действия</th>
                                        </tr>
                                        </thead>
                                        <tbody>
                                        {cur.items.map((it)=>(
                                            <tr key={it.key ?? it.id ?? `${it.product_id}_${it.qty}`} className="border-t border-zinc-800 align-top">
                                                <td className="p-3">
                                                    <div className="font-medium truncate">{lineTitle(it)}</div>
                                                    {isOwner && cur.status==="SUBMITTED" && it.is_new && it.new_item && (
                                                        <NewItemEditor it={it} brands={brands} flavors={flavors} onChange={(patch)=>patchNew(it.key, patch)} />
                                                    )}
                                                </td>
                                                <td className="p-3">
                                                    <Input
                                                        type="number" min="0"
                                                        disabled={!(cur.status==="DRAFT" || (isOwner && cur.status==="SUBMITTED"))}
                                                        value={it.qty}
                                                        onChange={(e)=>setQty(it.key, e.target.value)}
                                                        className="w-24 text-right"
                                                    />
                                                </td>
                                                {isOwner && cur.status==="SUBMITTED" && (
                                                    <td className="p-3">
                                                        {it.is_new ? (
                                                            <Input
                                                                type="number" min="0" step="0.01"
                                                                value={it.new_item?.price ?? ""}
                                                                onChange={(e)=>patchNew(it.key, { price: e.target.value })}
                                                                className="w-28"
                                                            />
                                                        ) : <span className="text-white/50">—</span>}
                                                    </td>
                                                )}
                                                {isOwner && cur.status==="SUBMITTED" && (
                                                    <td className="p-3">
                                                        <Input
                                                            type="number" min="0" step="0.01"
                                                            value={it.purchase_price ?? ""}
                                                            onChange={(e)=>putPrice(it.key, e.target.value)}
                                                            className="w-28"
                                                        />
                                                    </td>
                                                )}
                                                <td className="p-3">
                                                    {(cur.status==="DRAFT") || (isOwner && cur.status==="SUBMITTED") ? (
                                                        <Button onClick={()=>delLine(it.key)} className="px-3 py-1">Удалить</Button>
                                                    ) : <span className="text-white/40">—</span>}
                                                </td>
                                            </tr>
                                        ))}
                                        {cur.items.length===0 && <tr><td className="p-3 text-white/60" colSpan={5}>Строк пока нет</td></tr>}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* Мобильные строки (плотные, ничего не уезжает) */}
                            <div className="md:hidden mt-3 space-y-2">
                                {cur.items.length===0 && (
                                    <div className="p-3 rounded-lg border bg-zinc-900/40 text-white/60" style={{ borderColor: violet }}>
                                        Строк пока нет
                                    </div>
                                )}
                                {cur.items.map((it)=>(
                                    <LineCard
                                        key={it.key ?? it.id ?? `${it.product_id}_${it.qty}`}
                                        it={it}
                                        isOwner={isOwner}
                                        status={cur.status}
                                        brands={brands}
                                        flavors={flavors}
                                        setQty={(qty)=>setQty(it.key, qty)}
                                        putPrice={(price)=>putPrice(it.key, price)}
                                        patchNew={(patch)=>patchNew(it.key, patch)}
                                        onDelete={()=>delLine(it.key)}
                                    />
                                ))}
                            </div>

                            {/* Кнопки — desktop */}
                            <div className="mt-3 hidden sm:flex sm:flex-wrap gap-2 sm:gap-3">
                                {cur.status==="DRAFT" && (
                                    <>
                                        <Button onClick={sendToOwner}>Отправить владельцу</Button>
                                        <Button onClick={()=>setConfirmOpen(true)} variant="danger">Удалить черновик</Button>
                                    </>
                                )}
                                {isOwner && cur.status==="SUBMITTED" && (
                                    <Button onClick={onConfirm}>Подтвердить приёмку</Button>
                                )}
                                <Button onClick={()=>setCurId(null)} className="sm:ml-auto" variant="ghost">Закрыть</Button>
                            </div>
                        </div>
                    </div>

                    {/* Правая панель: каталог + кнопка «Новый товар» (модалка) */}
                    {/* Правая панель: каталог + кнопка «Новый товар» (модалка) */}
                    {(cur.status==="DRAFT" || (isOwner && cur.status==="SUBMITTED")) && (
                        <div>
                            <div className="p-2.5 md:p-4 rounded-xl border bg-zinc-900/50" style={{ borderColor: violet }}>
                                <div className="flex flex-wrap gap-2">
                                    <TabBtn small active={true}>Каталог</TabBtn>
                                    <Button onClick={()=>setNewOpen(true)} className="ml-auto shrink-0">Новый товар</Button>
                                </div>

                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    <TabBtn small active={cat==="all"} onClick={()=>{ setCat("all"); setBrandFilter(""); setTypeFilter(""); }}>Все</TabBtn>
                                    {CAT_TABS.map((c)=>(
                                        <TabBtn
                                            small
                                            key={c.id}
                                            active={cat===c.id}
                                            onClick={()=>{
                                                setCat(c.id);
                                                // при смене категории сбрасываем вложенные фильтры
                                                setBrandFilter("");
                                                setTypeFilter("");
                                            }}
                                        >
                                            {c.label}
                                        </TabBtn>
                                    ))}
                                </div>

                                <Input
                                    value={q}
                                    onChange={(e)=>setQ(e.target.value)}
                                    placeholder="Поиск по названию / SKU…"
                                    className="mt-1.5 md:mt-2"
                                />

                                {/* ФИЛЬТРЫ: Бренд + (Тип для жидкостей) */}
                                {cat !== "all" && (
                                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {/* Бренд */}
                                        <select
                                            value={brandFilter}
                                            onChange={(e)=>setBrandFilter(e.target.value)}
                                            className="w-full h-10 px-3 rounded bg-black/60 border text-white"
                                            style={{ borderColor: violet }}
                                        >
                                            <option value="">Все бренды</option>
                                            {brandOptions.map(b => (
                                                <option key={b.id} value={b.id}>{b.name}</option>
                                            ))}
                                        </select>

                                        {/* Тип показываем только для жидкостей */}
                                        {cat === "liquids" ? (
                                            <select
                                                value={typeFilter}
                                                onChange={(e)=>setTypeFilter(e.target.value)}
                                                className="w-full h-10 px-3 rounded bg-black/60 border text-white"
                                                style={{ borderColor: violet }}
                                            >
                                                <option value="">Все типы</option>
                                                {typeOptions.map(t => <option key={t} value={t}>{t}</option>)}
                                            </select>
                                        ) : (
                                            <button
                                                onClick={() => { setBrandFilter(""); setTypeFilter(""); }}
                                                className="h-10 px-3 rounded-xl border text-white/80 hover:bg-white/5 text-sm"
                                                style={{ borderColor: violet }}
                                                title="Сбросить фильтры"
                                            >
                                                Сбросить фильтры
                                            </button>
                                        )}
                                    </div>
                                )}

                                {/* Быстрый сброс поиска и фильтров */}
                                <div className="mt-2 flex gap-2">
                                    <button
                                        onClick={() => { setQ(""); setBrandFilter(""); setTypeFilter(""); }}
                                        className="px-3 py-1.5 rounded-xl border text-white/80 hover:bg-white/5 text-sm"
                                        style={{ borderColor: violet }}
                                    >
                                        Сбросить поиск/фильтры
                                    </button>
                                </div>

                                {/* Результаты каталога */}
                                <div className="mt-2 max-h-[300px] md:max-h-[520px] overflow-auto space-y-1.5">
                                    {found.map((p)=>{
                                        const key = p.id ?? p.product_id ?? p.key ?? `${p.category}-${p.sku ?? p.name}`;
                                        return (
                                            <button
                                                key={key}
                                                onClick={()=>add(p)}
                                                className="w-full text-left px-3 py-2 rounded-lg border hover:bg-black/40 flex items-center justify-between gap-3"
                                                style={{ borderColor: violet }}
                                            >
                                                <div className="min-w-0">
                                                    <div className="truncate">{p._label || p.name}</div>
                                                    {p.sku && <div className="text-white/50 text-xs truncate">SKU: {p.sku}</div>}
                                                </div>
                                                <div className="text-white/80 text-sm shrink-0">{fmt2(p.price)} BYN</div>
                                            </button>
                                        );
                                    })}
                                    {found.length===0 && <p className="text-white/60 text-sm">Ничего не найдено</p>}
                                </div>

                                <p className="text-[11px] text-white/40 mt-2">Нет товара — нажмите «Новый товар».</p>
                            </div>
                        </div>
                    )}

                </div>
            )}

            {/* spacer под липкую мобильную панель */}
            {cur && <div className="sm:hidden h-16" />}

            {/* Липкая нижняя панель (мобайл) */}
            {cur && (
                <div className="sm:hidden fixed inset-x-0 bottom-0 z-40 bg-zinc-950/95 backdrop-blur border-t" style={{ borderColor: violet }}>
                    <div className="p-2 grid grid-cols-2 gap-2">
                        {cur.status==="DRAFT" && (
                            <>
                                <Button onClick={sendToOwner}>Отправить</Button>
                                <Button onClick={()=>setConfirmOpen(true)} variant="danger">Удалить</Button>
                            </>
                        )}
                        {isOwner && cur.status==="SUBMITTED" && (
                            <Button onClick={onConfirm} className="col-span-2">Подтвердить приёмку</Button>
                        )}
                        <Button onClick={()=>setCurId(null)} className="col-span-2" variant="ghost">Закрыть</Button>
                    </div>
                </div>
            )}

            <ToastHost toasts={toasts} onClose={dismiss} />
            <ConfirmDeleteDraftModal
                open={confirmOpen}
                docId={cur?.id}
                onCancel={()=>setConfirmOpen(false)}
                onConfirm={async ()=>{
                    setConfirmOpen(false);
                    await performDelete();   // использует твой уже существующий хендлер
                }}
            />


            {/* модалка нового товара */}
            {cur && <NewItemModal open={newOpen} onClose={()=>setNewOpen(false)} onAdd={addNew} brands={brands} flavors={flavors} />}
        </div>
    );
}

/* ---------------- helpers / UI ---------------- */
function TabBtn({ active, onClick, children, small=false }){
    return (
        <button
            onClick={onClick}
            className={`shrink-0 whitespace-nowrap inline-flex items-center justify-center rounded-2xl border
                  ${small ? "px-2.5 py-1 text-[13px]" : "px-3 sm:px-4 py-1.5 sm:py-2 text-sm sm:text-base"}
                  ${active ? "bg-black/60 shadow-[0_0_0_2px_rgba(176,38,255,0.25)_inset]" : "hover:bg-black/40"}`}
            style={{ borderColor: violet }}
        >{children}</button>
    );
}
function labelStatus(s){ return ({ DRAFT:"Черновик", SUBMITTED:"Отправлено", CONFIRMED:"Подтверждено" }[s] || s); }
function lineTitle(it){ return (it.is_new && it.new_item) ? tempNameFromNew(it.new_item) : (it._label || catalogLabel(it)); }
function tempNameFromNew(n){ return catalogLabel({ ...n, product_name:n.name }); }

/* ----- lists ----- */
function ListDesktop({ docs, supplierName, onOpen, empty }){
    return (
        <div className="rounded-xl border bg-zinc-900/40" style={{ borderColor: violet }}>
            <table className="min-w-full text-sm table-fixed">
                <thead className="bg-zinc-900/60 sticky top-0">
                <tr>
                    <th className="text-left p-2.5 md:p-3.5 w-[10%]">ID</th>
                    <th className="text-left p-2.5 md:p-3.5 w-[18%]">Статус</th>
                    <th className="text-left p-2.5 md:p-3.5 w-[36%]">Поставщик</th>
                    <th className="text-left p-2.5 md:p-3.5 w-[26%]">Создан</th>
                    <th className="text-left p-2.5 md:p-3.5 w-[10%]">Действия</th>
                </tr>
                </thead>
                <tbody>
                {docs.map((d)=>(
                    <tr key={d.id} className="border-t border-zinc-800">
                        <td className="p-3">{d.id}</td>
                        <td className="p-3">{labelStatus(d.status)}</td>
                        <td className="p-3 truncate">{supplierName(d.supplier_id)}</td>
                        <td className="p-3">{d.created_at ? new Date(d.created_at).toLocaleString() : "—"}</td>
                        <td className="p-3">
                            <Button onClick={()=>onOpen(d.id)} className="px-3 py-1">Открыть</Button>
                        </td>
                    </tr>
                ))}
                {docs.length===0 && <tr><td className="p-3 text-white/60" colSpan={5}>{empty}</td></tr>}
                </tbody>
            </table>
        </div>
    );
}
function ListCards({ docs, supplierName, onOpen, empty }){
    if (!docs.length){
        return <div className="rounded-xl border bg-zinc-900/40 p-3 text-white/60" style={{ borderColor: violet }}>{empty}</div>;
    }
    return (
        <div className="space-y-2.5">
            {docs.map((d)=>(
                <div key={d.id} className="rounded-xl border bg-zinc-900/40 p-3" style={{ borderColor: violet }}>
                    <div className="flex items-center gap-2">
                        <div className="font-semibold truncate">Приёмка #{d.id}</div>
                        <span className="ml-auto text-[11px] px-2 py-0.5 rounded-full border" style={{ borderColor: violet }}>{labelStatus(d.status)}</span>
                    </div>
                    <div className="mt-1 text-sm text-white/80 space-y-0.5">
                        <div className="truncate">Поставщик: <b className="break-words">{supplierName(d.supplier_id)}</b></div>
                        <div>Создан: <b>{d.created_at ? new Date(d.created_at).toLocaleString() : "—"}</b></div>
                    </div>
                    <div className="mt-2">
                        <Button onClick={()=>onOpen(d.id)} className="px-3 py-2 text-sm">Открыть</Button>
                    </div>
                </div>
            ))}
        </div>
    );
}

/* ----- Mobile line card ----- */
function LineCard({ it, isOwner, status, brands, flavors, setQty, putPrice, patchNew, onDelete }){
    const ownerEditNew = isOwner && status==="SUBMITTED" && it.is_new && it.new_item;
    const [open, setOpen] = useState(false);
    return (
        <div className="p-2 rounded-lg md:p-2.5 border bg-zinc-900/40" style={{ borderColor: violet }}>
            <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-medium">{lineTitle(it)}</div>
                </div>
                <Input
                    type="number" min="0"
                    disabled={!(status==="DRAFT" || (isOwner && status==="SUBMITTED"))}
                    value={it.qty}
                    onChange={(e)=>setQty(e.target.value)}
                    className="w-[74px] h-9 text-right"
                />
                {(status==="DRAFT") || (isOwner && status==="SUBMITTED") ? (
                    <Button onClick={onDelete} className="ml-1 px-2 h-9 text-sm" title="Удалить">✕</Button>
                ) : <span className="text-white/40 text-sm ml-1">—</span>}
            </div>

            {(ownerEditNew || (isOwner && status==="SUBMITTED")) && (
                <>
                    <button onClick={()=>setOpen(!open)} className="mt-2 w-full text-left text-xs text-white/60">
                        {open ? "Скрыть цены/поля" : "Показать цены и реквизиты"}
                    </button>
                    {open && (
                        <div className="mt-2 space-y-2">
                            {ownerEditNew && (
                                <NewItemEditor it={it} brands={brands} flavors={flavors} onChange={patchNew} />
                            )}
                            <div className="grid grid-cols-2 gap-2">
                                <Input
                                    type="number" min="0" step="0.01"
                                    placeholder="Продажа, BYN"
                                    value={it.is_new ? (it.new_item?.price ?? "") : ""}
                                    onChange={(e)=> it.is_new && patchNew({ price:e.target.value })}
                                />
                                <Input
                                    type="number" min="0" step="0.01"
                                    placeholder="Закуп, BYN"
                                    value={it.purchase_price ?? ""}
                                    onChange={(e)=>putPrice(e.target.value)}
                                />
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

/* ----- Inline редактор нового товара в строке (для SUBMITTED) ----- */
/* ----- Inline редактор нового товара в строке (для SUBMITTED) ----- */
function NewItemEditor({ it, brands, flavors, onChange }){
    const n = it.new_item || {};
    const needsFlavor = ["liquids","disposables","pouches","snus"].includes(n.category);
    const brandsFiltered = useMemo(
        () => brands.filter((b)=> !b.category || b.category===n.category),
        [brands, n.category]
    );
    const flavOptions = Number(n.brand_id)
        ? flavors.filter((f)=> Number(f.brand_id)===Number(n.brand_id))
        : [];

    return (
        <div className="mt-2 p-3 rounded-lg border bg-black/30" style={{ borderColor: "#3f3f46" }}>
            <div className="text-xs text-white/60 mb-2">Новый товар • Категория: {labelCat(n.category)}</div>

            {/* Бренд: существующий или новый */}
            <div className="grid grid-cols-2 gap-2">
                <Select
                    value={n.brand_id || ""}
                    onChange={(e)=> onChange({
                        brand_id: e.target.value,
                        brand_name: "",
                        flavor_id: "",
                        flavor_name: ""
                    })}
                >
                    <option value="">—</option>
                    {brandsFiltered.map((b)=> <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
                <Input
                    value={n.brand_name || ""}
                    onChange={(e)=> onChange({
                        brand_name: e.target.value,
                        brand_id: "",
                        flavor_id: "",
                        flavor_name: ""
                    })}
                    placeholder="Новый бренд"
                />
            </div>

            {/* Вкус для категорий, где это нужно */}
            {needsFlavor && (
                <div className="grid grid-cols-2 gap-2 mt-2">
                    <Select
                        value={n.flavor_id || ""}
                        onChange={(e)=> onChange({ flavor_id: e.target.value, flavor_name: "" })}
                        disabled={!Number(n.brand_id)}
                    >
                        <option value="">{Number(n.brand_id) ? "—" : "Выберите бренд"}</option>
                        {flavOptions.map((f)=> <option key={f.id} value={f.id}>{f.name}</option>)}
                    </Select>
                    <Input
                        value={n.flavor_name || ""}
                        onChange={(e)=> onChange({ flavor_name: e.target.value, flavor_id: "" })}
                        placeholder="Новый вкус"
                    />
                </div>
            )}

            {/* Поля по категории */}
            <div className="grid grid-cols-2 gap-2 mt-2">
                {n.category==="vapes" && (<>
                    <Input placeholder="Модель/название" value={n.name || ""} onChange={(e)=>onChange({ name:e.target.value })} />
                    <Input placeholder="Цвет" value={n.color || ""} onChange={(e)=>onChange({ color:e.target.value })} />
                </>)}
                {n.category==="liquids" && (<>
                    <Input placeholder="Объём (мл)" value={n.volume_ml || ""} onChange={(e)=>onChange({ volume_ml:e.target.value })} />
                    <Input placeholder="Крепость (мг)" value={n.strength_mg || ""} onChange={(e)=>onChange({ strength_mg:e.target.value })} />
                </>)}
                {n.category==="disposables" && (<>
                    <Input placeholder="Серия/название" value={n.name || ""} onChange={(e)=>onChange({ name:e.target.value })} />
                    <Input placeholder="Затяжки" value={n.puff_count || ""} onChange={(e)=>onChange({ puff_count:e.target.value })} />
                    <Input placeholder="Крепость (мг)" value={n.strength_mg || ""} onChange={(e)=>onChange({ strength_mg:e.target.value })} />
                </>)}
                {n.category==="coils" && (
                    <Input placeholder="Сопротивление (Ω)" value={n.resistance_ohm || ""} onChange={(e)=>onChange({ resistance_ohm:e.target.value })} />
                )}
                {n.category==="cartridges" && (
                    <Input placeholder="Модель картриджа" value={n.model || ""} onChange={(e)=>onChange({ model:e.target.value })} />
                )}
                {(n.category==="pouches" || n.category==="snus") && (
                    <Input placeholder="Крепость (мг)" value={n.strength_mg || ""} onChange={(e)=>onChange({ strength_mg:e.target.value })} />
                )}
                <Input placeholder="SKU" value={n.sku || ""} onChange={(e)=>onChange({ sku:e.target.value })} />
            </div>
        </div>
    );
}


/* small helpers */
function labelCat(c){ return ({ vapes:"Вейпы", liquids:"Жидкости", disposables:"Одноразки", coils:"Испарители", cartridges:"Картриджи", pouches:"Паучи", snus:"Снюс" }[c] || c); }

/* ---- money/summary ---- */
const fmt2 = (n)=> (Number(n)||0).toFixed(2);
function summarizeDoc(doc){
    const items = doc?.items || [];
    const supplier = doc?.supplier_id;
    const lines = items.length;
    const newCount = items.filter((it)=>it.is_new).length;
    const qtySum = items.reduce((s,it)=> s + (Number(it.qty)||0), 0);
    const costSum = items.reduce((s,it)=> s + (Number(it.qty)||0)*(Number(it.purchase_price)||0), 0);
    const preview = items.slice(0,5).map((it)=>({ key:it.key, name:it.name, qty:Number(it.qty)||0, pp:Number(it.purchase_price)||0 }));
    return { supplier, lines, newCount, qtySum, costSum, preview };
}

/* ---- Toasts ---- */
function useToasts(){
    const [toasts, setToasts] = useState([]);
    const push = (t)=>{
        const id = `${Date.now()}_${Math.random()}`;
        const ttl = t.ttl ?? 9000;
        setToasts((a)=>[...a, { id, ...t }]);
        if (ttl>0) setTimeout(()=>dismiss(id), ttl);
        return id;
    };
    const dismiss = (id)=> setToasts((a)=> a.filter((x)=>x.id!==id));
    return { toasts, push, dismiss };
}
function ToastHost({ toasts, onClose }){
    return (
        <div className="fixed top-4 right-4 z-50 space-y-3 w-[380px] max-w-[92vw]">
            {toasts.map((t)=> <ToastCard key={t.id} t={t} onClose={()=>onClose(t.id)} />)}
        </div>
    );
}
function ToastCard({ t, onClose }){
    const icon = t.type==="error" ? "⚠️" : t.type==="info" ? "ℹ️" : "✅";
    return (
        <div className="rounded-xl border bg-zinc-900/95 backdrop-blur-sm shadow-xl overflow-hidden" style={{ borderColor: violet }}>
            <div className="p-3">
                <div className="flex items-start gap-2">
                    <div className="text-xl leading-none">{icon}</div>
                    <div className="min-w-0 flex-1">
                        <div className="font-semibold truncate">{t.title}</div>
                        {t.content ? <div className="mt-1 text-sm text-white/80">{t.content}</div>
                            : t.message ? <div className="mt-1 text-sm text-white/70">{t.message}</div> : null}
                    </div>
                    <button onClick={onClose} className="ml-2 px-2 text-white/60 hover:text-white" title="Закрыть">×</button>
                </div>
            </div>
        </div>
    );
}

/* ----- Delete modal ----- */
function DeleteModal({ violet = "#b026ff", onClose, onConfirm, loading, docId }) {
    useEffect(() => {
        const onKey = (e) => { if (e.key === "Escape") onClose(); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const stop = (e) => e.stopPropagation();

    return (
        <div
            onClick={onClose}
            className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
        >
            <div
                onClick={stop}
                className="w-full max-w-md rounded-2xl border bg-zinc-900 text-white shadow-2xl"
                style={{ borderColor: violet }}
            >
                <div className="p-4 border-b" style={{ borderColor: violet }}>
                    <div className="text-lg font-semibold">Удалить приёмку{docId ? ` #${docId}` : ""}?</div>
                </div>

                <div className="p-4 text-white/80 space-y-3">
                    <p>Действие необратимо. Черновик и его строки будут удалены.</p>
                    <div className="p-3 rounded-lg bg-black/40 text-sm text-white/70">Подтвердите удаление, если вы уверены.</div>
                </div>

                <div className="p-4 pt-0 flex gap-2 justify-end">
                    <Button onClick={onClose} disabled={loading} variant="ghost">Отмена</Button>
                    <Button onClick={onConfirm} disabled={loading} variant="danger">
                        {loading ? "Удаляю…" : "Удалить"}
                    </Button>
                </div>
            </div>
        </div>
    );
}
// ====== ConfirmDeleteDraftModal: удаление по вводу ID ======
function ConfirmDeleteDraftModal({ open, docId, onCancel, onConfirm }) {
    const [agree, setAgree] = useState(false);
    const [typed, setTyped] = useState("");
    const canConfirm = agree && String(typed).trim() === String(docId);

    if (!open) return null;

    const stop = (e) => e.stopPropagation();

    return (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4" role="dialog" aria-modal="true" onClick={onCancel}>
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
            <div
                onClick={stop}
                className="relative w-full max-w-md rounded-2xl border bg-zinc-950 text-white shadow-2xl overflow-hidden"
                style={{ borderColor: violet }}
            >
                <div className="px-5 py-3 border-b" style={{ borderColor: violet }}>
                    <h3 className="text-lg font-semibold">Удалить приёмку #{docId}</h3>
                </div>

                <div className="p-5 space-y-3">
                    <p className="text-white/80">
                        Действие <b className="text-white">необратимо</b>. Чтобы подтвердить удаление, поставьте галочку и введите ID:
                        <b className="text-white"> {docId}</b>
                    </p>

                    <label className="inline-flex items-center gap-2">
                        <input type="checkbox" className="accent-red-500" checked={agree} onChange={(e)=>setAgree(e.target.checked)} />
                        <span className="text-sm text-white/85">Я понимаю последствия</span>
                    </label>

                    <input
                        value={typed}
                        onChange={(e)=>setTyped(e.target.value)}
                        className="w-full px-3 py-2 rounded bg-black/60 border text-white"
                        style={{ borderColor: "#ef4444" }}
                        placeholder={`Введите ID: ${docId}`}
                        inputMode="numeric"
                    />

                    <p className="text-xs text-white/50">Вводите число без решётки.</p>
                </div>

                <div className="px-5 py-3 border-t flex items-center gap-2 justify-end" style={{ borderColor: violet }}>
                    <button onClick={onCancel} className="px-4 py-2 rounded-xl border border-zinc-700 text-white/80 hover:bg-white/5">
                        Отмена
                    </button>
                    <button
                        onClick={onConfirm}
                        disabled={!canConfirm}
                        className="px-4 py-2 rounded-xl border border-red-500 text-red-300 disabled:opacity-50 hover:bg-red-500/10"
                    >
                        Подтвердить удаление
                    </button>
                </div>
            </div>
        </div>
    );
}

