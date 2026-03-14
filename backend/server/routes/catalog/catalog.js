// server/routes/catalog/catalog.js
import express from "express";
import { query } from "../../db.js";

/** Человеко-читаемое имя товара для POS */
function displayName(r) {
    const brand = r.brand_name || "";
    const flav = r.flavor_name || "";
    switch (r.category) {
        case "liquids":
            return `${brand} ${flav} ${r.volume_ml ?? ""}мл ${r.strength_mg ?? ""}мг`
                .replace(/\s+/g, " ")
                .trim();
        case "disposables":
            return `${r.name || "Одноразка"} — ${flav} ${r.puff_count ? `${r.puff_count} затяжек` : ""} ${
                r.strength_mg ? `${r.strength_mg}мг` : ""
            }`
                .replace(/\s+/g, " ")
                .trim();
        case "pouches":
        case "snus":
            return `${brand} — ${flav} ${r.strength_mg ? `${r.strength_mg}мг` : ""}`
                .replace(/\s+/g, " ")
                .trim();
        case "coils":
            return `${brand} Испаритель ${r.resistance_ohm || ""}Ω`.trim();
        case "cartridges":
            return `${brand} Картридж ${r.model || ""}`.trim();
        case "vapes":
        default:
            return `${brand} ${r.name || "Вейп"}${r.color ? ` (${r.color})` : ""}`.trim();
    }
}

