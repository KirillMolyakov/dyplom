// client/src/pos/pages/Transfers.jsx
import { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";

const violet = "#b026ff";

export default function Transfers() {
    const [list, setList] = useState([]);
    const [shops, setShops] = useState([]);
    const [loading, setLoading] = useState(true);

    const [creating, setCreating] = useState(false);
    const [doc, setDoc] = useState(null);

    const loadAll = async () => {
        setLoading(true);
        try {
            const [trs, shs] = await Promise.all([api("/transfers"), api("/users/shops")]);
            setList(trs);
            setShops(shs);
        } finally {
            setLoading(false);
        }
    };
    useEffect(() => { loadAll(); }, []);

    const openDoc = async (id) => setDoc(await api(`/transfers/${id}`));

    const startCreate = async () => {
        if (!shops.length) return;
        setCreating(true);
        try {
            const body = {
                from_shop_id: shops[0]?.id,
                to_shop_id: shops[1]?.id ?? shops[0]?.id,
                note: "",
            };
            const d = await api("/transfers", { method: "POST", body });
            await openDoc(d.id);
        } finally {
            setCreating(false);
        }
    };

    const updateHead = async (changes) => {
        if (!doc) return;
        await api(`/transfers/${doc.id}`, { method: "PUT", body: changes });
        await openDoc(doc.id);
    };

    const addItem = async (product_id, qty) => {
        if (!doc) return;
        await api(`/transfers/${doc.id}/items`, { method: "POST", body: { product_id, qty } });
        await openDoc(doc.id);
    };

    const removeItem = async (itemId) => {
        if (!doc) return;
        await api(`/transfers/items/${itemId}`, { method: "DELETE" });
        await openDoc(doc.id);
    };

    const postDoc = async () => {
        if (!doc) return;
        await api(`/transfers/${doc.id}/post`, { method: "POST" });
        await openDoc(doc.id);
        await loadAll();
    };

    const canPost = useMemo(
        () => doc && doc.status === "draft" && (doc.items?.length || 0) > 0,
        [doc]
    );

    return (
        <div className="p-4">
            <div className="flex items-center justify-between mb-4">
                <h1 className="text-xl font-semibold">Перемещения</h1>
                <button
                    className="px-3 py-2 rounded-lg border disabled:opacity-50"
                    style={{ borderColor: violet }}
                    onClick={startCreate}
                    disabled={creating}
                >
                    + Новое перемещение
                </button>
            </div>

            <div className="border rounded-xl overflow-hidden mb-6">
                <table className="w-full text-sm">
                    <thead className="bg-zinc-900">
                    <tr>
                        <th className="text-left p-2">#</th>
                        <th className="text-left p-2">Из</th>
                        <th className="text-left p-2">В</th>
                        <th className="text-left p-2">Статус</th>
                        <th className="text-left p-2">Позиций</th>
                        <th className="text-left p-2">Итого шт.</th>
                        <th className="text-left p-2">Создано</th>
                    </tr>
                    </thead>
                    <tbody>
                    {list.map((x) => (
                        <tr
                            key={x.id}
                            className="border-t border-zinc-800 hover:bg-zinc-900 cursor-pointer"
                            onClick={() => openDoc(x.id)}
                        >
                            <td className="p-2">{x.id}</td>
                            <td className="p-2">{x.from_shop_name}</td>
                            <td className="p-2">{x.to_shop_name}</td>
                            <td className="p-2">{x.status}</td>
                            <td className="p-2">{x.items}</td>
                            <td className="p-2">{x.total_qty}</td>
                            <td className="p-2">{new Date(x.created_at).toLocaleString()}</td>
                        </tr>
                    ))}
                    {!list.length && (
                        <tr>
                            <td className="p-3 text-zinc-400" colSpan={7}>
                                {loading ? "Загрузка..." : "Документов нет"}
                            </td>
                        </tr>
                    )}
                    </tbody>
                </table>
            </div>

            {doc && (
                <div className="rounded-2xl border p-4" style={{ borderColor: violet }}>
                    <div className="grid sm:grid-cols-3 gap-3 mb-4">
                        <div>
                            <label className="block text-xs text-zinc-400 mb-1">Из магазина</label>
                            <select
                                className="w-full bg-zinc-950 border rounded-lg p-2"
                                disabled={doc.status !== "draft"}
                                value={doc.from_shop_id}
                                onChange={(e) => updateHead({ from_shop_id: Number(e.target.value) })}
                            >
                                {shops.map((s) => (
                                    <option key={s.id} value={s.id}>{s.name}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs text-zinc-400 mb-1">В магазин</label>
                            <select
                                className="w-full bg-zinc-950 border rounded-lg p-2"
                                disabled={doc.status !== "draft"}
                                value={doc.to_shop_id}
                                onChange={(e) => updateHead({ to_shop_id: Number(e.target.value) })}
                            >
                                {shops.map((s) => (
                                    <option key={s.id} value={s.id}>{s.name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="self-end text-right">
                            {doc.status === "draft" ? (
                                <button
                                    className="px-4 py-2 rounded-lg border disabled:opacity-50"
                                    style={{ borderColor: violet }}
                                    onClick={postDoc}
                                    disabled={!canPost}
                                >
                                    Провести
                                </button>
                            ) : (
                                <span className="text-sm text-emerald-400">
                  Проведено {doc.posted_at ? new Date(doc.posted_at).toLocaleString() : ""}
                </span>
                            )}
                        </div>
                    </div>

                    {doc.status === "draft" && (
                        <AddItemForm fromShopId={doc.from_shop_id} onAdd={addItem} />
                    )}

                    <div className="border rounded-xl overflow-hidden mt-3">
                        <table className="w-full text-sm">
                            <thead className="bg-zinc-900">
                            <tr>
                                <th className="text-left p-2">Товар</th>
                                <th className="text-left p-2">SKU</th>
                                <th className="text-left p-2">Кол-во</th>
                                <th className="text-left p-2"></th>
                            </tr>
                            </thead>
                            <tbody>
                            {doc.items?.map((it) => (
                                <tr key={it.id} className="border-t border-zinc-800">
                                    <td className="p-2">{it.title}</td>
                                    <td className="p-2">{it.sku}</td>
                                    <td className="p-2">{it.qty}</td>
                                    <td className="p-2 text-right">
                                        {doc.status === "draft" && (
                                            <button className="text-red-400" onClick={() => removeItem(it.id)}>
                                                Удалить
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                            {(!doc.items || !doc.items.length) && (
                                <tr>
                                    <td className="p-3 text-zinc-400" colSpan={4}>
                                        Строк нет
                                    </td>
                                </tr>
                            )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}

function AddItemForm({ fromShopId, onAdd }) {
    const [options, setOptions] = useState([]);      // товары в исходном магазине
    const [loadingList, setLoadingList] = useState(false);

    const [productId, setProductId] = useState("");
    const [qty, setQty] = useState("1");

    const [available, setAvailable] = useState(null);
    const [loadingAvail, setLoadingAvail] = useState(false);
    const [q, setQ] = useState("");

    // Список товаров из выбранного магазина (только с остатком)
    useEffect(() => {
        let cancelled = false;
        async function load() {
            if (!fromShopId) { setOptions([]); setProductId(""); return; }
            setLoadingList(true);
            try {
                const params = new URLSearchParams();
                params.set("shop_id", String(fromShopId));
                params.set("only_with_stock", "1");
                if (q) params.set("q", q);
                const rows = await api(`/transfers/_products?${params.toString()}`);
                if (!cancelled) {
                    setOptions(rows);
                    setProductId(rows.length ? rows[0].id : "");
                }
            } finally {
                if (!cancelled) setLoadingList(false);
            }
        }
        load();
        return () => { cancelled = true; };
    }, [fromShopId, q]);

    // Доступное количество по выбранному товару в исходном магазине
    useEffect(() => {
        let cancelled = false;
        async function load() {
            if (!productId || !fromShopId) { setAvailable(null); return; }
            setLoadingAvail(true);
            try {
                const rows = await api(`/inventory?shop_id=${fromShopId}&product_id=${productId}`);
                if (!cancelled) setAvailable(rows[0]?.qty ?? 0);
            } finally {
                if (!cancelled) setLoadingAvail(false);
            }
        }
        load();
        return () => { cancelled = true; };
    }, [productId, fromShopId]);

    const canAdd =
        Number(qty) > 0 &&
        (available == null || Number(qty) <= Number(available)) &&
        !!productId;

    return (
        <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex-1">
                <label className="block text-xs text-zinc-400 mb-1">Товар</label>
                <div className="flex gap-2">
                    <input
                        className="w-48 bg-zinc-950 border rounded-lg p-2"
                        placeholder="Поиск…"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                    />
                    <select
                        className="w-full bg-zinc-950 border rounded-lg p-2"
                        disabled={loadingList || !options.length}
                        value={productId}
                        onChange={(e) => setProductId(Number(e.target.value))}
                    >
                        {options.map((p) => (
                            <option key={p.id} value={p.id}>
                                {p.title}
                                {typeof p.qty === "number" ? ` — остаток: ${p.qty}` : ""}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            <div className="w-40">
                <label className="block text-xs text-zinc-400 mb-1">Кол-во</label>
                <input
                    className="w-full bg-zinc-950 border rounded-lg p-2"
                    type="number"
                    min="1"
                    step="1"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                />
                <div className="text-xs mt-1 text-zinc-400">
                    Доступно: {loadingAvail ? "…" : (available ?? "—")}
                </div>
            </div>

            <div className="self-end">
                <button
                    className="px-3 py-2 rounded-lg border disabled:opacity-50"
                    style={{ borderColor: violet }}
                    disabled={!canAdd}
                    onClick={() => onAdd(Number(productId), Number(qty))}
                >
                    Добавить
                </button>
            </div>
        </div>
    );
}
