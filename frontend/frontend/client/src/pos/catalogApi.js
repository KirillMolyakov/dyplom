// client/src/pos/catalogApi.js
import { api } from "./api.js";

/* локальный форматтер имени для каталога */
function productLabel(row) {
    const brand = row.brand_name || "";
    const flav  = row.flavor_name || "";
    const nm    = (row.name || "").trim();
    const compact = (s) => String(s || "").replace(/\s+/g, " ").trim();

    switch (row.category) {
        case "liquids":
            return compact(`${brand} ${flav} ${row.volume_ml ? row.volume_ml + "мл" : ""} ${row.strength_mg ? row.strength_mg + "мг" : ""}`);
        case "disposables":
            return compact(`${nm || "Одноразка"} — ${flav} ${row.puff_count ? row.puff_count + " затяжек" : ""} ${row.strength_mg ? row.strength_mg + "мг" : ""}`);
        case "pouches":
        case "snus":
            return compact(`${brand} — ${flav} ${row.strength_mg ? row.strength_mg + "мг" : ""}`);
        case "coils":
            return compact(`${brand} Испаритель ${row.resistance_ohm || ""}Ω`);
        case "cartridges":
            return compact(`${brand} Картридж ${row.model || ""}`);
        case "vapes":
            return compact(`${brand} ${nm || "Вейп"}${row.color ? ` (${row.color})` : ""}`);
        default:
            return compact(nm || brand || "Товар");
    }
}

/* -------- товары -------- */
export async function fetchProducts({ category, brandId, flavorId, q, limit = 200 } = {}) {
    const params = new URLSearchParams();
    if (category) params.set("category", String(category));
    if (brandId != null && String(brandId) !== "") params.set("brand_id", String(brandId));
    if (flavorId != null && String(flavorId) !== "") params.set("flavor_id", String(flavorId));
    if (q) params.set("q", String(q));
    if (limit) params.set("limit", String(limit));

    try {
        const rows = await api(`/catalog/products?${params.toString()}`);
        const arr = Array.isArray(rows) ? rows : [];
        // добавляем «красивое» имя
        return arr.map((r) => ({ ...r, name: productLabel(r) }));
    } catch (e) {
        console.error("fetchProducts failed:", e);
        return [];
    }
}

/* -------- бренды -------- */
export async function fetchBrands(category) {
    const params = new URLSearchParams();
    if (category) params.set("category", String(category));
    try {
        const rows = await api(`/catalog/brands${params.toString() ? `?${params}` : ""}`);
        return Array.isArray(rows) ? rows : [];
    } catch (e) {
        console.error("fetchBrands failed:", e);
        return [];
    }
}

/* -------- вкусы -------- */
export async function fetchFlavors(brandId) {
    if (!brandId) return [];
    const params = new URLSearchParams({ brand_id: String(brandId) });
    try {
        const rows = await api(`/catalog/flavors?${params.toString()}`);
        return Array.isArray(rows) ? rows : [];
    } catch (e) {
        console.error("fetchFlavors failed:", e);
        return [];
    }
}

/* -------- полный каталог для Приёмки -------- */
export async function fetchCatalog(limit = 2000) {
    try {
        return await fetchProducts({ limit });
    } catch (e) {
        console.error("fetchCatalog failed:", e);
        return [];
    }
}

/* Доп. утилиты (без изменений) */
export async function searchCatalog({ q, category, limit = 200 } = {}) {
    return fetchProducts({ q, category, limit });
}
export async function getProductById(id) {
    if (!id) return null;
    try {
        return await api(`/products/${encodeURIComponent(id)}`);
    } catch (e) {
        console.error("getProductById failed:", e);
        return null;
    }
}