function numOrNull(v) {
    if (v === "" || v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
}
function strOrNull(s) {
    const v = (s ?? "").toString().trim();
    return v ? v : null;
}

// категории как есть
async function selectCategories() {
    return query(
        `
            SELECT id, key, title, active, flavor_allowed
            FROM public.categories
            WHERE active = TRUE
            ORDER BY title
        `
    );
}

// Бренды по категории (Path B)
async function selectBrands({ categoryKey, includeArchived = false }) {
    const cat = strOrNull(categoryKey)?.toLowerCase() || null;

    // если категория не передана — возвращаем все активные (или все если includeArchived)
    if (!cat) {
        return query(
            `
                SELECT id, name, active
                FROM public.brands
                WHERE ($1::bool OR active = TRUE)
                ORDER BY name
            `,
            [includeArchived]
        );
    }

    return query(
        `
            SELECT b.id, b.name, b.active
            FROM public.brands b
                     JOIN public.category_brands cb ON cb.brand_id = b.id
                     JOIN public.categories     c  ON c.id = cb.category_id
            WHERE c.key = $1
              AND ($2::bool OR b.active = TRUE)
            ORDER BY b.name
        `,
        [cat, includeArchived]
    );
}

// Вкусы: глобальные, без shop_id
async function selectFlavors({ brandId }) {
    return query(
        `
            SELECT id, brand_id, name, active
            FROM public.flavors
            WHERE ($1::bigint IS NULL OR brand_id = $1)
              AND active = TRUE
            ORDER BY name
        `,
        [brandId]
    );
}

/**
 * Товары для POS-каталога.
 * Фильтрация:
 *  - по категории через categories.key (liquids, vapes, …)
 *  - по brand_id / flavor_id
 *  - по имени / SKU
 * Остаток берётся из inventory по конкретному shop_id.
 */
async function selectProducts({ shopId, category, brandId, flavorId, qRaw, limit }) {
    const sid = Number(shopId) || 1;

    const params = [sid]; // $1 — shop_id для inventory
    const where = [
        "COALESCE(p.active, TRUE) = TRUE",
        // если у тебя товары привязаны к магазину — оставь это условие;
        // если товары глобальные (shop_id может быть NULL), можно ослабить:
        // "(p.shop_id = $1 OR p.shop_id IS NULL)"
        "(p.shop_id = $1 OR p.shop_id IS NULL)"
    ];

    const push = (cond, val) => {
        params.push(val);
        where.push(cond.replace(/\?/g, `$${params.length}`));
    };

    // фильтр по категории: по ключу в таблице categories
    if (category) push("LOWER(c.key) = LOWER(?)", category);

    if (brandId)  push("p.brand_id  = ?", brandId);
    if (flavorId) push("p.flavor_id = ?", flavorId);

    if (qRaw) {
        const needle = `%${qRaw}%`;
        params.push(needle);
        const n = params.length;
        where.push(
            `(lower(COALESCE(p.name,'')) LIKE $${n} OR lower(COALESCE(p.sku,'')) LIKE $${n})`
        );
    }

    const sql = `
        SELECT
            p.id,
            c.key AS category,               -- строковый ключ категории
            p.brand_id,
            b.name AS brand_name,
            p.flavor_id,
            f.name AS flavor_name,
            p.name,
            p.model,
            p.color,
            p.volume_ml,
            p.strength_mg,
            p.resistance_ohm,
            p.puff_count,
            p.price,
            p.sku,
            COALESCE(i.qty,0)::numeric AS stock
        FROM public.products p
                 JOIN public.categories c ON c.id = p.category_id
                 LEFT JOIN public.brands    b ON b.id = p.brand_id
                 LEFT JOIN public.flavors   f ON f.id = p.flavor_id
                 LEFT JOIN public.inventory i ON i.product_id = p.id AND i.shop_id = $1
            ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY p.id DESC
            LIMIT ${limit}
    `;

    const rows = await query(sql, params);

    return (rows || []).map((r) => ({
        id: r.id,
        key: `${r.category}:${r.id}`,
        category: r.category,
        brand_id: r.brand_id,
        brand_name: r.brand_name || "",
        flavor_id: r.flavor_id,
        flavor_name: r.flavor_name || "",
        name: displayName(r),
        price: Number(r.price) || 0,
        sku: r.sku || "",
        stock: Number(r.stock) || 0,
    }));
}

export function makeCatalogRouter() {
    const router = express.Router();

    // /api/catalog/categories
    router.post("/categories", async (_req, res, next) => {
        try {
            res.json((await selectCategories()) || []);
        } catch (e) {
            next(e);
        }
    });
    router.get("/categories", async (_req, res, next) => {
        try {
            res.json((await selectCategories()) || []);
        } catch (e) {
            next(e);
        }
    });

    // /api/catalog/brands  { category?: 'liquids', includeArchived?: 0|1|bool }
    router.post("/brands", async (req, res, next) => {
        try {
            const categoryKey    = strOrNull(req.body?.category);
            const includeArchived = !!req.body?.includeArchived;
            const rows = await selectBrands({ categoryKey, includeArchived });
            res.json(rows || []);
        } catch (e) {
            next(e);
        }
    });

    // /api/catalog/brands?category=liquids
    router.get("/brands", async (req, res, next) => {
        try {
            const categoryKey     = strOrNull(req.query?.category);
            const includeArchived = req.query?.includeArchived === "1";
            const rows = await selectBrands({ categoryKey, includeArchived });
            res.json(rows || []);
        } catch (e) {
            next(e);
        }
    });

    // /api/catalog/flavors
    router.post("/flavors", async (req, res, next) => {
        try {
            const brandId = numOrNull(req.body?.brand_id);
            res.json((await selectFlavors({ brandId })) || []);
        } catch (e) {
            next(e);
        }
    });
    router.get("/flavors", async (req, res, next) => {
        try {
            const brandId = numOrNull(req.query?.brand_id);
            res.json((await selectFlavors({ brandId })) || []);
        } catch (e) {
            next(e);
        }
    });

    // /api/catalog/products (POST)
    router.post("/products", async (req, res, next) => {
        try {
            const shopId  = Number(req?.ctx?.shopId) || 1;
            const category = strOrNull(req.body?.category);  // ключ категории
            const brandId  = numOrNull(req.body?.brand_id);
            const flavorId = numOrNull(req.body?.flavor_id);
            const qRaw     = strOrNull((req.body?.q ?? "").toString().toLowerCase());
            const limit    = Math.min(Number(req.body?.limit) || 300, 1000);

            const items = await selectProducts({ shopId, category, brandId, flavorId, qRaw, limit });
            res.json(items);
        } catch (e) {
            next(e);
        }
    });

    // /api/catalog/products (GET) — совместимость
    router.get("/products", async (req, res, next) => {
        try {
            const shopId  = Number(req?.ctx?.shopId) || 1;
            const category = strOrNull(req.query?.category);
            const brandId  = numOrNull(req.query?.brand_id);
            const flavorId = numOrNull(req.query?.flavor_id);
            const qRaw     = strOrNull((req.query?.q ?? "").toString().toLowerCase());
            const limit    = Math.min(Number(req.query?.limit) || 300, 1000);

            const items = await selectProducts({ shopId, category, brandId, flavorId, qRaw, limit });
            res.json(items);
        } catch (e) {
            next(e);
        }
    });

    return router;
}

export default makeCatalogRouter;