// src/pos/storage.js
export const storage = {
    load(key, fallback = []) {
        try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
        catch { return fallback; }
    },
    save(key, data) {
        localStorage.setItem(key, JSON.stringify(data));
    },
    nextId(rows) {
        return rows.length ? Math.max(...rows.map(r => r.id ?? 0)) + 1 : 1;
    }
};

// новые ключи
export const LS = {
    suppliers: "dict:suppliers",
    brands: "dict:brands",
    flavors: "dict:flavors",
    users: "pos:users",
    vapes: "products:vapes",
    liquids: "products:liquids",
    coils: "products:coils",
    cartridges: "products:cartridges",
    snus: "products:snus",
    pouches: "products:pouches",
    disposables: "products:disposables",
};

// ОБРАТНАЯ СОВМЕСТИМОСТЬ: старый экспорт (ничего не ломаем)
export const PRODUCT_KEYS = {
    VAPES: LS.vapes,
    LIQUIDS: LS.liquids,
    COILS: LS.coils,
    CARTRIDGES: LS.cartridges,
    SNUS: LS.snus,
    POUCHES: LS.pouches,
    DISPOSABLES: LS.disposables,
};

// Миграция старых ключей → новые (один раз)
// Миграция старых ключей → новые (с учётом пустого "[]")
(function migrateLegacyDicts() {
    const legacy = [
        ["suppliers", LS.suppliers],
        ["brands",    LS.brands],
        ["flavors",   LS.flavors],
    ];
    for (const [oldKey, newKey] of legacy) {
        const oldVal = localStorage.getItem(oldKey);
        const newVal = localStorage.getItem(newKey);
        if (oldVal && (!newVal || newVal === "[]")) {
            localStorage.setItem(newKey, oldVal);
            console.log(`[POS:migrate] ${oldKey} → ${newKey}`);
        }
    }
})();

