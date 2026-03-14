// server/routes/products/products.js
import express from "express";
import { query, one } from "../../db.js";

export function makeProductsRouter() {
    const router = express.Router();

    // где вкус допустим
    const FLAVOR_REQUIRED = new Set(["liquids", "snus"]); // если хочешь – перенесём в БД (require_flavor)

    const numOrNull = (v) => (v === "" || v == null ? null : Number(v));
    const strOrNull = (s) => (s == null ? null : (String(s).trim() || null));

    async function loadCategory(key) {
        if (!key) return null;
        return await one(
            `SELECT id, key, title, active, flavor_allowed
             FROM public.categories
             WHERE key = $1`,
            [String(key).toLowerCase()]
        );
    }


    /* ====================== LIST ====================== */
    // GET /api/products?category=&brand_id=&flavor_id=&q=&includeArchived=1
    router.get("/", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const sid = shopId || 1;

            const categoryKey = String(req.query.category || "").toLowerCase();
            const catRow = await loadCategory(categoryKey);
            if (!catRow) return res.status(400).json({ error: "Некорректная категория" });

            const include = req.query.includeArchived === "1";
            const brandId  = req.query.brand_id  ? Number(req.query.brand_id)  : null;
            const flavorId = req.query.flavor_id ? Number(req.query.flavor_id) : null;

            const qtext = String(req.query.q || "").trim();

            const rows = await query(
                `
                    SELECT
                        p.id,
                        p.shop_id,
                        c.key AS category,           -- чтобы фронт по-прежнему видел строковый ключ
                        p.category_id,
                        p.brand_id,
                        p.flavor_id,
                        p.name,
                        p.sku,
                        p.price,
                        p.volume_ml,
                        p.strength_mg,
                        p.puff_count,
                        p.resistance_ohm,
                        p.model,
                        p.color,
                        p.active,
                        b.name AS brand_name,
                        f.name AS flavor_name,
                        COALESCE(inv.qty,0)::numeric      AS qty,
                            COALESCE(inv.avg_cost,0)::numeric AS avg_cost
                    FROM public.products p
                             JOIN public.categories c ON c.id = p.category_id
                             LEFT JOIN public.brands  b ON b.id = p.brand_id
                             LEFT JOIN public.flavors f ON f.id = p.flavor_id
                             LEFT JOIN public.inventory inv
                                       ON inv.product_id = p.id AND inv.shop_id = $1
                    WHERE p.category_id = $2
                      AND ($3::bool OR p.active = TRUE)
                      AND ($4::bigint IS NULL OR p.brand_id  = $4)
                      AND ($5::bigint IS NULL OR p.flavor_id = $5)
                      AND (
                        $6::text = '' OR
                        lower(COALESCE(p.name ,'')) LIKE '%'||lower($6)||'%' OR
                        lower(COALESCE(p.sku  ,'')) LIKE '%'||lower($6)||'%' OR
                        lower(COALESCE(b.name,'')) LIKE '%'||lower($6)||'%' OR
                        lower(COALESCE(f.name,'')) LIKE '%'||lower($6)||'%'
                        )
                      AND (
                        p.shop_id = $1
                            OR EXISTS (
                            SELECT 1
                            FROM public.inventory i2
                            WHERE i2.product_id = p.id AND i2.shop_id = $1
                        )
                        )
                    ORDER BY p.id DESC
                `,
                [sid, catRow.id, include, brandId, flavorId, qtext]
            );

            res.json(rows);
        } catch (err) {
            next(err);
        }
    });


    /* ====================== CREATE ====================== */
    // POST /api/products
    router.post("/", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const sid = shopId || 1;

            const {
                category, name, sku, price, brand_id, flavor_id,
                volume_ml, strength_mg, puff_count, resistance_ohm, model, color,
                active = true,
            } = req.body || {};

            // внутри router.post("/", ...)
            const catRow = await loadCategory(category);
            if (!catRow) return res.status(400).json({ error: "Некорректная категория" });

            if (!Number.isFinite(Number(price))) {
                return res.status(400).json({ error: "price обязателен (число)" });
            }

// проверка brand_id: бренд существует и привязан к категории
            // проверка brand_id: бренд существует и привязан к категории
            if (brand_id) {
                const b = await one(
                    `SELECT b.id
                     FROM public.brands b
                              JOIN public.category_brands cb ON cb.brand_id = b.id
                     WHERE b.id = $1 AND cb.category_id = $2`,
                    [Number(brand_id), catRow.id]
                );
                if (!b) {
                    return res.status(400).json({
                        error: "brand_id не найден или не привязан к этой категории",
                    });
                }
            }



            let flavorForInsert = null;
            if (flavor_id != null) {
                if (!catRow.flavor_allowed) {
                    return res.status(400).json({ error: "Вкус не допускается для этой категории" });
                }

                // БЕЗ shop_id
                const f = await one(
                    `SELECT id FROM public.flavors WHERE id = $1`,
                    [Number(flavor_id)]
                );
                if (!f) {
                    return res.status(400).json({ error: "flavor_id не найден" });
                }

                flavorForInsert = Number(flavor_id);
            }


            if (FLAVOR_REQUIRED.has(String(catRow.key)) && flavorForInsert == null) {
                return res.status(400).json({ error: "Для этой категории необходимо выбрать вкус" });
            }

            const row = await one(
                `
                    INSERT INTO public.products (
                        shop_id,
                        category_id,
                        brand_id,
                        flavor_id,
                        name,
                        sku,
                        price,
                        volume_ml,
                        strength_mg,
                        puff_count,
                        resistance_ohm,
                        model,
                        color,
                        active
                    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
                        RETURNING id
                `,
                [
                    sid,
                    catRow.id,                              // <– category_id
                    brand_id ? Number(brand_id) : null,
                    flavorForInsert,
                    strOrNull(name),
                    strOrNull(sku),
                    Number(price),
                    numOrNull(volume_ml),
                    numOrNull(strength_mg),
                    numOrNull(puff_count),
                    strOrNull(resistance_ohm),
                    strOrNull(model),
                    strOrNull(color),
                    !!active,
                ]
            );


            // Инициировать строку инвентаря (qty=0, avg_cost=0) — безопасно
            await query(
                `INSERT INTO public.inventory (shop_id, product_id, qty, avg_cost)
                 VALUES ($1,$2,0,0)
                     ON CONFLICT (shop_id, product_id) DO NOTHING`,
                [sid, row.id]
            );

            res.json(row);
        } catch (err) {
            next(err);
        }
    });

    /* ====================== UPDATE ====================== */
    // PATCH /api/products/:id
    router.patch("/:id", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const sid = shopId || 1;

            const id = Number(req.params.id);
            const b  = req.body || {};

            const curr = await one(
                `SELECT category_id, flavor_id
                 FROM public.products
                 WHERE id = $1 AND shop_id = $2`,
                [id, sid]
            );
            if (!curr) return res.status(404).json({ error: "Товар не найден" });

            // категория товара
            const catRow = await one(
                `SELECT id, key, flavor_allowed
             FROM public.categories
             WHERE id = $1`,
                [curr.category_id]
            );
            if (!catRow) return res.status(400).json({ error: "Категория товара не найдена" });

            // целевой вкус
            let nextFlavor = (b.flavor_id === undefined) ? curr.flavor_id : b.flavor_id;
            if (!catRow.flavor_allowed) nextFlavor = null;

            if (FLAVOR_REQUIRED.has(String(catRow.key)) && nextFlavor == null) {
                return res.status(400).json({ error: "Для этой категории необходимо выбрать вкус" });
            }

            // проверка brand_id (связь с категорией, опционально)
            if (b.brand_id != null) {
                const ok = await one(
                    `SELECT b.id
                     FROM public.brands b
                              JOIN public.category_brands cb ON cb.brand_id = b.id
                     WHERE b.id = $1 AND cb.category_id = $2`,
                    [Number(b.brand_id), catRow.id]   // catRow мы уже получаем выше по category_id
                );
                if (!ok) {
                    return res.status(400).json({
                        error: "brand_id не найден или не привязан к этой категории",
                    });
                }
            }


            if (nextFlavor != null) {
                const ok = await one(
                    `SELECT id FROM public.flavors WHERE id=$1`,
                    [Number(nextFlavor)]
                );
                if (!ok) return res.status(400).json({ error: "flavor_id не найден" });
            }

            await query(
                `
                    UPDATE public.products SET
                                               -- category_id не трогаем
                                               brand_id       = COALESCE($1, brand_id),
                                               flavor_id      = $2,
                                               name           = COALESCE($3, name),
                                               sku            = COALESCE($4, sku),
                                               price          = COALESCE($5, price),
                                               volume_ml      = COALESCE($6, volume_ml),
                                               strength_mg    = COALESCE($7, strength_mg),
                                               puff_count     = COALESCE($8, puff_count),
                                               resistance_ohm = COALESCE($9, resistance_ohm),
                                               model          = COALESCE($10, model),
                                               color          = COALESCE($11, color),
                                               active         = COALESCE($12, active)
                    WHERE id = $13 AND shop_id = $14
                `,
                [
                    b.brand_id == null ? null : Number(b.brand_id),
                    nextFlavor == null ? null : Number(nextFlavor),
                    b.name == null ? null : strOrNull(b.name),
                    b.sku  == null ? null : strOrNull(b.sku),
                    b.price== null ? null : Number(b.price),
                    b.volume_ml   == null ? null : numOrNull(b.volume_ml),
                    b.strength_mg == null ? null : numOrNull(b.strength_mg),
                    b.puff_count  == null ? null : numOrNull(b.puff_count),
                    b.resistance_ohm == null ? null : strOrNull(b.resistance_ohm),
                    b.model == null ? null : strOrNull(b.model),
                    b.color == null ? null : strOrNull(b.color),
                    b.active== null ? null : !!b.active,
                    id,
                    sid,
                ]
            );

            res.json({ ok: true });
        } catch (err) {
            next(err);
        }
    });


    /* =================== QTY UPDATE ==================== */
    // PATCH /api/products/:id/qty  { qty: number, mode?: "set" | "inc" }
    router.patch("/:id/qty", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const sid = shopId || 1;

            const id   = Number(req.params.id);
            const body = req.body || {};
            const mode = body.mode === "inc" ? "inc" : "set";

            if (!Number.isInteger(id) || id <= 0)
                return res.status(400).json({ error: "Некорректный id" });

            const prod = await one(`SELECT id FROM public.products WHERE id=$1 AND shop_id=$2`, [id, sid]);
            if (!prod) return res.status(404).json({ error: "Товар не найден" });

            const inv = await one(
                `SELECT qty::numeric AS qty, COALESCE(avg_cost,0)::numeric AS avg_cost
                 FROM public.inventory WHERE product_id=$1 AND shop_id=$2`,
                [id, sid]
            );
            const currQty = Number(inv?.qty || 0);
            const avgCost = Number(inv?.avg_cost || 0);

            const reqQty = Number(body.qty);
            if (!Number.isFinite(reqQty))
                return res.status(400).json({ error: "qty обязателен (число)" });

            const newQty = mode === "inc" ? currQty + reqQty : reqQty;
            if (newQty < 0) return res.status(400).json({ error: "qty не может быть < 0" });

            await query(
                `
                    INSERT INTO public.inventory (shop_id, product_id, qty, avg_cost)
                    VALUES ($1,$2,$3,$4)
                        ON CONFLICT (shop_id, product_id)
        DO UPDATE SET qty = EXCLUDED.qty
                `,
                [sid, id, newQty, avgCost]
            );

            res.json({ ok: true, qty: newQty });
        } catch (err) {
            next(err);
        }
    });

    /* ===================== DELETE ====================== */
    router.delete("/:id", async (req, res, next) => {
        try {
            const { shopId } = req.ctx || {};
            const sid = shopId || 1;

            const id = Number(req.params.id);

            const used = await one(
                `
                    SELECT
                        COALESCE((SELECT qty FROM public.inventory WHERE product_id=$1 AND shop_id=$2),0) AS qty,
                        (SELECT COUNT(*)::int FROM public.purchase_items pi
                                                       JOIN public.purchases pu ON pu.id=pi.purchase_id
                         WHERE pi.product_id=$1 AND pu.shop_id=$2) AS pi,
                        (SELECT COUNT(*)::int FROM public.sale_items si
                                                       JOIN public.sales s ON s.id=si.sale_id AND s.shop_id=si.shop_id
                         WHERE si.product_id=$1 AND si.shop_id=$2) AS si,
                        (SELECT COUNT(*)::int FROM public.stock_ledger WHERE product_id=$1) AS sl
                `,
                [id, sid]
            );

            if ((used?.qty||0)>0 || (used?.pi||0)>0 || (used?.si||0)>0 || (used?.sl||0)>0) {
                return res.status(409).json({ error: "Нельзя удалить: есть остатки или движения" });
            }

            await query(`DELETE FROM public.products WHERE id=$1 AND shop_id=$2`, [id, sid]);
            res.json({ ok: true });
        } catch (err) {
            next(err);
        }
    });

    /* ====================== MISC ======================= */
    router.use((req, _res, next) => {
        // простая трассировка
        if (req.originalUrl.startsWith("/api/products")) {
            console.log("[/api/products]", req.method, req.originalUrl);
        }
        next();
    });

    router.get("/health", (_req,res) => res.json({ ok:true, scope:"/api/products" }));

    return router;
}

export default makeProductsRouter;
